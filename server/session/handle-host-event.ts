import { randomInt } from "node:crypto";
import {
    BotLevel,
    clampVoiceSpeed,
    HostServerSocket,
    HostSocket,
    isClueYearRangeValid,
    isEnumValue,
    isSessionNameAllowed,
    MAX_BOTS,
    MAX_SCORE_ADJUSTMENT,
    PauseReason,
    ServerSocket,
    ServerSocketMessage,
    SESSION_NAME_LENGTH,
    SESSION_NAME_LETTERS,
    type Serialized,
    SessionState,
    type SocketID,
    TriviaGameSettings,
    TriviaGameSettingsPreset,
    type UntrustedEventArgs,
    VoiceType
} from "clues-shared";

import { SocketAudience } from "./audience.js";
import { getSocketGame, joinAsHost, leaveAsPlayer, leaveRoom, runSafely } from "./client-connections.js";
import type { GameFlow } from "./game-flow.js";
import { createSession, deleteSession, getGame } from "./sessions.js";
import type { GameSocket } from "./sockets.js";
import { getGameGenerationErrorMessage } from "#trivia-db";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatNameText, formatText, validatePlayerName } from "../misc/text-utils.js";

function handleConnect(socket: GameSocket, clientID: unknown) {
    if (!clientID || typeof clientID !== "string") {
        return undefined;
    }

    // a host that asks for a session twice on the same socket (i.e. a buffered emit that lands right before a second request)
    // should get the session it already has. otherwise we'd strand its first session and generate a second trivia game for no reason
    const existingGame = getSocketGame(socket);
    if (existingGame?.session.creatorSocketID === socket.id) {
        joinAsHost(socket, existingGame);
        return undefined;
    }

    const game = createGame(socket, clientID);

    joinAsHost(socket, game);
    return rollGame(socket, game);
}

export function generateSessionName() {
    return Array.from({ length: SESSION_NAME_LENGTH }, () => SESSION_NAME_LETTERS[randomInt(SESSION_NAME_LETTERS.length)]).join("");
}

function createGame(socket: GameSocket, clientID: string) {
    let sessionName = socket.data.newSessionName;

    while (!sessionName || !isSessionNameAllowed(sessionName) || getGame(sessionName)) {
        sessionName = generateSessionName();
    }

    return createSession(sessionName, socket.id, clientID, new SocketAudience(socket.nsp, sessionName));
}

async function handleStartSolo(
    socket: GameSocket,
    ...[clientID, untrustedPlayerName, untrustedSetup, untrustedCallback]: UntrustedEventArgs<typeof HostSocket.StartSolo>
) {
    const callback = typeof untrustedCallback === "function" ? untrustedCallback : () => {};
    const { numBots, botLevel, preset, minClueYear, maxClueYear, voiceSpeed } = (untrustedSetup ?? {}) as Record<string, unknown>;
    const hasClueYears = minClueYear !== undefined || maxClueYear !== undefined;

    if (
        !clientID ||
        typeof clientID !== "string" ||
        typeof numBots !== "number" ||
        !Number.isInteger(numBots) ||
        numBots < 0 ||
        numBots > MAX_BOTS ||
        !isEnumValue(BotLevel, botLevel) ||
        (preset !== TriviaGameSettingsPreset.Normal && preset !== TriviaGameSettingsPreset.Party) ||
        (hasClueYears && (typeof minClueYear !== "number" || typeof maxClueYear !== "number" || !isClueYearRangeValid(minClueYear, maxClueYear)))
    ) {
        callback(false);
        return;
    }

    const playerName = formatNameText(`${untrustedPlayerName}`);
    const nameValidationResults = validatePlayerName(playerName);

    if (!nameValidationResults.isValid) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`That name can't be used: ${nameValidationResults.invalidReason}`, true));
        callback(false);
        return;
    }

    const game = createGame(socket, clientID);
    const { session } = game;
    session.isSolo = true;
    session.voiceSpeed = clampVoiceSpeed(voiceSpeed);
    session.preparation.usePreset(preset);

    if (typeof minClueYear === "number" && typeof maxClueYear === "number") {
        session.preparation.useClueYears(minClueYear, maxClueYear);
    }

    // this is the only part that could go wrong, so nobody goes anywhere until it's done
    try {
        await session.preparation.rollGame();
    } catch (e) {
        game.handleError(e, socket.id, getGameGenerationErrorMessage(e));
        deleteSession(session.name);
        callback(false);
        return;
    }

    if (!socket.connected) {
        deleteSession(session.name);
        return;
    }

    // a computer that's already hosting a game (or a solo game that just ended) needs to let go of it first
    const previousGame = getSocketGame(socket);
    if (previousGame) {
        handleLeaveSession(socket, previousGame);
    }

    joinAsHost(socket, game);
    game.joinAsPlayer(socket.id, clientID, playerName);

    for (let i = 0; i < numBots; i++) {
        game.bots.add(botLevel);
    }

    callback(await game.start(socket.id));
}

