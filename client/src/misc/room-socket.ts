import {
    AttemptReconnectResult,
    ClientSocket,
    type ClientToServerEvents,
    HostSocket,
    isSessionNameComplete,
    PlayerSocket,
    ReservedEvent,
    RETRY_MESSAGE,
    UPDATE_MESSAGE,
    ServerSocket,
    type ServerToClientEvents,
    SOCKET_PROTOCOL_VERSION,
    type SocketID
} from "clues-shared";

// the browser's side of a room (see worker/room.ts). every room has its own address, so there's nothing to connect to until someone creates or joins one.
// other than that, this works the same way as socket.io: events go both ways, and any event can have a callback

// whoever lost their wifi is usually back within seconds, and everyone else is still playing
const RECONNECT_DELAY_MS = { min: 500, max: 8000 };
const MAX_RETRIES = 6;
const CONNECT_TIMEOUT_MS = 5000;

// it takes up to two of these to find out that nobody can hear us
const PING_INTERVAL_MS = 5000;

interface ReservedEvents {
    [ReservedEvent.Connect]: () => void;
    [ReservedEvent.ConnectError]: (error: Error) => void;
    [ReservedEvent.Disconnect]: () => void;
    [ReservedEvent.JoinRoom]: () => void;
}

type Events = ServerToClientEvents & ReservedEvents;
type EventArgs<E extends keyof ClientToServerEvents> = Parameters<ClientToServerEvents[E]>;

// biome-ignore lint/suspicious/noExplicitAny: every event has its own arguments
type AnyCallback = (...args: any[]) => void;

type WithTimeout<Args extends unknown[]> = {
    [I in keyof Args]: Args[I] extends (...args: infer A) => void ? (error: Error | null, ...args: A) => void : Args[I];
};

interface Frame {
    refusal?: "version" | "unavailable";
    version?: string;
    id?: SocketID;
    e?: string;
    a?: unknown[];
    k?: number;
}

// an unfamiliar reply shouldn't take us out of our current game or erase a saved seat
function didReconnect(result: unknown) {
    switch (result) {
        case AttemptReconnectResult.AlreadyConnected:
        case AttemptReconnectResult.HostSuccess:
        case AttemptReconnectResult.PlayerSuccess:
            return true;
        case AttemptReconnectResult.StaleSession:
        case AttemptReconnectResult.InvalidClientID:
            return false;
        default:
            return undefined;
    }
}

const didCreate = (success: unknown) => (typeof success === "boolean" ? success : undefined);

// these create a room, or go to one by name. all of them say whether that worked, except for the big screen, which gets its room code instead
const roomEvents: Record<string, { isNamed: boolean; didJoin?: (...results: unknown[]) => boolean | undefined }> = {
    [HostSocket.Connect]: { isNamed: false },
    [HostSocket.StartSolo]: { isNamed: false, didJoin: didCreate },
    [HostSocket.CreatePhoneGame]: { isNamed: false, didJoin: didCreate },
    [HostSocket.AttemptSpectate]: { isNamed: true, didJoin: didCreate },
    [PlayerSocket.Connect]: { isNamed: true, didJoin: (room, player, error) => (error ? false : room === true && player === true ? true : undefined) },
    [ClientSocket.AttemptReconnect]: { isNamed: true, didJoin: didReconnect },
    [ClientSocket.AttemptReturn]: { isNamed: true, didJoin: didReconnect }
};

class Connection {
    id: SocketID | undefined;
    roomName: string | undefined;
    // is this our own big screen?
    isHosting = false;

    // called with everything that isn't an answer to one of our own events
    onEvent: ((event: string, args: unknown[]) => void) | undefined;

    private callbacks = new Map<number, AnyCallback>();
    private nextCallbackID = 0;

    private ws: WebSocket;
    private pingInterval: ReturnType<typeof setInterval>;
    private connectTimeout: ReturnType<typeof setTimeout>;
    private isWaitingForPong = false;
    private isClosed = false;

