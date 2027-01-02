import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { AttemptReconnectResult, HostSocket, PlayerSocket, SessionState } from "clues-shared";

import "./no-services";
import { connect, reset } from "./fake-sockets";
import { SocketAudience } from "../server/session/audience";
import { createCheckpoint, getBoard, restoreGame } from "../server/session/checkpoint";
import { getSocketGame, handleAttemptReconnect, handleAttemptReturn } from "../server/session/client-connections";
import handleHostEvent from "../server/session/handle-host-event";
import handlePlayerEvent from "../server/session/handle-player-event";
import { openGame } from "../server/session/sessions";

console.log = () => {};

const MINUTE_MS = 60 * 1000;

// ann is on the TV, and bob is playing on his phone
function create() {
    const tv = connect("ann");
    handleHostEvent(tv, HostSocket.Connect, "client-ann");

    const game = getSocketGame(tv)!;
    handlePlayerEvent(connect("bob"), PlayerSocket.Connect, game.session.name, "client-bob", "bob", () => {});
    return game;
}

function comeBack(handle: typeof handleAttemptReconnect, sessionName: string, id = "bob-2") {
    let result: AttemptReconnectResult | undefined;
    handle(connect(id), sessionName, { clientID: "client-bob", role: "player" }, newResult => (result = newResult));
    return result;
}

describe("old games", () => {
    beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000_000 }));

    afterEach(() => {
        reset();
        mock.timers.reset();
    });

    test("opening the site doesn't lead back to a game that's been over for a while, even if the TV's still on", () => {
        const { session } = create();
        session.endGame();

        mock.timers.tick(9 * MINUTE_MS);
        assert.equal(comeBack(handleAttemptReturn, session.name), AttemptReconnectResult.PlayerSuccess);

        mock.timers.tick(2 * MINUTE_MS);
        assert.equal(comeBack(handleAttemptReturn, session.name, "bob-3"), AttemptReconnectResult.StaleSession);
        assert.ok(session.hosts.ann.connected);
    });

    test("a phone that was only asleep stays where it was", () => {
        const { session } = create();
        session.endGame();
        mock.timers.tick(60 * MINUTE_MS);
        assert.equal(comeBack(handleAttemptReconnect, session.name), AttemptReconnectResult.PlayerSuccess);
    });

    test("a game that isn't over waits for everyone, no matter how long the last one's been over", () => {
        const { session } = create();
        session.endGame();
        mock.timers.tick(60 * MINUTE_MS);
        session.state = SessionState.PromptClueSelection;
        assert.equal(comeBack(handleAttemptReturn, session.name), AttemptReconnectResult.PlayerSuccess);
    });

    test("a room that fell asleep still knows when its game ended", () => {
        const game = create();
        const { name } = game.session;
        game.session.endGame();

        const checkpoint = JSON.parse(JSON.stringify(createCheckpoint(game)));
        const board = getBoard(game);
        reset();

        mock.timers.tick(11 * MINUTE_MS);
        openGame(restoreGame(checkpoint, board, new Map(), new SocketAudience(connect("bob-2").nsp, name)));
        assert.equal(comeBack(handleAttemptReturn, name), AttemptReconnectResult.StaleSession);
    });

    test("there's nothing to go back to once the game is gone", () => {
        assert.equal(comeBack(handleAttemptReturn, "gone"), AttemptReconnectResult.StaleSession);
    });
});
