import { ClientSocket, type ClientToServerEvents, ReservedEvent, type ServerToClientEvents } from "jparty-shared";
import { io, type Socket } from "socket.io-client";

import { isOffline } from "./env";

// while developing, vite forwards everything meant for the server (see vite.config.ts). so it's always at the same address as this page
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ transports: ["websocket", "polling"], autoConnect: !isOffline });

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

socket.on(ReservedEvent.Connect, syncClock);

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
