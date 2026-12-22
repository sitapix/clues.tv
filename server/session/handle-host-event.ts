
import {
    clampVoiceSpeed, getPresetGameSettings, HostServerSocket, HostSocket, HostSocketCallback, isClueYearRangeValid, PauseReason, ServerSocket, ServerSocketMessage,
    SessionState, SocketID, TriviaGameSettings, TriviaGameSettingsPreset, VoiceType
} from "jparty-shared";
import { generate as generateRandomWord } from "random-words";
import { Socket } from "socket.io";

import { attemptFinishResponseWindow, startGame } from "./handle-player-event.js";
import {
    attemptAccelerateWindowOpen, createSession, deleteSession, emitClueYearRangeUpdate, emitGamePreviewUpdate, emitLeaderboardUpdate, emitServerError, emitStateUpdate, emitToHosts,
    emitTriviaRoundUpdate, getSession, joinSessionAsHost, runSafely, startClueSelectionNudge, updatePaused, updateVoiceDuration
} from "./session-utils.js";
import { generateTriviaGame } from "../api-requests/generate-trivia-game.js";
import { io } from "../controller.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatText } from "../misc/text-utils.js";

function handleConnect(socket: Socket, clientID: string) {
    if (!clientID || (typeof clientID !== "string")) {
        return;
    }

    // a host that asks for a session twice on the same socket (i.e. a buffered emit that lands right before a second request)
    // should get the session it already has. otherwise we'd strand its first session and generate a second trivia game for no reason
    const existingSessionName = (socket as any).sessionName;
    const existingSession = existingSessionName && getSession(existingSessionName);

    if (existingSession && (existingSession.creatorSocketID === socket.id)) {
        joinSessionAsHost(socket, existingSessionName);
        return;
    }

    let sessionName = "";

    do {
        sessionName = generateRandomWord({ minLength: 3, maxLength: 5 }) as string;
    } while (getSession(sessionName));

    createSession(sessionName, socket.id, clientID);
    joinSessionAsHost(socket, sessionName);

    generateGamePreview(socket, sessionName);
}

// pre-generate the entire trivia game while we're still in the lobby so the hosts can preview (and re-roll) the round 1 categories
async function generateGamePreview(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.Lobby)) {
        return;
    }

    session.gamePreviewToken++;
    const gamePreviewToken = session.gamePreviewToken;
    session.gamePreviewFailed = false;

    let triviaGame;

    try {
        triviaGame = await generateTriviaGame(TriviaGameSettings.clone(session.triviaGameSettings));
    }
    catch (e) {
        emitServerError(e, socket, sessionName, "Couldn't find enough clues for a game with those settings. Try a wider range of years");

        if (session.gamePreviewToken === gamePreviewToken) {
            session.gamePreviewFailed = true;
            emitGamePreviewUpdate(sessionName);
        }

        return;
    }

    if ((session.state !== SessionState.Lobby) || (session.gamePreviewToken !== gamePreviewToken)) {
        return;
    }

    session.triviaGame = triviaGame;
    emitGamePreviewUpdate(sessionName);
}

async function handleGenerateGamePreview(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.Lobby)) {
        return;
    }

    if (socket.id !== session.creatorSocketID) {
        return;
    }

    await generateGamePreview(socket, sessionName);
}

function handleUpdateGameSettingsPreset(socket: Socket, sessionName: string, gameSettingsPreset: TriviaGameSettingsPreset) {
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.Lobby)) {
        return;
    }

    if (socket.id !== session.creatorSocketID) {
        return;
    }

    if ((gameSettingsPreset !== TriviaGameSettingsPreset.Normal) && (gameSettingsPreset !== TriviaGameSettingsPreset.Party)) {
        return;
    }

    session.triviaGameSettingsPreset = gameSettingsPreset;

    session.setGameSettings(getPresetGameSettings(gameSettingsPreset));

    io.to(Object.keys(session.hosts)).except(socket.id).emit(HostServerSocket.UpdateGameSettingsPreset, gameSettingsPreset, true /* fromServer */);
    emitClueYearRangeUpdate(sessionName);

    // if we have a trivia game already it must have been made with the old preset. discard it and roll a fresh preview
    session.triviaGame = undefined;
    generateGamePreview(socket, sessionName);
}

function handleUpdateClueYearRange(socket: Socket, sessionName: string, minClueYear: number, maxClueYear: number) {
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.Lobby)) {
        return;
    }

    if (socket.id !== session.creatorSocketID) {
        return;
    }

    if (!isClueYearRangeValid(minClueYear, maxClueYear)) {
        return;
    }

    session.setClueYearRange(minClueYear, maxClueYear);

    emitClueYearRangeUpdate(sessionName);

    // the categories we already have were pulled from the old year range. discard them and roll a fresh preview
    session.triviaGame = undefined;
    generateGamePreview(socket, sessionName);
}

