import {
    getEnumName,
    HostServerSocket,
    isEnumValue,
    MAX_SIGNATURE_IMAGE_LENGTH,
    MAX_SIGNATURE_PATHS,
    PlayerSocket,
    ServerSocket,
    ServerSocketMessage,
    SessionState,
    SessionTimeoutType,
    type SignaturePath,
    type UntrustedEventArgs
} from "clues-shared";

import { enterRoom, getSocketGame, leaveAsPlayer, leaveRoom, runSafely, takeOver } from "./client-connections.js";
import type { GameFlow } from "./game-flow.js";
import { handlePlayAgain as playAgain } from "./handle-host-event.js";
import { getGame } from "./sessions.js";
import type { GameSocket } from "./sockets.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatNameText, formatText, isSameName, validatePlayerName } from "../misc/text-utils.js";

// nothing that comes from a client can be trusted. once we know that a message makes sense, GameFlow (or ClueFlow) decides what to do about it

function handleConnect(
    socket: GameSocket,
    ...[untrustedSessionName, clientID, untrustedPlayerName, untrustedCallback]: UntrustedEventArgs<typeof PlayerSocket.Connect>
) {
    const callback = typeof untrustedCallback === "function" ? untrustedCallback : () => {};

    // it's up to them to show what's wrong, right next to where they can fix it
    const rejectSessionName = (message: string) => callback(true, false, message);
    const rejectPlayerName = (message: string) => callback(false, true, message);

    if (!clientID || typeof clientID !== "string") {
        return;
    }

    const sessionName = formatText(`${untrustedSessionName}`.toLowerCase());
    const playerName = formatNameText(`${untrustedPlayerName}`);

    const game = getGame(sessionName);
    if (!game || game.session.isSolo) {
        rejectSessionName(`Couldn't find a game with the code "${sessionName.toUpperCase()}". Check the host's screen and try again`);
        return;
    }

    if (game.session.wasRemoved(clientID)) {
        rejectSessionName("The host kicked you from this game");
        return;
    }

    const playerNameValidationResults = validatePlayerName(playerName);

    if (!playerNameValidationResults.isValid) {
        rejectPlayerName(`That name can't be used: ${playerNameValidationResults.invalidReason}`);
        return;
    }

    const isNameTaken = Object.values(game.session.players).some(
        player => player.connected && isSameName(player.name, playerName) && player.clientID !== clientID
    );
    if (isNameTaken) {
        rejectPlayerName(`Someone in this game is already named "${playerName}". Try a different name`);
        return;
    }

    // we're moving to a new session. make sure our current session knows we're leaving
    const previousGame = getSocketGame(socket);
    if (previousGame && previousGame !== game) {
        leaveGame(socket, previousGame);
    }

    enterRoom(socket, sessionName);
    takeOver(socket, game, clientID, () => game.joinAsPlayer(socket.id, clientID, playerName));

    // reset both session and player name
    callback(true, true);
}

function leaveGame(socket: GameSocket, game: GameFlow) {
    if (game.session.players[socket.id] && !game.session.isSolo) {
        leaveAsPlayer(socket, game);
    } else {
        leaveRoom(socket, game.session.name);
        game.disconnectHost(socket.id);
    }
}

function handleLeaveSession(socket: GameSocket, game: GameFlow, ...[callback]: UntrustedEventArgs<typeof PlayerSocket.LeaveSession>) {
    leaveGame(socket, game);

    if (typeof callback === "function") {
        callback();
    }
}

function handleUpdateSignature(socket: GameSocket, game: GameFlow, ...[imageBase64, canvasPath]: UntrustedEventArgs<typeof PlayerSocket.UpdateSignature>) {
    // an empty image means that this player erased their signature
    if (
        typeof imageBase64 !== "string" ||
        (imageBase64 && !imageBase64.startsWith("data:image/")) ||
        imageBase64.length > MAX_SIGNATURE_IMAGE_LENGTH ||
        !Array.isArray(canvasPath) ||
        canvasPath.length > MAX_SIGNATURE_PATHS
    ) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("That drawing is too detailed to save. Try something simpler", true));
        return;
    }

    // only the player who sent these strokes ever gets them back, so it's their own problem if they don't make any sense
    game.session.updatePlayerSignature(socket.id, imageBase64, canvasPath as SignaturePath[]);

    game.broadcast.signatures([socket.id]);
    game.broadcast.signatures([socket.id], socket.id);
}

async function handleStartGame(socket: GameSocket, game: GameFlow, ...[callback]: UntrustedEventArgs<typeof PlayerSocket.StartGame>) {
    const success = game.session.gameStarterID === socket.id && (await game.start(socket.id));

    if (typeof callback === "function") {
        callback(success);
    }
}