    constructor(
        url: string,
        onOpen: () => void,
        private onClose: (reason?: string) => void
    ) {
        this.ws = new WebSocket(url);
        this.pingInterval = setInterval(() => this.ping(), PING_INTERVAL_MS);
        this.connectTimeout = setTimeout(() => this.handleClose(), CONNECT_TIMEOUT_MS);

        this.ws.addEventListener("close", () => this.handleClose());
        this.ws.addEventListener("error", () => this.handleClose());
        this.ws.addEventListener("message", ({ data }) => {
            if (this.isClosed) {
                return;
            }

            this.isWaitingForPong = false;

            if (data === "pong") {
                return;
            }

            let frame: Frame;
            try {
                frame = JSON.parse(data);
            } catch {
                this.handleClose();
                return;
            }
            if (!frame || (frame.a !== undefined && !Array.isArray(frame.a))) {
                this.handleClose();
                return;
            }
            const { id, e: event, a: args = [], k: callbackID, refusal, version } = frame;

            if (refusal) {
                // if the room is older than us, refreshing the page can't help
                const message = Number(version) < Number(SOCKET_PROTOCOL_VERSION) ? RETRY_MESSAGE : UPDATE_MESSAGE;
                this.handleClose(refusal === "version" ? message : undefined);
                return;
            }

            if (typeof id === "string" && id && !this.id) {
                this.id = id;
                clearTimeout(this.connectTimeout);
                onOpen();
            } else if (callbackID !== undefined) {
                this.callbacks.get(callbackID)?.(...args);
                this.callbacks.delete(callbackID);
            } else if (event) {
                if (event === ServerSocket.UpdateSessionName) {
                    if (typeof args[0] !== "string" || !isSessionNameComplete(args[0])) {
                        this.handleClose();
                        return;
                    }
                    this.roomName = args[0];
                }

                this.onEvent?.(event, args);
            }
        });
    }

    // getting a socket ID doesn't mean that we've been admitted to the room
    waitForAdmission() {
        clearTimeout(this.connectTimeout);
        this.connectTimeout = setTimeout(() => this.handleClose(), CONNECT_TIMEOUT_MS);
    }

    admitted() {
        clearTimeout(this.connectTimeout);
    }

    send(event: string, args: unknown[]) {
        if (this.ws.readyState !== WebSocket.OPEN) {
            return;
        }

        const frame: Frame = { e: event, a: args };
        const callback = args.at(-1);

        if (typeof callback === "function") {
            frame.a = args.slice(0, -1);
            frame.k = this.nextCallbackID++;
            this.callbacks.set(frame.k, callback as AnyCallback);
        }

        this.ws.send(JSON.stringify(frame));
    }

    // without letting anyone know about it
    close() {
        this.isClosed = true;
        clearInterval(this.pingInterval);
        clearTimeout(this.connectTimeout);
        this.callbacks.clear();
        this.ws.close();
    }

    handleClose(reason?: string) {
        if (!this.isClosed) {
            this.close();
            this.onClose(reason);
        }
    }

    private ping() {
        if (this.isWaitingForPong) {
            this.handleClose();
        } else if (this.ws.readyState === WebSocket.OPEN) {
            this.isWaitingForPong = true;
            this.ws.send("ping");
        }
    }
}

export class RoomSocket {
    // without a room, there's nothing to be disconnected from
    connected = false;

    private listeners = new Map<string, Set<AnyCallback>>();

    private connection: Connection | undefined;
    // the room that we're on our way to
    private nextConnection: Connection | undefined;

    private retryTimeout: ReturnType<typeof setTimeout> | undefined;
    private nextRetry: (() => void) | undefined;
    private numRetries = 0;

    // the url is either ws:// or wss://, without a path
    constructor(
        private url: string,
        autoConnect = true
    ) {
        if (autoConnect) {
            this.connect();
        }
    }

    get id() {
        return this.connection?.id;
    }

    on<E extends keyof Events>(event: E, listener: Events[E]) {
        const listeners = this.listeners.get(event) ?? new Set();
        this.listeners.set(event, listeners.add(listener));
        return this;
    }

    off<E extends keyof Events>(event: E, listener: Events[E]) {
        this.listeners.get(event)?.delete(listener);
        return this;
    }

    emit<E extends keyof ClientToServerEvents>(event: E, ...args: EventArgs<E>) {
        this.emitUntyped(event, args);
        return this;
    }