function handleUpdateVoiceType(socket: Socket, sessionName: string, voiceType: VoiceType) {
    let session = getSession(sessionName);
    if (!session || (socket.id !== session.creatorSocketID) || !Object.values(VoiceType).includes(voiceType)) {
        return;
    }

    debugLog(LogCategory.Voice, `updating session (${sessionName}) to use voice type: ${voiceType}`, LogVerbosity.Verbose);

    session.voiceType = voiceType;
    emitToHosts(sessionName, HostServerSocket.UpdateVoiceType, voiceType, !process.env.USE_OPENAI_TTS /* modernVoicesDisabled */);
}

function handleUpdateVoiceSpeed(socket: Socket, sessionName: string, voiceSpeed: number) {
    let session = getSession(sessionName);
    if (!session || (socket.id !== session.creatorSocketID)) {
        return;
    }

    voiceSpeed = clampVoiceSpeed(voiceSpeed);

    debugLog(LogCategory.Voice, `updating session (${sessionName}) to use voice speed: ${voiceSpeed}`, LogVerbosity.Verbose);

    session.voiceSpeed = voiceSpeed;
    emitToHosts(sessionName, HostServerSocket.UpdateVoiceSpeed, voiceSpeed);
}

function handleUpdateVoiceDuration(socket: Socket, sessionName: string, voiceLine: string, durationSec: number) {
    let session = getSession(sessionName);
    if (!session || socket.id !== session.creatorSocketID) {
        return;
    }

    debugLog(LogCategory.Voice, `got a new duration of ${durationSec} seconds for current voice line: "${session.currentVoiceLine}"`, LogVerbosity.VeryVerbose);

    updateVoiceDuration(sessionName, voiceLine, durationSec * 1000);
}

function handleAttemptSpectate(socket: Socket, sessionName: string, clientID: string) {
    if (!clientID || (typeof clientID !== "string")) {
        return;
    }

    sessionName = formatText(`${sessionName}`.toLowerCase());

    let session = getSession(sessionName);
    if (!session) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Couldn't find a game with the code "${sessionName.toUpperCase()}"`, true));
        return;
    }

    if (Object.keys(session.hosts).includes(socket.id)) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("You're already hosting that game", true));
        return;
    }

    // we're moving to a new session. make sure our current session knows we're leaving
    const previousSessionName = (socket as any).sessionName;
    if (previousSessionName && (previousSessionName !== sessionName)) {
        handleLeaveSession(socket, previousSessionName);
    }

    session.connectHost(socket.id, clientID);
    joinSessionAsHost(socket, sessionName);

    socket.emit(ServerSocket.Message, new ServerSocketMessage(`You're now watching "${sessionName.toUpperCase()}"`));
}

function handleLeaveSession(socket: Socket, sessionName: string, callback?: HostSocketCallback[HostSocket.LeaveSession]) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    debugLog(LogCategory.ClientConnection, `socket ID (${socket.id}) is leaving session: ${session.name}`, LogVerbosity.Verbose);

    session.disconnectHost(socket.id);

    if (socket.id === session.creatorSocketID) {
        deleteSession(sessionName);
        socket.broadcast.to(sessionName).emit(ServerSocket.CancelGame);
    }

    socket.leave(sessionName);
    (socket as any).sessionName = undefined;

    if (typeof callback === "function") {
        callback();
    }
}

async function handleGenerateCustomGame(socket: Socket, sessionName: string, gameSettings: TriviaGameSettings, callback: HostSocketCallback[HostSocket.GenerateCustomGame]) {
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.Lobby)) {
        return;
    }

    if (socket.id !== session.creatorSocketID) {
        return;
    }

    // gameSettings arrives as a plain object from a client we can't trust. rebuild it as a real
    // TriviaGameSettings and validate it server-side before generating anything with it
    let cleanGameSettings: TriviaGameSettings;

    try {
        cleanGameSettings = TriviaGameSettings.clone(gameSettings);

        if (cleanGameSettings.isInvalid()) {
            throw new Error("invalid custom game settings");
        }
    }
    catch (e) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("Those custom game settings are invalid", true));
        callback(false);
        return;
    }

    // throw out any preview that's still being generated, otherwise it would overwrite this custom game
    session.gamePreviewToken++;

    try {
        await session.generateTriviaGame(cleanGameSettings);
    }
    catch (e) {
        emitServerError(e, socket, sessionName, "Couldn't find enough clues for a game with those settings");
        callback(false);
        return;
    }

    if (session.state !== SessionState.Lobby) {
        callback(false);
        return;
    }

    session.triviaGameSettingsPreset = TriviaGameSettingsPreset.Custom;
    session.setGameSettings(cleanGameSettings);

    emitToHosts(sessionName, HostServerSocket.UpdateGameSettingsPreset, TriviaGameSettingsPreset.Custom);
    emitClueYearRangeUpdate(sessionName);
    socket.emit(ServerSocket.Message, new ServerSocketMessage("Custom settings were saved successfully"));
    callback(true);
}

