import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
    cloneSessionPlayers,
    packPlayers,
    Player,
    PlayerResponseType,
    PlayerState,
    type SessionPlayers,
    TriviaClue,
    TriviaClueDecision,
    TriviaClueDecisionInfo,
    TriviaClueDifficulty,
    unpackPlayers
} from "clues-shared";

// the same as what happens to it on the way there
const send = (players: SessionPlayers) => cloneSessionPlayers(unpackPlayers(JSON.parse(JSON.stringify(packPlayers(players)))));

const createClue = (id: number, answer = "answer") => new TriviaClue(id, "question", answer, 200, TriviaClueDifficulty.Easy, 2020);

describe("player updates", () => {
    test("everyone arrives exactly how they left", () => {
        const ann = new Player("1", "ann");
        const bob = new Player("2", "bob");

        // back to what it was isn't a change, but anything else is, even if it's nothing
        Object.assign(ann, { connected: false, state: PlayerState.PromptWager, score: -200, tossupWeight: 0, maxWager: 500, submitted: true, removed: true });
        ann.responses = { [PlayerResponseType.Clue]: "hi", [PlayerResponseType.Wager]: 5 };
        ann.previousClueDecisionInfo = new TriviaClueDecisionInfo(1, "category", createClue(1), "hi", TriviaClueDecision.Incorrect, 200);
        ann.clueDecisionInfo = new TriviaClueDecisionInfo(1, "category", createClue(2), "hey", TriviaClueDecision.Correct, 400, true);
        ann.clueDecisionInfo.reversalVoterIDs = ["2"];

        assert.deepEqual(send({ ann, bob }), { ann, bob });
    });

    test("nobody ends up sharing anything", () => {
        const { ann, bob } = send({ ann: new Player("1", "ann"), bob: new Player("2", "bob") });
        ann.responses[PlayerResponseType.Clue] = "hi";
        assert.equal(bob.responses[PlayerResponseType.Clue], "");
    });

    test("a clue is only in there once, unless someone isn't allowed to see its answer", () => {
        const getInfo = (clue: TriviaClue) => new TriviaClueDecisionInfo(1, "category", clue, "hi", TriviaClueDecision.Incorrect, 200);
        const players: SessionPlayers = { ann: new Player("1", "ann"), bob: new Player("2", "bob"), cat: new Player("3", "cat") };
        players.ann.clueDecisionInfo = getInfo(createClue(1));
        players.bob.clueDecisionInfo = getInfo(createClue(1));
        players.cat.clueDecisionInfo = getInfo(createClue(1, ""));

        assert.equal(packPlayers(players).clues.length, 2);
        assert.equal(send(players).cat.clueDecisionInfo?.clue.answer, "");
    });

    test("eight players fit into one packet", () => {
        const names = ["ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal"];
        const players = Object.fromEntries(
            names.map((name, i) => [
                `5f0c8a3e-1b2c-4d5e-8f90-aabbccddee0${i}`,
                Object.assign(new Player("f28d5b0d6f8be0da", name), { score: 1200, state: PlayerState.PromptBuzz })
            ])
        );
        // that's 1500 bytes at most, and some of those are only about where it's going
        assert.ok(JSON.stringify(packPlayers(players)).length < 1300);
    });
});
