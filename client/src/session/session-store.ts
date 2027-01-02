import {
    AttemptReconnectResult,
    ClientSocket,
    getPresetGameSettings,
    HostSocket,
    PlayerSocket,
    ReservedEvent,
    ServerSocket,
    SessionState,
    type TriviaGameSettingsPreset
} from "clues-shared";
import { useSyncExternalStore } from "react";

import { clearResponseDraft } from "./response-draft";
import { onServerEvents } from "./server-events";
import { type SessionSnapshot, SessionSnapshotBuilder } from "./session-snapshot";
import { getClientID, joinSessionName } from "../misc/client-utils";
import { isMobile, isTablet } from "../misc/device";
import { isOffline } from "../misc/env";
import { isQAMode, isQAPlayer, updateQASessionName } from "../misc/qa-dashboard";
import { reloadWithMessage } from "../misc/reload-message";
import { getSavedSignature, type SavedSignature, setSavedSignature } from "../misc/saved-signature";
import { restoreConnection, socket, syncClock } from "../misc/socket";
import { LocalStorageKey } from "../misc/ui-constants";

// keeps this client's snapshot up to date, for as long as it's connected to a session

// the first of the placeholder players, see debug-command.tsx
const OFFLINE_PLAYER_ID = "socket1";

export interface ClientSession extends SessionSnapshot {
    debugMode: boolean;
    // is this client a player? otherwise, it's a host
    isPlayer: boolean;
    // which one of the session's players we are
    ownPlayerID: string;
    // haven't they decided what to do yet? phones have a page of their own for that (see PlayerLobby)
    isAtHome: boolean;
    // the game that we're about to join, if we already know which one it is
    joinCode: string;
    // are we choosing who to play against? this might be on top of a game that's already over
    isSettingUpSolo: boolean;
    // are we playing and hosting at the same time? without a big screen, someone has to
    isPhoneHost: boolean;
    // is there another tab that took over from this one?
    isOpenElsewhere: boolean;
    // has it been so long since this game that they might be here for something else?
    isAskingToReturn: boolean;
}

const builder = new SessionSnapshotBuilder();
const listeners = new Set<() => void>();

// a code that they just scanned is about tonight's game, and this is still the last one that they played. if it's the same one, they're coming back to it
if (joinSessionName && localStorage[LocalStorageKey.SessionName]?.toUpperCase() !== joinSessionName) {
    localStorage.removeItem(LocalStorageKey.SessionName);
}

// any longer than this, and they probably didn't open the site just to get back to where they were
const LONG_AWAY_DURATION_MS = 30 * 60 * 1000;
// dinner doesn't take this long, but a night's sleep does. by then, even asking about it would be annoying
const GONE_DURATION_MS = 4 * 60 * 60 * 1000;

function getAwayDurationMs() {
    const lastPlayedTimeMs = Number(localStorage[LocalStorageKey.LastPlayedTime]);
    return lastPlayedTimeMs ? Date.now() - lastPlayedTimeMs : 0;
}

// the game itself is still there for a while, so its code works if they do want to go back
if (!joinSessionName && getAwayDurationMs() > GONE_DURATION_MS) {
    localStorage.removeItem(LocalStorageKey.SessionName);
}

// when they last stopped looking at this tab
let hiddenTimeMs = Date.now();

let wasAwayForLong = !joinSessionName && getAwayDurationMs() > LONG_AWAY_DURATION_MS;

// whoever scanned a code knows exactly which game they want
let isNewVisit = !joinSessionName;

// a phone can only be a player. a tablet usually is, but it's also large enough to be the big screen
// a big screen and a player can share a browser, but each tab should go back to its own seat
const lastRoom = localStorage[LocalStorageKey.SessionName];
const wasPlayer =
    lastRoom && sessionStorage[LocalStorageKey.SessionName] === lastRoom
        ? sessionStorage[LocalStorageKey.IsPlayer] === "true"
        : !!localStorage[LocalStorageKey.IsPlayer];
