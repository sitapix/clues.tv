import { ClientSocket, type ClientToServerEvents, ReservedEvent, type ServerToClientEvents, SOCKET_PROTOCOL_VERSION } from "clues-shared";
import { io, type Socket } from "socket.io-client";

import { ClockSync } from "./clock-sync";
import { isOffline, isWorker } from "./env";
import { RoomSocket } from "./room-socket";

type ClientSocketType = Socket<ServerToClientEvents, ClientToServerEvents>;

// a phone that just lost its wifi is usually back within seconds, and everyone else is still playing
const SOCKET_OPTIONS = {
    reconnectionDelay: 500,
    reconnectionDelayMax: 1000,
    // a message that went nowhere isn't going to get an answer. it's better to start over
    timeout: 5000
};

// while developing, vite forwards everything meant for the server (see vite.config.ts). so it's always at the same address as this page.
// RoomSocket can do everything that we use socket.io for, and it's going to replace it once the worker can do everything that the node server can
export const socket: ClientSocketType = isWorker
    ? (new RoomSocket(window.location.origin.replace(/^http/, "ws")) as unknown as ClientSocketType)
    : io({ transports: ["websocket", "polling"], autoConnect: !isOffline, ...SOCKET_OPTIONS, query: { version: SOCKET_PROTOCOL_VERSION } });

const clockSync = new ClockSync(callback => socket.emit(ClientSocket.SyncClock, callback));

// a room has a clock of its own, so there's nothing to ask before we're in one
(socket as unknown as RoomSocket).on(isWorker ? ReservedEvent.JoinRoom : ReservedEvent.Connect, () => clockSync.start());

// whoever was just asleep could have a different clock by now. what we already know is still good until we're sure about the new one
export const syncClock = () => clockSync.check();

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

// their wifi is back, or they're looking at this again. don't wait for the next attempt, and don't believe that an old connection still works
export async function restoreConnection() {
    if (socket.connected) {
        return checkConnection();
    }

    if (isWorker) {
        (socket as unknown as RoomSocket).retryNow();
    } else if (socket.active) {
        // socket.io only starts over right away if it thinks that we gave up
        socket.disconnect().connect();
    }

    return false;
}

// convert a timestamp on the server's clock to this client's clock
export function estimateClientTimeMs(serverTimeMs: number) {
    return serverTimeMs - clockSync.offsetMs;
}
