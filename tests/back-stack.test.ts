import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

import { BackStack } from "../client/src/misc/back-stack";

// works like a browser that came here from another site
class FakeHistory {
    // the first one belongs to another site
    entries: ({ isSpareEntry?: boolean } | null)[] = [null, null];
    index = 1;
    onPop = () => {};

    get state() {
        return this.entries[this.index];
    }

    get didLeave() {
        return this.index === 0;
    }

    pushState(state: object) {
        this.entries = [...this.entries.slice(0, this.index + 1), state];
        this.index++;
    }

    back() {
        this.go(-1);
    }

    go(delta: number) {
        this.index += delta;

        if (!this.didLeave) {
            this.onPop();
        }
    }
}

describe("back button", () => {
    let history: FakeHistory;
    let stack: BackStack;

    const load = () => {
        stack = new BackStack(history);
        history.onPop = () => stack.handlePop();
    };

    // something that closes when you go back, like a menu
    const open = (name: string, log: string[]) => {
        const close = stack.add(() => {
            log.push(name);
            close();
        });

        return close;
    };

    beforeEach(() => {
        history = new FakeHistory();
        load();
    });

    test("it leaves right away if there's nothing to go back from", () => {
        history.back();
        assert.ok(history.didLeave);
    });

    test("it closes one thing at a time, and then it leaves", () => {
        const log: string[] = [];
        open("setup", log);
        open("menu", log);

        history.back();
        assert.deepEqual(log, ["menu"]);
        history.back();
        assert.deepEqual(log, ["menu", "setup"]);
        assert.ok(!history.didLeave);

        history.back();
        assert.ok(history.didLeave);
    });

    test("anything that was closed another way doesn't need to be closed again", () => {
        const log: string[] = [];

        for (let i = 0; i < 5; i++) {
            open("menu", log)();
        }

        assert.equal(history.entries.length, 3, "they all share the same entry");
        history.back();
        assert.deepEqual(log, []);
        assert.ok(history.didLeave);
    });

    test("a game keeps asking, but only once everything on top of it is closed", () => {
        const log: string[] = [];
        open("menu", log);
        const leaveGame = stack.add(() => log.push("leave?"), true);

        history.back();
        history.back();
        history.back();
        assert.deepEqual(log, ["menu", "leave?", "leave?"]);
        assert.ok(!history.didLeave);

        // leaving a game reloads the page, and the browser remembers where it was
        leaveGame();
        load();
        history.back();
        assert.ok(history.didLeave);
    });

    test("going forward doesn't do anything", () => {
        const log: string[] = [];
        open("menu", log)();

        history.index = 1;
        open("setup", log);
        history.go(0);
        assert.deepEqual(log, []);
    });
});