const wasTabletHost = isTablet && !!lastRoom && !wasPlayer;

let debugMode = import.meta.env.DEV;
let isAtHome = !isOffline && !isQAMode && !isMobile && !joinSessionName && !localStorage[LocalStorageKey.SessionName];
let joinCode = joinSessionName;
let isPlayer: boolean = isQAPlayer || (isMobile && !wasTabletHost) || !!joinSessionName || (!isAtHome && wasPlayer);
// a room is only worth creating once somebody asks for it
let wantsToHost = !isAtHome;
let didRequestHostSession = false;
let isSettingUpSolo = false;
// we're still a player on the outside, until there's a lobby to show instead
let isBecomingHost = false;
let isOpenElsewhere = false;

function getOwnPlayerID() {
    return isOffline ? OFFLINE_PLAYER_ID : socket.id || "";
}

function createClientSession(): ClientSession {
    const { hasBigScreen, isSpectator } = builder.snapshot;
    const isPhoneHost = isPlayer && !hasBigScreen && !isSpectator;
    const isOnJoinPage = isBecomingHost && !builder.snapshot.sessionName;

    return {
        ...builder.snapshot,
        debugMode,
        isPlayer: isPlayer || isOnJoinPage,
        isAtHome: isAtHome && !builder.snapshot.sessionName,
        joinCode,
        ownPlayerID: getOwnPlayerID(),
        isSettingUpSolo,
        isPhoneHost,
        isOpenElsewhere,
        // everyone who's playing shows up at the same time as what's going on, so until then we don't know if there's anything to ask
        isAskingToReturn: wasAwayForLong && Object.keys(builder.snapshot.sessionPlayers).length > 0
    };
}

let session = createClientSession();
let lastSnapshot = builder.snapshot;

// until they decide, it's still the last time that counts
function rememberLastPlayedTime() {
    if (builder.snapshot.sessionName && !wasAwayForLong) {
        localStorage.setItem(LocalStorageKey.LastPlayedTime, `${Date.now()}`);
    }
}

export function returnToLastGame() {
    wasAwayForLong = false;
    rememberLastPlayedTime();
    notify();
}

function notify() {
    session = createClientSession();
    listeners.forEach(listener => listener());
}

