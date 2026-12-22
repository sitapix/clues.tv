
import {
    AttemptReconnectResult, ClientSocket, ClientSocketCallback, getEnumSize, getSortedSessionPlayerIDs, HostServerSocket, LeaderboardType,
    PauseReason, PlayerSignatures, ServerSocket, ServerSocketMessage, SessionAnnouncement, SessionState, SessionTimeoutType, SocketID,
    TriviaClueBonus, TriviaGameSettingsPreset, VoiceLineType, VoiceType
} from "jparty-shared";

import { Socket } from "socket.io";

import { emitCurrentVoiceLine, playVoiceLine } from "./audio.js";
import { attemptFinishResponseWindow, finishRound } from "./handle-player-event.js";
import { getPublicPlayers, getPublicRound, shouldHideResponses } from "./public-state.js";
import { Session } from "./session.js";
import { addNewLeaderboardPlayer, getLeaderboardPlayers, getLeaderboardStats, recordLeaderboardGameStats } from "../api-requests/leaderboard-db.js";
import { io } from "../controller.js";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log.js";

// don't let "the man" convince you that 1000 and 60 are magic numbers
const SESSION_EXPIRATION_PERIOD_MS = 10 * 60 * 1000;
const SESSION_EXPIRATION_CHECK_INTERVAL_MS = 1 * 60 * 1000;

const MAX_VOICE_DURATION_MS = 60 * 1000;

// if the host was only gone for a moment, they've already heard most of the current voice line. otherwise it's worth repeating
const MIN_PAUSE_DURATION_TO_REPEAT_VOICE_MS = 3000;

const MAX_CLUE_SELECTION_NUDGES = 2;

type Sessions = Record<string, Session>;

// the sessions object stores every active session on this server
// (it has no prototype because session names come from user input, and nobody should be able to join a session named "constructor")
export const sessions: Sessions = Object.create(null);

// every once in a while, check our sessions and delete any stale ones
setInterval(() => {
    for (const sessionName in sessions) {
        const session = sessions[sessionName];

        if ((Date.now() - session.lastUpdatedTimeMs) <= SESSION_EXPIRATION_PERIOD_MS) {
            continue;
        }

        const hasConnectedHost = Object.values(session.hosts).some(host => host.connected);
        if (hasConnectedHost || session.getConnectedPlayerIDs().length) {
            session.lastUpdatedTimeMs = Date.now();
            continue;
        }

        io.in(sessionName).emit(ServerSocket.CancelGame);
        deleteSession(sessionName);
    }
}, SESSION_EXPIRATION_CHECK_INTERVAL_MS).unref();

export function createSession(sessionName: string, hostID: string, clientID: string) {
    sessions[sessionName] = new Session(sessionName, hostID, clientID);

    // modern masculine is normally the default, but we can't use it if open AI TTS is disabled. the local voice is the next best thing
    if (!process.env.USE_OPENAI_TTS) {
        sessions[sessionName].voiceType = VoiceType.LocalFeminine;
    }

    return sessions[sessionName];
}

export function getSession(sessionName: string) {
    if (sessionName in sessions) {
        let session = sessions[sessionName];
        session.lastUpdatedTimeMs = Date.now();

        return session;
    }
}

export function deleteSession(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.endGame();
    delete sessions[sessionName];
}

