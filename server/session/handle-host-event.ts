
import {
    clampVoiceSpeed, HostServerSocket, HostSocket, HostSocketCallback, isClueYearRangeValid, PauseReason, ServerSocket, ServerSocketMessage,
    SessionState, SocketID, TriviaGameSettings, TriviaGameSettingsPreset, VoiceType
} from "jparty-shared";
import { generate as generateRandomWord } from "random-words";
import { Socket } from "socket.io";

import { SocketAudience } from "./audience.js";
import { emitLeaderboardUpdate, getSocketGame, joinAsHost, leaveRoom, runSafely } from "./client-connections.js";
import { GameFlow } from "./game-flow.js";
import { createSession, deleteSession, getGame } from "./sessions.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatText } from "../misc/text-utils.js";

function handleConnect(socket: Socket, clientID: string) {
    if (!clientID || (typeof clientID !== "string")) {
        return;
    }

    // a host that asks for a session twice on the same socket (i.e. a buffered emit that lands right before a second request)
    // should get the session it already has. otherwise we'd strand its first session and generate a second trivia game for no reason
    const existingGame = getSocketGame(socket);
    if (existingGame?.session.creatorSocketID === socket.id) {
        joinAsHost(socket, existingGame);
        return;
    }

    let sessionName = "";

    do {
        sessionName = generateRandomWord({ minLength: 3, maxLength: 5 }) as string;
    } while (getGame(sessionName));

    const game = createSession(sessionName, socket.id, clientID, new SocketAudience(socket.nsp, sessionName));

    joinAsHost(socket, game);
    return rollGame(socket, game);
}

function handleAttemptSpectate(socket: Socket, sessionName: string, clientID: string) {
    if (!clientID || (typeof clientID !== "string")) {
        return;
    }

    sessionName = formatText(`${sessionName}`.toLowerCase());

    const game = getGame(sessionName);
    if (!game) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Couldn't find a game with the code "${sessionName.toUpperCase()}"`, true));
        return;
    }

    if (game.session.hosts[socket.id]) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("You're already hosting that game", true));
        return;
    }

    // we're moving to a new session. make sure our current session knows we're leaving
    const previousGame = getSocketGame(socket);
    if (previousGame) {
        handleLeaveSession(socket, previousGame);
    }

    game.session.connectHost(socket.id, clientID);
    joinAsHost(socket, game);

    socket.emit(ServerSocket.Message, new ServerSocketMessage(`You're now watching "${sessionName.toUpperCase()}"`));
}

function handleLeaveSession(socket: Socket, game: GameFlow, callback?: HostSocketCallback[HostSocket.LeaveSession]) {
    const { session } = game;

    debugLog(LogCategory.ClientConnection, `socket ID (${socket.id}) is leaving session: ${session.name}`, LogVerbosity.Verbose);

    leaveRoom(socket, session.name);
    session.disconnectHost(socket.id);

    if (socket.id === session.creatorSocketID) {
        deleteSession(session.name);
        game.broadcast.toEveryone(ServerSocket.CancelGame);
    }

    if (typeof callback === "function") {
        callback();
    }
}

// ==================
// preparing the next game
// ==================

// roll an entire trivia game while we're still in the lobby, so the hosts can preview (and re-roll) the round 1 categories
async function rollGame(socket: Socket, game: GameFlow) {
    const { session, broadcast } = game;

    try {
        if (!await session.preparation.rollGame()) {
            return;
        }
    }
    catch (e) {
        game.handleError(e, socket.id, "Couldn't find enough clues for a game with those settings. Try a wider range of years");
    }

    if (session.state === SessionState.Lobby) {
        broadcast.gamePreview();
    }
}

// the settings can't change anymore once the game is starting. the host's screen already changed, so set it straight
function canChangeSettings(socket: Socket, game: GameFlow) {
    if (game.session.state !== SessionState.Lobby) {
        return false;
    }

    if (game.session.preparation.isLocked) {
        game.broadcast.gameSettingsTo(socket.id);
        return false;
    }

    return true;
}

function handleGenerateGamePreview(socket: Socket, game: GameFlow) {
    if (canChangeSettings(socket, game)) {
        return rollGame(socket, game);
    }
}

function handleUpdateGameSettingsPreset(socket: Socket, game: GameFlow, preset: TriviaGameSettingsPreset) {
    if ((preset !== TriviaGameSettingsPreset.Normal) && (preset !== TriviaGameSettingsPreset.Party)) {
        return;
    }

    if (!canChangeSettings(socket, game)) {
        return;
    }

    game.session.preparation.usePreset(preset);
    game.broadcast.gameSettings(socket.id);

    return rollGame(socket, game);
}

function handleUpdateClueYearRange(socket: Socket, game: GameFlow, minClueYear: number, maxClueYear: number) {
    if (!isClueYearRangeValid(minClueYear, maxClueYear) || !canChangeSettings(socket, game)) {
        return;
    }

    game.session.preparation.useClueYears(minClueYear, maxClueYear);
    game.broadcast.gameSettings(socket.id);

    return rollGame(socket, game);
}

