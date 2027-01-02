import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import {
    AttemptReconnectResult,
    HostServerSocket,
    HostSocket,
    PauseReason,
    PlayerResponseType,
    PlayerSocket,
    PlayerState,
    ServerSocket,
    SessionState,
    type TriviaClue,
    TriviaClueBonus,
    type TriviaRound,
    type PlayersUpdate,
    unpackPlayers
} from "clues-shared";

import "./no-services";
import { connect, getLast, reset, sent } from "./fake-sockets";
import { readRoom } from "../worker/room-storage";
import { getSocketGame, handleAttemptReconnect, handleDisconnect } from "../server/session/client-connections";
import handleHostEvent from "../server/session/handle-host-event";
import handlePlayerEvent from "../server/session/handle-player-event";
import { SocketAudience } from "../server/session/audience";
import { createCheckpoint, getBoard, restoreGame } from "../server/session/checkpoint";
import { getGame, openGame } from "../server/session/sessions";
import type { GameSocket } from "../server/session/sockets";

console.log = () => {};

const settle = () => new Promise(resolve => setImmediate(resolve));

function create(id = "ann") {
    const socket = connect(id);
    let result: [boolean, string?] | undefined;
    handleHostEvent(socket, HostSocket.CreatePhoneGame, `client-${id}`, id, 1, (...args: [boolean, string?]) => (result = args));
    assert.deepEqual(result, [true]);

    return { socket, game: getSocketGame(socket)!, session: getSocketGame(socket)!.session };
}

function join(id: string, sessionName: string) {
    const socket = connect(id);
    handlePlayerEvent(socket, PlayerSocket.Connect, sessionName, `client-${id}`, id, () => {});
    return socket;
}

function reconnect(socket: GameSocket, sessionName: string, clientID: string) {
    let result: AttemptReconnectResult | undefined;
    handleAttemptReconnect(socket, sessionName, { clientID, role: "player" }, newResult => (result = newResult));
    return result;
}

const start = (socket: GameSocket) => new Promise<boolean>(resolve => handlePlayerEvent(socket, PlayerSocket.StartGame, resolve));

