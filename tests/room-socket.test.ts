import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { PlayerSocket, ReservedEvent, ServerSocket } from "clues-shared";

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
        socket.emit(PlayerSocket.Connect, "abcd", "client", "ann", () => {});
        latest().receive({ id: "first" });
        latest().receive({ k: 0, a: [true, true] });
        latest().receive({ e: ServerSocket.UpdateSessionName, a: ["abcd"] });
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
});