// whether connecting for the first time or re-connecting, update this client with all the game state it needs
// if this is a re-connect, the goal is to put the client directly back into the flow of the game, as if they never left
// this function is shared by both host and players. we also have seperate join handlers for host and player to do updates specifically for one or the other
export function joinSession(socket: Socket, sessionName: string, isHost: boolean) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    // hacky way to assign custom properties to a typed object in typescript...
    (socket as any).sessionName = session.name;
    socket.join(session.name);

    socket.emit(ServerSocket.UpdateSessionName, session.name);
    socket.emit(ServerSocket.UpdatePaused, session.getPauseReason());

    if (session.getCurrentRound() && (session.state !== SessionState.Lobby)) {
        socket.emit(ServerSocket.UpdateTriviaRound, getPublicRound(session, isHost));
        socket.emit(ServerSocket.SelectClue, session.categoryIndex, session.clueIndex);
    }

    for (let timeoutType = 0; timeoutType < getEnumSize(SessionTimeoutType); timeoutType++) {
        emitTimeoutUpdate(sessionName, timeoutType, socket);
    }

    if (session.currentAnnouncement !== undefined) {
        socket.emit(HostServerSocket.ShowAnnouncement, session.currentAnnouncement, session.currentVoiceLine);
    }
    else {
        socket.emit(HostServerSocket.HideAnnouncement, true);
    }

    emitPlayerSignatures(sessionName, Object.keys(session.players), socket);

    // include this player's own response, so they can pick up where they left off
    socket.emit(ServerSocket.UpdateSpotlightResponderID, session.spotlightResponderID);
    socket.emit(ServerSocket.UpdateSessionState, session.state);
    socket.emit(ServerSocket.UpdateSessionPlayers, getPublicPlayers(session, socket.id));
}

export function joinSessionAsHost(socket: Socket, sessionName: string, isResync: boolean = false) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    joinSession(socket, sessionName, true);

    socket.emit(HostServerSocket.UpdateVoiceType, session.voiceType, !process.env.USE_OPENAI_TTS /* modernVoicesDisabled */);
    socket.emit(HostServerSocket.UpdateVoiceSpeed, session.voiceSpeed);

    socket.emit(ServerSocket.UpdateSpectatorStatus, socket.id !== session.creatorSocketID);

    if (!isResync) {
        emitLeaderboardUpdate(socket);
    }

    socket.emit(HostServerSocket.UpdateGameSettingsPreset, session.triviaGameSettingsPreset, true /* fromServer */);
    emitClueYearRangeUpdate(sessionName, socket);
    socket.emit(HostServerSocket.UpdateReadingCategoryIndex, session.readingCategoryIndex);

    if (session.state === SessionState.Lobby) {
        emitGamePreviewUpdate(sessionName, socket);
    }

    // the correct answer to an all play clue goes up before the decisions do
    const isWaitingForAllPlayDecisions = (session.state === SessionState.WaitingForClueDecision) && (session.getCurrentClue()?.bonus === TriviaClueBonus.AllPlay);
    socket.emit(HostServerSocket.RevealClueDecision, session.displayingCorrectAnswer || isWaitingForAllPlayDecisions);
    socket.emit(HostServerSocket.UpdateNumSubmittedResponders, session.getNumSubmittedResponders(), session.getNumActiveResponders());
    socket.emit(HostServerSocket.UpdateAppeal, session.getAppeal());

    debugLog(LogCategory.ClientConnection, `host socket ID (${socket.id}) joined session: ${session.name}`, LogVerbosity.VeryVerbose);
}

export function joinSessionAsPlayer(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    // check if this player needs to become the game starter
    session.promptGameStarter();

    joinSession(socket, session.name, false);

    // everyone else needs to hear about this player, whether they're new or they reconnected with a different socket ID
    emitPlayerSignatures(session.name, [socket.id]);
    emitStateUpdate(session.name);

    // if the session is waiting for a clue selection, and this newly joined player is the only one here... they need to select a clue
    if ((session.currentAnnouncement === undefined) && (session.state === SessionState.PromptClueSelection) && (session.getConnectedPlayerIDs().length === 1)) {
        session.resetClueSelection();
        session.promptClueSelection();
        startClueSelectionNudge(session.name);
        emitStateUpdate(session.name);
    }

    debugLog(LogCategory.ClientConnection, `player socket ID (${socket.id}) joined session: ${session.name}`, LogVerbosity.VeryVerbose);
}