describe("phones only", () => {
    beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));

    afterEach(() => {
        reset();
        mock.timers.reset();
    });

    test("friends can join, and every phone gets what a big screen would", async () => {
        const { socket, session } = create();
        const bob = join("bob", session.name);

        assert.equal(session.creatorSocketID, "ann");
        assert.equal(session.players.ann.state, PlayerState.PromptStartGame, "whoever created the game gets to start it");
        assert.deepEqual(getLast("ann", ServerSocket.UpdateSpectatorStatus), [false]);
        assert.deepEqual(getLast("bob", ServerSocket.UpdateSpectatorStatus), [true]);
        assert.deepEqual(getLast("bob", ServerSocket.UpdateBigScreenStatus), [false]);

        assert.equal(await start(bob), false);
        assert.equal(await start(socket), true);
        assert.ok(!session.isPaused);
        assert.ok(getLast("bob", HostServerSocket.UpdateReadingCategoryIndex));
    });

    test("a bad name doesn't create anything", () => {
        const socket = connect("ann");
        let result: unknown[] = [];
        handleHostEvent(socket, HostSocket.CreatePhoneGame, "client-ann", " ", 1, (...args: unknown[]) => (result = args));

        assert.equal(result[0], false);
        assert.ok(result[1]);
        assert.equal(getSocketGame(socket), undefined);
    });

    test("only the host is in charge", () => {
        const { session, socket } = create();
        const bob = join("bob", session.name);

        handleHostEvent(bob, HostSocket.RemovePlayer, "ann");
        assert.ok(session.players.ann);

        handleHostEvent(socket, HostSocket.RemovePlayer, "ann");
        assert.ok(session.players.ann, "that would leave nobody in charge");

        handleHostEvent(socket, HostSocket.RemovePlayer, "bob");
        assert.equal(session.players.bob, undefined);
        assert.equal(session.hosts.bob, undefined);
        assert.equal(reconnect(connect("bob-2"), session.name, "client-bob"), AttemptReconnectResult.InvalidClientID);
    });

    test("the game waits a moment for the host, and then someone else takes over", async () => {
        const { session, socket } = create();
        join("bob", session.name);
        await start(socket);

        handleDisconnect(socket);
        assert.equal(session.pauseReason, PauseReason.HostDisconnected);

        mock.timers.tick(5000);
        assert.equal(session.creatorSocketID, "bob");
        assert.ok(!session.isPaused);
        assert.deepEqual(getLast("bob", ServerSocket.UpdateSpectatorStatus), [false]);

        // they're only a player now
        assert.equal(reconnect(connect("ann-2"), session.name, "client-ann"), AttemptReconnectResult.HostSuccess);
        assert.equal(session.creatorSocketID, "bob");
        assert.ok(session.players["ann-2"].connected);
        assert.deepEqual(getLast("ann-2", ServerSocket.UpdateSpectatorStatus), [true]);
    });

    test("a host who comes right back is still the host", async () => {
        const { session, socket } = create();
        join("bob", session.name);
        await start(socket);
        handleDisconnect(socket);
        mock.timers.tick(2000);

        reconnect(connect("ann-2"), session.name, "client-ann");
        assert.ok(!session.isPaused);

        mock.timers.tick(5000);
        assert.equal(session.creatorSocketID, "ann-2");
        assert.equal(session.players["ann-2"].name, "ann");
    });

    test("someone else's phone going to sleep doesn't stop the game", async () => {
        const { session, socket } = create();
        const bob = join("bob", session.name);
        await start(socket);

        handleDisconnect(bob);
        assert.ok(!session.isPaused);
        assert.equal(session.creatorSocketID, "ann");
    });

    test("whoever comes back first takes over if everyone was gone", async () => {
        const { session, socket } = create();
        const bob = join("bob", session.name);
        await start(socket);

        handleDisconnect(bob);
        handleDisconnect(socket);
        mock.timers.tick(5000);
        assert.ok(session.isPaused);

        reconnect(connect("bob-2"), session.name, "client-bob");
        assert.equal(session.creatorSocketID, "bob-2");
        assert.ok(!session.isPaused);
    });

    test("whoever's quickest to come back after a restart doesn't take over from the host", async () => {
        for (const isPlaying of [false, true]) {
            for (const isHostBack of [false, true]) {
                const { game: oldGame, socket, session: oldSession } = create();
                join("bob", oldSession.name);

                if (isPlaying) {
                    await start(socket);
                }

                const { name } = oldSession;
                const checkpoint = createCheckpoint(oldGame);
                const board = getBoard(oldGame);
                const savedBoard = board && JSON.parse(JSON.stringify(board));
                reset();

                const bob = connect("bob-2");
                const { session } = openGame(restoreGame(checkpoint, savedBoard, new Map(), new SocketAudience(bob.nsp, name)));
                reconnect(bob, name, "client-bob");
                mock.timers.tick(3000);
                assert.notEqual(session.creatorSocketID, "bob-2");
                assert.equal(session.isPaused, isPlaying);

                if (isHostBack) {
                    reconnect(connect("ann-2"), name, "client-ann");
                }

                mock.timers.tick(3000);
                assert.equal(session.creatorSocketID, isHostBack ? "ann-2" : "bob-2");
                assert.ok(!session.isPaused, "the game goes on either way");
                reset();
            }
        }
    });

    test("a phone can come back after the creator left while everyone else was offline", async () => {
        const { game, socket, session } = create();
        const { name } = session;
        const bob = join("bob", name);
        handleDisconnect(bob);
        handlePlayerEvent(socket, PlayerSocket.LeaveSession, () => {});
        const text = JSON.stringify(createCheckpoint(game));
        reset();
        const saved = readRoom({ get: key => (key === "checkpoint" ? text : undefined), list: () => [] }, name)!;
        const back = connect("bob-2");
        const restored = openGame(restoreGame(saved.checkpoint, saved.board, new Map(), new SocketAudience(back.nsp, name)));
        assert.equal(reconnect(back, name, "client-bob"), AttemptReconnectResult.HostSuccess);
        assert.equal(restored.session.creatorSocketID, "bob-2");
        assert.equal(await start(back), true);
    });

    test("a host who leaves in the lobby passes everything on right away", async () => {
        const { session, socket } = create();
        const bob = join("bob", session.name);

        handlePlayerEvent(socket, PlayerSocket.LeaveSession, () => {});
        assert.equal(session.players.ann, undefined);
        assert.equal(session.creatorSocketID, "bob");
        assert.equal(session.players.bob.state, PlayerState.PromptStartGame);
        assert.equal(await start(bob), true);
    });

    test("the game is over once everyone leaves, even if there are bots", () => {
        const { session, socket } = create();
        const bob = join("bob", session.name);
        handleHostEvent(socket, HostSocket.AddBot, "easy");

        handlePlayerEvent(socket, PlayerSocket.LeaveSession, () => {});
        assert.ok(getGame(session.name));
        handlePlayerEvent(bob, PlayerSocket.LeaveSession, () => {});
        assert.equal(getGame(session.name), undefined);
    });

    test("starting another game doesn't end the one that friends are playing", () => {
        const { session, socket } = create();
        join("bob", session.name);

        handleHostEvent(socket, HostSocket.CreatePhoneGame, "client-ann", "ann", 1, () => {});
        assert.notEqual(getSocketGame(socket)!.session, session);
        assert.ok(getGame(session.name));
        assert.equal(session.creatorSocketID, "bob");
    });

    test("nobody's phone knows the answer until it's revealed", async () => {
        const { session, socket, game } = create();
        join("bob", session.name);
        await start(socket);

        const clue = session.getCurrentClue()!;
        clue.completed = true;
        const getAnswer = (id: string) => (getLast(id, ServerSocket.UpdateTriviaRound)![0] as TriviaRound).categories[0].clues[0].answer;

        session.state = SessionState.ReadingClue;
        game.broadcast.round();
        assert.equal(getAnswer("ann"), "");
        assert.equal(getAnswer("bob"), "");

        session.state = SessionState.ReadingClueDecision;
        session.displayingCorrectAnswer = true;
        game.broadcast.answer();
        assert.equal((getLast("bob", ServerSocket.UpdateTriviaClue)![2] as TriviaClue).answer, clue.answer);
        assert.deepEqual(getLast("bob", HostServerSocket.RevealClueDecision), [true]);
    });

    test("everyone watching sees a live answer, and the phone typing it needs no echo", async () => {
        const { session, socket, game } = create();
        join("bob", session.name);
        handleHostEvent(connect("tv"), HostSocket.AttemptSpectate, session.name, "client-tv", () => {});
        await start(socket);

        session.getCurrentClue()!.bonus = TriviaClueBonus.None;
        session.promptResponse(PlayerResponseType.Clue, "ann");
        session.actionWindow.postpone(-5000);
        sent.length = 0;
        game.clue.updateResponse("ann", "hi");
        assert.deepEqual(
            sent.map(({ id, event }) => [id, event]),
            [
                ["bob", HostServerSocket.UpdatePlayerResponses],
                ["tv", HostServerSocket.UpdatePlayerResponses]
            ]
        );
        assert.deepEqual(getLast("bob", HostServerSocket.UpdatePlayerResponses), ["ann", session.players.ann.responses]);
    });

    test("nobody sees anyone else's answer early, and a TV that's only watching never takes over", async () => {
        const { session, socket, game } = create();
        join("bob", session.name);
        const tv = connect("tv");
        handleHostEvent(tv, HostSocket.AttemptSpectate, session.name, "client-tv", () => {});
        await start(socket);

        session.getCurrentClue()!.bonus = TriviaClueBonus.AllPlay;
        session.state = SessionState.ClueResponse;
        session.players.ann.responses[PlayerResponseType.Clue] = "secret";
        sent.length = 0;
        game.broadcast.state();

        const getResponse = (id: string) => unpackPlayers(getLast(id, ServerSocket.UpdateSession)![0] as PlayersUpdate).ann.responses[PlayerResponseType.Clue];
        assert.equal(getResponse("ann"), "secret");
        assert.equal(getResponse("bob"), "");
        assert.equal(getResponse("tv"), "");
        assert.equal(sent.filter(({ id, event }) => id === "bob" && event === ServerSocket.UpdateSession).length, 1);

        // a TV isn't playing, so it never takes over
        handleDisconnect(socket);
        mock.timers.tick(5000);
        assert.equal(session.creatorSocketID, "bob");
    });

    test("playing again goes back to the lobby with everyone still here", async () => {
        const { session, socket } = create();
        join("bob", session.name);
        await start(socket);
        session.endGame();

        handleHostEvent(socket, HostSocket.PlayAgain);
        await settle();
        assert.equal(session.state, SessionState.Lobby);
        assert.deepEqual(Object.keys(session.players), ["ann", "bob"]);
        assert.equal(session.players.ann.state, PlayerState.PromptStartGame);
    });
});
