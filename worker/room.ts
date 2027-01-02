import { DurableObject } from "cloudflare:workers";
import {
    ClientSocket,
    HostSocket,
    PlayerSocket,
    UPDATE_MESSAGE,
    ServerSocket,
    SessionState,
    SOCKET_PROTOCOL_VERSION,
    type SocketID,
    type TriviaGame
} from "clues-shared";

import { SocketAudience } from "../server/session/audience.js";
import { type Checkpoint, CHECKPOINT_VERSION, createCheckpoint, getBoard, restoreGame, seatKey } from "../server/session/checkpoint.js";
import { handleDisconnect } from "../server/session/client-connections.js";
import type { GameFlow } from "../server/session/game-flow.js";
import { handleEvent } from "../server/session/handle-event.js";
import { deleteSession, forgetGame, getExpirationPeriodMs, getGame, openGame } from "../server/session/sessions.js";
import { debugLog, LogCategory, LogVerbosity } from "../server/misc/log.js";
import { type Env, isSessionName } from "./index.js";
import { createNamespace, type Frame, RoomSocket, type SocketAttachment } from "./room-socket.js";
import { InvalidSave, readRoom, StorageKey } from "./room-storage.js";
import { prepareClues } from "./trivia-db.js";

const MAX_CONNECTIONS = 100;
const MAX_MESSAGE_LENGTH = 1000 * 1000;

// just in case we never found out that everyone's gone
const CHECK_ABANDONED_INTERVAL_MS = 1 * 60 * 60 * 1000;

// a game that's paused in the middle of a clue has to stay in memory. after this long, that clue starts over instead
const MAX_PAUSED_CLUE_DURATION_MS = 10 * 60 * 1000;

// a phone doesn't always say goodbye. every client sends a ping much more often than this
const SILENT_DURATION_MS = 60 * 1000;
const CHECK_SILENT_INTERVAL_MS = 15 * 1000;

const SIGNATURE_SAVE_DELAY_MS = 2000;

const RESTORE_RETRY_MS = 5000;

function refuse(ws: WebSocket, reason: "version" | "unavailable") {
    const message = reason === "version" ? UPDATE_MESSAGE : "Please wait a moment and try again";
    try {
        // this frame has to work before the client knows its socket ID or can send a join request
        ws.send(JSON.stringify({ refusal: reason, version: SOCKET_PROTOCOL_VERSION, e: ServerSocket.Message, a: [{ message, isError: true }] }));
        ws.close(1008, reason);
    } catch {
        // a phone that already disconnected will check again on its next attempt
    }
}

const createEvents = new Set<string>([HostSocket.Connect, HostSocket.StartSolo, HostSocket.CreatePhoneGame]);
const namedEvents = new Set<string>([
    PlayerSocket.Connect,
    ClientSocket.AttemptReconnect,
    ClientSocket.AttemptReturn,
    HostSocket.AttemptSpectate,
    HostSocket.CheckSessionName
]);

// everything besides the game itself. this changes whenever someone shows up or leaves for good, no matter what's going on in the game
function getRoster({ players, hostClientIDs, creatorClientID, removedClientIDs, voiceType, voiceSpeed, isPaused }: Checkpoint) {
    const people = players.map(({ clientID, name, removed, queuedForDeletion }) => [clientID, name, removed, queuedForDeletion]);
    return JSON.stringify([people, hostClientIDs, creatorClientID, removedClientIDs, voiceType, voiceSpeed, isPaused]);
}

// one game, and everyone who's in it. the game is played in memory, and a checkpoint is saved after every clue (see checkpoint.ts)
export class Room extends DurableObject<Env> {
    private readonly name: string;
    private readonly sockets = new Map<SocketID, RoomSocket>();
    private readonly namespace = createNamespace(this.sockets);

    private game: GameFlow | undefined;
    private unavailable: "storage" | "save" | undefined;
    private retryAt = 0;
    private expiresAt: number | undefined;