export function handleDisconnect(socket: Socket) {
    const sessionName = (socket as any).sessionName;

    try {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        const isPlayer = !!(session.players[socket.id]);

        if (isPlayer) {
            const wasClueSelector = session.clueSelectorID === socket.id;
            session.disconnectPlayer(socket.id);

            // someone else is picking now, so give them just as much time
            if (wasClueSelector && (session.state === SessionState.PromptClueSelection)) {
                startClueSelectionNudge(session.name);
            }

            // if this player was the last one holding a pending action window closed, it can open for everyone else now
            attemptAccelerateWindowOpen(session.name);

            emitStateUpdate(session.name);

            // similarly, everyone else shouldn't have to wait on a response that isn't coming
            attemptFinishResponseWindow(session.name);
        }
        else {
            session.disconnectHost(socket.id);
            updateHostDisconnectedPause(session.name);
        }

        debugLog(LogCategory.ClientConnection, `socket ID (${socket.id}) disconnected from session: ${session.name}`, LogVerbosity.VeryVerbose);
    }
    catch (e) {
        emitServerError(e, socket, sessionName);
    }
}

export function handleAttemptReconnect(socket: Socket, sessionName: string, clientID: string, callback: ClientSocketCallback[ClientSocket.AttemptReconnect]) {
    debugLog(LogCategory.ClientConnection, `socket ID (${socket.id}), client ID (${clientID}), attempting to reconnect to session: ${sessionName}`, LogVerbosity.VeryVerbose);

    try {
        const result = attemptReconnectInternal(socket, sessionName, clientID);
        debugLog(LogCategory.ClientConnection, `finished reconnection attempt with result: ${AttemptReconnectResult[result]}`, LogVerbosity.VeryVerbose);

        if (typeof callback === "function") {
            callback(result);
        }
    }
    catch (e) {
        emitServerError(e, socket, sessionName);
    }
}

function attemptReconnectInternal(socket: Socket, sessionName: string, clientID: string) {
    let session = getSession(sessionName);
    if (!session) {
        return AttemptReconnectResult.StaleSession;
    }

    if ((typeof clientID !== "string") || !clientID) {
        return AttemptReconnectResult.InvalidClientID;
    }

    if (session.removedClientIDs.has(clientID)) {
        return AttemptReconnectResult.InvalidClientID;
    }

    // clients ask for a refresh anytime they suspect they might have missed something. if they're still connected: only they need to hear about it
    if (session.hosts[socket.id]?.connected && ((socket as any).sessionName === sessionName)) {
        joinSessionAsHost(socket, sessionName, true);
        return AttemptReconnectResult.AlreadyConnected;
    }

    if (session.players[socket.id]?.connected && ((socket as any).sessionName === sessionName)) {
        joinSession(socket, sessionName, false);
        return AttemptReconnectResult.AlreadyConnected;
    }

    // we don't know whether this client was a host or player, so try both starting with host
    const hostResult = session.attemptReconnectHost(socket.id, clientID);

    if ((hostResult === AttemptReconnectResult.HostSuccess) || (hostResult === AttemptReconnectResult.AlreadyConnected)) {
        joinSessionAsHost(socket, sessionName);
        updateHostDisconnectedPause(sessionName);
        return hostResult;
    }

    // this client wasn't a host... maybe they're a player
    const playerResult = session.attemptReconnectPlayer(socket.id, clientID);

    if ((playerResult === AttemptReconnectResult.PlayerSuccess) || (playerResult === AttemptReconnectResult.AlreadyConnected)) {
        joinSessionAsPlayer(socket, sessionName);
        return playerResult;
    }

    // turns out they were neither!
    return AttemptReconnectResult.InvalidClientID;
}

// nobody can play without the big screen, so everything waits until it's back
export function updateHostDisconnectedPause(sessionName: string) {
    let session = getSession(sessionName);
    if (session) {
        updatePaused(sessionName, PauseReason.HostDisconnected, session.isGameInProgress() && !session.isCreatorConnected());
    }
}

