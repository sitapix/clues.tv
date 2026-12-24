import type { ServerToClientEvents, UntrustedClientToServerEvents } from "clues-shared";
import type { DefaultEventsMap, Namespace, Server, Socket } from "socket.io";

// what we remember about each connection
export interface SocketData {
    sessionName?: string | undefined;
    // what to call a session that this socket creates, if that was already decided for us
    newSessionName?: string | undefined;
}

export type GameServer = Server<UntrustedClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
export type GameNamespace = Namespace<UntrustedClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;

// socket.io isn't the only thing that can be on the other end of this (see worker/room.ts), so nobody gets to use the rest of it
export type GameSocket = Pick<
    Socket<UntrustedClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>,
    "id" | "connected" | "data" | "nsp" | "emit" | "join" | "leave"
>;