function handleCreatePhoneGame(
    socket: GameSocket,
    ...[clientID, untrustedPlayerName, voiceSpeed, untrustedCallback]: UntrustedEventArgs<typeof HostSocket.CreatePhoneGame>
) {
    const callback = typeof untrustedCallback === "function" ? untrustedCallback : () => {};

    if (!clientID || typeof clientID !== "string") {
        callback(false);
        return undefined;
    }

    const playerName = formatNameText(`${untrustedPlayerName}`);
    const nameValidationResults = validatePlayerName(playerName);

    if (!nameValidationResults.isValid) {
        callback(false, `That name can't be used: ${nameValidationResults.invalidReason}`);
        return undefined;
    }

    const previousGame = getSocketGame(socket);
    if (previousGame) {
        handleLeaveSession(socket, previousGame);
    }

    const game = createGame(socket, clientID);
    game.session.isPhonesOnly = true;
    game.session.voiceSpeed = clampVoiceSpeed(voiceSpeed);

    joinAsHost(socket, game);
    game.joinAsPlayer(socket.id, clientID, playerName);
    callback(true);

    return rollGame(socket, game);
}

// joining someone else's game means leaving our own, so it's worth making sure that it exists first
function handleCheckSessionName(...[untrustedSessionName, callback]: UntrustedEventArgs<typeof HostSocket.CheckSessionName>) {
    const game = getGame(formatText(`${untrustedSessionName}`.toLowerCase()));

    if (typeof callback === "function") {
        callback(!!game && !game.session.isSolo);
    }
}