export function updatePaused(sessionName: string, reason: PauseReason, shouldPause: boolean) {
    let session = getSession(sessionName);
    if (!session || (shouldPause === session.pauseReasons.has(reason))) {
        return;
    }

    if (shouldPause) {
        session.addPauseReason(reason);

        // the clock isn't running anymore. clients need to know why before it stops, otherwise they'd think that time ran out
        io.in(sessionName).emit(ServerSocket.UpdatePaused, session.getPauseReason());
        io.in(sessionName).emit(ServerSocket.StopTimeout);
        return;
    }

    const pauseDurationMs = session.removePauseReason(reason);
    io.in(sessionName).emit(ServerSocket.UpdatePaused, session.getPauseReason());

    // we're still paused for some other reason
    if (pauseDurationMs === undefined) {
        return;
    }

    // everyone may have confirmed the current window while we were paused
    attemptAccelerateWindowOpen(sessionName);

    for (const timeoutType in session.timeoutInfo) {
        emitTimeoutUpdate(sessionName, parseInt(timeoutType));
    }

    const didHostMissVoiceLine = session.currentVoiceLineHeld || (reason === PauseReason.Manual) || (pauseDurationMs >= MIN_PAUSE_DURATION_TO_REPEAT_VOICE_MS);
    if (!session.currentVoiceLineFinished && didHostMissVoiceLine) {
        repeatCurrentVoiceLine(sessionName);
    }
}

// start the current voice line over, along with whatever was waiting for it to finish
function repeatCurrentVoiceLine(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const voiceTimeoutTypes = [SessionTimeoutType.Announcement, SessionTimeoutType.ReadingCategoryName, SessionTimeoutType.ReadingClueSelection,
        SessionTimeoutType.ReadingClue, SessionTimeoutType.ReadingClueDecision];

    const activeTimeoutTypes = voiceTimeoutTypes.filter(timeoutType => session.timeoutInfo[timeoutType]);
    if (!activeTimeoutTypes.length) {
        return;
    }

    for (const timeoutType of activeTimeoutTypes) {
        restartTimeout(sessionName, timeoutType, session.getTimeoutDurationMs(timeoutType));
    }

    emitCurrentVoiceLine(sessionName);
}

// call on whoever is supposed to be picking a clue if they're taking a while
export function startClueSelectionNudge(sessionName: string, nudgeCount: number = 0) {
    if (nudgeCount >= MAX_CLUE_SELECTION_NUDGES) {
        return;
    }

    startTimeout(sessionName, SessionTimeoutType.ClueSelectionNudge, () => {
        let session = getSession(sessionName);
        if (!session || (session.state !== SessionState.PromptClueSelection) || (session.currentAnnouncement !== undefined)) {
            return;
        }

        if (session.players[session.clueSelectorID]?.connected) {
            playVoiceLine(sessionName, VoiceLineType.ClueSelectionNudge);
        }

        startClueSelectionNudge(sessionName, nudgeCount + 1);
    });
}

export function startPositionChangeAnimation(sessionName: string) {
    // for each player, a CSS variable based on that player's positionChange property is set to define their animation distance
    // after the animation is complete, we need to reset that positionChange property so the animation doesn't kick off everytime the scoreboard renders

    emitStateUpdate(sessionName);

    // in CSS this animation takes 1 second. we give it a generous amount of padding to account for network latency/rendering time/etc.
    const POSITION_CHANGE_ANIMATION_DURATION_MS = 2000;
    setTimeout(() => {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        session.updatePlayerPositionChanges([]);
        emitStateUpdate(sessionName);
    }, POSITION_CHANGE_ANIMATION_DURATION_MS);
}

export async function updateLeaderboard(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    if (!process.env.DEBUG_MODE && (session.triviaGameSettingsPreset !== TriviaGameSettingsPreset.Normal)) {
        return;
    }

    session.clearPlayerClueDecisions();
    emitStateUpdate(sessionName);

    const moneyEarned = Object.values(session.players).reduce((total, player) => total + Math.max(player.score, 0), 0);
    await recordLeaderboardGameStats(moneyEarned);

    for (const playerID of getSortedSessionPlayerIDs(session.players)) {
        const player = session.players[playerID];
        if (!player || !player.qualifiesForLeaderboard()) {
            continue;
        }

        await addNewLeaderboardPlayer(player, sessionName);
    }

    emitStateUpdate(sessionName);
}

