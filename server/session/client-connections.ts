import {
    AttemptReconnectResult,
    type ClientSocket,
    getEnumName,
    ServerSocket,
    ServerSocketMessage,
    SOCKET_PROTOCOL_VERSION,
    type UntrustedEventArgs
} from "clues-shared";

import type { GameFlow } from "./game-flow.js";
import { deleteSession, getGame } from "./sessions.js";
import type { GameSocket } from "./sockets.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";

// a game can survive a deploy, but a tab that's already open still speaks the old protocol
export function checkClientVersion(socket: GameSocket, version: unknown) {
    if (version !== SOCKET_PROTOCOL_VERSION) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("Clues! has been updated. Refresh this page to keep playing", true));
    }
}

// which game each socket belongs to. a socket is never in more than one game at a time
export function getSocketGame(socket: GameSocket) {
    const { sessionName } = socket.data;
    return sessionName === undefined ? undefined : getGame(sessionName);
}

export function enterRoom(socket: GameSocket, sessionName: string) {
    socket.data.sessionName = sessionName;
    socket.join(sessionName);
}

export function leaveRoom(socket: GameSocket, sessionName: string) {
    socket.leave(sessionName);
    socket.data.sessionName = undefined;
}

// every socket event handler needs to go through here, see GameFlow.run
export function runSafely(socket: GameSocket, callback: () => unknown) {
    const game = getSocketGame(socket);
    if (game) {
        game.run(callback, socket.id);
        return;
    }

    const handleError = (e: unknown) => {
        console.error(e);
        socket.emit(ServerSocket.Message, new ServerSocketMessage("Something went wrong. Please try again", true));
    };

    try {
        const result = callback();

        if (result instanceof Promise) {
            result.catch(handleError);
        }
    } catch (e) {
        handleError(e);
    }
}

export function joinAsHost(socket: GameSocket, game: GameFlow) {
    enterRoom(socket, game.session.name);
    game.welcomeHost(socket.id);

    debugLog(LogCategory.ClientConnection, `host socket ID (${socket.id}) joined session: ${game.session.name}`, LogVerbosity.VeryVerbose);
}

// this player left on purpose
export function leaveAsPlayer(socket: GameSocket, game: GameFlow) {
    const { session } = game;

    leaveRoom(socket, session.name);
    game.leave(socket.id);

    // nobody's left to host this one. anyone who only lost their connection might still come back to it
    const isAbandoned = !Object.values(session.players).some(player => !player.botLevel && !player.queuedForDeletion && !player.removed);

    if (session.isPhonesOnly && isAbandoned) {
        game.broadcast.toEveryone(ServerSocket.CancelGame);
        deleteSession(session.name);
    }
}

export function handleDisconnect(socket: GameSocket) {
    const game = getSocketGame(socket);
    if (!game) {
        return;
    }

    runSafely(socket, () => {
        if (game.session.players[socket.id] && !game.session.isSolo) {
            game.disconnectPlayer(socket.id);
        } else {
            game.disconnectHost(socket.id);
        }

        debugLog(LogCategory.ClientConnection, `socket ID (${socket.id}) disconnected from session: ${game.session.name}`, LogVerbosity.VeryVerbose);
    });
}

export function handleAttemptReconnect(socket: GameSocket, ...[sessionName, clientID, callback]: UntrustedEventArgs<typeof ClientSocket.AttemptReconnect>) {
    debugLog(
        LogCategory.ClientConnection,
        `socket ID (${socket.id}), client ID (${clientID}), attempting to reconnect to session: ${sessionName}`,
        LogVerbosity.VeryVerbose
    );

    runSafely(socket, () => {
        const result = attemptReconnect(socket, sessionName, clientID);
        debugLog(
            LogCategory.ClientConnection,
            `finished reconnection attempt with result: ${getEnumName(AttemptReconnectResult, result)}`,
            LogVerbosity.VeryVerbose
        );

        if (typeof callback === "function") {
            callback(result);
        }
    });
}

// nobody wants to go back to a game that ended a while ago, even if it's still up on someone's TV. they can always join it again with its code
export function handleAttemptReturn(socket: GameSocket, ...[sessionName, clientID, callback]: UntrustedEventArgs<typeof ClientSocket.AttemptReturn>) {
    const game = typeof sessionName === "string" ? getGame(sessionName) : undefined;

    if (game?.session.isLongOver) {
        if (typeof callback === "function") {
            callback(AttemptReconnectResult.StaleSession);
        }

        return;
    }

    handleAttemptReconnect(socket, sessionName, clientID, callback);
}

// the newest connection always wins. the last one is usually dead already, but it could also be another tab, and nothing that happens there counts anymore
export function takeOver<T>(socket: GameSocket, { session, broadcast }: GameFlow, clientID: string, callback: () => T) {
    const isConnected = (socketID: string) => !!(session.hosts[socketID]?.connected || session.players[socketID]?.connected);

    const otherSocketIDs = [...Object.entries(session.hosts), ...Object.entries(session.players)]
        .filter(([socketID, client]) => client.clientID === clientID && socketID !== socket.id && isConnected(socketID))
        .map(([socketID]) => socketID);

    const result = callback();

    // the same browser can also be the big screen in one tab and a player in another, and then neither of them lost anything
    new Set(otherSocketIDs).forEach(socketID => !isConnected(socketID) && broadcast.toClient(socketID, ServerSocket.OpenedElsewhere));
    return result;
}

function attemptReconnect(socket: GameSocket, sessionName: unknown, clientID: unknown) {
    const game = typeof sessionName === "string" ? getGame(sessionName) : undefined;
    if (!game) {
        return AttemptReconnectResult.StaleSession;
    }

    if (typeof clientID !== "string" || !clientID) {
        return AttemptReconnectResult.InvalidClientID;
    }

    const { session } = game;

    if (session.wasRemoved(clientID)) {
        return AttemptReconnectResult.InvalidClientID;
    }

    // clients ask for a refresh anytime they suspect they might have missed something. if they're still connected: only they need to hear about it
    if (getSocketGame(socket) === game && (session.hosts[socket.id]?.connected || session.players[socket.id]?.connected)) {
        game.sync(socket.id);
        return AttemptReconnectResult.AlreadyConnected;
    }

    return takeOver(socket, game, clientID, () => reconnect(socket, game, clientID));
}

function reconnect(socket: GameSocket, game: GameFlow, clientID: string) {
    const { session } = game;

    // we don't know whether this client was a host or player, so try both starting with host
    const hostResult = session.attemptReconnectHost(socket.id, clientID);

    if (hostResult !== AttemptReconnectResult.InvalidClientID) {
        // without a big screen, everyone who's playing is both of these
        const isPlaying = !session.hasBigScreen && session.attemptReconnectPlayer(socket.id, clientID) !== AttemptReconnectResult.InvalidClientID;

        joinAsHost(socket, game);

        if (isPlaying) {
            game.welcomePlayer(socket.id);
        }

        return hostResult;
    }

    // this client wasn't a host... maybe they're a player
    const playerResult = session.attemptReconnectPlayer(socket.id, clientID);

    if (playerResult !== AttemptReconnectResult.InvalidClientID) {
        enterRoom(socket, session.name);
        game.welcomePlayer(socket.id);
    }

    return playerResult;
}