async function handleGenerateCustomGame(socket: Socket, game: GameFlow, gameSettings: TriviaGameSettings, callback: HostSocketCallback[HostSocket.GenerateCustomGame]) {
    if (typeof callback !== "function") {
        callback = () => { };
    }

    if (!canChangeSettings(socket, game)) {
        callback(false);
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

    try {
        if (!await game.session.preparation.useCustomSettings(cleanGameSettings)) {
            callback(false);
            return;
        }
    }
    catch (e) {
        game.handleError(e, socket.id, "Couldn't find enough clues for a game with those settings");
        callback(false);
        return;
    }

    game.broadcast.gameSettings();
    game.broadcast.gamePreview();
    socket.emit(ServerSocket.Message, new ServerSocketMessage("Custom settings were saved successfully"));
    callback(true);
}

async function handleStartGame(socket: Socket, game: GameFlow, callback: HostSocketCallback[HostSocket.StartGame]) {
    const success = await game.start(socket.id);

    if (typeof callback === "function") {
        callback(success);
    }
}

function handlePlayAgain(socket: Socket, game: GameFlow) {
    if (game.session.state !== SessionState.GameOver) {
        return;
    }

    game.playAgain();

    return Promise.all([emitLeaderboardUpdate(socket), rollGame(socket, game)]);
}

function handleRemovePlayer(socket: Socket, game: GameFlow, playerID: SocketID) {
    if (!Object.hasOwn(game.session.players, playerID)) {
        return;
    }

    // they might not be here right now
    const playerSocket = socket.nsp.sockets.get(playerID);
    if (playerSocket) {
        playerSocket.emit(ServerSocket.RemovedFromGame);
        leaveRoom(playerSocket, game.session.name);
    }

    game.removePlayer(playerID);
}

// ==================
// the host's voice
// ==================
function handleUpdateVoiceType(_: Socket, { session, broadcast }: GameFlow, voiceType: VoiceType) {
    if (!Object.values(VoiceType).includes(voiceType)) {
        return;
    }

    debugLog(LogCategory.Voice, `updating session (${session.name}) to use voice type: ${voiceType}`, LogVerbosity.Verbose);

    session.voiceType = voiceType;
    broadcast.toHosts(HostServerSocket.UpdateVoiceType, voiceType, !process.env.USE_OPENAI_TTS /* modernVoicesDisabled */);
}

function handleUpdateVoiceSpeed(_: Socket, { session, broadcast }: GameFlow, voiceSpeed: number) {
    voiceSpeed = clampVoiceSpeed(voiceSpeed);

    debugLog(LogCategory.Voice, `updating session (${session.name}) to use voice speed: ${voiceSpeed}`, LogVerbosity.Verbose);

    session.voiceSpeed = voiceSpeed;
    broadcast.toHosts(HostServerSocket.UpdateVoiceSpeed, voiceSpeed);
}

type HostHandler = (socket: Socket, game: GameFlow, ...args: any[]) => unknown;

// anyone who's watching can do these
const spectatorHandlers: { [key in HostSocket]?: HostHandler } = {
    [HostSocket.LeaveSession]: handleLeaveSession
}

// these are only for whoever created the session
const creatorHandlers: { [key in HostSocket]?: HostHandler } = {
    [HostSocket.UpdateGameSettingsPreset]: handleUpdateGameSettingsPreset,
    [HostSocket.UpdateClueYearRange]: handleUpdateClueYearRange,
    [HostSocket.GenerateCustomGame]: handleGenerateCustomGame,
    [HostSocket.GenerateGamePreview]: handleGenerateGamePreview,
    [HostSocket.StartGame]: handleStartGame,
    [HostSocket.PlayAgain]: handlePlayAgain,
    [HostSocket.UpdatePaused]: (_, game, isPaused: unknown) => game.setPaused(PauseReason.Manual, !!isPaused),
    [HostSocket.RemovePlayer]: handleRemovePlayer,
    [HostSocket.UpdateVoiceType]: handleUpdateVoiceType,
    [HostSocket.UpdateVoiceSpeed]: handleUpdateVoiceSpeed,
    [HostSocket.UpdateVoiceDuration]: (_, game, voiceLine: string, durationSec: number) => game.updateVoiceDuration(voiceLine, durationSec * 1000)
}

export default function handleHostEvent(socket: Socket, event: HostSocket, ...args: any[]) {
    runSafely(socket, () => {
        // these could occur before this host has joined a session
        if (event === HostSocket.Connect) {
            return handleConnect(socket, args[0]);
        }

        if (event === HostSocket.AttemptSpectate) {
            return handleAttemptSpectate(socket, args[0], args[1]);
        }

        // players are connected to the same session, but that doesn't mean they get to control it
        const game = getSocketGame(socket);
        if (!game?.session.hosts[socket.id]) {
            return;
        }

        const isCreator = game.session.creatorSocketID === socket.id;
        const handler = spectatorHandlers[event] || (isCreator ? creatorHandlers[event] : undefined);

        return handler?.(socket, game, ...args);
    });
}