function handleAttemptSpectate(
    socket: GameSocket,
    ...[untrustedSessionName, clientID, untrustedCallback]: UntrustedEventArgs<typeof HostSocket.AttemptSpectate>
) {
    const callback = typeof untrustedCallback === "function" ? untrustedCallback : () => {};

    if (!clientID || typeof clientID !== "string") {
        return;
    }

    const sessionName = formatText(`${untrustedSessionName}`.toLowerCase());

    const game = getGame(sessionName);
    if (!game || game.session.isSolo) {
        callback(false, `Couldn't find a game with the code "${sessionName.toUpperCase()}"`);
        return;
    }

    if (game.session.hosts[socket.id]) {
        callback(false, "You're already hosting that game");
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
    callback(true);
}

function handleLeaveSession(socket: GameSocket, game: GameFlow, ...[callback]: UntrustedEventArgs<typeof HostSocket.LeaveSession>) {
    const { session } = game;

    debugLog(LogCategory.ClientConnection, `socket ID (${socket.id}) is leaving session: ${session.name}`, LogVerbosity.Verbose);

    // everyone else can keep playing without them
    if (session.isPhonesOnly && session.players[socket.id]) {
        leaveAsPlayer(socket, game);

        if (typeof callback === "function") {
            callback();
        }

        return;
    }

    leaveRoom(socket, session.name);
    session.disconnectHost(socket.id);

    // someone who was only playing in this game shouldn't leave everyone else waiting for them
    if (!session.isSolo) {
        game.leave(socket.id);
    }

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
export async function rollGame(socket: Pick<GameSocket, "id">, game: GameFlow) {
    const { session, broadcast } = game;

    try {
        if (!(await session.preparation.rollGame())) {
            return;
        }
    } catch (e) {
        game.handleError(e, socket.id, getGameGenerationErrorMessage(e));
    }

    if (session.state === SessionState.Lobby) {
        broadcast.gamePreview();
        game.onProgress?.();
    }
}

// the settings can't change anymore once the game is starting. the host's screen already changed, so set it straight
function canChangeSettings(socket: GameSocket, game: GameFlow) {
    if (game.session.state !== SessionState.Lobby) {
        return false;
    }

    if (game.session.preparation.isLocked) {
        game.broadcast.gameSettingsTo(socket.id);
        return false;
    }

    return true;
}

function handleGenerateGamePreview(socket: GameSocket, game: GameFlow) {
    return canChangeSettings(socket, game) ? rollGame(socket, game) : undefined;
}

function handleUpdateGameSettingsPreset(socket: GameSocket, game: GameFlow, ...[preset]: UntrustedEventArgs<typeof HostSocket.UpdateGameSettingsPreset>) {
    if (preset !== TriviaGameSettingsPreset.Normal && preset !== TriviaGameSettingsPreset.Party) {
        return undefined;
    }

    if (!canChangeSettings(socket, game)) {
        return undefined;
    }

    game.session.preparation.usePreset(preset);
    game.broadcast.gameSettings(socket.id);

    return rollGame(socket, game);
}

function handleUpdateClueYearRange(
    socket: GameSocket,
    game: GameFlow,
    ...[minClueYear, maxClueYear]: UntrustedEventArgs<typeof HostSocket.UpdateClueYearRange>
) {
    if (
        typeof minClueYear !== "number" ||
        typeof maxClueYear !== "number" ||
        !isClueYearRangeValid(minClueYear, maxClueYear) ||
        !canChangeSettings(socket, game)
    ) {
        return undefined;
    }

    game.session.preparation.useClueYears(minClueYear, maxClueYear);
    game.broadcast.gameSettings(socket.id);

    return rollGame(socket, game);
}

async function handleGenerateCustomGame(
    socket: GameSocket,
    game: GameFlow,
    ...[gameSettings, untrustedCallback]: UntrustedEventArgs<typeof HostSocket.GenerateCustomGame>
) {
    const callback = typeof untrustedCallback === "function" ? untrustedCallback : () => {};

    if (!canChangeSettings(socket, game)) {
        callback(false);
        return;
    }

    // gameSettings arrives as a plain object from a client we can't trust. rebuild it as a real
    // TriviaGameSettings and validate it server-side before generating anything with it
    let cleanGameSettings: TriviaGameSettings;

    try {
        // if these aren't really settings, this either throws or won't make it past isInvalid
        cleanGameSettings = TriviaGameSettings.clone(gameSettings as Serialized<TriviaGameSettings>);

        if (cleanGameSettings.isInvalid()) {
            throw new Error("invalid custom game settings");
        }
    } catch {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("Those custom game settings are invalid", true));
        callback(false);
        return;
    }

    try {
        if (!(await game.session.preparation.useCustomSettings(cleanGameSettings))) {
            callback(false);
            return;
        }
    } catch (e) {
        game.handleError(e, socket.id, getGameGenerationErrorMessage(e));
        callback(false);
        return;
    }

    game.broadcast.gameSettings();
    game.broadcast.gamePreview();
    game.onProgress?.();
    socket.emit(ServerSocket.Message, new ServerSocketMessage("Custom settings saved"));
    callback(true);
}

async function handleStartGame(socket: GameSocket, game: GameFlow, ...[callback]: UntrustedEventArgs<typeof HostSocket.StartGame>) {
    const success = await game.start(socket.id);

    if (typeof callback === "function") {
        callback(success);
    }
}

export function handlePlayAgain(socket: GameSocket, game: GameFlow) {
    if (game.session.state !== SessionState.GameOver) {
        return undefined;
    }

    game.playAgain();

    // there's nobody to wait for
    return game.session.isSolo ? game.start(socket.id) : rollGame(socket, game);
}

function handleAddBot(_: GameSocket, game: GameFlow, ...[level]: UntrustedEventArgs<typeof HostSocket.AddBot>) {
    if (isEnumValue(BotLevel, level)) {
        game.bots.add(level);
    }
}

function isPlayerID({ session }: GameFlow, playerID: unknown): playerID is SocketID {
    return typeof playerID === "string" && Object.hasOwn(session.players, playerID);
}

function handleRemovePlayer(socket: GameSocket, game: GameFlow, ...[playerID]: UntrustedEventArgs<typeof HostSocket.RemovePlayer>) {
    // leaving is the only way for a host who's playing to get out of their own game
    if (!isPlayerID(game, playerID) || playerID === socket.id) {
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
// fixing mistakes
// ==================
function handleOverturnRuling(_: GameSocket, game: GameFlow, ...[playerID, clueID]: UntrustedEventArgs<typeof HostSocket.OverturnRuling>) {
    if (isPlayerID(game, playerID) && typeof clueID === "number") {
        game.overturnRuling(playerID, clueID);
    }
}

function handleAdjustScore(_: GameSocket, game: GameFlow, ...[playerID, amount]: UntrustedEventArgs<typeof HostSocket.AdjustScore>) {
    // there's no score to fix until the game starts
    if (!isPlayerID(game, playerID) || game.session.state === SessionState.Lobby) {
        return;
    }

    if (typeof amount === "number" && Number.isInteger(amount) && Math.abs(amount) <= MAX_SCORE_ADJUSTMENT) {
        game.adjustScore(playerID, amount);
    }
}

// ==================
// the host's voice
// ==================
function handleUpdateVoiceType(_: GameSocket, { session, broadcast }: GameFlow, ...[voiceType]: UntrustedEventArgs<typeof HostSocket.UpdateVoiceType>) {
    if (!isEnumValue(VoiceType, voiceType)) {
        return;
    }

    debugLog(LogCategory.Voice, `updating session (${session.name}) to use voice type: ${voiceType}`, LogVerbosity.Verbose);

    session.voiceType = voiceType;
    broadcast.toHosts(HostServerSocket.UpdateVoiceType, voiceType, !process.env.USE_OPENAI_TTS /* modernVoicesDisabled */);
}

function handleUpdateVoiceSpeed(
    _: GameSocket,
    { session, broadcast }: GameFlow,
    ...[untrustedVoiceSpeed]: UntrustedEventArgs<typeof HostSocket.UpdateVoiceSpeed>
) {
    const voiceSpeed = clampVoiceSpeed(untrustedVoiceSpeed);

    debugLog(LogCategory.Voice, `updating session (${session.name}) to use voice speed: ${voiceSpeed}`, LogVerbosity.Verbose);

    session.voiceSpeed = voiceSpeed;
    broadcast.toHosts(HostServerSocket.UpdateVoiceSpeed, voiceSpeed);
}

function handleUpdateVoiceDuration(_: GameSocket, game: GameFlow, ...[voiceLine, durationSec]: UntrustedEventArgs<typeof HostSocket.UpdateVoiceDuration>) {
    if (typeof voiceLine === "string" && typeof durationSec === "number") {
        game.updateVoiceDuration(voiceLine, durationSec * 1000);
    }
}

// anyone who's watching can do any of the others
type CreatorEvent = Exclude<
    HostSocket,
    | typeof HostSocket.Connect
    | typeof HostSocket.StartSolo
    | typeof HostSocket.CreatePhoneGame
    | typeof HostSocket.CheckSessionName
    | typeof HostSocket.AttemptSpectate
    | typeof HostSocket.LeaveSession
>;

// these are only for whoever created the session
const creatorHandlers: { [E in CreatorEvent]: (socket: GameSocket, game: GameFlow, ...args: UntrustedEventArgs<E>) => unknown } = {
    [HostSocket.UpdateGameSettingsPreset]: handleUpdateGameSettingsPreset,
    [HostSocket.UpdateClueYearRange]: handleUpdateClueYearRange,
    [HostSocket.GenerateCustomGame]: handleGenerateCustomGame,
    [HostSocket.GenerateGamePreview]: handleGenerateGamePreview,
    [HostSocket.StartGame]: handleStartGame,
    [HostSocket.PlayAgain]: handlePlayAgain,
    [HostSocket.UpdatePaused]: (_, game, isPaused) => game.setPaused(PauseReason.Manual, !!isPaused),
    [HostSocket.UpdateReviewingAnswer]: (_, game, isReviewingAnswer) => game.setReviewingAnswer(!!isReviewingAnswer),
    [HostSocket.SkipAhead]: (_, game, sessionState, announcement) => game.skipAhead(sessionState, announcement ?? undefined),
    [HostSocket.AddBot]: handleAddBot,
    [HostSocket.RemovePlayer]: handleRemovePlayer,
    [HostSocket.OverturnRuling]: handleOverturnRuling,
    [HostSocket.AdjustScore]: handleAdjustScore,
    [HostSocket.UpdateVoiceType]: handleUpdateVoiceType,
    [HostSocket.UpdateVoiceSpeed]: handleUpdateVoiceSpeed,
    [HostSocket.UpdateVoiceDuration]: handleUpdateVoiceDuration
};

// these arguments could be anything (literally), so it's up to each handler to check its own
// biome-ignore lint/suspicious/noExplicitAny: there's no way to check the type of a callback
export default function handleHostEvent(socket: GameSocket, event: HostSocket, ...args: any[]) {
    runSafely(socket, () => {
        // these could occur before this host has joined a session
        if (event === HostSocket.Connect) {
            return handleConnect(socket, args[0]);
        }

        if (event === HostSocket.StartSolo) {
            return handleStartSolo(socket, ...args);
        }

        if (event === HostSocket.CreatePhoneGame) {
            return handleCreatePhoneGame(socket, ...args);
        }

        if (event === HostSocket.CheckSessionName) {
            return handleCheckSessionName(...args);
        }

        if (event === HostSocket.AttemptSpectate) {
            return handleAttemptSpectate(socket, ...args);
        }

        // players are connected to the same session, but that doesn't mean they get to control it
        const game = getSocketGame(socket);
        if (!game?.session.hosts[socket.id]) {
            return undefined;
        }

        if (event === HostSocket.LeaveSession) {
            return handleLeaveSession(socket, game, ...args);
        }

        if (game.session.creatorSocketID !== socket.id) {
            return undefined;
        }

        // biome-ignore lint/suspicious/noExplicitAny: same as above
        const handler: (socket: GameSocket, game: GameFlow, ...args: any[]) => unknown = creatorHandlers[event];
        return handler(socket, game, ...args);
    });
}