function handlePlayAgain(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.GameOver) || (socket.id !== session.creatorSocketID)) {
        return;
    }

    session.resetGame();

    emitToHosts(sessionName, HostServerSocket.UpdateAppeal, undefined);

    // the "game over" announcement might still be up
    io.in(sessionName).emit(HostServerSocket.HideAnnouncement, true);
    io.in(sessionName).emit(ServerSocket.StopTimeout);

    emitStateUpdate(sessionName);
    emitTriviaRoundUpdate(sessionName);
    emitLeaderboardUpdate(socket);

    emitToHosts(sessionName, HostServerSocket.UpdateGameSettingsPreset, session.triviaGameSettingsPreset, true /* fromServer */);
    emitClueYearRangeUpdate(sessionName);

    generateGamePreview(socket, sessionName);
}

async function handleStartGame(socket: Socket, sessionName: string, callback: HostSocketCallback[HostSocket.StartGame]) {
    const canStartGame = getSession(sessionName)?.creatorSocketID === socket.id;
    const success = canStartGame && await startGame(socket, sessionName);

    if (typeof callback === "function") {
        callback(success);
    }
}

function handleUpdatePaused(socket: Socket, sessionName: string, isPaused: boolean) {
    let session = getSession(sessionName);
    if (!session || (socket.id !== session.creatorSocketID) || !session.isGameInProgress()) {
        return;
    }

    updatePaused(sessionName, PauseReason.Manual, !!isPaused);
}

function handleRemovePlayer(socket: Socket, sessionName: string, playerID: SocketID) {
    let session = getSession(sessionName);
    if (!session || (socket.id !== session.creatorSocketID) || !Object.hasOwn(session.players, playerID)) {
        return;
    }

    const wasClueSelector = session.clueSelectorID === playerID;
    session.removePlayer(playerID);

    const playerSocket = io.sockets.sockets.get(playerID);
    if (playerSocket) {
        playerSocket.emit(ServerSocket.RemovedFromGame);
        playerSocket.leave(sessionName);
        (playerSocket as any).sessionName = undefined;
    }

    if (wasClueSelector && (session.state === SessionState.PromptClueSelection)) {
        startClueSelectionNudge(sessionName);
    }

    // everyone else might have been waiting on this player
    attemptAccelerateWindowOpen(sessionName);
    emitStateUpdate(sessionName);
    attemptFinishResponseWindow(sessionName);
}

const handlers: Record<HostSocket, Function> = {
    [HostSocket.Connect]: handleConnect,
    [HostSocket.UpdateGameSettingsPreset]: handleUpdateGameSettingsPreset,
    [HostSocket.UpdateClueYearRange]: handleUpdateClueYearRange,
    [HostSocket.UpdateVoiceType]: handleUpdateVoiceType,
    [HostSocket.UpdateVoiceSpeed]: handleUpdateVoiceSpeed,
    [HostSocket.UpdateVoiceDuration]: handleUpdateVoiceDuration,
    [HostSocket.AttemptSpectate]: handleAttemptSpectate,
    [HostSocket.LeaveSession]: handleLeaveSession,
    [HostSocket.GenerateCustomGame]: handleGenerateCustomGame,
    [HostSocket.GenerateGamePreview]: handleGenerateGamePreview,
    [HostSocket.StartGame]: handleStartGame,
    [HostSocket.PlayAgain]: handlePlayAgain,
    [HostSocket.UpdatePaused]: handleUpdatePaused,
    [HostSocket.RemovePlayer]: handleRemovePlayer
}

export default function handleHostEvent(socket: Socket, event: HostSocket, ...args: any[]) {
    // these could occur before this host has joined a session
    // (their handlers won't take sessionName as their second param like all the other ones do)
    if ((event === HostSocket.Connect) || (event === HostSocket.AttemptSpectate)) {
        runSafely("", () => handlers[event](socket, ...args), socket);
        return;
    }

    const sessionName = (socket as any).sessionName;

    // players are connected to the same session, but that doesn't mean they get to control it
    if (!getSession(sessionName)?.hosts[socket.id]) {
        return;
    }

    runSafely(sessionName, () => handlers[event](socket, sessionName, ...args), socket);
}
