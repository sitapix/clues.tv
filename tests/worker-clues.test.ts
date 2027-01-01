import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { HostServerSocket, HostSocket, SessionState } from "clues-shared";

import { buildEdition, DIFFICULTIES, getGames } from "./clue-fixtures";

process.env.TEST_SERVER = "worker";
const { answer, Client, createGame, getRoomServer, openTossup, skipUntil, startGame, startServer, stopServer, until } = await import("./game-client");

type Client = InstanceType<typeof Client>;

// party games are the default. they only have newer clues, and more than one that's just as easy
const YEAR = 2021;
const GAMES = getGames(40, YEAR, [...DIFFICULTIES, ...DIFFICULTIES, ...DIFFICULTIES]);

// a big screen doesn't know these ahead of time either
const answers = new Map(GAMES.flatMap(({ categories }) => categories.flatMap(({ clues }) => clues.map(({ question, answer }) => [question, answer]))));

// the worker decides which clues it has as soon as someone shows up, so these need to be there first
before(async () => {
    await startServer();
    await getRoomServer()!.loadClues(buildEdition(GAMES).statements);
});
after(stopServer);

const getClue = (host: Client, categoryIndex: number) => host.round!.categories[categoryIndex].clues[0];

describe("clues from a database", { concurrency: true }, () => {
    test("a game is made of clues from the database", async () => {
        const host = new Client();
        let isUsingTestClues: boolean | undefined;
        host.socket.on(HostServerSocket.UpdateTestCluesStatus, status => (isUsingTestClues = status));
        host.socket.emit(HostSocket.Connect, host.clientID);

        await until(() => host.preview?.length, "host has a preview");
        assert.equal(isUsingTestClues, false);
        assert.ok(
            host.preview?.every(name => /^zoo \d+$/i.test(name)),
            `${host.preview}`
        );
        assert.equal(new Set(host.preview).size, host.preview?.length);
    });

    test("answers are checked against every other answer", async () => {
        const { host, players } = await createGame("ann", "bob");
        await until(() => players.every(player => player.me), "everyone is here");
        await startGame(host, players);

        const { categoryIndex } = await openTossup(host, players);
        const clue = getClue(host, categoryIndex);
        const correctAnswer = answers.get(clue.question);
        assert.ok(correctAnswer);
        assert.equal(clue.year, YEAR);
        assert.ok(
            Object.values(clue).every(value => !Array.isArray(value)),
            "nobody finds out what a bot could say"
        );

        await answer(players[0], correctAnswer === "walrus" ? "badger" : "walrus");
        await skipUntil(host, () => (players[0].me.score ?? 0) < 0, "ann was wrong");

        await until(() => host.sessionState === SessionState.ClueTossup, "bob gets a chance");
        await until(() => Date.now() > players[1].windowOpenTimeMs + 20, "buzzers are live");
        await answer(players[1], correctAnswer);
        await skipUntil(host, () => players[1].me.score > 0, "bob was right");
    });
});
