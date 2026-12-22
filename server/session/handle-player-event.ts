
import {
    HostServerSocket, PlayerSocket, PlayerSocketCallback, ServerSocket, ServerSocketMessage, SessionState, SessionTimeoutType, SocketID
} from "jparty-shared";
import { Socket } from "socket.io";

import { enterRoom, getSocketGame, leaveRoom, runSafely } from "./client-connections.js";
import { GameFlow } from "./game-flow.js";
import { getGame } from "./sessions.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatText, validatePlayerName } from "../misc/text-utils.js";

// nothing that comes from a client can be trusted. once we know that a message makes sense, GameFlow (or ClueFlow) decides what to do about it

const MAX_SIGNATURE_IMAGE_LENGTH = 300 * 1000;
const MAX_SIGNATURE_PATHS = 1000;

function handleConnect(socket: Socket, sessionName: string, clientID: string, playerName: string, callback: PlayerSocketCallback[PlayerSocket.Connect]) {
    if (typeof callback !== "function") {
        callback = () => { };
    }

    if (!clientID || (typeof clientID !== "string")) {
        return;
    }

    sessionName = formatText(`${sessionName}`.toLowerCase());
    playerName = formatText(`${playerName}`.toLowerCase());

    const game = getGame(sessionName);
    if (!game) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Couldn't find a game with the code "${sessionName.toUpperCase()}". Check the host's screen and try again`, true));

        // reset session name, don't reset player name
        callback(true, false);
        return;
    }

    if (game.session.wasRemoved(clientID)) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("The host removed you from this game", true));
        callback(true, false);
        return;
    }

    const playerNameValidationResults = validatePlayerName(playerName);

    if (!playerNameValidationResults.isValid) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`That name can't be used: ${playerNameValidationResults.invalidReason}`, true));

        // reset player name, don't reset session name
        callback(false, true);
        return;
    }

    const isNameTaken = Object.values(game.session.players).some(player => player.connected && (player.name === playerName) && (player.clientID !== clientID));
    if (isNameTaken) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Someone in this game is already named "${playerName}". Try a different name`, true));
        callback(false, true);
        return;
    }

    // we're moving to a new session. make sure our current session knows we're leaving
    const previousGame = getSocketGame(socket);
    if (previousGame && (previousGame !== game)) {
        leaveGame(socket, previousGame);
    }

    enterRoom(socket, sessionName);
    game.joinAsPlayer(socket.id, clientID, playerName);

    // reset both session and player name
    callback(true, true);
}

function leaveGame(socket: Socket, game: GameFlow) {
    leaveRoom(socket, game.session.name);

    if (game.session.players[socket.id]) {
        game.leave(socket.id);
    }
    else {
        game.disconnectHost(socket.id);
    }
}

function handleLeaveSession(socket: Socket, game: GameFlow, callback?: PlayerSocketCallback[PlayerSocket.LeaveSession]) {
    leaveGame(socket, game);

    if (typeof callback === "function") {
        callback();
    }
}

function handleUpdateSignature(socket: Socket, game: GameFlow, imageBase64: string, canvasPath: any[]) {
    // an empty image means that this player erased their signature
    if ((typeof imageBase64 !== "string") || (imageBase64 && !imageBase64.startsWith("data:image/")) || (imageBase64.length > MAX_SIGNATURE_IMAGE_LENGTH) ||
        !Array.isArray(canvasPath) || (canvasPath.length > MAX_SIGNATURE_PATHS)) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("That drawing is too detailed to save. Try something simpler", true));
        return;
    }

    game.session.updatePlayerSignature(socket.id, imageBase64, canvasPath);

    game.broadcast.signatures([socket.id]);
    game.broadcast.signatures([socket.id], socket.id);
}

async function handleStartGame(socket: Socket, game: GameFlow, callback: PlayerSocketCallback[PlayerSocket.StartGame]) {
    const success = (game.session.gameStarterID === socket.id) && await game.start(socket.id);

    if (typeof callback === "function") {
        callback(success);
    }
}

// lights up this player's name in the lobby
function handlePracticeBuzz(socket: Socket, game: GameFlow) {
    if (game.session.state === SessionState.Lobby) {
        game.broadcast.toHosts(HostServerSocket.PracticeBuzz, socket.id);
    }
}

function handleBuzz(socket: Socket, game: GameFlow, reactionTimeMs?: unknown, callback?: PlayerSocketCallback[PlayerSocket.Buzz]) {
    const wasReceived = game.clue.buzz(socket.id, reactionTimeMs);

    if (typeof callback === "function") {
        callback(wasReceived);
    }
}

function handleResponseWindowArrived(socket: Socket, game: GameFlow, timeoutType: SessionTimeoutType, windowID: number, slackMs: number) {
    if (!Number.isFinite(slackMs)) {
        return;
    }

    game.clue.confirmWindow(socket.id, windowID);

    slackMs = Math.round(Math.min(Math.max(slackMs, -60000), 60000));
    debugLog(LogCategory.Timeout, `(${game.session.players[socket.id].name}) received ${SessionTimeoutType[timeoutType]} with ${slackMs}ms of slack time remaining`, LogVerbosity.VeryVerbose);
}

const handlers: Record<Exclude<PlayerSocket, PlayerSocket.Connect>, (socket: Socket, game: GameFlow, ...args: any[]) => unknown> = {
    [PlayerSocket.LeaveSession]: handleLeaveSession,
    [PlayerSocket.UpdateSignature]: handleUpdateSignature,
    [PlayerSocket.StartGame]: handleStartGame,
    [PlayerSocket.PracticeBuzz]: handlePracticeBuzz,
    [PlayerSocket.ResponseWindowArrived]: handleResponseWindowArrived,
    [PlayerSocket.SelectClue]: (socket, game, categoryIndex: number, clueIndex: number) => game.selectClue(socket.id, categoryIndex, clueIndex),
    [PlayerSocket.Buzz]: handleBuzz,
    [PlayerSocket.UpdateResponse]: (socket, game, response: unknown) => game.clue.updateResponse(socket.id, `${response}`.toLowerCase()),
    [PlayerSocket.SubmitResponse]: (socket, game) => game.clue.submitResponse(socket.id),
    [PlayerSocket.VoteToReverseDecision]: (socket, game, responderID: SocketID) => game.voteToReverseDecision(socket.id, responderID)
}

export default function handlePlayerEvent(socket: Socket, event: PlayerSocket, ...args: any[]) {
    runSafely(socket, () => {
        // this could occur before this player has joined a session
        if (event === PlayerSocket.Connect) {
            const [sessionName, clientID, playerName, callback] = args;
            return handleConnect(socket, sessionName, clientID, playerName, callback);
        }

        // aside from connecting, these events only mean something if they came from someone who's actually playing
        const game = getSocketGame(socket);
        if (game?.session.players[socket.id]) {
            return handlers[event](socket, game, ...args);
        }
    });
}