    // what's in storage right now
    private savedCheckpoint = "";
    private savedRoster = "";
    private savedBoard: TriviaGame | undefined;
    private savedSignatures = new Map<string, string>();

    private signatureTimeout: ReturnType<typeof setTimeout> | undefined;
    private pausedClueTimeout: ReturnType<typeof setTimeout> | undefined;
    private lastSilentCheckTimeMs = Date.now();

    constructor(ctx: DurableObjectState, env: Env) {
        super(ctx, env);

        this.name = ctx.id.name ?? "";

        // clients can check on their connection as often as they want to without waking anyone up
        ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));

        for (const ws of ctx.getWebSockets()) {
            if (ws.readyState !== WebSocket.OPEN) {
                continue;
            }
            const attachment = ws.deserializeAttachment() as SocketAttachment | null;
            if (!attachment?.id || attachment.version !== SOCKET_PROTOCOL_VERSION) {
                this.report("unsupported attachment");
                refuse(ws, "version");
                continue;
            }
            this.sockets.set(attachment.id, new RoomSocket(ws, attachment, this.namespace));
        }

        // an earlier version of this room could've been running in the same place
        forgetGame(this.name);
        this.restore();
    }

    // ==================
    // connections
    // ==================
    override async fetch(request: Request) {
        const isNew = request.headers.has("X-New-Room");

        await this.checkExpiry();
        if (isNew && this.unavailable === "storage") {
            return new Response(null, { status: 503 });
        }

        const version = new URL(request.url).searchParams.get("version");
        if (version !== SOCKET_PROTOCOL_VERSION || (!isNew && this.unavailable)) {
            const { 0: client, 1: server } = new WebSocketPair();
            // this socket will never be a member and has nothing to hibernate
            server.accept();
            const reason = version !== SOCKET_PROTOCOL_VERSION ? "version" : "unavailable";
            this.report(reason === "version" ? "unsupported client" : "unavailable");
            refuse(server, reason);
            return new Response(null, { status: 101, webSocket: client });
        }

        // check again after the await in case another host claimed this code in the meantime
        await prepareClues();

        if (isNew && (this.game || this.sockets.size || this.unavailable)) {
            return new Response("This room is taken", { status: 409 });
        }

        if (this.sockets.size >= MAX_CONNECTIONS) {
            return new Response("This room is full", { status: 503 });
        }

        const { 0: client, 1: server } = new WebSocketPair();
        const attachment: SocketAttachment = { id: crypto.randomUUID(), version, connectTimeMs: Date.now(), newSessionName: isNew ? this.name : undefined };

        this.ctx.acceptWebSocket(server);
        server.serializeAttachment(attachment);

        const socket = new RoomSocket(server, attachment, this.namespace);
        this.sockets.set(socket.id, socket);
        socket.send(JSON.stringify({ id: socket.id }));

        if (process.env.DEBUG_MODE) {
            socket.emit(ServerSocket.EnableDebugMode);
        }

        return new Response(null, { status: 101, webSocket: client });
    }

    async exists() {
        await this.checkExpiry();
        if (this.unavailable) {
            throw new Error("room temporarily unavailable");
        }
        return !!this.game && !this.game.session.isSolo;
    }

    // for testing. this is the same as what happens when cloudflare restarts us in the middle of something
    crash() {
        if (process.env.DEBUG_MODE) {
            this.ctx.abort("crashed on purpose");
        }
    }

    private getSocket(ws: WebSocket) {
        const attachment = ws.deserializeAttachment() as SocketAttachment | null;
        return attachment ? this.sockets.get(attachment.id) : undefined;
    }

    override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
        const socket = this.getSocket(ws);
        const frame = typeof message === "string" && message.length <= MAX_MESSAGE_LENGTH ? parseFrame(message) : undefined;

        if (this.unavailable || !socket || !frame?.e) {
            return;
        }

        const { e: event, a: args = [], k: callbackID } = frame;

        if (!this.isAllowed(socket, event, args)) {
            return;
        }

        if (callbackID !== undefined) {
            args.push((...results: unknown[]) => socket.send(JSON.stringify({ k: callbackID, a: results } satisfies Frame)));
        }

        handleEvent(socket, event, ...args);
        this.handleChange();

        if (event === ClientSocket.AttemptReconnect || event === ClientSocket.AttemptReturn) {
            this.report(socket.data.sessionName ? "rejoined" : "rejoin refused");
        }
    }

    override webSocketClose(ws: WebSocket) {
        this.disconnect(this.getSocket(ws));
    }

    override webSocketError(ws: WebSocket) {
        this.disconnect(this.getSocket(ws));
    }

    // this room only knows about one game, and nobody gets to replace it with another one
    private isAllowed(socket: RoomSocket, event: string, args: unknown[]) {
        if (createEvents.has(event)) {
            return !!socket.data.newSessionName && (!this.game || (event === HostSocket.Connect && this.game.session.creatorSocketID === socket.id));
        }

        // other rooms might be running in the same place as this one, but they're none of our business
        if (namedEvents.has(event)) {
            const name = `${args[0]}`.trim().toLowerCase();
            return name === this.name || !isSessionName(name);
        }

        return true;
    }

    private disconnect(socket: RoomSocket | undefined) {
        if (!socket?.connected) {
            return;
        }

        socket.connected = false;
        this.sockets.delete(socket.id);

        handleDisconnect(socket);
        this.handleChange();
    }

    private disconnectSilentSockets() {
        const nowMs = Date.now();
        if (nowMs - this.lastSilentCheckTimeMs < CHECK_SILENT_INTERVAL_MS) {
            return;
        }

        this.lastSilentCheckTimeMs = nowMs;
        this.disconnectIfSilent(nowMs);
    }

    private disconnectIfSilent(nowMs = Date.now()) {
        for (const socket of [...this.sockets.values()]) {
            const lastPingTimeMs = this.ctx.getWebSocketAutoResponseTimestamp(socket.ws)?.getTime() ?? socket.attachment.connectTimeMs;

            if (nowMs - lastPingTimeMs > SILENT_DURATION_MS) {
                socket.ws.close(1001, "Lost your connection");
                this.disconnect(socket);
            }
        }
    }

    // ==================
    // staying alive
    // ==================

    // call this after anything that a client could've had something to do with
    private handleChange() {
        const game = getGame(this.name);

        if (this.game && !game) {
            this.end();
            return;
        }

        if (game && game !== this.game) {
            this.openGame(game);
            this.report("created");
            this.ctx.storage.setAlarm(Date.now() + CHECK_ABANDONED_INTERVAL_MS);
        }

        if (!this.game) {
            return;
        }

        const { session } = this.game;

        for (const socket of this.sockets.values()) {
            const member = session.hosts[socket.id] ?? session.players[socket.id];
            if (!member) {
                socket.data.sessionName = undefined;
            }
            socket.remember(socket.data.sessionName ? member?.clientID : undefined, session.hasBigScreen && !!session.hosts[socket.id]);
        }

        if (this.hasParticipants()) {
            if (this.expiresAt !== undefined) {
                this.ctx.storage.kv.delete(StorageKey.ExpiresAt);
                this.expiresAt = undefined;
                this.ctx.storage.setAlarm(Date.now() + CHECK_ABANDONED_INTERVAL_MS);
            }
        } else if (this.expiresAt === undefined) {
            this.ctx.storage.setAlarm(this.startExpiry(this.game));
        }

        this.updatePausedClueTimeout();
        this.saveRoster();
        this.saveSignaturesSoon();
        this.disconnectSilentSockets();
    }

    // an object with nothing left to do gets removed from memory after a few seconds, even if everyone's still connected to it
    private updatePausedClueTimeout() {
        const session = this.game?.session;

        if (!session?.isPaused || !session.isClueLive) {
            clearTimeout(this.pausedClueTimeout);
            this.pausedClueTimeout = undefined;
            return;
        }

        this.pausedClueTimeout ??= setTimeout(() => {}, MAX_PAUSED_CLUE_DURATION_MS);
    }

    private hasParticipants() {
        return Array.from(this.sockets.values()).some(socket => socket.data.sessionName === this.name);
    }

    private startExpiry(game: GameFlow) {
        const deadline = Date.now() + getExpirationPeriodMs(game.session);
        this.ctx.storage.kv.put(StorageKey.ExpiresAt, deadline);
        this.expiresAt = deadline;
        return deadline;
    }

    private async checkExpiry() {
        this.retryRestore();
        // a broken save can become readable again long after its alarm came and went
        if (this.game && this.expiresAt !== undefined && Date.now() >= this.expiresAt && !this.hasParticipants()) {
            deleteSession(this.name);
            await this.end();
        }
    }

    override async alarm() {
        await this.checkExpiry();
        if (this.unavailable) {
            // returning consumes the alarm. keep the original deadline and check slowly until we can read it
            await this.ctx.storage.setAlarm(Date.now() + CHECK_ABANDONED_INTERVAL_MS);
            return;
        }

        this.disconnectIfSilent();
        if (!this.game) {
            return;
        }
        if (this.hasParticipants()) {
            await this.ctx.storage.setAlarm(Date.now() + CHECK_ABANDONED_INTERVAL_MS);
            return;
        }

        // a reset can drop every connection without a single close event. an hourly check isn't an expiry
        await this.ctx.storage.setAlarm(this.expiresAt ?? this.startExpiry(this.game));
    }

    private end() {
        clearTimeout(this.signatureTimeout);
        clearTimeout(this.pausedClueTimeout);
        this.signatureTimeout = undefined;
        this.pausedClueTimeout = undefined;

        this.game = undefined;
        this.expiresAt = undefined;
        this.savedCheckpoint = "";
        this.savedRoster = "";
        this.savedBoard = undefined;
        this.savedSignatures.clear();

        return this.ctx.storage.deleteAll();
    }

    // ==================
    // checkpoints
    // ==================
    private openGame(game: GameFlow) {
        this.game = game;
        game.onProgress = () => {
            if (this.game === game) {
                this.save();
            }
        };
    }

    private saveRoster() {
        const checkpoint = this.game && createCheckpoint(this.game);

        // the game itself says when there's something new to save. outside of a game, there's nothing else to wait for
        if (checkpoint && (checkpoint.state !== SessionState.PromptClueSelection || getRoster(checkpoint) !== this.savedRoster)) {
            this.save(checkpoint);
        }
    }

    // nothing gets sent to anyone until everything before it has been saved, so there's no need to wait for this
    private save(checkpoint = this.game && createCheckpoint(this.game)) {
        if (!this.game || !checkpoint) {
            return;
        }

        const board = getBoard(this.game);

        const boardChanged = board !== this.savedBoard;
        const serialized = JSON.stringify(checkpoint);
        if (!boardChanged && serialized === this.savedCheckpoint) {
            return;
        }

        const savedBoard = boardChanged && board ? JSON.stringify(board) : undefined;
        try {
            // a failed second write can't leave last game's scores on the next board
            this.ctx.storage.transactionSync(() => {
                if (boardChanged) {
                    if (savedBoard) {
                        this.write(StorageKey.Board, savedBoard);
                    } else {
                        this.ctx.storage.kv.delete(StorageKey.Board);
                    }
                }
                if (serialized !== this.savedCheckpoint) {
                    this.write(StorageKey.Checkpoint, serialized);
                }
            });
        } catch {
            this.report("save failed");
            this.ctx.abort("could not save progress");
        }
        this.savedBoard = board;
        this.savedCheckpoint = serialized;
        this.savedRoster = getRoster(checkpoint);
    }

    // each of these counts towards a daily limit
    private write(key: string, value: string) {
        this.ctx.storage.kv.put(key, value);
        debugLog(LogCategory.Server, `(${this.name}) saved ${key} (${value.length} characters)`, LogVerbosity.Verbose);
    }

    // these are much bigger than everything else, and they change with every stroke
    private saveSignaturesSoon() {
        const getUnsavedPlayers = () =>
            Object.values(this.game?.session.players ?? {}).filter(player => player.signatureImageBase64 !== (this.savedSignatures.get(player.clientID) ?? ""));

        if (this.signatureTimeout || !getUnsavedPlayers().length) {
            return;
        }

        this.signatureTimeout = setTimeout(() => {
            this.signatureTimeout = undefined;

            for (const { clientID, signatureImageBase64, signatureCanvasPath } of getUnsavedPlayers()) {
                this.savedSignatures.set(clientID, signatureImageBase64);
                this.write(StorageKey.Signature + clientID, JSON.stringify({ signatureImageBase64, signatureCanvasPath }));
            }
        }, SIGNATURE_SAVE_DELAY_MS);
    }

    private report(outcome: string) {
        const success = outcome === "restored" || outcome === "rejoined" || outcome === "created";
        // a phone asks for another snapshot each time someone looks at it
        const sampleRate = success ? 0.05 : 1;
        if (Math.random() < sampleRate) {
            console.log({
                event: "room",
                outcome,
                version: this.env.CF_VERSION_METADATA?.id,
                format: CHECKPOINT_VERSION,
                protocol: SOCKET_PROTOCOL_VERSION,
                sampleRate
            });
        }
    }

    private retryRestore() {
        if (this.unavailable && Date.now() >= this.retryAt) {
            this.restore();
        }
    }

    private restore() {
        let reading = true;
        try {
            const saved = readRoom(this.ctx.storage.kv, this.name);
            reading = false;
            this.unavailable = undefined;
            if (!saved) {
                return;
            }

            const connected = new Map<string, SocketID>();
            for (const { id, attachment } of this.sockets.values()) {
                if (attachment.clientID) {
                    connected.set(seatKey(attachment.clientID, !!attachment.isScreen), id);
                }
            }

            const audience = new SocketAudience(this.namespace, this.name);
            restoreGame(saved.checkpoint, saved.board, connected, audience, game => {
                for (const player of Object.values(game.session.players)) {
                    const signature = saved.signatures.get(player.clientID);
                    if (signature) {
                        Object.assign(player, signature);
                        this.savedSignatures.set(player.clientID, signature.signatureImageBase64);
                    }
                }
                for (const socket of this.sockets.values()) {
                    if (game.session.hosts[socket.id]?.connected || game.session.players[socket.id]?.connected) {
                        socket.data.sessionName = this.name;
                    }
                }
                // restarting can settle the final reveal synchronously
                this.expiresAt = saved.expiresAt;
                this.savedCheckpoint = saved.text;
                this.savedRoster = getRoster(saved.checkpoint);
                this.savedBoard = getBoard(game);
                this.openGame(openGame(game));
            });
            this.report("restored");
        } catch (error) {
            this.unavailable = reading && !(error instanceof InvalidSave) ? "storage" : "save";
            this.retryAt = Date.now() + RESTORE_RETRY_MS;
            this.report(error instanceof InvalidSave ? error.message : "restore failed");
            this.game?.close();
            this.game = undefined;
            forgetGame(this.name);
            for (const socket of this.sockets.values()) {
                refuse(socket.ws, "unavailable");
            }
            this.sockets.clear();
        }
    }
}

function parseFrame(message: string): Frame | undefined {
    try {
        const frame = JSON.parse(message) as Frame | null;

        if (typeof frame?.e !== "string" || !Array.isArray(frame.a ?? []) || typeof (frame.k ?? 0) !== "number") {
            return undefined;
        }

        return frame;
    } catch {
        return undefined;
    }
}