// only bother anyone if there's something new to see
function notifyIfChanged() {
    if (builder.snapshot !== lastSnapshot) {
        lastSnapshot = builder.snapshot;

        // there's nothing to decide about a game that's over, and it already has a button for leaving
        if (lastSnapshot.sessionState === SessionState.GameOver) {
            wasAwayForLong = false;
        }

        rememberLastPlayedTime();

        // never hide a game that's already going. we might not have heard that ours started, or maybe a friend started the one we were hosting
        if (lastSnapshot.sessionState !== SessionState.Lobby && lastSnapshot.sessionState !== SessionState.GameOver) {
            isSettingUpSolo = false;
        }

        notify();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function setSettingUpSolo(newIsSettingUpSolo: boolean) {
    isSettingUpSolo = newIsSettingUpSolo;
    notify();
}

export function startHosting() {
    // otherwise, we'd come back as a player after a refresh
    localStorage.removeItem(LocalStorageKey.IsPlayer);
    wantsToHost = true;
    isBecomingHost = isPlayer;
    isPlayer = false;

    // if we aren't connected yet, this will happen as soon as we are
    if (socket.connected) {
        handleConnect();
    }
}

// it's taking too long. a room that shows up after we've said so would be a surprise, so start over with a new connection
export function cancelHosting() {
    wantsToHost = false;
    didRequestHostSession = false;
    isPlayer = isBecomingHost;
    isBecomingHost = false;
    socket.disconnect().connect();
}

// all that's left to ask for is their name
export function startJoining(sessionName: string) {
    localStorage.setItem(LocalStorageKey.IsPlayer, "true");
    wantsToHost = false;
    isAtHome = false;
    isPlayer = true;
    joinCode = sessionName;
    notify();
}

// only for someone who isn't in a game. anyone else has to leave it first (see leave-session.ts)
export function goHome() {
    localStorage.removeItem(LocalStorageKey.IsPlayer);
    isAtHome = true;
    isPlayer = false;
    joinCode = "";
    notify();
}

// call this after joining a new game. it doesn't know what we drew for the last one
export function sendSavedSignature() {
    const { imageBase64, canvasPath } = getSavedSignature();

    if (imageBase64) {
        socket.emit(PlayerSocket.UpdateSignature, imageBase64, canvasPath);
    }
}

export function updateSignature(signature: SavedSignature) {
    setSavedSignature(signature);

    // otherwise, it'll be sent as soon as they join one
    if (session.sessionPlayers[session.ownPlayerID]) {
        socket.emit(PlayerSocket.UpdateSignature, signature.imageBase64, signature.canvasPath);
    }
}

export function useSessionStore() {
    return useSyncExternalStore(subscribe, () => session);
}

// ==================
// staying connected
// ==================

// clients disconnect all the time. it happens *UNRELIABLY* when changing tabs, apps, turning your phone on and off, etc.
// our approach to client reconnection is simply this: it doesn't hurt to get updated state from the server, so request such updates often; just in case we need them
// "often" meaning: anytime we connect to the server, or anytime the user returns to this tab
function handleConnect() {
    // a computer that plays a solo game goes back to being a host afterwards
    if (isPlayer && !builder.snapshot.isSolo) {
        localStorage.setItem(LocalStorageKey.IsPlayer, "true");
    }

    const sessionName = localStorage.getItem(LocalStorageKey.SessionName);

    if (sessionName) {
        socket.emit(
            isNewVisit ? ClientSocket.AttemptReturn : ClientSocket.AttemptReconnect,
            sessionName,
            { clientID: getClientID(), role: isPlayer ? "player" : "host" },
            result => {
                isNewVisit = false;

                switch (result) {
                    case AttemptReconnectResult.StaleSession:
                    case AttemptReconnectResult.InvalidClientID: {
                        localStorage.removeItem(LocalStorageKey.SessionName);
                        reloadWithMessage("Your last game has ended");
                    }
                }
            }
        );
    } else if (!isPlayer && wantsToHost && !didRequestHostSession) {
        didRequestHostSession = true;
        socket.emit(HostSocket.Connect, getClientID());
    }
}

function handleOpenedElsewhere() {
    isOpenElsewhere = true;
    // they might change their answer over there
    clearResponseDraft();
    notify();

    // nothing that happens here counts anymore. if we stayed, we'd only take it back by accident the next time that our connection drops
    socket.disconnect();
}

// they'd rather have it on this tab
export function resumeHere() {
    // that other tab has left since then, or it went to another game. there's nothing here to go back to
    if (localStorage[LocalStorageKey.SessionName] !== builder.snapshot.sessionName) {
        location.reload();
        return;
    }

    isOpenElsewhere = false;
    notify();
    socket.connect();
}

function handleDisconnect() {
    if (!localStorage[LocalStorageKey.SessionName]) {
        didRequestHostSession = false;
    }
}

async function handleVisibilityChange() {
    if (document.visibilityState !== "visible") {
        rememberLastPlayedTime();
        hiddenTimeMs = Date.now();

        // nobody else is waiting, so there's no reason to miss anything
        if (builder.snapshot.isSolo && socket.connected) {
            socket.emit(HostSocket.UpdatePaused, true);
        }

        return;
    }

    // this tab was open the whole time, but it's a new day
    if (localStorage[LocalStorageKey.SessionName] && Date.now() - hiddenTimeMs > GONE_DURATION_MS) {
        localStorage.removeItem(LocalStorageKey.SessionName);
        location.reload();
        return;
    }

    // this is the one that they're looking at now
    if (isOpenElsewhere) {
        resumeHere();
        return;
    }

    // if we needed a new connection, all of this will happen as soon as we have one
    if (await restoreConnection()) {
        syncClock();
        handleConnect();
    }
}

// a browser knows that there's wifi again long before we'd find out by ourselves
function handleOnline() {
    if (!isOpenElsewhere) {
        restoreConnection();
    }
}

function handleCancelGame(serverCrashed?: boolean) {
    localStorage.removeItem(LocalStorageKey.SessionName);

    const lostProgress = builder.snapshot.sessionState > SessionState.Lobby;

    if (serverCrashed && lostProgress) {
        reloadWithMessage("The server restarted and your game was lost. Sorry about that!", true);
    } else {
        reloadWithMessage("That game has ended");
    }
}

function handleRemovedFromGame() {
    localStorage.removeItem(LocalStorageKey.SessionName);
    reloadWithMessage("The host kicked you from this game");
}

// returns a function that stops listening
export function startSession() {
    const removeSnapshotHandlers = onServerEvents(builder.handlers, notifyIfChanged);

    const removeHandlers = onServerEvents({
        [ServerSocket.CancelGame]: handleCancelGame,
        [ServerSocket.RemovedFromGame]: handleRemovedFromGame,
        [ServerSocket.OpenedElsewhere]: handleOpenedElsewhere,
        [ServerSocket.EnableDebugMode]: () => {
            debugMode = true;
            notify();
        },
        [ServerSocket.UpdateSessionName]: sessionName => {
            // this isn't the game that they'd be going back to
            if (localStorage[LocalStorageKey.SessionName] !== sessionName) {
                wasAwayForLong = false;
            }

            isNewVisit = false;
            localStorage.setItem(LocalStorageKey.SessionName, sessionName);
            sessionStorage.setItem(LocalStorageKey.SessionName, sessionName);
            sessionStorage.setItem(LocalStorageKey.IsPlayer, String(isPlayer));
            updateQASessionName(sessionName);
        },
        [ServerSocket.UpdateSession]: ({ players }) => {
            if (!isPlayer && socket.id && players[socket.id]) {
                isPlayer = true;
                notify();
            }
        }
    });

    document.addEventListener(ReservedEvent.VisibilityChange, handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    socket.on(ReservedEvent.Connect, handleConnect);
    socket.on(ReservedEvent.Disconnect, handleDisconnect);

    // if we aren't connected yet, this will happen as soon as we are
    if (socket.connected) {
        handleConnect();
    }

    return () => {
        removeSnapshotHandlers();
        removeHandlers();

        document.removeEventListener(ReservedEvent.VisibilityChange, handleVisibilityChange);
        window.removeEventListener("online", handleOnline);
        socket.off(ReservedEvent.Connect, handleConnect);
        socket.off(ReservedEvent.Disconnect, handleDisconnect);
    };
}

// ==================
// changing the next game's settings
// ==================

// whoever is changing these shouldn't have to wait for the server in order to see it. the server corrects us if it disagrees

export function selectGameSettingsPreset(gameSettingsPreset: TriviaGameSettingsPreset) {
    socket.emit(HostSocket.UpdateGameSettingsPreset, gameSettingsPreset);

    // each preset comes with its own default clue year range
    const { minClueYear, maxClueYear } = getPresetGameSettings(gameSettingsPreset);
    builder.update({ gameSettingsPreset, minClueYear, maxClueYear, gamePreviewCategoryNames: undefined });
    notifyIfChanged();
}

export function selectClueYearRange(minClueYear: number, maxClueYear: number) {
    if (session.isSpectator || (minClueYear === session.minClueYear && maxClueYear === session.maxClueYear)) {
        return;
    }

    socket.emit(HostSocket.UpdateClueYearRange, minClueYear, maxClueYear);
    builder.update({ minClueYear, maxClueYear, gamePreviewCategoryNames: undefined });
    notifyIfChanged();
}

export function retryGamePreview() {
    socket.emit(HostSocket.GenerateGamePreview);
    builder.update({ gamePreviewCategoryNames: undefined });
    notifyIfChanged();
}