export function updateVoiceDuration(sessionName: string, voiceLine: string, durationMs: number) {
    let session = getSession(sessionName);
    if (!session || (voiceLine !== session.currentVoiceLine) || !Number.isFinite(durationMs)) {
        return;
    }

    // a voice line that gets cut off by a pause isn't really finished
    if (session.isPaused()) {
        return;
    }

    durationMs = Math.min(Math.max(durationMs, 0), MAX_VOICE_DURATION_MS);

    if (!durationMs) {
        session.currentVoiceLineFinished = true;
    }

    if (session.currentAnnouncement !== undefined) {
        const minRemainingMs = session.getMinAnnouncementDurationMs() - session.getTimeoutElapsedMs(SessionTimeoutType.Announcement);
        restartTimeout(sessionName, SessionTimeoutType.Announcement, Math.max(durationMs, minRemainingMs, 0));
    }

    if (session.timeoutInfo[SessionTimeoutType.ReadingClueDecision]) {
        const revealedAllPlayDecisions = session.getCurrentClue()?.isAllPlayClue() && session.displayingCorrectAnswer && !session.spotlightResponderID;
        const readingPadMs = revealedAllPlayDecisions ? Session.ALL_PLAY_DECISION_READING_PAD_MS : 0;
        const minRemainingMs = session.getRevealClueDecisionDurationMs() - session.getTimeoutElapsedMs(SessionTimeoutType.ReadingClueDecision);

        restartTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, Math.max(durationMs + readingPadMs, minRemainingMs, 0));
    }

    switch (session.state) {
        case SessionState.ReadingCategoryNames:
            restartTimeout(sessionName, SessionTimeoutType.ReadingCategoryName, durationMs);
            break;
        case SessionState.ReadingClueSelection:
            restartTimeout(sessionName, SessionTimeoutType.ReadingClueSelection, durationMs);
            break;
        case SessionState.ReadingClue:
            restartTimeout(sessionName, SessionTimeoutType.ReadingClue, durationMs);
            break;
    }
}

// anything that runs outside of a socket event handler (or outlives one) needs to go through here. an error that nobody catches
// takes down the whole server, along with every other game that's being played on it
export function runSafely(sessionName: string, callback: Function, socket?: Socket) {
    const handleError = (e: unknown) => emitServerError(e, socket, sessionName);

    try {
        const result = callback();

        if (result instanceof Promise) {
            result.catch(handleError);
        }
    }
    catch (e) {
        handleError(e);
    }
}

export function startTimeout(sessionName: string, timeoutType: SessionTimeoutType, callback: Function) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.startTimeout(timeoutType, () => runSafely(sessionName, callback));

    emitTimeoutUpdate(sessionName, timeoutType);
}

export function stopTimeout(sessionName: string, timeoutType: SessionTimeoutType) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.stopTimeout(timeoutType);
}

export function restartTimeout(sessionName: string, timeoutType: SessionTimeoutType, newDurationMs: number) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.restartTimeout(timeoutType, newDurationMs);

    emitTimeoutUpdate(sessionName, timeoutType);
}

function emitTimeoutUpdate(sessionName: string, timeoutType: SessionTimeoutType, socket?: Socket) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    // everyone gets an update once the clock is running again
    const timeoutInfo = session.timeoutInfo[timeoutType];
    if (!timeoutInfo || session.isPaused()) {
        return;
    }

    const displayTimeout = (timeoutType === SessionTimeoutType.BuzzWindow) || (timeoutType === SessionTimeoutType.ResponseWindow);

    if (displayTimeout) {
        const displayWindow = session.getTimeoutDisplayWindowMs(timeoutType);
        if (displayWindow) {
            (socket || io.in(session.name)).emit(ServerSocket.StartTimeout, timeoutType, displayWindow.openTimeMs, displayWindow.closeTimeMs, session.windowID);
        }
    }
}