    // the callback also finds out if it took too long to get an answer
    timeout(durationMs: number) {
        return {
            emit: <E extends keyof ClientToServerEvents>(event: E, ...args: WithTimeout<EventArgs<E>>) => {
                const callback = args.at(-1) as AnyCallback;
                let isDone = false;

                const finish = (error: Error | null, ...results: unknown[]) => {
                    if (!isDone) {
                        isDone = true;
                        clearTimeout(timeout);
                        callback(error, ...results);
                    }
                };

                const attempt = new AbortController();
                const timeout = setTimeout(() => {
                    attempt.abort();
                    finish(new Error("operation has timed out"));
                }, durationMs);
                this.emitUntyped(event, [...args.slice(0, -1), (...results: unknown[]) => finish(null, ...results)], attempt.signal, finish);
            }
        };
    }

    connect() {
        if (this.connection?.roomName) {
            this.reconnect(this.connection.roomName);
        } else {
            // let everyone start listening first
            queueMicrotask(() => {
                this.connection = undefined;
                this.setConnected();
            });
        }

        return this;
    }

    disconnect() {
        this.cancelRetry();
        this.nextConnection?.close();
        this.nextConnection = undefined;
        this.connection?.close();
        this.setDisconnected();
        return this;
    }

    // ==================
    // events
    // ==================
    private notify(event: string, ...args: unknown[]) {
        for (const listener of [...(this.listeners.get(event) ?? [])]) {
            listener(...args);
        }
    }

    private emitUntyped(event: string, args: unknown[], signal?: AbortSignal, fail?: (error: Error) => void) {
        const callback = args.at(-1) as AnyCallback;

        if (event === HostSocket.CheckSessionName) {
            this.checkRoom(`${args[0]}`, signal).then(callback, () => fail?.(new Error(RETRY_MESSAGE)));
            return;
        }

        const roomEvent = roomEvents[event];
        const roomName = roomEvent?.isNamed ? `${args[0]}`.trim().toLowerCase() : undefined;
        const isAlreadyThere =
            this.connected &&
            !!this.connection &&
            (event === HostSocket.Connect ? this.connection.isHosting : this.connection.roomName === roomName && !!roomName);

        if (roomEvent && !isAlreadyThere) {
            this.move(event, args, roomName, signal);
        } else if (this.connection && roomEvent?.didJoin === didReconnect) {
            const connection = this.connection;
            connection.waitForAdmission();
            connection.send(event, [
                ...args.slice(0, -1),
                (result: unknown) => {
                    const joined = didReconnect(result);
                    if (joined === undefined) {
                        connection.handleClose();
                        return;
                    }
                    connection.admitted();
                    if (joined) {
                        this.numRetries = 0;
                    }
                    callback(result);
                }
            ]);
        } else if (this.connection) {
            this.connection.send(event, args);
        } else if (event === ClientSocket.SyncClock) {
            // there isn't anyone else to agree with yet
            callback(Date.now());
        }
    }

    // ==================
    // rooms
    // ==================
    private getSocketURL(roomName: string | undefined) {
        const params = new URLSearchParams({ version: SOCKET_PROTOCOL_VERSION });
        if (roomName !== undefined) {
            params.set("room", roomName);
        }
        return `${this.url}/api/socket?${params}`;
    }

    private async checkRoom(roomName: string, signal?: AbortSignal) {
        const response = await fetch(`${this.url.replace(/^ws/, "http")}/api/rooms/${encodeURIComponent(roomName.trim())}`, { signal: signal ?? null });
        if (!response.ok) {
            throw new Error(RETRY_MESSAGE);
        }
        const result: unknown = await response.json();
        if (!result || typeof result !== "object" || !("exists" in result) || typeof result.exists !== "boolean") {
            throw new Error(RETRY_MESSAGE);
        }
        return result.exists;
    }

