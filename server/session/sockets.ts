import type { ServerToClientEvents, UntrustedClientToServerEvents } from "jparty-shared";
import type { DefaultEventsMap, Namespace, Server, Socket } from "socket.io";

// what we remember about each connection
export interface SocketData {
    sessionName?: string | undefined;
    lastFeedbackTimeMs?: number;
}

export type GameServer = Server<UntrustedClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
export type GameNamespace = Namespace<UntrustedClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
export type GameSocket = Socket<UntrustedClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
