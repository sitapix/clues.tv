import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { createTestServer } from "@cloudflare/test-server";
import { AttemptReconnectResult, ClientSocket, ServerSocket, SessionState, SOCKET_PROTOCOL_VERSION, unpackPlayers } from "clues-shared";

import "./no-services";
import { RoomSocket } from "../client/src/misc/room-socket";
import type { Checkpoint } from "../server/session/checkpoint";
import { InvalidSave, readRoom } from "../worker/room-storage";

const { checkpoint, board } = JSON.parse(readFileSync(new URL("./fixtures/room.json", import.meta.url), "utf8")) as { checkpoint: Checkpoint; board: object };
const { name } = checkpoint;
const records = { checkpoint: JSON.stringify(checkpoint), board: JSON.stringify(board) };

test("empty storage, a lobby without a board, and an unavailable saved game are different", () => {
    const read = (entries: Record<string, unknown>) => {
        const kv = new Map(Object.entries(entries));
        return readRoom({ get: key => kv.get(key), list: () => kv.entries() }, name);
    };
    assert.equal(read({}), undefined);
    const lobby = { ...checkpoint, state: SessionState.Lobby, playedCells: [], isSelecting: false, isQuiet: false };
    assert.equal(read({ checkpoint: JSON.stringify(lobby) })?.checkpoint.state, SessionState.Lobby);
    const error = new Error("storage unavailable");
    assert.throws(
        () =>
            readRoom(
                {
                    get: () => {
                        throw error;
                    },
                    list: () => []
                },
                name
            ),
        error
    );
    for (const data of [
        { board: records.board },
        { "signature:ann": "" },
        { checkpoint: records.checkpoint },
        { checkpoint: "{" },
        { ...records, board: "{}" },
        { ...records, expiresAt: "today" },
        ...[{ name: "elsewhere" }, { version: -1 }, { players: [null] }, { clueSelectorClientID: "missing" }].map(changes => ({
            ...records,
            checkpoint: JSON.stringify({ ...checkpoint, ...changes })
        }))
    ]) {
        assert.throws(() => read(data), InvalidSave);
    }
    const saved = read({ ...records, "signature:client-ann": "{" });
    assert.equal(saved?.signatures.size, 0);
    assert.equal(saved?.checkpoint.players[0].score, 200);
    const drawing = { signatureImageBase64: "data:image/png;base64,YQ==", signatureCanvasPath: [] };
    assert.deepEqual(read({ ...records, "signature:client-ann": JSON.stringify(drawing) })?.signatures.get("client-ann"), drawing);
    assert.equal(read({ ...records, "signature:client-ann": JSON.stringify({ ...drawing, signatureCanvasPath: [null] }) })?.signatures.size, 0);
});

// these controls exist only in the local test worker. the actual storage, sockets, alarm handler and transactions are the ones we ship
const controls = `
import { Room as GameRoom } from "./index.js";
export { default } from "./index.js";

export class Room extends GameRoom {
    async fetch(request) {
        const response = await super.fetch(request);
        if (new URL(request.url).searchParams.has("oldAttachment")) {
            for (const ws of this.ctx.getWebSockets()) {
                ws.serializeAttachment({ ...ws.deserializeAttachment(), version: "unknown" });
            }
        }
        return response;
    }
    async seed(entries) {
        await this.ctx.storage.deleteAll();
        for (const [key, value] of Object.entries(entries)) this.ctx.storage.kv.put(key, value);
    }
    reset() { this.ctx.abort("test restart"); }
    serialized() { return JSON.stringify(Object.fromEntries(this.ctx.storage.kv.list())); }
    check() { return this.alarm(); }
    failRead() {
        const kv = this.ctx.storage.kv;
        const get = kv.get;
        kv.get = () => { throw new Error("unavailable"); };
        try { this.restore(); } finally { kv.get = get; }
    }
    allowRetry() { this.retryAt = 0; }
    async claim() {
        const request = new Request("https://example.invalid/api/socket?version=${SOCKET_PROTOCOL_VERSION}", { headers: { "X-New-Room": "true" } });
        return (await super.fetch(request)).status;
    }
    failSecondWrite() {
        const write = this.write.bind(this);
        this.write = (key, value) => {
            if (key === "checkpoint") throw new Error("second write failed");
            write(key, value);
        };
        this.game.session.triviaGame = { ...this.game.session.triviaGame, changed: true };
        this.game.session.wagerBonusCount++;
        this.game.onProgress();
    }
}
`;

interface TestRoom {
    seed(entries: Record<string, unknown>): Promise<void>;
    reset(): Promise<void>;
    serialized(): Promise<string>;
    check(): Promise<void>;
    failRead(): Promise<void>;
    allowRetry(): Promise<void>;
    claim(): Promise<number>;
    failSecondWrite(): Promise<void>;
}

