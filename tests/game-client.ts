import assert from "node:assert/strict";

import {
    CheatSocket,
    ClientSocket,
    type ClueAppeal,
    getEnumName,
    HostServerSocket,
    HostSocket,
    type PauseReason,
    type Player,
    PlayerSocket,
    PlayerState,
    ServerSocket,
    SessionState,
    type SessionTimeoutType,
    SOCKET_PROTOCOL_VERSION,
    TriviaGameSettingsPreset
} from "clues-shared";
import { io as connect, type Socket } from "socket.io-client";

import "./no-services";
import { RoomSocket } from "../client/src/misc/room-socket";
import { SessionSnapshotBuilder } from "../client/src/session/session-snapshot";
import { type RoomServer, startRoomServer } from "./room-server";

// these tests run the real server, and play the game the same way that real clients do: over a socket
const PORT = 3999;

// worker.test.ts runs all of this again, but on a worker instead of a node server
export const isWorker = process.env.TEST_SERVER === "worker";
let roomServer: RoomServer | undefined;

const sockets: Socket[] = [];

export async function startServer() {
    process.env.PORT = `${PORT}`;
    process.env.DEBUG_MODE = "true";

    if (isWorker) {
        roomServer = await startRoomServer();
        return;
    }

    console.log = () => {};
    await import("../server/controller");
}

export async function stopServer() {
    sockets.forEach(socket => socket.disconnect());
    await roomServer?.close();
    setTimeout(() => process.exit(), 100).unref();
}

// the same thing that a browser uses, along with the one method that only these tests need
function connectToRooms(url: string) {
    const socket = new RoomSocket(url);
    const emit = socket.emit.bind(socket) as (event: string, ...args: unknown[]) => void;
    const emitWithAck = (event: string, ...args: unknown[]) => new Promise(resolve => emit(event, ...args, resolve));

    return Object.assign(socket, { emitWithAck }) as unknown as Socket;
}

export function connectToNode(version?: string) {
    return connect(`http://localhost:${PORT}`, { forceNew: true, transports: ["websocket"], query: version ? { version } : {} });
}

export class Client {
    socket!: Socket;
    clientID = Math.random().toString(16).slice(2);
    sessionName = "";
    private builder = new SessionSnapshotBuilder();
    messages: string[] = [];
    canceled = false;
    numResponders = -1;
    preview: string[] | undefined;
    voiceLine = "";
    windowOpenTimeMs = 0;
    pauseReason: PauseReason | null | undefined;
    appeal: ClueAppeal | null | undefined;
    wasRemoved = false;
    wasReplaced = false;

    constructor() {
        this.connect();
    }

    connect() {
        this.socket = roomServer ? connectToRooms(roomServer.url) : connectToNode(SOCKET_PROTOCOL_VERSION);
        sockets.push(this.socket);

        this.socket.on(ServerSocket.UpdateSessionName, name => (this.sessionName = name));
        for (const [event, handler] of Object.entries(this.builder.handlers)) {
            this.socket.on(event, handler);
        }
        this.socket.on(ServerSocket.Message, ({ message }) => this.messages.push(message));
        this.socket.on(ServerSocket.CancelGame, () => (this.canceled = true));
        this.socket.on(ServerSocket.UpdatePaused, reason => (this.pauseReason = reason));
        this.socket.on(ServerSocket.RemovedFromGame, () => (this.wasRemoved = true));
        this.socket.on(ServerSocket.OpenedElsewhere, () => (this.wasReplaced = true));
        this.socket.on(HostServerSocket.UpdateAppeal, appeal => (this.appeal = appeal));
        this.socket.on(HostServerSocket.UpdateNumSubmittedResponders, (_, total) => (this.numResponders = total));
        this.socket.on(HostServerSocket.UpdateGamePreview, names => (this.preview = names));
        this.socket.on(HostServerSocket.PlayVoice, (_, voiceLine) => (this.voiceLine = voiceLine));
        this.socket.on(ServerSocket.StartTimeout, (type: SessionTimeoutType, openTimeMs: number, _: number, windowID: string) => {
            this.windowOpenTimeMs = openTimeMs;
            this.socket.emit(PlayerSocket.ResponseWindowArrived, type, windowID, 0);
        });
    }

    get sessionState() {
        return this.builder.snapshot.sessionState;
    }

    get responseWindowID() {
        return this.builder.snapshot.responseWindowID;
    }

    updateResponse(response: string) {
        this.socket.emit(PlayerSocket.UpdateResponse, response, this.responseWindowID);
    }

