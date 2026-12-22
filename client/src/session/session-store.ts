import {
    AttemptReconnectResult, ClientSocket, getPresetGameSettings, HostSocket, ReservedEvent, ServerSocket, SessionPlayers, SessionState, TriviaGameSettingsPreset
} from "jparty-shared";
import { useSyncExternalStore } from "react";
import { isMobile } from "react-device-detect";

import { onServerEvents } from "./server-events";
import { SessionSnapshot, SessionSnapshotBuilder } from "./session-snapshot";
import { getClientID, joinSessionName } from "../misc/client-utils";
import { isOffline } from "../misc/env";
import { isQAPlayer, updateQASessionName } from "../misc/qa-dashboard";
import { reloadWithMessage } from "../misc/reload-message";
import { checkConnection, socket, syncClock } from "../misc/socket";
import { LocalStorageKey } from "../misc/ui-constants";

// keeps this client's snapshot up to date, for as long as it's connected to a session

// the first of the placeholder players, see debug-command.tsx
const OFFLINE_PLAYER_ID = "socket1";

export interface ClientSession extends SessionSnapshot {
    debugMode: boolean,
    // is this client a player? otherwise, it's a host
    isPlayer: boolean,
    // which one of the session's players we are
    ownPlayerID: string
}

const builder = new SessionSnapshotBuilder(!isOffline);
const listeners = new Set<() => void>();

let debugMode = import.meta.env.DEV;
let isPlayer: boolean = isQAPlayer || isMobile || !!joinSessionName || !!localStorage[LocalStorageKey.IsPlayer];
let didRequestHostSession = false;

function getOwnPlayerID() {
    return isOffline ? OFFLINE_PLAYER_ID : (socket.id || "");
}

let session: ClientSession = { ...builder.snapshot, debugMode, isPlayer, ownPlayerID: getOwnPlayerID() };
let lastSnapshot = builder.snapshot;

function notify() {
    session = { ...builder.snapshot, debugMode, isPlayer, ownPlayerID: getOwnPlayerID() };
    listeners.forEach(listener => listener());
}

// only bother anyone if there's something new to see
function notifyIfChanged() {
    if (builder.snapshot !== lastSnapshot) {
        lastSnapshot = builder.snapshot;
        notify();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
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
    if (isPlayer) {
        localStorage.setItem(LocalStorageKey.IsPlayer, "true");
    }

    if (localStorage[LocalStorageKey.SessionName]) {
        socket.emit(ClientSocket.AttemptReconnect, localStorage[LocalStorageKey.SessionName], getClientID(), (result: AttemptReconnectResult) => {
            switch (result) {
                case AttemptReconnectResult.StaleSession:
                case AttemptReconnectResult.InvalidClientID:
                    {
                        localStorage.removeItem(LocalStorageKey.SessionName);
                        reloadWithMessage("Your last game has ended");
                    }
            }
        });
    }
    else if (!isPlayer && !didRequestHostSession) {
        didRequestHostSession = true;
        socket.emit(HostSocket.Connect, getClientID());
    }
}

function handleDisconnect() {
    if (!localStorage[LocalStorageKey.SessionName]) {
        didRequestHostSession = false;
    }
}

async function handleVisibilityChange() {
    if (document.visibilityState !== "visible") {
        return;
    }

    // if we needed a new connection, all of this will happen as soon as we have one
    if (await checkConnection()) {
        syncClock();
        handleConnect();
    }
}

function handleCancelGame(serverCrashed?: boolean) {
    localStorage.removeItem(LocalStorageKey.SessionName);

    const lostProgress = builder.snapshot.sessionState > SessionState.Lobby;

    if (serverCrashed && lostProgress) {
        reloadWithMessage("The server restarted and your game was lost. Sorry about that!", true);
    }
    else {
        reloadWithMessage("That game has ended");
    }
}

function handleRemovedFromGame() {
    localStorage.removeItem(LocalStorageKey.SessionName);
    reloadWithMessage("The host removed you from this game");
}

// returns a function that stops listening
export function startSession() {
    const removeSnapshotHandlers = onServerEvents(Object.fromEntries(Object.entries(builder.handlers).map(([event, handler]) => [event, (...args: any[]) => {
        handler(...args);
        notifyIfChanged();
    }])));

    const removeHandlers = onServerEvents({
        [ServerSocket.CancelGame]: handleCancelGame,
        [ServerSocket.RemovedFromGame]: handleRemovedFromGame,
        [ServerSocket.EnableDebugMode]: () => {
            debugMode = true;
            notify();
        },
        [ServerSocket.UpdateSessionName]: (sessionName: string) => {
            localStorage.setItem(LocalStorageKey.SessionName, sessionName);
            updateQASessionName(sessionName);
        },
        [ServerSocket.UpdateSessionPlayers]: (sessionPlayers: SessionPlayers) => {
            if (!isPlayer && socket.id && sessionPlayers[socket.id]) {
                isPlayer = true;
                notify();
            }
        }
    });

    document.addEventListener(ReservedEvent.VisibilityChange, handleVisibilityChange);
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
    if (session.isSpectator || ((minClueYear === session.minClueYear) && (maxClueYear === session.maxClueYear))) {
        return;
    }

    socket.emit(HostSocket.UpdateClueYearRange, minClueYear, maxClueYear);
    builder.update({ minClueYear, maxClueYear, gamePreviewCategoryNames: undefined });
    notifyIfChanged();
}

export function shuffleGamePreview() {
    socket.emit(HostSocket.GenerateGamePreview);
    builder.update({ gamePreviewCategoryNames: undefined });
    notifyIfChanged();
}