describe("a room in storage", { timeout: 12000 }, () => {
    const build = new URL("../.cloudflare/output/v1/workers/default/", import.meta.url);
    const { compatibilityDate, compatibilityFlags } = JSON.parse(readFileSync(new URL("worker.config.json", build), "utf8"));
    const server = createTestServer({
        remoteBindings: false,
        workers: [
            {
                miniflareConfig: {
                    name: "storage-test",
                    compatibilityDate,
                    compatibilityFlags,
                    env: {
                        ROOMS: { type: "durable-object", worker: "storage-test", exportName: "Room" },
                        CLUES: { type: "d1", name: "test" }
                    },
                    exports: { Room: { type: "durable-object", storage: "sqlite" } },
                    manifest: {
                        mainModule: "local.js",
                        modules: {
                            "index.js": { type: "esm", contents: readFileSync(new URL("bundle/index.js", build), "utf8") },
                            "local.js": { type: "esm", contents: controls }
                        }
                    }
                }
            }
        ]
    });

    let url: URL;
    before(async () => {
        ({ url } = await server.listen());
    });
    after(() => server.close());
    const room = async () => {
        const env = await server.getWorker().getEnv<{ ROOMS: { getByName(name: string): TestRoom } }>();
        return env.ROOMS.getByName(name);
    };
    const read = async (stub: TestRoom): Promise<Record<string, unknown>> => JSON.parse(await stub.serialized());
    const seed = async (entries: Record<string, unknown>) => {
        await (await room()).seed(entries);
        await assert.rejects((await room()).reset(), /test restart/);
        return room();
    };

    test("a hibernating socket with an unsupported protocol is refused before processing its first action", async () => {
        const code = "ghjk";
        const ws = new WebSocket(`ws://${url.host}/api/socket?version=${SOCKET_PROTOCOL_VERSION}&room=${code}&oldAttachment`);
        const nextFrame = () =>
            new Promise<string>((resolve, reject) => {
                ws.onmessage = event => resolve(String(event.data));
                ws.onerror = reject;
            });
        try {
            assert.ok(JSON.parse(await nextFrame()).id);
            await server.getWorker().evictDurableObject("Room", { name: code, webSockets: "hibernate" });
            const reply = nextFrame();
            ws.send(JSON.stringify({ e: ClientSocket.SyncClock, k: 0 }));
            assert.equal(JSON.parse(await reply).refusal, "version");
        } finally {
            ws.close();
        }
    });

    test("an unsupported room survives lookup, creation, a join and an overdue alarm", async () => {
        const old = { ...records, checkpoint: JSON.stringify({ ...checkpoint, version: -1 }), expiresAt: 1 };
        const stub = await seed(old);
        assert.equal((await server.fetch(`/api/rooms/${name}`)).status, 503);
        assert.equal(await stub.claim(), 409);
        const ws = new WebSocket(`ws://${url.host}/api/socket?version=${SOCKET_PROTOCOL_VERSION}&room=${name}`);
        const frame = await new Promise<string>((resolve, reject) => {
            ws.onmessage = event => resolve(String(event.data));
            ws.onerror = reject;
        });
        assert.equal(JSON.parse(frame).refusal, "unavailable");
        ws.close();
        await stub.check();
        assert.deepEqual(await read(stub), old);
    });

    test("a failed read stops creation and a later retry can recover the original score", async () => {
        const stub = await seed(records);
        await stub.failRead();
        assert.equal((await server.fetch(`/api/rooms/${name}`)).status, 503);
        assert.equal(await stub.claim(), 503);
        await stub.check();
        assert.deepEqual(await read(stub), records);
        await stub.allowRetry();
        const phone = new RoomSocket(`ws://${url.host}`, false);
        let score: number | undefined;
        phone.on(ServerSocket.UpdateSession, update => {
            score = unpackPlayers(update)[phone.id!]?.score;
        });
        try {
            const result = await new Promise(resolve => phone.emit(ClientSocket.AttemptReconnect, name, { clientID: "client-ann", role: "player" }, resolve));
            assert.equal(result, AttemptReconnectResult.PlayerSuccess);
            assert.equal(score, 200);
        } finally {
            phone.disconnect();
        }
    });

    test("a restart right before a check gives players the full time to reconnect", async () => {
        const stub = await seed(records);
        const now = Date.now();
        await stub.check();
        const saved = await read(stub);
        assert.ok(Number(saved.expiresAt) >= now + 12 * 60 * 60 * 1000);
        await stub.check();
        assert.deepEqual(await read(stub), saved);
        const phone = new RoomSocket(`ws://${url.host}`, false);
        try {
            const result = await new Promise(resolve => phone.emit(ClientSocket.AttemptReconnect, name, { clientID: "client-ann", role: "player" }, resolve));
            assert.equal(result, AttemptReconnectResult.PlayerSuccess);
            assert.equal((await read(stub)).expiresAt, undefined);
        } finally {
            phone.disconnect();
        }
    });

    test("an unattended lobby gets ten minutes, and an expired room is removed just once", async () => {
        const lobby = { ...checkpoint, state: SessionState.Lobby, playedCells: [], isQuiet: false, isSelecting: false };
        const stub = await seed({ checkpoint: JSON.stringify(lobby) });
        const now = Date.now();
        await stub.check();
        const deadline = Number((await read(stub)).expiresAt);
        assert.ok(deadline >= now + 600000 && deadline <= Date.now() + 600000);
        const expired = await seed({ ...records, expiresAt: 1 });
        await expired.check();
        await expired.check();
        assert.deepEqual(await read(expired), {});
    });

    test("a failed checkpoint can't leave the new board with the previous score", async () => {
        const stub = await seed(records);
        await assert.rejects(stub.failSecondWrite(), /could not save progress/);
        assert.deepEqual(await read(await room()), records);
    });
});
