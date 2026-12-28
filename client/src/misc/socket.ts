import { ClientSocket, type ClientToServerEvents, ReservedEvent, type ServerToClientEvents, SOCKET_PROTOCOL_VERSION } from "clues-shared";
import { io, type Socket } from "socket.io-client";

import { isOffline, isWorker } from "./env";
import { RoomSocket } from "./room-socket";

type ClientSocketType = Socket<ServerToClientEvents, ClientToServerEvents>;

// while developing, vite forwards everything meant for the server (see vite.config.ts). so it's always at the same address as this page.
// RoomSocket can do everything that we use socket.io for, and it's going to replace it once the worker can do everything that the node server can
export const socket: ClientSocketType = isWorker
    ? (new RoomSocket(window.location.origin.replace(/^http/, "ws")) as unknown as ClientSocketType)
    : io({ transports: ["websocket", "polling"], autoConnect: !isOffline, query: { version: SOCKET_PROTOCOL_VERSION } });

// estimate the offset between the server's clock and this client's clock
const CLOCK_SYNC_SAMPLES = 3;
let serverClockOffsetMs = 0;
let bestClockSyncRttMs = Infinity;

export function syncClock() {
    bestClockSyncRttMs = Infinity;

    for (let i = 0; i < CLOCK_SYNC_SAMPLES; i++) {
        const sentTimeMs = Date.now();
        socket.emit(ClientSocket.SyncClock, (serverTimeMs: number) => {
            const rttMs = Date.now() - sentTimeMs;

            // the sample with the lowest round trip time gives the most accurate offset estimate
            if (rttMs < bestClockSyncRttMs) {
                bestClockSyncRttMs = rttMs;
                serverClockOffsetMs = serverTimeMs - (sentTimeMs + rttMs / 2);
            }
        });
    }
}

// a room has a clock of its own, so there's nothing to ask before we're in one
(socket as unknown as RoomSocket).on(isWorker ? ReservedEvent.JoinRoom : ReservedEvent.Connect, syncClock);

const CONNECTION_CHECK_TIMEOUT_MS = 1500;

// a phone can kill our connection while it's asleep without telling us, and it could take a while to notice by itself.
// returns true if the server can still hear us. otherwise, this starts over with a new connection
export function checkConnection(): Promise<boolean> {
    return new Promise(resolve => {
        if (!socket.connected) {
            resolve(false);
            return;
        }

        socket.timeout(CONNECTION_CHECK_TIMEOUT_MS).emit(ClientSocket.SyncClock, (timeoutError: Error | null) => {
            if (timeoutError) {
                socket.disconnect().connect();
            }

            resolve(!timeoutError);
        });
    });
}

// convert a timestamp on the server's clock to this client's clock
export function estimateClientTimeMs(serverTimeMs: number) {
    return serverTimeMs - serverClockOffsetMs;
}