    submitResponse(response: string) {
        this.socket.emit(PlayerSocket.SubmitResponse, response, this.responseWindowID);
    }

    get round() {
        return this.builder.snapshot.triviaRound;
    }

    get players() {
        return this.builder.snapshot.sessionPlayers;
    }

    get me(): Player {
        return this.players[this.socket.id!];
    }
}

export async function until(condition: () => unknown, description: string, timeoutMs = 8000) {
    const deadlineMs = Date.now() + timeoutMs;

    while (!condition()) {
        if (Date.now() > deadlineMs) {
            throw new Error(`timed out waiting until: ${description}`);
        }

        await wait(10);
    }
}

export const wait = (durationMs: number) => new Promise(resolve => setTimeout(resolve, durationMs));

export async function createGame(...playerNames: string[]) {
    const host = new Client();
    host.socket.emit(HostSocket.Connect, host.clientID);
    await until(() => host.sessionName, "host has a session");

    // a party game has a lot more bonuses, and their announcements wait for a TV that can actually talk
    host.socket.emit(HostSocket.UpdateGameSettingsPreset, TriviaGameSettingsPreset.Normal);
    await until(() => host.preview?.length, "host has a preview");

    const players: Client[] = [];
    for (const name of playerNames) {
        players.push(await joinGame(host, name));
    }

    return { host, players };
}

export async function joinGame(host: Client, name: string) {
    const player = new Client();
    await player.socket.emitWithAck(PlayerSocket.Connect, host.sessionName, player.clientID, name).catch(() => {});
    return player;
}

export function connectAndGetError(player: Client, sessionName: string, name: string) {
    return new Promise<string>(resolve => {
        player.socket.emit(PlayerSocket.Connect, sessionName, player.clientID, name, (_session: boolean, _name: boolean, message = "") => resolve(message));
    });
}

// skip through all of the talking until the condition is met
export async function skipUntil(host: Client, condition: () => unknown, description: string) {
    const deadlineMs = Date.now() + 15000;

    while (!condition()) {
        if (Date.now() > deadlineMs) {
            throw new Error(`timed out skipping until: ${description} (state: ${getEnumName(SessionState, host.sessionState)})`);
        }

        host.socket.emit(CheatSocket.SkipTimeout);

        // find out everything that this one did before trying another. otherwise it could skip something that we were waiting for
        await host.socket.emitWithAck(ClientSocket.SyncClock);
        await wait(25);
        await host.socket.emitWithAck(ClientSocket.SyncClock);
    }
}

export async function startGame(host: Client, players: Client[]) {
    await until(() => players.some(player => player.me?.state === PlayerState.PromptStartGame), "someone can start the game");
    const starter = players.find(player => player.me?.state === PlayerState.PromptStartGame)!;
    assert.equal(await starter.socket.emitWithAck(PlayerSocket.StartGame), true);
    await skipUntil(host, () => players.some(player => player.me?.state === PlayerState.PromptClueSelection), "someone can select a clue");
}

export const getSelector = (players: Client[]) => players.find(player => player.me?.state === PlayerState.PromptClueSelection)!;

// keep selecting clues until we land on a normal one that everyone can buzz in on
export async function openTossup(host: Client, players: Client[]) {
    for (let categoryIndex = 0; categoryIndex < 6; categoryIndex++) {
        await until(() => getSelector(players), "someone can select a clue");
        getSelector(players).socket.emit(PlayerSocket.SelectClue, categoryIndex, 0);

        let isTossup = false;
        await skipUntil(
            host,
            () => {
                isTossup = host.sessionState === SessionState.ClueTossup;
                return (
                    isTossup ||
                    (host.sessionState === SessionState.PromptClueSelection && getSelector(players) && host.round?.categories[categoryIndex].clues[0].completed)
                );
            },
            "clue is open"
        );

        if (isTossup) {
            await until(() => players.every(player => player.windowOpenTimeMs && Date.now() > player.windowOpenTimeMs + 20), "buzzers are live");
            return { categoryIndex, clueIndex: 0 };
        }
    }

    throw new Error("never found a normal clue");
}

// buzz in, and respond as soon as it's allowed
export async function answer(player: Client, response: string) {
    const wasReceived = await player.socket.emitWithAck(PlayerSocket.Buzz, undefined);
    assert.ok(wasReceived, `buzz was ignored (state: ${getEnumName(SessionState, player.sessionState)})`);
    await until(() => player.me.state === PlayerState.PromptClueResponse, "they can respond");
    await until(() => Date.now() > player.windowOpenTimeMs + 20, "response window is open");

    player.submitResponse(response);
}

export const getRoomServer = () => roomServer;