    // goes to another room, but only leaves this one if that works out
    private move(event: string, args: unknown[], roomName: string | undefined, signal?: AbortSignal) {
        const didJoin = roomEvents[event]?.didJoin;

        this.cancelRetry();
        this.nextConnection?.close();

        // we might hear about the new room before we know whether we're allowed to be there
        const heldEvents: [string, unknown[]][] = [];

        const join = () => {
            connection.admitted();
            this.numRetries = 0;
            this.connection?.send(PlayerSocket.LeaveSession, []);
            this.connection?.close();

            this.nextConnection = undefined;
            this.switchTo(connection);
            this.notify(ReservedEvent.JoinRoom);
            heldEvents.forEach(([event, args]) => this.notify(event, ...args));
            this.setConnected();
        };

        const connection = new Connection(
            this.getSocketURL(roomName),
            () => {
                connection.waitForAdmission();

                if (!didJoin) {
                    connection.isHosting = true;
                    connection.send(event, args);
                    return;
                }

                const callback = args.at(-1);

                const handleResults = (...results: unknown[]) => {
                    const joined = didJoin(...results);
                    if (joined === undefined) {
                        connection.handleClose();
                        return;
                    }
                    if (joined) {
                        join();
                    } else {
                        connection.close();
                        this.nextConnection = undefined;
                        if (this.connection && !this.connected) {
                            this.connect();
                        } else if (!this.connection && didJoin !== didReconnect) {
                            this.setConnected();
                        }
                    }

                    if (typeof callback === "function") {
                        callback(...results);
                    }
                };

                connection.send(event, [...(typeof callback === "function" ? args.slice(0, -1) : args), handleResults]);
            },
            reason => this.handleLost(connection, retry, reason)
        );

        const retry = () => this.move(event, args, roomName, signal);
        signal?.addEventListener(
            "abort",
            () => {
                if (this.nextConnection !== connection && this.nextRetry !== retry) {
                    return;
                }
                connection.close();
                this.nextConnection = undefined;
                this.cancelRetry();
                // the first room might have gone offline while we were trying to reach the second one
                if (this.connection && !this.connected) {
                    this.connect();
                }
            },
            { once: true }
        );
        connection.onEvent = (event, args) => {
            heldEvents.push([event, args]);
            if (connection.isHosting && event === ServerSocket.UpdateSessionName && connection.roomName) {
                join();
            }
        };
        this.nextConnection = connection;
    }

    // goes back to the room that we were already in. it's a new connection, so it's up to whoever is listening to say who we are
    private reconnect(roomName: string) {
        this.nextConnection?.close();

        const connection = new Connection(
            this.getSocketURL(roomName),
            () => {
                this.nextConnection = undefined;
                this.switchTo(connection);
                this.notify(ReservedEvent.JoinRoom);
                this.setConnected();
            },
            reason => this.handleLost(connection, () => this.reconnect(roomName), reason)
        );

        connection.roomName = roomName;
        this.nextConnection = connection;
    }

    private switchTo(connection: Connection) {
        this.connection = connection;
        connection.onEvent = (event, args) => this.notify(event, ...args);
    }

    private handleLost(connection: Connection, tryAgain: () => void, reason?: string) {
        if (connection === this.connection) {
            this.setDisconnected();
            if (this.nextConnection) {
                return;
            }
            tryAgain = () => this.connect();
        } else {
            this.nextConnection = undefined;
            if (!this.connection) {
                this.setDisconnected();
            }
        }

        this.cancelRetry();
        if (reason !== UPDATE_MESSAGE) {
            this.nextRetry = tryAgain;
        }
        if (reason || this.numRetries >= MAX_RETRIES) {
            this.notify(ReservedEvent.ConnectError, new Error(reason ?? RETRY_MESSAGE));
            this.numRetries = 0;
            return;
        }
        const delayMs = Math.min(RECONNECT_DELAY_MS.min * 2 ** this.numRetries++, RECONNECT_DELAY_MS.max);
        this.retryTimeout = setTimeout(() => this.retryNow(), delayMs * (0.5 + Math.random() / 2));
    }

    // does nothing if we aren't waiting for another attempt
    retryNow() {
        const { nextRetry } = this;
        this.cancelRetry();
        nextRetry?.();
    }

    private cancelRetry() {
        clearTimeout(this.retryTimeout);
        this.nextRetry = undefined;
    }

    private setConnected() {
        if (!this.connected) {
            this.connected = true;
            this.notify(ReservedEvent.Connect);
        }
    }

    private setDisconnected() {
        if (this.connected) {
            this.connected = false;
            this.notify(ReservedEvent.Disconnect);
        }
    }
}