export function attemptAccelerateWindowOpen(sessionName: string) {
    let session = getSession(sessionName);
    if (!session || session.isPaused() || !session.isWindowAckWaitFinished()) {
        return;
    }

    const timeoutType = session.finishWindowAckWait();
    if ((timeoutType === undefined) || !session.timeoutInfo[timeoutType]) {
        return;
    }

    const newOpenTimeMs = Date.now() + session.getWindowOpenPadMs();

    if (timeoutType === SessionTimeoutType.BuzzWindow) {
        if (newOpenTimeMs >= session.buzzWindowOpenTimeMs) {
            return;
        }

        session.buzzWindowOpenTimeMs = newOpenTimeMs;
    }
    else if (timeoutType === SessionTimeoutType.ResponseWindow) {
        if (newOpenTimeMs >= session.responseWindowOpenTimeMs) {
            return;
        }

        session.responseWindowOpenTimeMs = newOpenTimeMs;
    }
    else {
        return;
    }

    debugLog(LogCategory.Timeout, `every potential responder confirmed ${SessionTimeoutType[timeoutType]}. accelerating its open time`, LogVerbosity.VeryVerbose);

    // restarting the timeout re-emits the updated window schedule to every client
    const displayWindow = session.getTimeoutDisplayWindowMs(timeoutType);
    if (displayWindow) {
        restartTimeout(sessionName, timeoutType, (displayWindow.closeTimeMs - Date.now()) + Session.RESPONSE_WINDOW_CLOSE_SLACK_MS);
    }
}

export function showAnnouncement(sessionName: string, announcement: SessionAnnouncement, callback: Function, voiceDelayMs: number = 0) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.setCurrentAnnouncement(announcement);
    playVoiceLine(sessionName, VoiceLineType.Announcement, voiceDelayMs);

    io.in(sessionName).emit(HostServerSocket.ShowAnnouncement, announcement, session.currentVoiceLine);

    startTimeout(sessionName, SessionTimeoutType.Announcement, () => {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        stopTimeout(sessionName, SessionTimeoutType.Announcement);

        const forceHideAnnouncement = announcement === SessionAnnouncement.GameOver;
        io.in(sessionName).emit(HostServerSocket.HideAnnouncement, forceHideAnnouncement);

        session.setCurrentAnnouncement(undefined);

        callback();
    });
}

export function emitStateUpdate(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.phaseTimer.update(sessionName, (session.currentAnnouncement !== undefined) ? "Announcement" : SessionState[session.state]);

    if (session.appealResponderID) {
        emitAppealUpdate(sessionName);
    }

    io.in(sessionName).emit(ServerSocket.UpdateSpotlightResponderID, session.spotlightResponderID);
    io.in(sessionName).emit(ServerSocket.UpdateSessionState, session.state);

    if (!shouldHideResponses(session)) {
        io.in(sessionName).emit(ServerSocket.UpdateSessionPlayers, getPublicPlayers(session));
        return;
    }

    // responses are a secret right now, but each player still needs to see their own
    emitToHosts(sessionName, ServerSocket.UpdateSessionPlayers, getPublicPlayers(session));

    for (const playerID of session.getConnectedPlayerIDs()) {
        io.to(playerID).emit(ServerSocket.UpdateSessionPlayers, getPublicPlayers(session, playerID));
    }
}

export function emitAppealUpdate(sessionName: string) {
    let session = getSession(sessionName);
    if (session) {
        emitToHosts(sessionName, HostServerSocket.UpdateAppeal, session.getAppeal());
    }
}

// send these players' signatures to one client, or to the entire session if a client isn't specified
export function emitPlayerSignatures(sessionName: string, playerIDs: SocketID[], socket?: Socket) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    let signatures: PlayerSignatures = {};

    for (const playerID of playerIDs) {
        const player = session.players[playerID];
        if (!player) {
            continue;
        }

        signatures[playerID] = { imageBase64: player.signatureImageBase64 };

        if (playerID === socket?.id) {
            signatures[playerID].canvasPath = player.signatureCanvasPath;
        }
    }

    (socket || io.in(sessionName)).emit(ServerSocket.UpdatePlayerSignatures, signatures);
}

