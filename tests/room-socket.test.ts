import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { AttemptReconnectResult, ClientSocket, HostSocket, PlayerSocket, ReservedEvent, RETRY_MESSAGE, ServerSocket, UPDATE_MESSAGE } from "clues-shared";

import { RoomSocket } from "../client/src/misc/room-socket";

// a connection that only does what it's told
class FakeWebSocket extends EventTarget {
    static OPEN = 1;
    static all: FakeWebSocket[] = [];

    readyState = 0;

    constructor() {
        super();
        FakeWebSocket.all.push(this);
    }

    send() {}
    close() {
        this.readyState = 3;
    }

    receive(frame: object) {
        this.readyState = FakeWebSocket.OPEN;
        this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(frame) }));
    }
}

describe("room socket", () => {
    const realWebSocket = globalThis.WebSocket;
    const latest = () => FakeWebSocket.all.at(-1)!;

    beforeEach(() => {
        mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
        FakeWebSocket.all = [];
        globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    });

    afterEach(() => {
        mock.timers.reset();
        globalThis.WebSocket = realWebSocket;
    });

    function joinRoom() {
        const socket = new RoomSocket("ws://test", false);
        socket.emit(PlayerSocket.Connect, "ghjk", "client", "ann", () => {});
        latest().receive({ id: "first" });
        latest().receive({ k: 0, a: [true, true] });
        latest().receive({ e: ServerSocket.UpdateSessionName, a: ["ghjk"] });
        assert.ok(socket.connected);
        return socket;
    }

    test("notices that nobody can hear us, and comes back as soon as there's wifi", () => {
        const socket = joinRoom();
        let numDisconnects = 0;
        socket.on(ReservedEvent.Disconnect, () => numDisconnects++);

        mock.timers.tick(10000);
        assert.ok(!socket.connected);
        assert.equal(numDisconnects, 1);
        assert.equal(FakeWebSocket.all.length, 1, "it waits for a moment first");

        socket.retryNow();
        assert.equal(FakeWebSocket.all.length, 2);
        socket.retryNow();
        assert.equal(FakeWebSocket.all.length, 2, "it's already trying");

        latest().receive({ id: "second" });
        assert.ok(socket.connected);
        assert.equal(socket.id, "second");

        mock.timers.tick(4999);
        assert.equal(FakeWebSocket.all.length, 2);
        socket.disconnect();
    });

    test("doesn't wait forever for a connection that goes nowhere", () => {
        const socket = joinRoom();
        mock.timers.tick(10000);
        mock.timers.tick(500);
        assert.equal(FakeWebSocket.all.length, 2);

        mock.timers.tick(5000);
        mock.timers.tick(1000);
        assert.equal(FakeWebSocket.all.length, 3);

        // nothing happens after we leave
        socket.disconnect();
        mock.timers.tick(60000);
        assert.equal(FakeWebSocket.all.length, 3);
    });

    test("only an explicit answer to a lookup can say that a room is gone", async t => {
        const socket = new RoomSocket("ws://test", false);
        const validResponse = Response.json({ exists: false });
        for (const response of [new Response(null, { status: 503 }), Response.json({}), Response.json({ exists: "false" }), new Response("{"), validResponse]) {
            const valid = response === validResponse;
            const fetch = t.mock.method(globalThis, "fetch", async () => response);
            await new Promise<void>(resolve => {
                socket.timeout(1000).emit(HostSocket.CheckSessionName, "bcdf", (error, exists) => {
                    if (valid) {
                        assert.equal(exists, false);
                        assert.equal(error, null);
                    } else {
                        assert.ok(error);
                        assert.equal(exists, undefined);
                    }
                    resolve();
                });
            });
            fetch.mock.restore();
        }
        socket.disconnect();
    });

    test("an incompatible tab stops before admission, and an older room can be retried manually", () => {
        for (const version of ["1", "999"]) {
            const socket = new RoomSocket("ws://test", false);
            const messages: string[] = [];
            socket.on(ReservedEvent.ConnectError, error => messages.push(error.message));
            socket.emit(HostSocket.Connect, "screen");
            const ws = latest();
            ws.receive({ refusal: "version", version });
            ws.receive({ id: "late" });
            assert.equal(socket.id, undefined);
            assert.deepEqual(messages, [version === "1" ? RETRY_MESSAGE : UPDATE_MESSAGE]);
            mock.timers.tick(60000);
            assert.equal(latest(), ws);
            socket.retryNow();
            assert.equal(latest() === ws, version !== "1");
            socket.disconnect();
        }
    });

    test("a host needs a code, and replies from an abandoned connection are ignored", () => {
        const socket = new RoomSocket("ws://test", false);
        socket.emit(HostSocket.Connect, "screen");
        const first = latest();
        first.receive({ id: "first" });
        assert.equal(socket.connected, false);
        mock.timers.tick(5000);
        socket.retryNow();
        first.receive({ e: ServerSocket.UpdateSessionName, a: ["lost"] });
        assert.equal(socket.connected, false);
        latest().receive({ id: "second" });
        latest().receive({ e: ServerSocket.UpdateSessionName, a: ["bcdf"] });
        assert.equal(socket.id, "second");
        socket.disconnect();
    });

    test("a failed move leaves the previous game connected, even if a late callback says yes", () => {
        const socket = joinRoom();
        let failed = 0;
        socket.timeout(1000).emit(PlayerSocket.Connect, "bcdf", "client", "ann", error => {
            if (error) failed++;
        });
        const other = latest();
        other.receive({ id: "other" });
        other.receive({ e: ServerSocket.UpdateSessionName, a: ["bcdf"] });
        mock.timers.tick(1000);
        assert.equal(other.readyState, 3);
        other.receive({ k: 0, a: [true, true] });
        assert.equal(failed, 1);
        assert.equal(socket.id, "first");
        assert.ok(socket.connected);
        socket.disconnect();
    });

    test("a failed move still reconnects the original room if both connections dropped", () => {
        const socket = joinRoom();
        const first = latest();
        socket.timeout(1000).emit(PlayerSocket.Connect, "bcdf", "client", "ann", () => {});
        const second = latest();
        first.dispatchEvent(new Event("close"));
        second.receive({ id: "other" });
        mock.timers.tick(1000);
        assert.equal(FakeWebSocket.all.length, 3);
        latest().receive({ id: "back" });
        assert.equal(socket.id, "back");
        socket.disconnect();
    });

    test("a missing or unfamiliar reply doesn't admit anyone or erase their saved seat", () => {
        const socket = new RoomSocket("ws://test", false);
        const results: AttemptReconnectResult[] = [];
        socket.emit(ClientSocket.AttemptReturn, "bcdf", { clientID: "client", role: "player" }, result => results.push(result));
        latest().receive({ refusal: "unavailable" });
        mock.timers.tick(500);
        latest().receive({ id: "first" });
        latest().receive({ k: 0, a: [99] });
        assert.ok(!socket.connected);
        assert.deepEqual(results, []);
        mock.timers.tick(1000);
        latest().receive({ id: "second" });
        mock.timers.tick(5000);
        socket.retryNow();
        assert.equal(FakeWebSocket.all.length, 4);
        latest().receive({ id: "third" });
        latest().receive({ k: 0, a: [AttemptReconnectResult.PlayerSuccess] });
        assert.ok(socket.connected);
        assert.deepEqual(results, [AttemptReconnectResult.PlayerSuccess]);
        socket.disconnect();
    });

    test("automatic retries eventually wait for the player", () => {
        const socket = new RoomSocket("ws://test", false);
        const problems: string[] = [];
        socket.on(ReservedEvent.ConnectError, error => problems.push(error.message));
        socket.emit(ClientSocket.AttemptReconnect, "bcdf", { clientID: "client", role: "player" }, () => {});
        for (let i = 0; i < 7; i++) {
            latest().receive({ refusal: "unavailable" });
            mock.timers.tick(8000);
        }
        assert.deepEqual(problems, [RETRY_MESSAGE]);
        assert.equal(FakeWebSocket.all.length, 7);
        socket.retryNow();
        assert.equal(FakeWebSocket.all.length, 8);
        socket.disconnect();
    });
});