// nobody should have to get up and walk over to the big screen
function handlePlayAgain(socket: GameSocket, game: GameFlow) {
    return game.session.gameStarterID === socket.id ? playAgain(socket, game) : undefined;
}

// lights up this player's name in the lobby
function handlePracticeBuzz(socket: GameSocket, game: GameFlow) {
    if (game.session.state === SessionState.Lobby) {
        game.broadcast.toHosts(HostServerSocket.PracticeBuzz, socket.id);
    }
}

function handleBuzz(socket: GameSocket, game: GameFlow, ...[reactionTimeMs, callback]: UntrustedEventArgs<typeof PlayerSocket.Buzz>) {
    const wasReceived = game.clue.buzz(socket.id, reactionTimeMs);

    if (typeof callback === "function") {
        callback(wasReceived);
    }
}

function handleResponseWindowArrived(
    socket: GameSocket,
    game: GameFlow,
    ...[timeoutType, windowID, untrustedSlackMs]: UntrustedEventArgs<typeof PlayerSocket.ResponseWindowArrived>
) {
    if (
        !isEnumValue(SessionTimeoutType, timeoutType) ||
        typeof windowID !== "string" ||
        typeof untrustedSlackMs !== "number" ||
        !Number.isFinite(untrustedSlackMs)
    ) {
        return;
    }

    game.clue.confirmWindow(socket.id, windowID);

    const slackMs = Math.round(Math.min(Math.max(untrustedSlackMs, -60000), 60000));
    debugLog(
        LogCategory.Timeout,
        `(${game.session.players[socket.id]?.name}) received ${getEnumName(SessionTimeoutType, timeoutType)} with ${slackMs}ms of slack time remaining`,
        LogVerbosity.VeryVerbose
    );
}

function handleSelectClue(socket: GameSocket, game: GameFlow, ...[categoryIndex, clueIndex]: UntrustedEventArgs<typeof PlayerSocket.SelectClue>) {
    if (typeof categoryIndex === "number" && typeof clueIndex === "number") {
        game.selectClue(socket.id, categoryIndex, clueIndex);
    }
}

function handleVoteToReverseDecision(socket: GameSocket, game: GameFlow, ...[responderID]: UntrustedEventArgs<typeof PlayerSocket.VoteToReverseDecision>) {
    if (typeof responderID === "string") {
        game.voteToReverseDecision(socket.id, responderID);
    }
}

type GameEvent = Exclude<PlayerSocket, typeof PlayerSocket.Connect>;

const handlers: { [E in GameEvent]: (socket: GameSocket, game: GameFlow, ...args: UntrustedEventArgs<E>) => unknown } = {
    [PlayerSocket.LeaveSession]: handleLeaveSession,
    [PlayerSocket.UpdateSignature]: handleUpdateSignature,
    [PlayerSocket.StartGame]: handleStartGame,
    [PlayerSocket.PlayAgain]: handlePlayAgain,
    [PlayerSocket.PracticeBuzz]: handlePracticeBuzz,
    [PlayerSocket.ResponseWindowArrived]: handleResponseWindowArrived,
    [PlayerSocket.SelectClue]: handleSelectClue,
    [PlayerSocket.Buzz]: handleBuzz,
    [PlayerSocket.UpdateResponse]: (socket, game, response, windowID) => {
        if (typeof response === "string" && windowID === game.session.actionWindow.id) {
            game.clue.updateResponse(socket.id, response.toLowerCase());
        }
    },
    [PlayerSocket.SubmitResponse]: (socket, game, response, windowID) => {
        if (typeof response === "string" && windowID === game.session.actionWindow.id) {
            game.clue.submitResponse(socket.id, response.toLowerCase());
        }
    },
    [PlayerSocket.VoteToReverseDecision]: handleVoteToReverseDecision
};

// these arguments could be anything (literally), so it's up to each handler to check its own
// biome-ignore lint/suspicious/noExplicitAny: there's no way to check the type of a callback
export default function handlePlayerEvent(socket: GameSocket, event: PlayerSocket, ...args: any[]) {
    runSafely(socket, () => {
        // this could occur before this player has joined a session
        if (event === PlayerSocket.Connect) {
            return handleConnect(socket, ...args);
        }

        // aside from connecting, these events only mean something if they came from someone who's actually playing
        const game = getSocketGame(socket);
        if (!game?.session.players[socket.id]) {
            return undefined;
        }

        // biome-ignore lint/suspicious/noExplicitAny: same as above
        const handler: (socket: GameSocket, game: GameFlow, ...args: any[]) => unknown = handlers[event];
        return handler(socket, game, ...args);
    });
}