// careful: socket.io treats an empty list of recipients as "everyone on the entire server"
export function emitToHosts(sessionName: string, event: HostServerSocket | ServerSocket, ...args: any[]) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const hostIDs = Object.keys(session.hosts);
    if (hostIDs.length) {
        io.to(hostIDs).emit(event, ...args);
    }
}

export function emitTriviaRoundUpdate(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    emitToHosts(sessionName, ServerSocket.UpdateTriviaRound, getPublicRound(session, true));
    io.in(sessionName).except(Object.keys(session.hosts)).emit(ServerSocket.UpdateTriviaRound, getPublicRound(session, false));
}

export function emitClueYearRangeUpdate(sessionName: string, socket?: Socket) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const { minClueYear, maxClueYear } = session.triviaGameSettings;

    if (socket) {
        socket.emit(HostServerSocket.UpdateClueYearRange, minClueYear, maxClueYear);
    }
    else {
        emitToHosts(sessionName, HostServerSocket.UpdateClueYearRange, minClueYear, maxClueYear);
    }
}

export function emitGamePreviewUpdate(sessionName: string, socket?: Socket) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    let categoryNames = undefined;

    if (session.triviaGame) {
        categoryNames = session.triviaGame.rounds[0].categories.map(category => category.name);
    }
    else if (session.gamePreviewFailed) {
        categoryNames = [];
    }

    if (socket) {
        socket.emit(HostServerSocket.UpdateGamePreview, categoryNames);
    }
    else {
        emitToHosts(sessionName, HostServerSocket.UpdateGamePreview, categoryNames);
    }
}

export async function emitLeaderboardUpdate(socket: Socket) {
    await Promise.all(Object.values(LeaderboardType).map(async (type) => {
        const [players, stats] = await Promise.all([getLeaderboardPlayers(type), getLeaderboardStats(type)]);

        socket.emit(HostServerSocket.UpdateLeaderboardPlayers, type, players);
        socket.emit(HostServerSocket.UpdateLeaderboardStats, type, stats);
    }));
}

const DEFAULT_ERROR_MESSAGE = "Something went wrong. Please try again";
const GAME_IN_PROGRESS_ERROR_MESSAGE = "Something went wrong with that clue. Let's move on";

export function emitServerError(error: unknown, socket?: Socket, sessionName?: string, userMessage?: string) {
    console.error(error);

    sessionName = sessionName || (socket as any)?.sessionName as string;
    let session = getSession(sessionName);

    const isGameInProgress = !!session && (session.state !== SessionState.Lobby) && (session.state !== SessionState.GameOver);

    // internal errors don't mean anything to players, so only show them while debugging
    let message = userMessage || (isGameInProgress ? GAME_IN_PROGRESS_ERROR_MESSAGE : DEFAULT_ERROR_MESSAGE);
    if (process.env.DEBUG_MODE && (error instanceof Error)) {
        message = error.message;
    }

    if (socket && !session?.hosts[socket.id]) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(message, true));
    }

    if (!session) {
        return;
    }

    if (process.env.NODE_ENV === "production") {
        console.log(formatDebugLog(`error was caught in session: ${sessionName} (state: ${SessionState[session.state]})`));
    }

    emitToHosts(sessionName, ServerSocket.Message, new ServerSocketMessage(message, true));

    if (isGameInProgress) {
        recoverSession(sessionName);
    }
}

// an unexpected error occured during a game in progress. put this session back into a stable state and hope for the best
function recoverSession(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.stopAllTimeouts();
    session.setCurrentAnnouncement(undefined);

    io.in(sessionName).emit(ServerSocket.StopTimeout);
    io.in(sessionName).emit(HostServerSocket.HideAnnouncement, true);

    // prompting a clue selection on an empty board would leave the game stuck forever
    if (session.getCurrentRound()?.completed) {
        session.resetClueSelection();
        finishRound(sessionName).catch(e => console.error(e));
        return;
    }

    session.forcePromptClueSelection();
    startClueSelectionNudge(sessionName);
    emitStateUpdate(sessionName);
}
