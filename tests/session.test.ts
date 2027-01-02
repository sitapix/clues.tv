import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import {
    BotLevel,
    canReverseDecision,
    getEnumName,
    getNumRequiredReversalVotes,
    getNumReversalVoters,
    getPresetGameSettings,
    HostReaction,
    HostServerSocket,
    MAX_BOTS,
    NORMAL_GAME_SETTINGS,
    PauseReason,
    Player,
    PlayerResponseType,
    PlayerState,
    type ServerEvent,
    ServerSocket,
    SessionAnnouncement,
    type SessionPlayers,
    SessionState,
    SessionTimeoutType,
    TriviaCategory,
    TriviaClue,
    TriviaClueBonus,
    TriviaClueDecision,
    TriviaGame,
    TriviaGameSettings,
    TriviaGameSettingsPreset,
    TriviaRound,
    TriviaRoundSettings,
    TriviaRoundType,
    VoiceLineType,
    type PlayersUpdate
} from "clues-shared";

import "./no-services";
import { getClueDecision } from "../server/api-requests/clue-decision";
import { ActionWindow } from "../server/session/action-window";
import type { Audience } from "../server/session/audience";
import { BotBrain } from "../server/session/bot-brain";
import { chooseStrategicBonusWager, chooseStrategicFinalWager } from "../server/session/bot-wagers";
import { isSpoiler } from "../server/session/bots";
import { Broadcast } from "../server/session/broadcast";
import { createCheckpoint, getBoard, restoreGame, seatKey } from "../server/session/checkpoint";
import { ClueFlow, type JudgeResponse } from "../server/session/clue-flow";
import { GameFlow } from "../server/session/game-flow";
import { GamePreparation } from "../server/session/game-preparation";
import { HostReactions } from "../server/session/host-reactions";
import { getPublicPlayers, getPublicRound } from "../server/session/public-state";
import { overturnRuling, rule, voteToReverseRuling } from "../server/session/rulings";
import { COMING_BACK_DURATION_MS, Session } from "../server/session/session";
import { SessionTimers } from "../server/session/session-timers";
import { Stage } from "../server/session/stage";
import { chooseVoiceLine } from "../server/session/voice-lines";

console.log = () => {};

// ==================
// helpers
// ==================
let nextClueID = 1;

function createClue(bonus: TriviaClueBonus = TriviaClueBonus.None, value = 200) {
    const id = nextClueID++;
    const clue = TriviaClue.fromSchema({ id, category_id: 1, question: `question ${id}`, answer: `answer ${id}`, difficulty: 1, year: 2020 }, value, 0);
    clue.bonus = bonus;

    return clue;
}

function createCategory(...clues: TriviaClue[]) {
    return new TriviaCategory(nextClueID++, "things", clues);
}

function createRound(...categories: TriviaCategory[]) {
    return new TriviaRound(new TriviaRoundSettings(TriviaRoundType.Standard, categories.length, categories[0].clues.length, 200, {}), categories);
}

function createPlayers(...names: string[]): SessionPlayers {
    const players = Object.fromEntries(names.map(name => [name, new Player(`client-${name}`, name)]));

    for (const player of Object.values(players)) {
        player.responses[PlayerResponseType.Clue] = "something";
    }

    return players;
}

// ==================
// rulings
// ==================
describe("rulings", () => {
    const reverse = (players: SessionPlayers, responderID: string) =>
        Object.keys(players)
            .map(voterID => voteToReverseRuling(players, voterID, responderID))
            .some(Boolean);

    for (const { name, bonus, wager, correct, incorrect } of [
        { name: "a normal clue", bonus: TriviaClueBonus.None, wager: 0, correct: 200, incorrect: -200 },
        { name: "a wager", bonus: TriviaClueBonus.Wager, wager: 750, correct: 750, incorrect: -750 },
        { name: "an all play", bonus: TriviaClueBonus.AllPlay, wager: 0, correct: 200, incorrect: 0 }
    ]) {
        test(`reversing a ruling on ${name} is the same as having made the other one to begin with`, () => {
            for (const [decision, score, reversedScore] of [
                [TriviaClueDecision.Correct, correct, incorrect],
                [TriviaClueDecision.Incorrect, incorrect, correct]
            ] as const) {
                const players = createPlayers("ann", "bob");
                const clue = createClue(bonus);
                players.ann.responses[PlayerResponseType.Wager] = wager;

                rule(players.ann, createCategory(clue), clue, decision);
                assert.equal(players.ann.score, score);

                assert.ok(reverse(players, "ann"));
                assert.equal(players.ann.score, reversedScore);
                assert.equal(clue.correctClientIDs?.includes("client-ann"), decision === TriviaClueDecision.Incorrect);

                assert.ok(!reverse(players, "ann"), "only once");
                assert.equal(players.ann.score, reversedScore);
            }
        });
    }

    test("nobody gets to be vague twice in a row", () => {
        const { ann } = createPlayers("ann");
        const clue = createClue();
        const category = createCategory(clue);

        assert.equal(rule(ann, category, clue, TriviaClueDecision.NeedsMoreDetail), TriviaClueDecision.NeedsMoreDetail);
        assert.equal(ann.score, 0);
        assert.equal(rule(ann, category, clue, TriviaClueDecision.NeedsMoreDetail), TriviaClueDecision.Incorrect);
        assert.equal(ann.score, -200);
    });

    test("there's nothing to vote on if they didn't answer, but the host can still fix it", () => {
        const players = createPlayers("ann");
        const clue = createClue();
        players.ann.responses[PlayerResponseType.Clue] = "";
        rule(players.ann, createCategory(clue), clue, TriviaClueDecision.Incorrect);

        assert.ok(!canReverseDecision(players.ann.clueDecisionInfo!));
        assert.ok(!reverse(players, "ann"));
        assert.ok(overturnRuling(players.ann, clue.id));
    });

    test("the final wagers stand", () => {
        const players = createPlayers("ann");
        const clue = createClue(TriviaClueBonus.AllWager);
        rule(players.ann, createCategory(clue), clue, TriviaClueDecision.Incorrect);

        assert.ok(!canReverseDecision(players.ann.clueDecisionInfo!));
        assert.ok(!reverse(players, "ann"));
    });

    test("the host has the last word, even on the final wagers", () => {
        const { ann } = createPlayers("ann");
        const clue = createClue(TriviaClueBonus.AllWager);
        ann.score = 1000;
        ann.responses[PlayerResponseType.Wager] = 600;

        rule(ann, createCategory(clue), clue, TriviaClueDecision.Incorrect);
        assert.equal(ann.score, 400);

        assert.ok(!overturnRuling(ann, clue.id + 1), "the host was looking at a different clue");
        assert.equal(ann.score, 400);

        assert.ok(overturnRuling(ann, clue.id));
        assert.equal(ann.score, 1600);
        assert.ok(ann.clueDecisionInfo?.isReversal);

        assert.ok(overturnRuling(ann, clue.id), "misclicks can be undone");
        assert.equal(ann.score, 400);
        assert.ok(!ann.clueDecisionInfo?.isReversal);
    });

    test("there's nothing to overturn while someone still has to be more specific", () => {
        const { ann } = createPlayers("ann");
        const clue = createClue();
        rule(ann, createCategory(clue), clue, TriviaClueDecision.NeedsMoreDetail);
        assert.ok(!overturnRuling(ann, clue.id));
        assert.equal(ann.score, 0);
    });

    test("it takes a majority of whoever's here", () => {
        assert.deepEqual([1, 2, 3, 4, 5].map(getNumRequiredReversalVotes), [1, 2, 2, 3, 3]);

        const players = createPlayers("ann", "bob", "cat");
        const clue = createClue();
        rule(players.ann, createCategory(clue), clue, TriviaClueDecision.Incorrect);

        assert.ok(!voteToReverseRuling(players, "spectator", "ann"));
        assert.ok(!voteToReverseRuling(players, "ann", "ann"));
        assert.ok(!voteToReverseRuling(players, "ann", "ann"));
        assert.ok(voteToReverseRuling(players, "bob", "ann"));
    });

    test("everyone who said the same thing in an all play shares one vote", () => {
        const { Correct, Incorrect } = TriviaClueDecision;
        const answers = { ann: "sylvia plath", bob: "Sylvia Plath!", cat: "plath", dan: "angelou", eve: "" };

        const play = (bonus: TriviaClueBonus) => {
            const players = createPlayers(...Object.keys(answers));
            const clue = createClue(bonus);

            for (const [name, answer] of Object.entries(answers)) {
                players[name].responses[PlayerResponseType.Clue] = answer;
                rule(players[name], createCategory(clue), clue, answer === "plath" ? Correct : Incorrect);
            }

            return { players, getScores: () => Object.values(players).map(player => player.score) };
        };

        const { players, getScores } = play(TriviaClueBonus.AllPlay);
        assert.ok(!voteToReverseRuling(players, "ann", "ann"));
        assert.ok(!voteToReverseRuling(players, "ann", "bob"), "nobody gets to vote twice by voting for someone else who said it");
        assert.ok(!voteToReverseRuling(players, "cat", "bob"));
        assert.ok(voteToReverseRuling(players, "dan", "ann"));
        assert.deepEqual(getScores(), [200, 200, 200, 0, 0]);

        // only one player can get a normal clue right
        const normal = play(TriviaClueBonus.None);
        for (const voterID of ["ann", "bob", "cat"]) {
            voteToReverseRuling(normal.players, voterID, "ann");
        }
        assert.deepEqual(normal.getScores(), [200, -200, 200, -200, -200]);
    });
});

// ==================
// host reactions
// ==================
test("the host notices streaks, comebacks and lead changes", () => {
    const { Correct, Incorrect } = TriviaClueDecision;
    const players = createPlayers("ann", "bob");
    const reactions = new HostReactions();

    const playClue = (name: string, decision: TriviaClueDecision, value: number, bonus: TriviaClueBonus = TriviaClueBonus.None) => {
        const clue = createClue(bonus, value);
        players[name].responses[PlayerResponseType.Wager] = value;

        reactions.startClue(players);
        rule(players[name], createCategory(clue), clue, decision);
        reactions.finishClue(players, clue, 1000 /* bigWager */);

        return reactions.take()?.reaction;
    };

    assert.equal(playClue("ann", Correct, 200), undefined);
    assert.equal(playClue("ann", Correct, 200), undefined);
    assert.equal(playClue("ann", Correct, 200), HostReaction.Streak);
    assert.equal(playClue("bob", Incorrect, 400), undefined);
    assert.equal(playClue("bob", Correct, 600), HostReaction.BackInTheBlack);
    assert.equal(playClue("bob", Correct, 800), undefined, "bob took the lead, but the host just said something");
    assert.equal(playClue("ann", Correct, 1000), HostReaction.LeadChange);
    assert.equal(playClue("ann", Incorrect, 1600, TriviaClueBonus.Wager), HostReaction.BigWagerMiss, "too good to skip");
    assert.equal(reactions.take(), undefined, "the host only says it once");
});

// ==================
// game preparation
// ==================
describe("game preparation", () => {
    // every generated game waits for us to finish it
    function createPreparation() {
        const requests: { settings: TriviaGameSettings; finish: () => TriviaGame; fail: () => void }[] = [];

        const preparation = new GamePreparation(
            settings =>
                new Promise((resolve, reject) =>
                    requests.push({
                        settings,
                        finish: () => {
                            const game = new TriviaGame(settings, [createRound(createCategory(createClue()))]);
                            resolve(game);
                            return game;
                        },
                        fail: () => reject(new Error("not enough clues"))
                    })
                )
        );

        return { preparation, requests };
    }

    test("only the latest roll counts", async () => {
        const { preparation, requests } = createPreparation();

        const first = preparation.rollGame();
        preparation.usePreset(TriviaGameSettingsPreset.Normal);
        const second = preparation.rollGame();

        requests[1].finish();
        assert.equal(await second, true);
        requests[0].finish();
        assert.equal(await first, false);

        assert.equal((await preparation.takeGame())!.settings.difficulty, getPresetGameSettings(TriviaGameSettingsPreset.Normal).difficulty);
    });

    test("a custom game that takes too long doesn't replace the one that already started", async () => {
        const { preparation, requests } = createPreparation();

        const roll = preparation.rollGame();
        const normalGame = requests[0].finish();
        await roll;

        const custom = preparation.useCustomSettings(getPresetGameSettings(TriviaGameSettingsPreset.Party));
        assert.equal(await preparation.takeGame(), normalGame);

        requests[1].finish();
        assert.equal(await custom, false);
        assert.equal(preparation.preset, TriviaGameSettingsPreset.Party);
        assert.equal(preparation.previewCategoryNames, undefined);
    });

    test("custom settings that don't work out leave everything alone", async () => {
        const { preparation, requests } = createPreparation();

        const roll = preparation.rollGame();
        const custom = preparation.useCustomSettings(getPresetGameSettings(TriviaGameSettingsPreset.Party));

        requests[1].fail();
        await assert.rejects(custom);
        requests[0].finish();
        assert.equal(await roll, true);

        assert.equal(preparation.preset, TriviaGameSettingsPreset.Party);
        assert.deepEqual(preparation.previewCategoryNames, ["things"]);
    });

    test("starting waits for the game that's already on its way, and only happens once", async () => {
        const { preparation, requests } = createPreparation();
        const roll = preparation.rollGame();

        const taken = preparation.takeGame();
        assert.ok(preparation.isLocked);
        assert.equal(await preparation.takeGame(), undefined);

        const game = requests[0].finish();
        await roll;
        assert.equal(await taken, game);
        assert.equal(requests.length, 1);
        assert.ok(!preparation.isLocked);
    });

    test("playing again avoids whatever was already played", async () => {
        const playedCategoryIDs: number[][] = [];
        const preparation = new GamePreparation(async (settings, played) => {
            playedCategoryIDs.push([...played]);
            return new TriviaGame(settings, [createRound(createCategory(createClue()))]);
        });

        await preparation.rollGame();
        await preparation.rollGame();
        const game = await preparation.takeGame();
        await preparation.rollGame();

        assert.deepEqual(playedCategoryIDs, [[], [], [game!.rounds[0].categories[0].id]]);
    });

    test("a failed roll can be tried again", async () => {
        const { preparation, requests } = createPreparation();

        const roll = preparation.rollGame();
        requests[0].fail();
        await assert.rejects(roll);
        assert.deepEqual(preparation.previewCategoryNames, []);

        const taken = preparation.takeGame();
        await Promise.resolve();
        await new Promise(resolve => setImmediate(resolve));
        requests[1].fail();
        await assert.rejects(taken);
        assert.ok(!preparation.isLocked);
    });
});

// ==================
// anything that takes time
// ==================
describe("time", () => {
    beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000000 }));
    afterEach(() => mock.timers.reset());

    describe("action window", () => {
        const everyoneIsHere = () => true;

        test("opens early once everyone knows about it", () => {
            const window = new ActionWindow();
            window.schedule(SessionTimeoutType.BuzzWindow, 5000, ["ann", "bob"]);
            assert.equal(window.remainingMs, ActionWindow.MAX_OPEN_DELAY_MS + 5000 + ActionWindow.CLOSE_SLACK_MS);

            mock.timers.tick(100);
            window.confirm("ann", window.id);
            window.confirm("bob", "earlier window");
            assert.ok(!window.accelerate(everyoneIsHere), "bob confirmed the wrong window");

            // the slowest player decides how long everyone waits
            mock.timers.tick(700);
            window.confirm("bob", window.id);
            assert.ok(window.accelerate(everyoneIsHere));
            assert.equal(window.times.openTimeMs - Date.now(), 400 + ActionWindow.OPEN_SLACK_MS);
            assert.ok(!window.accelerate(everyoneIsHere), "only once");

            assert.ok(!window.isOpen);
            mock.timers.tick(650);
            assert.ok(window.isOpen);
        });

        test("everyone hears the real time right away if it's already known", () => {
            const window = new ActionWindow();
            const openTimeMs = Date.now() + 1200;
            window.schedule(SessionTimeoutType.BuzzWindow, 5000, ["ann", "slow"], openTimeMs);

            mock.timers.tick(100);
            window.confirm("ann", window.id);
            window.confirm("slow", window.id);
            assert.ok(!window.accelerate(everyoneIsHere), "there's no second message that could get lost");
            assert.equal(window.times.openTimeMs, openTimeMs);

            // it's too late to tell anyone about this one
            window.schedule(SessionTimeoutType.BuzzWindow, 5000, ["ann"], Date.now() + 100);
            assert.equal(window.times.openTimeMs, Date.now() + ActionWindow.MAX_OPEN_DELAY_MS);
        });

        test("one phone that's asleep doesn't hold up the whole room", () => {
            const window = new ActionWindow();
            window.schedule(SessionTimeoutType.BuzzWindow, 5000, ["ann", "asleep"]);
            mock.timers.tick(50);
            window.confirm("ann", window.id);
            assert.ok(!window.accelerate(everyoneIsHere));

            mock.timers.tick(1450);
            assert.ok(window.isOpen);
        });

        test("doesn't wait for anyone who's gone, and never opens later than planned", () => {
            const window = new ActionWindow();
            window.schedule(SessionTimeoutType.ResponseWindow, 5000, ["ann", "bob"]);
            window.confirm("ann", window.id);
            assert.ok(!window.accelerate(everyoneIsHere));

            const { openTimeMs } = window.times;
            mock.timers.tick(ActionWindow.MAX_OPEN_DELAY_MS - 100);
            assert.ok(!window.accelerate(playerID => playerID === "ann"));
            assert.equal(window.times.openTimeMs, openTimeMs);
        });

        test("nobody gets to claim more than their connection can explain", () => {
            const window = new ActionWindow();
            window.schedule(SessionTimeoutType.BuzzWindow, 5000, ["ann", "bob"]);

            mock.timers.tick(20);
            window.confirm("ann", window.id);
            mock.timers.tick(280);
            window.confirm("bob", window.id);
            window.accelerate(everyoneIsHere);
            mock.timers.tick(window.times.openTimeMs - Date.now() + 600);

            // someone's connection still belongs to them after they reconnect
            window.updatePlayerSocketID("ann", "ann2");

            assert.equal(window.getReactionTimeMs("ann2", 580), 580);
            assert.equal(window.getReactionTimeMs("ann2", 1), 480);
            assert.equal(window.getReactionTimeMs("bob", 1), 200);
            assert.equal(window.getReactionTimeMs("bob", 99999), 600);
            assert.equal(window.getReactionTimeMs("bob", "fast"), 600);
            assert.equal(window.getReactionTimeMs("stranger", 1), 500);
        });

        test("a perfectly timed buzz can look like it's early, but nothing else can", () => {
            const window = new ActionWindow();
            window.schedule(SessionTimeoutType.BuzzWindow, 5000, []);
            mock.timers.tick(ActionWindow.MAX_OPEN_DELAY_MS - ActionWindow.EARLY_TOLERANCE_MS - 1);
            assert.ok(!window.isOpenForBuzzing);
            mock.timers.tick(1);
            assert.ok(window.isOpenForBuzzing);
            assert.ok(!window.isOpen);
        });
    });

    test("paused timers pick up exactly where they left off", () => {
        const timers = new SessionTimers();
        const finished: SessionTimeoutType[] = [];
        const start = (type: SessionTimeoutType, durationMs: number) => timers.start(type, durationMs, () => finished.push(type));

        start(SessionTimeoutType.ReadingClue, 1000);
        mock.timers.tick(400);

        timers.pause();
        mock.timers.tick(100);
        timers.pause();
        start(SessionTimeoutType.Announcement, 200);
        mock.timers.tick(5000);
        assert.deepEqual(finished, []);
        assert.equal(timers.getElapsedMs(SessionTimeoutType.ReadingClue), 400);

        assert.equal(timers.resume(), 5100);
        mock.timers.tick(200);
        assert.deepEqual(finished, [SessionTimeoutType.Announcement]);
        assert.equal(timers.getElapsedMs(SessionTimeoutType.ReadingClue), 600);
        mock.timers.tick(399);
        assert.equal(finished.length, 1);
        mock.timers.tick(1);
        assert.deepEqual(finished, [SessionTimeoutType.Announcement, SessionTimeoutType.ReadingClue]);
    });

    describe("game flow", () => {
        class FakeAudience implements Audience {
            events: { event: ServerEvent; args: unknown[] }[] = [];

            toEveryone(event: ServerEvent, ...args: unknown[]) {
                this.events.push({ event, args });
            }
            toClients(_: string[], event: ServerEvent, ...args: unknown[]) {
                this.events.push({ event, args });
            }

            last(event: ServerEvent) {
                return this.events.filter(sent => sent.event === event).at(-1)?.args;
            }
        }

        // let anything that's waiting on a promise catch up
        const settle = () => new Promise(resolve => setImmediate(resolve));

        // two rounds. the first has a clue for each bonus that was asked for, plus one extra so that it isn't over yet
        function createGame(
            bonus: TriviaClueBonus = TriviaClueBonus.None,
            playerNames = ["ann", "bob"],
            judgeResponse: JudgeResponse = async (_, response) => response as TriviaClueDecision
        ) {
            const session = new Session("test", "host", "client-host");
            const audience = new FakeAudience();
            const game = new GameFlow(session, audience, judgeResponse);

            playerNames.forEach(name => game.joinAsPlayer(name, `client-${name}`, name));

            const rounds = [
                createRound(createCategory(createClue(bonus)), createCategory(createClue()), createCategory(createClue())),
                createRound(createCategory(createClue()), createCategory(createClue()))
            ];

            session.triviaGame = new TriviaGame(TriviaGameSettings.clone(NORMAL_GAME_SETTINGS), rounds);
            session.resetClueSelection();
            session.promptClueSelection();

            const selectClue = (categoryIndex: number) => game.selectClue(session.clueSelectorID, categoryIndex, 0);

            const skipUntil = async (condition: () => boolean) => {
                for (let i = 0; !condition(); i++) {
                    assert.ok(i < 100, `the game is stuck (state: ${getEnumName(SessionState, session.state)})`);
                    mock.timers.tick(500);
                    await settle();
                }
            };

            const openWindow = async (state: PlayerState, playerID: string) => {
                await skipUntil(() => session.players[playerID].state === state && session.actionWindow.isOpen);
            };

            const respond = async (playerID: string, response: string) => {
                await openWindow(PlayerState.PromptClueResponse, playerID);
                game.clue.submitResponse(playerID, response);
            };

            const buzzAndRespond = async (playerID: string, response: string) => {
                await openWindow(PlayerState.PromptBuzz, playerID);
                game.clue.buzz(playerID);
                await respond(playerID, response);
                await skipUntil(() => session.state === SessionState.ReadingClueDecision);
            };

            return { session, audience, game, rounds, selectClue, skipUntil, openWindow, respond, buzzAndRespond };
        }

        test("the game goes on when an incorrect decision is reversed right away", async () => {
            const { session, audience, game, selectClue, skipUntil, buzzAndRespond } = createGame();
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            assert.deepEqual(audience.last(HostServerSocket.RevealClueDecision), [false]);

            game.voteToReverseDecision("ann", "ann");
            game.voteToReverseDecision("bob", "ann");
            assert.equal(session.players.ann.score, 200);

            await skipUntil(() => session.displayingCorrectAnswer);
            assert.deepEqual(audience.last(HostServerSocket.RevealClueDecision), [true]);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            assert.equal(session.clueSelectorID, "ann");
        });

        // "Tigers" could be asking for anyone, unless the category says that it's about colleges
        test("the category counts when it's the only thing that says what the clue is about", async () => {
            const decisions: TriviaClueDecision[] = [];
            const { rounds, selectClue, buzzAndRespond } = createGame(undefined, ["ann"], async (clue, response, category) => {
                const decision = await getClueDecision(clue, response, category);
                decisions.push(decision);
                return decision;
            });

            const [category] = rounds[0].categories;
            category.name = "college nicknames";
            Object.assign(category.clues[0], { question: "Gators", answer: "Florida" });

            selectClue(0);
            await buzzAndRespond("ann", "florida state");
            assert.deepEqual(decisions, [TriviaClueDecision.Incorrect]);
        });

        test("the TV always has the answer by the time it hears that a clue is over", async () => {
            for (const decision of [TriviaClueDecision.Correct, TriviaClueDecision.Incorrect, undefined]) {
                const { audience, selectClue, skipUntil, buzzAndRespond, session } = createGame(TriviaClueBonus.None, ["ann"]);
                selectClue(0);

                if (decision) {
                    await buzzAndRespond("ann", decision);
                }
                await skipUntil(() => session.displayingCorrectAnswer);

                const answerIndex = audience.events.findLastIndex(({ event, args }) => event === HostServerSocket.RevealClueDecision && args[0]);
                const stateIndex = audience.events.findIndex(
                    ({ event, args }) => event === ServerSocket.UpdateSession && args[1] === SessionState.ReadingClueDecision
                );
                assert.ok(answerIndex >= 0 && answerIndex < stateIndex);
            }
        });

        // ann's wrong, and everyone else still has a chance
        async function createMiss() {
            const created = createGame(TriviaClueBonus.None, ["ann", "bob", "cat"]);
            created.selectClue(0);
            await created.buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await created.openWindow(PlayerState.PromptBuzz, "bob");

            const clueID = created.rounds[0].categories[0].clues[0].id;
            return { ...created, clueID, getScores: () => Object.values(created.session.players).map(player => player.score) };
        }

        test("a miss doesn't keep everyone else waiting for as long as the answer stays up", async () => {
            const { session, selectClue, skipUntil, buzzAndRespond } = createGame();
            session.voiceSpeed = 100; // the host picks a line at random, and some of them take longer than this
            selectClue(0);

            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            const missTimeMs = Date.now();
            await skipUntil(() => session.state === SessionState.ClueTossup);
            assert.ok(Date.now() - missTimeMs <= 2000);

            await buzzAndRespond("bob", TriviaClueDecision.Incorrect);
            const revealTimeMs = Date.now();
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            assert.ok(Date.now() - revealTimeMs >= 2500, "there's an answer to read");
        });

        test("a clue is over as soon as a reversal makes someone right about it", async () => {
            const { session, audience, game, skipUntil, getScores } = await createMiss();

            game.voteToReverseDecision("ann", "ann");
            assert.equal(session.state, SessionState.ClueTossup, "one vote isn't enough");
            game.voteToReverseDecision("bob", "ann");
            await settle();

            assert.ok(session.displayingCorrectAnswer);
            assert.deepEqual(audience.last(HostServerSocket.RevealClueDecision), [true]);
            assert.equal(game.clue.buzz("cat"), false, "it's too late for anyone else");

            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            assert.deepEqual(getScores(), [200, 0, 0]);
            assert.equal(session.clueSelectorID, "ann");
        });

        test("whoever's in the middle of answering doesn't gain or lose anything if someone before them was right", async () => {
            for (const didSubmit of [false, true]) {
                const { session, game, clueID, skipUntil, openWindow, getScores } = await createMiss();
                game.clue.buzz("bob");
                await openWindow(PlayerState.PromptClueResponse, "bob");
                game.clue.updateResponse("bob", TriviaClueDecision.Incorrect);

                if (didSubmit) {
                    game.clue.submitResponse("bob", TriviaClueDecision.Incorrect);
                    await settle();
                    assert.equal(session.state, SessionState.WaitingForClueDecision);
                }

                game.overturnRuling("ann", clueID);
                await skipUntil(() => session.state === SessionState.PromptClueSelection);
                assert.deepEqual(getScores(), [200, 0, 0]);
                assert.equal(session.clueSelectorID, "ann");
            }
        });

        test("a buzz that was already on its way doesn't count anymore either", async () => {
            const { session, game, clueID, skipUntil, getScores } = await createMiss();
            game.clue.buzz("bob");
            game.overturnRuling("ann", clueID);
            await settle();

            assert.ok(session.displayingCorrectAnswer);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            assert.deepEqual(getScores(), [200, 0, 0]);
        });

        test("a vote goes through once whoever it was waiting on is gone", async () => {
            const { session, game, selectClue, skipUntil, buzzAndRespond } = createGame(TriviaClueBonus.None, ["ann", "bob", "cat", "dan"]);
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            const clueID = session.players.ann.clueDecisionInfo?.clue.id;

            game.voteToReverseDecision("ann", "ann");
            game.voteToReverseDecision("bob", "ann");
            assert.equal(session.players.ann.score, -200, "it takes three out of four");

            game.disconnectPlayer("dan");
            mock.timers.tick(2000);
            await settle();
            assert.equal(session.players.ann.score, -200, "dan might be right back, and they might not agree");

            mock.timers.tick(4000);
            await settle();
            assert.equal(session.players.ann.score, 200);
            assert.equal(session.players.ann.clueDecisionInfo?.clue.id, clueID);
            assert.ok(session.players.ann.clueDecisionInfo?.isReversal);
        });

        // ann missed the first clue, and everyone's back at the board
        async function createVote(playerNames = ["ann", "bob", "cat"]) {
            const created = createGame(TriviaClueBonus.None, playerNames);
            const { session, selectClue, skipUntil, buzzAndRespond } = created;
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);

            const pass = async (durationMs: number) => {
                for (let i = 0; i < durationMs; i += 100) {
                    mock.timers.tick(100);
                    await settle();
                }
            };

            return { ...created, pass };
        }

        test("the next clue waits for a vote, and then it's whatever they picked last", async () => {
            const { session, audience, game, selectClue, pass } = await createVote();
            game.voteToReverseDecision("ann", "ann");
            assert.equal(audience.last(ServerSocket.UpdateWaitingPicker)?.[0], undefined, "they're still picking");

            selectClue(1);
            await pass(1000);
            assert.deepEqual(audience.last(ServerSocket.UpdateWaitingPicker), [session.clueSelectorID]);
            selectClue(2);
            await pass(8000);
            assert.equal(session.state, SessionState.PromptClueSelection);

            await pass(1500);
            assert.equal(session.state, SessionState.ReadingClueSelection);
            assert.equal(session.categoryIndex, 2);
            assert.equal(session.players.ann.score, -200);
            assert.deepEqual(audience.last(ServerSocket.UpdateWaitingPicker), [undefined]);
        });

        test("the next clue doesn't wait any longer once there are enough votes", async () => {
            const { session, game, selectClue, pass } = await createVote();
            game.voteToReverseDecision("ann", "ann");
            selectClue(1);
            await pass(1000);
            game.voteToReverseDecision("bob", "ann");
            await pass(1000);
            assert.equal(session.players.ann.score, 200);
            assert.equal(session.state, SessionState.PromptClueSelection, "everyone gets to see it first");

            await pass(2000);
            assert.equal(session.state, SessionState.ReadingClueSelection);
        });

        test("nobody has to wait if there isn't a vote", async () => {
            const { session, selectClue, pass } = await createVote();
            selectClue(1);
            await pass(100);
            assert.equal(session.state, SessionState.ReadingClueSelection);
        });

        // ann and then bob miss the same clue
        async function createTwoMisses() {
            const created = createGame(TriviaClueBonus.None, ["ann", "bob", "cat"]);
            const { session, selectClue, skipUntil, buzzAndRespond } = created;
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await buzzAndRespond("bob", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);

            const pass = async (durationMs: number) => {
                for (let i = 0; i < durationMs; i += 100) {
                    mock.timers.tick(100);
                    await settle();
                }
            };

            return { ...created, pass };
        }

        test("one vote going through doesn't cut off another one", async () => {
            const { session, game, selectClue, pass } = await createTwoMisses();
            game.voteToReverseDecision("ann", "ann");
            selectClue(1);
            await pass(5000);
            game.voteToReverseDecision("bob", "bob");
            game.voteToReverseDecision("cat", "ann");
            assert.equal(session.players.ann.score, 200);

            await pass(8000);
            assert.equal(session.state, SessionState.PromptClueSelection, "bob gets as much time as ann did");

            game.voteToReverseDecision("cat", "bob");
            assert.equal(session.players.bob.score, 200);
            await pass(3000);
            assert.equal(session.state, SessionState.ReadingClueSelection);
        });

        test("one person can't get more time by voting on everything", async () => {
            const { session, game, selectClue, pass } = await createTwoMisses();
            game.voteToReverseDecision("cat", "ann");
            selectClue(1);
            await pass(9000);
            game.voteToReverseDecision("cat", "bob");
            await pass(1500);
            assert.equal(session.state, SessionState.ReadingClueSelection);
        });

        test("one person can't keep holding up the game by themselves", async () => {
            const { session, game, selectClue, skipUntil, buzzAndRespond, pass } = await createVote();
            game.voteToReverseDecision("cat", "ann");
            await pass(5000);
            game.voteToReverseDecision("cat", "ann");
            selectClue(1);
            await pass(5200);
            assert.equal(session.state, SessionState.ReadingClueSelection, "voting again doesn't start over");

            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.displayingCorrectAnswer);
            game.voteToReverseDecision("cat", "ann");

            // this is the last clue, so it goes up by itself
            const revealTimeMs = Date.now();
            await skipUntil(() => session.currentAnnouncement === SessionAnnouncement.FinalClue);
            assert.ok(Date.now() - revealTimeMs < 9000);
        });

        test("the last clue waits for a vote too, even though nobody picks it", async () => {
            const { session, game, selectClue, skipUntil, buzzAndRespond, pass } = await createVote();
            selectClue(1);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.displayingCorrectAnswer);
            game.voteToReverseDecision("ann", "ann");
            await pass(9000);
            assert.equal(session.currentAnnouncement, undefined);

            game.voteToReverseDecision("bob", "ann");
            assert.equal(session.players.ann.score, 0);
            await pass(3000);
            assert.equal(session.currentAnnouncement, SessionAnnouncement.FinalClue);
        });

        test("a vote that starts while the last clue is being announced still counts", async () => {
            const { session, game, selectClue, skipUntil, buzzAndRespond, pass } = await createVote();
            selectClue(1);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.currentAnnouncement === SessionAnnouncement.FinalClue);
            game.voteToReverseDecision("ann", "ann");
            await pass(9000);
            assert.equal(session.currentAnnouncement, undefined);
            assert.equal(session.categoryIndex, 1, "the last clue hasn't started yet");

            game.voteToReverseDecision("bob", "ann");
            assert.equal(session.players.ann.score, 0);
            await pass(3000);
            assert.equal(session.categoryIndex, 2);
        });

        test("the host can still overturn a ruling after the next clue starts", async () => {
            const { session, game, rounds, selectClue, skipUntil, buzzAndRespond } = createGame();
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            selectClue(1);

            const { ann } = session.players;
            const clueID = rounds[0].categories[0].clues[0].id;
            assert.equal(ann.score, -200);
            assert.equal(ann.clueDecisionInfo, undefined);

            game.overturnRuling("ann", clueID);
            assert.equal(ann.score, 200);
            assert.equal(ann.clueDecisionInfo, undefined, "this clue is still up for grabs");
            assert.equal(session.getAppeal(), undefined);

            // that clue is over, so whoever's fixing this gets to see what the answer was
            const publicInfo = getPublicPlayers(session).ann.previousClueDecisionInfo;
            assert.equal(publicInfo?.clue.answer, rounds[0].categories[0].clues[0].answer);
            assert.ok(!publicInfo?.clue.correctClientIDs);

            game.overturnRuling("ann", clueID);
            assert.equal(ann.score, -200);
        });

        test("a new round starts with a random player among those tied for last", t => {
            const { session } = createGame(TriviaClueBonus.None, ["ann", "bob", "cat", "dan"]);
            const random = t.mock.method(Math, "random", () => 0);
            session.resetClueSelection();
            session.promptClueSelection(true);
            assert.equal(session.clueSelectorID, "ann");

            session.players.ann.score = 200;
            session.players.cat.score = -200;
            session.disconnectPlayer("cat");
            assert.equal(session.getLowestScorePlayerID(), "bob");
            random.mock.mockImplementation(() => 0.99);
            assert.equal(session.getLowestScorePlayerID(), "dan");
            session.players.dan.score = 100;
            assert.equal(session.getLowestScorePlayerID(), "bob");
        });

        test("a new connection keeps the pick, even when someone else could take it", async () => {
            const { session, game } = createGame();
            const selector = session.clueSelectorID;
            game.disconnectPlayer(selector);
            mock.timers.tick(100);
            game.joinAsPlayer("back", `client-${selector}`, selector);
            mock.timers.tick(COMING_BACK_DURATION_MS);
            await settle();

            assert.equal(session.clueSelectorID, "back");
            assert.ok(session.canSelectClue("back", 0, 0));
            assert.equal(Object.values(session.players).filter(player => player.state === PlayerState.PromptClueSelection).length, 1);
        });

        test("a connection lost during the reveal doesn't cost the winner their pick", async () => {
            const { session, game, selectClue, buzzAndRespond, skipUntil } = createGame();
            const winner = session.clueSelectorID === "ann" ? "bob" : "ann";
            selectClue(0);
            await buzzAndRespond(winner, TriviaClueDecision.Correct);
            game.disconnectPlayer(winner);
            game.updateVoiceDuration(session.currentVoiceLine, 0);
            await skipUntil(() => session.isWaitingForClueSelection);
            assert.equal(session.clueSelectorID, winner);

            game.joinAsPlayer("back", `client-${winner}`, winner);
            assert.ok(session.canSelectClue("back", 1, 0));
        });

        test("a player who leaves or gets kicked gives up their pick right away", () => {
            for (const howTheyGo of ["leave", "removePlayer"] as const) {
                const { session, game } = createGame();
                const selector = session.clueSelectorID;
                game[howTheyGo](selector);
                assert.notEqual(session.clueSelectorID, selector);
                assert.ok(session.canSelectClue(session.clueSelectorID, 0, 0));
            }
        });

        test("someone else gets to pick if whoever's turn it is isn't there", async () => {
            const { session, audience, game } = createGame(TriviaClueBonus.None, ["ann", "bob", "cat", "dan"]);
            const selector = session.clueSelectorID;
            game.disconnectPlayer(selector);
            mock.timers.tick(COMING_BACK_DURATION_MS - 1);
            await settle();
            assert.equal(session.clueSelectorID, selector);
            mock.timers.tick(100);
            await settle();
            assert.notEqual(session.clueSelectorID, selector);

            const pickers: string[] = [];
            for (let i = 0; i < 4 * 72; i++) {
                mock.timers.tick(500);
                await settle();
                if (pickers.at(-1) !== session.clueSelectorID) {
                    pickers.push(session.clueSelectorID);
                }
            }

            assert.equal(new Set(pickers.slice(0, 3)).size, 3);
            assert.equal(pickers[3], pickers[0]);
            assert.equal(Object.values(session.players).filter(player => player.state === PlayerState.PromptClueSelection).length, 1);
            assert.ok(audience.last(ServerSocket.NudgeClueSelector));

            game.selectClue(session.clueSelectorID, 0, 0);
            assert.ok(!session.isWaitingForClueSelection);
        });

        test("the last player here keeps their turn", async () => {
            const { session, game } = createGame();
            game.disconnectPlayer(session.clueSelectorID);
            mock.timers.tick(COMING_BACK_DURATION_MS + 100);
            await settle();
            const { clueSelectorID } = session;
            assert.ok(session.players[clueSelectorID].connected);

            for (let i = 0; i < 200; i++) {
                mock.timers.tick(500);
                await settle();
            }

            assert.equal(session.clueSelectorID, clueSelectorID);
            assert.equal(session.players[clueSelectorID].state, PlayerState.PromptClueSelection);
        });

        test("the last clue's answer is put away before the next clue", async () => {
            const { session, audience, selectClue, skipUntil, buzzAndRespond } = createGame();
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Correct);
            assert.deepEqual(audience.last(HostServerSocket.RevealClueDecision), [true]);

            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            selectClue(1);
            assert.deepEqual(audience.last(HostServerSocket.RevealClueDecision), [false]);
        });

        test("everyone gets a chance, and the answer only shows up once nobody's left", async () => {
            const { session, selectClue, skipUntil, respond, buzzAndRespond } = createGame();
            selectClue(0);

            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            assert.ok(!session.displayingCorrectAnswer);
            await buzzAndRespond("bob", TriviaClueDecision.NeedsMoreDetail);
            assert.ok(!session.displayingCorrectAnswer);

            await respond("bob", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.displayingCorrectAnswer);
            assert.deepEqual([session.players.ann.score, session.players.bob.score], [-200, -200]);
        });

        test("nobody can act before the window is open", async () => {
            const { session, game, selectClue, skipUntil } = createGame();
            selectClue(0);
            await skipUntil(() => session.state === SessionState.ClueTossup);

            assert.ok(!session.actionWindow.isOpen);
            game.clue.buzz("ann");
            assert.equal(session.buzzPlayerIDs.length, 0);
        });

        test("a ruling that's reversed after the round is over still belongs to its own clue", async () => {
            const { session, game, rounds, selectClue, skipUntil, buzzAndRespond } = createGame();
            rounds[0].setClueCompleted(1, 0);
            rounds[0].setClueCompleted(2, 0);
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Correct);
            await skipUntil(() => session.roundIndex === 1);

            game.voteToReverseDecision("ann", "ann");
            game.voteToReverseDecision("bob", "ann");
            assert.equal(session.players.ann.score, -200);
            assert.deepEqual(rounds[0].categories[0].clues[0].correctClientIDs, []);
            assert.ok(!rounds[1].categories.some(category => category.clues.some(clue => clue.correctClientIDs)));
        });

        test("players who leave in the middle of a clue are gone by the next one", async () => {
            const { session, game, selectClue, skipUntil, buzzAndRespond } = createGame(TriviaClueBonus.None, ["ann", "bob", "cat"]);
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Correct);

            game.leave("bob");
            assert.ok(session.players.bob, "not yet");
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            assert.deepEqual(Object.keys(session.players).sort(), ["ann", "cat"]);
        });

        test("an all play stays secret until every score can be saved", async () => {
            let finish!: (decision: TriviaClueDecision) => void;
            const lastRuling = new Promise<TriviaClueDecision>(resolve => {
                finish = resolve;
            });
            const { game, session, selectClue, respond, audience, skipUntil } = createGame(TriviaClueBonus.AllPlay, ["ann", "bob"], async (_, response) =>
                response === "second" ? lastRuling : TriviaClueDecision.Correct
            );
            selectClue(0);
            await respond("ann", "first");
            await respond("bob", "second");
            await settle();

            const answer = session.getCurrentClue()!.answer;
            const visible = () => JSON.stringify([audience.events, getPublicRound(session), getPublicPlayers(session)]).includes(answer);
            game.sync("host");
            game.sync("ann");
            assert.ok(!visible());
            assert.equal(createCheckpoint(game).playedCells.length, 0);
            assert.equal(session.players.ann.score, 0);

            const saves: ReturnType<typeof createCheckpoint>[] = [];
            game.onProgress = () => {
                assert.ok(!visible());
                saves.push(createCheckpoint(game));
            };
            finish(TriviaClueDecision.Correct);
            await skipUntil(() => session.displayingCorrectAnswer);
            assert.ok(visible());
            assert.equal(saves.length, 1);
            assert.equal(saves[0].playedCells.length, 1);
            assert.deepEqual(
                saves[0].players.map(player => player.score),
                [200, 200]
            );

            game.onProgress = () => {
                saves.push(createCheckpoint(game));
            };
            await skipUntil(() => session.isWaitingForClueSelection);
            assert.equal(saves.at(-1)?.clueSelectorClientID, session.players[session.clueSelectorID].clientID);
            assert.equal(saves.at(-1)?.isSelecting, true);
        });

        test("an all play is scored all at once", async () => {
            const { session, selectClue, skipUntil, openWindow, respond } = createGame(TriviaClueBonus.AllPlay);
            selectClue(0);
            await openWindow(PlayerState.PromptClueResponse, "ann");
            await respond("ann", TriviaClueDecision.Correct);
            assert.equal(session.state, SessionState.ClueResponse);
            await respond("bob", TriviaClueDecision.Incorrect);

            await skipUntil(() => session.state === SessionState.ReadingClueDecision);
            assert.deepEqual([session.players.ann.score, session.players.bob.score, session.spotlightResponderID], [200, 0, ""]);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
        });

        test("playing a clue never resends the board and typing only updates the live response", async () => {
            const { game, audience, selectClue, openWindow, skipUntil, session } = createGame();
            game.broadcast.round();
            selectClue(0);
            await openWindow(PlayerState.PromptBuzz, "ann");
            game.clue.buzz("ann");
            await openWindow(PlayerState.PromptClueResponse, "ann");
            const start = audience.events.length;
            game.clue.updateResponse("ann", "c");
            assert.deepEqual(
                audience.events.slice(start).map(({ event }) => event),
                [HostServerSocket.UpdatePlayerResponses]
            );
            game.clue.submitResponse("ann", TriviaClueDecision.Correct);
            await skipUntil(() => session.displayingCorrectAnswer);
            assert.equal(audience.events.filter(({ event }) => event === ServerSocket.UpdateTriviaRound).length, 1);
            const updates = audience.events.filter(({ event }) => event === ServerSocket.UpdateTriviaClue);
            assert.equal(updates.length, 3);
            assert.ok(updates.every(({ args }) => !("correctClientIDs" in (args[2] as TriviaClue))));
        });

        test("simultaneous responses stay on the server until it's time to show them", async () => {
            for (const bonus of [TriviaClueBonus.AllPlay, TriviaClueBonus.AllWager]) {
                const { game, session, audience, selectClue, openWindow } = createGame(bonus);
                session.players.ann.score = 500;
                selectClue(0);
                const isWager = bonus === TriviaClueBonus.AllWager;
                await openWindow(isWager ? PlayerState.PromptWager : PlayerState.PromptClueResponse, "ann");
                const start = audience.events.length;
                game.clue.updateResponse("ann", isWager ? "111" : "private");
                assert.equal(audience.events.length, start);
                const type = isWager ? PlayerResponseType.Wager : PlayerResponseType.Clue;
                assert.equal(getPublicPlayers(session, "ann").ann.responses[type], isWager ? 111 : "private");
                assert.equal(getPublicPlayers(session, "bob").ann.responses[type], isWager ? 0 : "");
            }
        });

        test("nobody ever finds out someone else's client ID, or the answer before it's revealed", async () => {
            const { session, audience, rounds, selectClue, skipUntil, buzzAndRespond } = createGame();
            const { answer } = rounds[0].categories[0].clues[0];
            const getPhoneAnswer = () => (audience.last(ServerSocket.UpdateTriviaClue)![2] as TriviaClue).answer;

            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);
            assert.ok(session.players.ann.clueDecisionInfo);
            assert.ok(!JSON.stringify(audience.events.filter(({ event }) => event === ServerSocket.UpdateSession)).includes(answer));
            assert.equal(getPhoneAnswer(), "", "bob can still answer");

            await buzzAndRespond("bob", TriviaClueDecision.Correct);
            assert.equal(getPhoneAnswer(), answer);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            assert.equal(getPublicPlayers(session).ann.clueDecisionInfo?.clue.answer, answer);

            const updates = audience.events.filter(({ event }) => event === ServerSocket.UpdateSession);
            assert.ok(updates.some(({ args }) => (args[0] as PlayersUpdate).players.ann.clueDecisionInfo));

            const everything = JSON.stringify(updates);
            assert.ok(!everything.includes("client-ann"));
        });

        test("nobody's phone gets the final answer while the last round's answer is still up", async () => {
            const { session, audience, rounds, selectClue, skipUntil, buzzAndRespond, openWindow, respond } = createGame();
            const finalClue = createClue(TriviaClueBonus.AllWager);
            session.triviaGame!.rounds.splice(0, 2, createRound(createCategory(rounds[0].categories[0].clues[0])), createRound(createCategory(finalClue)));

            const getAnswer = () => (audience.last(ServerSocket.UpdateTriviaClue)![2] as TriviaClue).answer;

            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Correct);
            assert.ok(session.displayingCorrectAnswer);

            await openWindow(PlayerState.PromptWager, "ann");
            assert.equal(getAnswer(), "");
            await respond("ann", TriviaClueDecision.Correct);
            assert.equal(getAnswer(), "");
            await skipUntil(() => session.displayingCorrectAnswer);
            assert.equal(getAnswer(), finalClue.answer);
        });

        test("someone can always play again from their phone", async () => {
            const { session, game } = createGame();
            const getStarters = () => Object.keys(session.players).filter(id => session.players[id].state === PlayerState.PromptStartGame);

            const starterID = session.gameStarterID;
            const otherID = starterID === "ann" ? "bob" : "ann";
            session.endGame();
            assert.deepEqual(getStarters(), [starterID]);

            // whoever asked for another game shouldn't have to wait for someone else to start it. this used to be random, so try it a few times
            for (let i = 0; i < 10; i++) {
                game.playAgain();
                assert.deepEqual(getStarters(), [starterID]);
                session.endGame();
            }

            game.disconnectPlayer(starterID);
            assert.deepEqual(getStarters(), [otherID]);

            game.playAgain();
            assert.deepEqual(getStarters(), [otherID]);
        });

        test("a new room starts with a party game, and playing again keeps whatever they picked", async () => {
            const { session, game } = createGame();
            assert.equal(session.preparation.preset, TriviaGameSettingsPreset.Party);

            session.preparation.usePreset(TriviaGameSettingsPreset.Normal);
            session.preparation.useClueYears(2000, 2005);
            session.endGame();
            game.playAgain();

            const { preset, settings } = session.preparation;
            assert.equal(preset, TriviaGameSettingsPreset.Normal);
            assert.deepEqual([settings.minClueYear, settings.maxClueYear], [2000, 2005]);
        });

        test("the host can fix the final clue after the game is over", async () => {
            const { session, audience, game, rounds, selectClue, skipUntil, respond, openWindow } = createGame(TriviaClueBonus.AllWager);
            session.triviaGame!.rounds.splice(0, 2, createRound(createCategory(rounds[0].categories[0].clues[0])));
            session.players.ann.score = 1000;
            session.players.bob.score = 1500;

            selectClue(0);
            for (const name of ["ann", "bob"]) {
                await openWindow(PlayerState.PromptWager, name);
                game.clue.submitResponse(name, "1000");
            }
            await respond("ann", TriviaClueDecision.Incorrect);
            await respond("bob", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.state === SessionState.GameOver);
            assert.deepEqual([session.players.ann.score, session.players.bob.score], [0, 500]);

            const clueID = session.players.ann.clueDecisionInfo!.clue.id;
            game.overturnRuling("ann", clueID);
            assert.equal(session.players.ann.score, 2000);
            assert.deepEqual(audience.last(HostServerSocket.UpdateAppeal)?.[0], session.getAppeal());
            assert.ok(session.getAppeal()?.isOverturned);

            // back to how it was, so there's nothing left to show
            game.overturnRuling("ann", clueID);
            assert.equal(session.players.ann.score, 0);
            assert.equal(audience.last(HostServerSocket.UpdateAppeal)?.[0], undefined);

            game.adjustScore("ann", 500);
            assert.equal(session.players.ann.score, 500);
            assert.equal(session.getCurrentLeader(), undefined, "it's a tie now");
        });

        test("the host reads symbols and Roman numerals the same way on the board and at clue selection", () => {
            const { session, rounds } = createGame();
            session.readingCategoryIndex = 0;
            session.categoryIndex = 0;
            session.clueIndex = 0;

            for (const [title, spoken] of [
                ["#", "hashtag"],
                ["*", "asterisk"],
                [">", "greater than"],
                ['"!"', "exclamation point"],
                ["@$&!", "at sign, dollar sign, ampersand, exclamation point"],
                ['"ii", sir!', "aye aye, sir!"],
                ["b__d", "B blank D"],
                ["11/30", "November thirtieth"],
                ["psych 101", "psych one oh 1"],
                ["let's hit highway 101", "let's hit highway 101"],
                ["vwllss flwrs", "vowelless flowers"],
                ["go ivth & rule", "go 4th & rule"],
                ["bush i & ii cabinet members", "Bush one & two cabinet members"],
                ["qe ii's pms", "Q.E. two's pms"],
                ["vi pack", "six pack"],
                ["the iii", "the third"],
                ['the "iv" league', "the I.V league"]
            ]) {
                rounds[0].categories[0].name = title;
                assert.ok(chooseVoiceLine(session, VoiceLineType.ReadCategoryName)?.includes(spoken));
                assert.equal(chooseVoiceLine(session, VoiceLineType.ReadClueSelection), `${spoken} for 200`);
                assert.equal(rounds[0].categories[0].name, title);
            }
        });

        test("the title sounds like aye aye, and the explanation spells the two letters", () => {
            const { session, rounds } = createGame();
            session.readingCategoryIndex = 0;
            rounds[0].categories[0].name = '"ii", sir!';
            const introduction = chooseVoiceLine(session, VoiceLineType.ReadCategoryName);
            assert.ok(introduction?.includes("aye aye, sir!"));
            assert.ok(introduction?.includes("I.I"));
        });

        test("the clue stays a puzzle and only the spoken reveal uses the reading that fits it", () => {
            const { session, rounds } = createGame();
            session.categoryIndex = 0;
            session.clueIndex = 0;
            const category = rounds[0].categories[0];
            const clue = category.clues[0];
            category.name = "roman numeral math";
            clue.question = "III cubed";
            clue.answer = "XXVII";

            assert.equal(chooseVoiceLine(session, VoiceLineType.ReadClue), "I.I.I cubed");
            assert.ok(chooseVoiceLine(session, VoiceLineType.ShowCorrectAnswer)?.includes("X.X.V.I.I"));
            assert.equal(clue.answer, "XXVII");

            category.name = "elements";
            clue.question = "This metal has the symbol Pb";
            clue.answer = "lead";
            assert.equal(chooseVoiceLine(session, VoiceLineType.ReadClue), "This metal has the symbol P.B");
            for (const type of [VoiceLineType.ShowCorrectAnswer, VoiceLineType.ShowCorrectAnswerAfterMiss, VoiceLineType.NobodyBuzzed]) {
                assert.ok(chooseVoiceLine(session, type)?.includes("led"));
            }
            assert.equal(clue.answer, "lead");
        });

        test("the host leaves Roman times for the players to work out", () => {
            const { session, rounds } = createGame();
            session.categoryIndex = 0;
            session.clueIndex = 0;
            const category = rounds[0].categories[0];
            category.name = "roman times";
            category.clues[0].question = "VII: XXX";
            category.clues[0].answer = "7:30";

            assert.equal(chooseVoiceLine(session, VoiceLineType.ReadClue), "V.I.I, colon, X.X.X");
            assert.equal(category.clues[0].question, "VII: XXX");
            assert.ok(chooseVoiceLine(session, VoiceLineType.ShowCorrectAnswer)?.includes("7:30"));
        });

        test("the host only says what's true", () => {
            const { session } = createGame();
            const announce = (announcement: SessionAnnouncement) => {
                session.currentAnnouncement = announcement;
                // these are random, so ask for plenty of them
                return Array.from({ length: 30 }, () => chooseVoiceLine(session, VoiceLineType.Announcement)).join("\n");
            };

            session.roundIndex = 1;
            assert.doesNotMatch(announce(SessionAnnouncement.StartRound), /ann|double|twice/, "both rounds are worth the same, and everyone's tied");

            session.players.bob.score = 400;
            assert.match(announce(SessionAnnouncement.StartRound), /bob/);
            session.triviaGame!.rounds[1].settings.clueValueStep = 400;
            assert.match(announce(SessionAnnouncement.StartRound), /double/);

            assert.match(announce(SessionAnnouncement.GameOver), /bob/);
            session.players.ann.score = 400;
            assert.doesNotMatch(announce(SessionAnnouncement.GameOver), /ann|bob/);
            assert.match(announce(SessionAnnouncement.GameOver), /tie/);

            // the only wild wager in the game is the last one too
            session.roundIndex = 0;
            session.wagerBonusCount = 1;
            assert.match(announce(SessionAnnouncement.ClueBonusWager), /last|final/);
            session.wagerBonusCount = 2;
            session.triviaGame!.rounds[1].categories.forEach(({ clues }) => (clues[0].bonus = TriviaClueBonus.Wager));
            assert.doesNotMatch(announce(SessionAnnouncement.ClueBonusWager), /last|final|one more/);
        });

        test("nobody waits around for a final clue that nobody can afford", async () => {
            const { session, audience, game, selectClue, skipUntil, respond } = createGame(TriviaClueBonus.AllWager);

            // every client confirms every window, whether or not they have anything to do with it
            const confirm = () => ["ann", "bob"].forEach(name => game.clue.confirmWindow(name, session.actionWindow.id));
            selectClue(0);

            const numWindows = () => audience.events.filter(({ event }) => event === ServerSocket.StartTimeout).length;
            const previousNumWindows = numWindows();
            await skipUntil(() => session.state === SessionState.WagerResponse);
            confirm();
            assert.equal(numWindows(), previousNumWindows + 1, "clients should only hear about this window once");

            const startTimeMs = Date.now();
            await skipUntil(() => session.state !== SessionState.WagerResponse);
            assert.ok(Date.now() - startTimeMs <= 4000);

            // they can still answer it for fun
            await respond("ann", TriviaClueDecision.Correct);
            await respond("bob", TriviaClueDecision.Incorrect);
            await skipUntil(() => session.players.ann.playedAlongCorrectly);
            assert.deepEqual([session.players.ann.score, session.players.bob.score, session.players.bob.playedAlongCorrectly], [0, 0, false]);

            await skipUntil(() => session.state === SessionState.PromptClueSelection);
        });

        // ==================
        // buzzing in
        // ==================
        test("the fastest buzz wins, even if it wasn't the first to arrive", async () => {
            const { session, game, selectClue, openWindow, skipUntil } = createGame();
            selectClue(0);

            // it takes 300ms to hear back from bob
            await skipUntil(() => session.state === SessionState.ClueTossup);
            game.clue.confirmWindow("ann", session.actionWindow.id);
            mock.timers.tick(300);
            game.clue.confirmWindow("bob", session.actionWindow.id);
            await openWindow(PlayerState.PromptBuzz, "ann");
            mock.timers.tick(session.actionWindow.times.openTimeMs + 600 - Date.now());

            assert.equal(game.clue.buzz("ann", 580), true);
            mock.timers.tick(100);
            assert.equal(game.clue.buzz("bob", 350), true);
            await skipUntil(() => session.state === SessionState.ClueResponse);
            assert.equal(session.spotlightResponderID, "bob");
            assert.equal(session.players.ann.tossupWeight, 1, "it wasn't a draw");
        });

        test("a buzz that's too close to call is a draw", () => {
            const { session } = createGame(TriviaClueBonus.None, ["ann", "bob", "cat"]);
            session.buzzPlayerIDs = ["ann", "bob", "cat"];
            session.buzzReactionTimesMs = { ann: 300, bob: 320, cat: 500 };
            session.players.ann.tossupWeight = 0;

            assert.equal(session.getFinalBuzzPlayerID(), "bob");
            assert.equal(session.players.bob.tossupWeight, 0.5);
            assert.equal(session.players.cat.tossupWeight, 1, "cat was never in the running");
        });

        // ==================
        // pausing
        // ==================
        test("a paused window moves by exactly as long as the pause, once every reason for it is gone", async () => {
            const { session, audience, game, selectClue, openWindow, skipUntil } = createGame();
            selectClue(0);
            await openWindow(PlayerState.PromptBuzz, "ann");
            const { openTimeMs } = session.actionWindow.times;

            game.setPaused(PauseReason.Manual, true);
            game.disconnectHost("host");
            assert.deepEqual(audience.last(ServerSocket.UpdatePaused), [PauseReason.HostDisconnected]);
            assert.equal(game.clue.buzz("ann"), false);

            mock.timers.tick(60000);
            await settle();
            game.setPaused(PauseReason.Manual, false);
            assert.ok(session.isPaused, "the host still isn't here");
            assert.equal(session.state, SessionState.ClueTossup);

            session.attemptReconnectHost("host2", "client-host");
            game.welcomeHost("host2");
            assert.ok(!session.isPaused);
            assert.equal(session.actionWindow.times.openTimeMs, openTimeMs + 60000);
            assert.equal(audience.last(ServerSocket.StartTimeout)![1], openTimeMs + 60000);

            assert.equal(game.clue.buzz("ann"), true);
            await skipUntil(() => session.state === SessionState.ClueResponse);
        });

        test("nothing happens while a game is paused, not even something that was already on its way", async () => {
            let decide = (_: TriviaClueDecision) => {};
            const { session, audience, game, selectClue, openWindow, skipUntil } = createGame(
                TriviaClueBonus.None,
                ["ann", "bob"],
                () => new Promise(resolve => (decide = resolve))
            );
            selectClue(0);
            await openWindow(PlayerState.PromptBuzz, "ann");
            game.clue.buzz("ann");
            await openWindow(PlayerState.PromptClueResponse, "ann");
            game.clue.submitResponse("ann", "");
            await skipUntil(() => session.state === SessionState.WaitingForClueDecision);

            game.setPaused(PauseReason.Manual, true);
            const numEvents = audience.events.length;
            mock.timers.tick(30000);
            await settle();
            decide(TriviaClueDecision.Correct);
            await settle();
            assert.equal(session.state, SessionState.WaitingForClueDecision);
            assert.equal(session.players.ann.score, 0);
            assert.equal(audience.events.length, numEvents);

            game.setPaused(PauseReason.Manual, false);
            await settle();
            assert.equal(session.state, SessionState.ReadingClueDecision);
            assert.equal(session.players.ann.score, 200);
        });

        test("a voice line that got cut off starts over", async () => {
            const { session, audience, game, selectClue, skipUntil } = createGame();
            const numVoiceLines = () => audience.events.filter(({ event }) => event === HostServerSocket.PlayVoice).length;
            selectClue(0);
            await skipUntil(() => session.state === SessionState.ReadingClue);
            const question = session.currentVoiceLine;

            // the host's screen was only gone for a moment, so they've already heard it
            let previousNumVoiceLines = numVoiceLines();
            game.disconnectHost("host");
            game.updateVoiceDuration(question, 0);
            mock.timers.tick(1000);
            session.attemptReconnectHost("host2", "client-host");
            game.welcomeHost("host2");
            assert.equal(numVoiceLines(), previousNumVoiceLines);
            assert.ok(!session.currentVoiceLineFinished, "it was cut off, it didn't finish");

            previousNumVoiceLines = numVoiceLines();
            game.setPaused(PauseReason.Manual, true);
            mock.timers.tick(100);
            game.setPaused(PauseReason.Manual, false);
            assert.equal(numVoiceLines(), previousNumVoiceLines + 1);
            assert.equal(audience.last(HostServerSocket.PlayVoice)![1], question);

            // it still finishes like it normally would
            game.updateVoiceDuration(question, 0);
            mock.timers.tick(1);
            await settle();
            assert.equal(session.state, SessionState.ClueTossup);
        });

        test("phones know when the buzzers open before the host is done reading", async () => {
            const { session, audience, game, selectClue, skipUntil } = createGame();
            selectClue(0);
            await skipUntil(() => session.state === SessionState.ReadingClue);

            const endTimeMs = Date.now() + 4000;
            game.updateVoiceDuration(session.currentVoiceLine, 4000);

            mock.timers.tick(4000 - ActionWindow.KNOWN_OPEN_LEAD_MS - 1);
            await settle();
            assert.equal(session.state, SessionState.ReadingClue);

            mock.timers.tick(1);
            await settle();
            assert.equal(session.state, SessionState.ClueTossup);
            assert.equal(audience.last(ServerSocket.StartTimeout)![1], endTimeMs);
            assert.ok(!session.canBuzz("ann"), "the host is still talking");

            // nothing about that changes once the host is done
            game.updateVoiceDuration(session.currentVoiceLine, 0);
            game.clue.confirmWindow("ann", session.actionWindow.id);
            game.clue.confirmWindow("bob", session.actionWindow.id);
            assert.equal(session.actionWindow.times.openTimeMs, endTimeMs);

            // time doesn't pass while it's paused
            game.setPaused(PauseReason.Manual, true);
            mock.timers.tick(5000);
            assert.ok(!session.canBuzz("ann"));
            game.setPaused(PauseReason.Manual, false);
            assert.equal(session.actionWindow.times.openTimeMs, endTimeMs + 5000);

            mock.timers.tick(ActionWindow.KNOWN_OPEN_LEAD_MS);
            assert.ok(session.canBuzz("ann"));
        });

        // the TV says how long the host needs in order to say that ann was wrong
        async function createAnnouncedMiss() {
            const created = createGame(TriviaClueBonus.None, ["ann", "bob", "cat"]);
            const { session, audience, game, selectClue, buzzAndRespond } = created;
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Incorrect);

            const openTimeMs = Date.now() + 2000 + ActionWindow.MIN_OPEN_DELAY_MS;
            game.updateVoiceDuration(session.currentVoiceLine, 2000);
            assert.deepEqual(audience.last(ServerSocket.StartTimeout)!.slice(0, 2), [SessionTimeoutType.BuzzWindow, openTimeMs]);
            assert.equal(session.state, SessionState.ReadingClueDecision, "everyone's still looking at what happened");

            return { ...created, openTimeMs, windowID: session.actionWindow.id };
        }

        test("after a miss, phones know when the buzzers open again while it's still on screen", async () => {
            const { session, game, openTimeMs, windowID } = await createAnnouncedMiss();

            // hearing that the host is done doesn't change anything
            game.updateVoiceDuration(session.currentVoiceLine, 0);
            mock.timers.tick(1999);
            await settle();
            assert.equal(session.state, SessionState.ReadingClueDecision);
            assert.ok(!session.canBuzz("bob"));

            mock.timers.tick(1);
            await settle();
            assert.equal(session.state, SessionState.ClueTossup);
            assert.equal(session.actionWindow.id, windowID);
            assert.equal(session.actionWindow.times.openTimeMs, openTimeMs);

            mock.timers.tick(ActionWindow.MIN_OPEN_DELAY_MS);
            assert.ok(session.canBuzz("bob"));
            assert.ok(!session.canBuzz("ann"), "only one chance each");
        });

        test("a pause moves buzzers that haven't opened yet", async () => {
            const { session, audience, game, openTimeMs } = await createAnnouncedMiss();
            game.setPaused(PauseReason.Manual, true);
            mock.timers.tick(5000);
            await settle();
            game.setPaused(PauseReason.Manual, false);
            assert.equal(audience.last(ServerSocket.StartTimeout)![1], openTimeMs + 5000);
            assert.equal(session.state, SessionState.ReadingClueDecision);
        });

        test("buzzers don't open again if it wasn't a miss after all", async () => {
            const { session, audience, game } = await createAnnouncedMiss();
            game.voteToReverseDecision("bob", "ann");
            game.voteToReverseDecision("cat", "ann");
            assert.equal(session.players.ann.score, 200);

            mock.timers.tick(2000);
            await settle();
            assert.ok(session.displayingCorrectAnswer);
            assert.ok(!session.canBuzz("bob"));

            const lastStart = audience.events.findLastIndex(({ event }) => event === ServerSocket.StartTimeout);
            const lastStop = audience.events.findLastIndex(({ event }) => event === ServerSocket.StopTimeout);
            assert.ok(lastStop > lastStart, "nobody's buzzer is waiting for it anymore");
        });

        test("nobody gets an answer box before the host is done reading an all play", async () => {
            const { session, game, selectClue, skipUntil } = createGame(TriviaClueBonus.AllPlay);
            selectClue(0);
            await skipUntil(() => session.state === SessionState.ReadingClue);
            game.updateVoiceDuration(session.currentVoiceLine, 4000);
            mock.timers.tick(3999);
            await settle();
            assert.equal(session.state, SessionState.ReadingClue);
        });

        test("skipping ahead while a game is paused doesn't bring back the old clue", async () => {
            const { session, game, selectClue, skipUntil } = createGame();
            selectClue(0);
            await skipUntil(() => session.state === SessionState.ReadingClue);

            game.setPaused(PauseReason.Manual, true);
            game.skipToRound(1);
            mock.timers.tick(60000);
            await settle();
            assert.equal(session.currentAnnouncement !== undefined, true, "the announcement is on hold too");

            game.setPaused(PauseReason.Manual, false);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            mock.timers.tick(60000);
            await settle();
            assert.equal(session.state, SessionState.PromptClueSelection);
            assert.equal(session.roundIndex, 1);
        });

        // ==================
        // what the host has to say
        // ==================
        test("the host calls on slow pickers, but only a couple of times", async () => {
            const { session, audience, game, selectClue, skipUntil, buzzAndRespond } = createGame();
            selectClue(0);
            await buzzAndRespond("ann", TriviaClueDecision.Correct);
            await skipUntil(() => session.state === SessionState.PromptClueSelection);

            const numVoiceLines = () => audience.events.filter(({ event }) => event === HostServerSocket.PlayVoice).length;
            const waitForNudges = async () => {
                const previousNumVoiceLines = numVoiceLines();
                for (let i = 0; i < 100; i++) {
                    mock.timers.tick(1000);
                    await settle();
                }
                return numVoiceLines() - previousNumVoiceLines;
            };

            // two for each of them, and one more every time that it's someone else's turn. after that, there's clearly nobody here
            const turns: ReturnType<typeof createCheckpoint>[] = [];
            game.onProgress = () => turns.push(createCheckpoint(game));
            assert.equal(await waitForNudges(), 6);
            assert.equal(await waitForNudges(), 0);
            assert.deepEqual(
                turns.map(turn => [turn.clueSelectorClientID, turn.isQuiet]),
                [
                    ["client-bob", false],
                    ["client-ann", true]
                ]
            );

            const online = new Map(["host", "ann", "bob"].map(id => [seatKey(`client-${id}`, id === "host"), id]));
            const restored = restoreGame(turns[1], getBoard(game), online, audience);
            restored.onProgress = () => turns.push(createCheckpoint(restored));
            assert.equal(restored.session.clueSelectorID, "ann");
            assert.equal(await waitForNudges(), 0, "waking the room doesn't wake the host");
            assert.equal(turns.length, 2);
            restored.close();

            game.disconnectPlayer("ann");
            mock.timers.tick(COMING_BACK_DURATION_MS + 100);
            await settle();
            assert.equal(session.clueSelectorID, "bob");

            // picking a clue puts an end to it. everything after this belongs to the clue
            game.disconnectPlayer("bob");
            game.joinAsPlayer("bob", "client-bob", "bob");
            selectClue(1);
            await skipUntil(() => session.state === SessionState.ClueTossup);
            const previousNumVoiceLines = numVoiceLines();
            mock.timers.tick(6000);
            await settle();
            assert.equal(numVoiceLines(), previousNumVoiceLines);
        });

        test("the host only mentions a decision that's taking a while", async () => {
            for (const [delayMs, isMentioned] of [
                [2000, false],
                [4000, true]
            ] as const) {
                const { session, audience, game, selectClue, openWindow, skipUntil } = createGame(
                    TriviaClueBonus.None,
                    ["ann", "bob"],
                    () => new Promise(resolve => setTimeout(() => resolve(TriviaClueDecision.Correct), delayMs))
                );

                selectClue(0);
                await openWindow(PlayerState.PromptBuzz, "ann");
                game.clue.buzz("ann");
                await openWindow(PlayerState.PromptClueResponse, "ann");
                game.clue.submitResponse("ann", "");
                await skipUntil(() => session.state === SessionState.WaitingForClueDecision);

                const { length } = audience.events;
                await skipUntil(() => session.state === SessionState.ReadingClueDecision);
                const voiceLines = audience.events.slice(length).filter(({ event }) => event === HostServerSocket.PlayVoice);
                assert.equal(voiceLines.length, isMentioned ? 2 : 1);
            }
        });

        // ==================
        // removing players
        // ==================
        test("a removed player can't win, come back, or hold anyone up", async () => {
            const { session, game, selectClue, openWindow, skipUntil } = createGame(TriviaClueBonus.AllPlay, ["ann", "bob", "cat"]);
            session.players.cat.score = 5000;
            selectClue(0);
            await openWindow(PlayerState.PromptClueResponse, "ann");
            game.clue.submitResponse("ann", "");
            game.clue.submitResponse("bob", "");
            assert.equal(session.state, SessionState.ClueResponse);

            game.removePlayer("cat");
            await settle();
            assert.equal(session.state, SessionState.WaitingForClueDecision, "nobody waits for cat");
            assert.ok(session.players.cat.removed, "their score stays up");
            assert.ok(session.wasRemoved("client-cat"));
            assert.ok(!session.getSolventPlayerIDs().includes("cat"));

            await skipUntil(() => session.state === SessionState.PromptClueSelection);
            session.endGame();
            assert.ok(!session.players.cat);
        });

        // ==================
        // losing a connection
        // ==================
        test("a phone that loses its connection for a moment still gets to answer", async () => {
            const { session, game, selectClue, openWindow, respond } = createGame(TriviaClueBonus.AllPlay);
            selectClue(0);
            await openWindow(PlayerState.PromptClueResponse, "ann");
            game.clue.updateResponse("ann", "half an ans");
            await respond("bob", TriviaClueDecision.Incorrect);

            game.disconnectPlayer("ann");
            mock.timers.tick(3000);
            await settle();
            assert.equal(session.state, SessionState.ClueResponse);

            game.joinAsPlayer("ann-2", "client-ann", "ann");
            mock.timers.tick(3000);
            await settle();
            assert.equal(session.players["ann-2"].state, PlayerState.PromptClueResponse);
            assert.equal(session.players["ann-2"].responses[PlayerResponseType.Clue], "half an ans");

            await respond("ann-2", TriviaClueDecision.Correct);
            await settle();
            assert.equal(session.state, SessionState.WaitingForClueDecision);
        });

        test("nobody waits for a phone that isn't coming back", async () => {
            const { session, game, selectClue, openWindow, respond } = createGame(TriviaClueBonus.AllPlay);
            selectClue(0);
            await openWindow(PlayerState.PromptClueResponse, "ann");
            await respond("bob", TriviaClueDecision.Incorrect);

            game.disconnectPlayer("ann");
            mock.timers.tick(5100);
            await settle();
            assert.equal(session.state, SessionState.WaitingForClueDecision);
        });

        test("a phone that went to sleep during a break has a moment to wake up", async () => {
            const { session, game, selectClue, openWindow, respond } = createGame(TriviaClueBonus.AllPlay);
            selectClue(0);
            await openWindow(PlayerState.PromptClueResponse, "ann");
            await respond("bob", TriviaClueDecision.Incorrect);

            game.setPaused(PauseReason.Manual, true);
            game.disconnectPlayer("ann");
            mock.timers.tick(60 * 60 * 1000);
            await settle();
            game.setPaused(PauseReason.Manual, false);
            await settle();
            assert.equal(session.state, SessionState.ClueResponse);

            mock.timers.tick(5100);
            await settle();
            assert.equal(session.state, SessionState.WaitingForClueDecision);
        });

        test("nobody waits for a wager from someone who's gone", async () => {
            for (const howTheyGo of ["leave", "removePlayer"] as const) {
                for (const isAlreadyWagering of [false, true]) {
                    const { session, game, rounds, selectClue, openWindow, skipUntil } = createGame(TriviaClueBonus.Wager, ["ann", "bob", "cat"]);
                    const { clueSelectorID } = session;
                    selectClue(0);

                    if (isAlreadyWagering) {
                        await openWindow(PlayerState.PromptWager, clueSelectorID);
                    }

                    game[howTheyGo](clueSelectorID);
                    await settle();

                    // everyone else still gets to hear the clue, and what the answer was
                    let wasWagering = false;
                    await skipUntil(() => {
                        wasWagering ||= session.state === SessionState.WagerResponse;
                        return session.state === SessionState.ReadingClue;
                    });
                    assert.ok(!wasWagering);

                    await skipUntil(() => {
                        assert.notEqual(session.state, SessionState.ClueResponse, "they aren't here to answer it either");
                        return session.displayingCorrectAnswer;
                    });

                    await skipUntil(() => session.state === SessionState.PromptClueSelection);
                    assert.ok(rounds[0].categories[0].clues[0].completed);
                    assert.ok(session.players[session.clueSelectorID].connected);
                }
            }
        });

        test("whoever won still did if they leave before everyone else", async () => {
            const { session, game } = createGame();
            session.players.ann.score = 1000;
            session.endGame();

            game.leave("ann");
            assert.equal(session.players.ann.score, 1000);
            assert.ok(!session.players.ann.connected);
            assert.equal(session.gameStarterID, "bob");

            game.playAgain();
            assert.deepEqual(Object.keys(session.players), ["bob"]);
        });

        test("a clue can be played without the rest of the game", async () => {
            const session = new Session("test", "host", "client-host");
            const broadcast = new Broadcast(session, new FakeAudience());
            const stage = new Stage(session, broadcast, e => {
                throw e;
            });

            let numFinished = 0;
            const clue = new ClueFlow(session, broadcast, stage);

            session.connectPlayer("ann", "client-ann", "ann");
            session.triviaGame = new TriviaGame(TriviaGameSettings.clone(NORMAL_GAME_SETTINGS), [createRound(createCategory(createClue()))]);
            session.resetClueSelection();
            session.promptClueSelection();
            clue.play(0, 0).then(() => numFinished++);

            // nobody buzzes in
            for (let i = 0; !numFinished && i < 200; i++) {
                mock.timers.tick(500);
                await settle();
            }

            assert.equal(numFinished, 1);
            assert.ok(session.displayingCorrectAnswer);

            // whatever happens next isn't up to the clue
            mock.timers.tick(60000);
            await settle();
            assert.equal(numFinished, 1);
            assert.equal(session.state, SessionState.ReadingClueDecision);
        });

        // anything that interrupts a clue has to end it for good, no matter what it was waiting for
        for (const state of [
            SessionState.ReadingClue,
            SessionState.ClueTossup,
            SessionState.ClueResponse,
            SessionState.WaitingForClueDecision,
            SessionState.ReadingClueDecision
        ]) {
            test(`skipping ahead ends a clue for good (${getEnumName(SessionState, state)})`, async () => {
                const { session, game, selectClue, skipUntil, openWindow } = createGame();
                selectClue(0);

                if (state !== SessionState.ReadingClue) {
                    await openWindow(PlayerState.PromptBuzz, "ann");
                }
                if (state > SessionState.ClueTossup) {
                    game.clue.buzz("ann");
                    await openWindow(PlayerState.PromptClueResponse, "ann");
                }
                if (state > SessionState.ClueResponse) {
                    game.clue.submitResponse("ann", TriviaClueDecision.Correct);
                    await settle();
                }
                await skipUntil(() => session.state === state);

                const { score } = session.players.ann;
                game.skipToRound(1);
                await skipUntil(() => session.state === SessionState.PromptClueSelection);

                mock.timers.tick(60000);
                await settle();
                assert.equal(session.state, SessionState.PromptClueSelection);
                assert.equal(session.roundIndex, 1);
                assert.equal(session.players.ann.score, score);
            });
        }

        test("a request that fails after its clue is over doesn't interrupt the next one", async () => {
            const session = new Session("test", "host", "client-host");
            const audience = new FakeAudience();
            const stage = new Stage(session, new Broadcast(session, audience), () => assert.fail("nobody should hear about this"));

            let isFinished = false;
            let fail = (_: Error) => {};
            stage.run(() => stage.until(new Promise((_, reject) => (fail = reject))).finally(() => (isFinished = true)));

            stage.clear();
            fail(new Error("too late"));
            await settle();
            assert.ok(!isFinished);
        });

        test("nothing happens after a game is closed", async () => {
            const { session, audience, game, selectClue } = createGame();
            selectClue(0);
            game.close();

            const numEvents = audience.events.length;
            mock.timers.tick(60000);
            await settle();
            assert.equal(audience.events.length, numEvents);
            assert.equal(session.state, SessionState.GameOver);
        });

        describe("bots", () => {
            // the real thing, from the lobby to the end. the only person here never touches their phone unless they have to
            async function playGame(...levels: BotLevel[]) {
                const session = new Session("test", "host", "client-host");
                const game = new GameFlow(session, new FakeAudience(), async () => TriviaClueDecision.Incorrect);
                game.joinAsPlayer("ann", "client-ann", "ann");
                levels.forEach(level => assert.ok(game.bots.add(level)));

                await session.preparation.rollGame();
                assert.ok(await game.start("ann"));

                const seen = { buzzes: 0, selections: 0 };
                const botIDs = Object.keys(session.players).filter(playerID => session.players[playerID].botLevel);

                for (let i = 0; session.state !== SessionState.GameOver; i++) {
                    assert.ok(i < 60000, `the game is stuck (state: ${getEnumName(SessionState, session.state)})`);
                    mock.timers.tick(250);
                    await settle();

                    if (session.isWaitingForClueSelection && session.clueSelectorID === "ann") {
                        const round = session.getCurrentRound()!;
                        const categoryIndex = round.categories.findIndex(category => !category.completed);
                        game.selectClue(
                            "ann",
                            categoryIndex,
                            round.categories[categoryIndex].clues.findIndex(clue => !clue.completed)
                        );
                    }

                    seen.buzzes += session.buzzPlayerIDs.some(playerID => botIDs.includes(playerID)) ? 1 : 0;
                    seen.selections += botIDs.includes(session.clueSelectorID) ? 1 : 0;
                }

                return { session, seen, botIDs };
            }

            test("play a whole game without getting stuck", async () => {
                const { session, seen, botIDs } = await playGame(BotLevel.Easy, BotLevel.Medium, BotLevel.Hard);

                assert.ok(seen.buzzes > 0 && seen.selections > 0);
                assert.ok(botIDs.some(botID => session.players[botID].score !== 0));
                assert.equal(session.players.ann.score, 0);
            });

            // buzzes and answers need to come from this bot, and not just anyone
            async function openTossupWithBot(plan: { isCorrect: boolean; willBuzz: boolean }) {
                mock.method(BotBrain.prototype, "getPlan", () => plan);
                const table = createGame(TriviaClueBonus.None, ["ann"]);
                table.session.state = SessionState.Lobby;
                assert.ok(table.game.bots.add(BotLevel.Hard));
                const botID = Object.keys(table.session.players).find(playerID => table.session.players[playerID].botLevel)!;
                table.session.promptClueSelection();
                table.session.clueSelectorID = "ann";
                table.session.setPlayersIdle();
                table.session.players.ann.state = PlayerState.PromptClueSelection;
                table.selectClue(0);
                await table.skipUntil(() => table.session.state === SessionState.ClueTossup);
                return { ...table, botID };
            }

            afterEach(() => mock.restoreAll());

            test("say the right answer when they know it", async () => {
                const { session, skipUntil, botID } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                await skipUntil(() => !!session.players[botID].clueDecisionInfo);

                const { clue, response, decision } = session.players[botID].clueDecisionInfo!;
                assert.equal(response, session.getCurrentClue()!.answer);
                assert.equal(clue.id, session.getCurrentClue()!.id);
                assert.equal(decision, TriviaClueDecision.Correct);
                assert.equal(session.players[botID].score, 200);
            });

            test("type their answer one letter at a time", async () => {
                const { game, session, skipUntil, botID } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                const { answer } = session.getCurrentClue()!;
                const typed = new Set<string>();
                const getTyped = () => session.players[botID].responses[PlayerResponseType.Clue];

                await skipUntil(() => session.state === SessionState.ClueResponse);

                const typeUntil = async (condition: () => boolean) => {
                    for (let i = 0; !condition(); i++) {
                        assert.ok(i < 1000, "they never finished typing");
                        mock.timers.tick(10);
                        await settle();
                        typed.add(getTyped());
                    }
                };

                await typeUntil(() => getTyped().length >= 3);

                // nothing gets typed while the game is paused
                game.setPaused(PauseReason.Manual, true);
                const typedBeforePause = getTyped();
                mock.timers.tick(60000);
                assert.equal(getTyped(), typedBeforePause);
                game.setPaused(PauseReason.Manual, false);

                await typeUntil(() => session.state !== SessionState.ClueResponse);
                assert.ok(typed.has(answer.slice(0, 3)));
                assert.equal(getTyped(), answer);

                await skipUntil(() => !!session.players[botID].clueDecisionInfo);
                assert.equal(session.players[botID].clueDecisionInfo!.decision, TriviaClueDecision.Correct);
            });

            test("don't get credit for an answer they never finished", async () => {
                const { game, session, skipUntil, botID } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                await skipUntil(() => session.state === SessionState.ClueResponse && session.actionWindow.isOpen);
                game.clue.submitResponse(botID, session.getCurrentClue()!.answer.slice(0, 3));

                await skipUntil(() => !!session.players[botID].clueDecisionInfo);
                assert.equal(session.players[botID].clueDecisionInfo!.decision, TriviaClueDecision.Incorrect);
            });

            test("don't give away the answer to a clue that hasn't been played yet", () => {
                const [current, unplayed, played, later] = ["bromine", "chlorine", "nickel", "(the) krypton"].map(answer =>
                    Object.assign(createClue(), { question: "an element", answer })
                );
                played.completed = true;
                const game = { rounds: [createRound(createCategory(current, unplayed, played)), createRound(createCategory(later))] } as TriviaGame;

                assert.ok(isSpoiler(game, current, "chlorine"));
                assert.ok(isSpoiler(game, current, "krypton"), "later rounds count too");
                assert.ok(!isSpoiler(game, current, "nickel"), "everyone's already seen this one");
                assert.ok(!isSpoiler(game, current, "zinc"));
            });

            test("don't pick a clue while someone who's playing alone is still looking at the last one", async () => {
                const { game, session, skipUntil, botID } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                session.isSolo = true;
                await skipUntil(() => session.isWaitingForClueSelection);
                assert.equal(session.clueSelectorID, botID);

                game.setReviewingAnswer(true);
                mock.timers.tick(60000);
                await settle();
                assert.ok(session.isWaitingForClueSelection);
                assert.ok(session.players[botID].clueDecisionInfo, "it's not too late to overturn this");

                game.setReviewingAnswer(false);
                mock.timers.tick(1000);
                await settle();
                assert.ok(session.isWaitingForClueSelection, "they don't pick the moment it closes either");
                await skipUntil(() => !session.isWaitingForClueSelection);

                game.setReviewingAnswer(true);
                assert.ok(!session.isReviewingAnswer, "there's nothing to wait for anymore");
            });

            test("leave the answer up for longer in a solo game", async () => {
                for (const [isSolo, isStillUp] of [
                    [false, false],
                    [true, true]
                ]) {
                    const { session, skipUntil } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                    session.isSolo = isSolo;
                    session.voiceSpeed = 100; // the host picks a line at random, and some of them take longer than this
                    await skipUntil(() => session.displayingCorrectAnswer);
                    session.currentVoiceLineFinished = true;
                    const startTimeMs = Date.now();
                    await skipUntil(() => session.isWaitingForClueSelection);
                    assert.equal(Date.now() - startTimeMs > 4000, isStillUp);
                }
            });

            test("lose money when they guess wrong, and give everyone else a chance", async () => {
                const { session, skipUntil, botID } = await openTossupWithBot({ isCorrect: false, willBuzz: true });
                await skipUntil(() => session.players[botID].score === -200);
                await skipUntil(() => session.state === SessionState.ClueTossup);

                assert.equal(session.players.ann.state, PlayerState.PromptBuzz);
                assert.equal(session.players[botID].state, PlayerState.Idle);
            });

            test("stay quiet when they don't know", async () => {
                const { session, skipUntil } = await openTossupWithBot({ isCorrect: false, willBuzz: false });
                await skipUntil(() => session.state === SessionState.ReadingClueDecision);
                assert.deepEqual(session.previousResponderIDs, []);
            });

            test("never buzz in before the buzzers are open, or while the game is paused", async () => {
                const { game, session, skipUntil, botID } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                assert.equal(session.hasBuzzed(botID), false);

                game.setPaused(PauseReason.Manual, true);
                mock.timers.tick(60000);
                await settle();
                assert.equal(session.hasBuzzed(botID), false);

                game.setPaused(PauseReason.Manual, false);
                await skipUntil(() => session.previousResponderIDs.includes(botID));
            });

            test("wait for people to come back", async () => {
                const { game, session, skipUntil, botID } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                game.disconnectPlayer("ann");
                await skipUntil(() => session.isWaitingForClueSelection);
                assert.equal(session.clueSelectorID, botID);

                mock.timers.tick(60000);
                await settle();
                assert.ok(session.isWaitingForClueSelection);

                game.joinAsPlayer("ann-2", "client-ann", "ann");
                await skipUntil(() => !session.isWaitingForClueSelection);
            });

            test("don't take a clue selection away from someone who only lost their connection", async () => {
                const { game, session, skipUntil } = await openTossupWithBot({ isCorrect: false, willBuzz: false });
                await skipUntil(() => session.isWaitingForClueSelection);
                assert.equal(session.clueSelectorID, "ann");

                game.disconnectPlayer("ann");
                game.joinAsPlayer("ann-2", "client-ann", "ann");
                assert.equal(session.clueSelectorID, "ann-2");
                assert.equal(session.players["ann-2"].state, PlayerState.PromptClueSelection);
            });

            test("wait for everyone else to finish voting", async () => {
                const { game, session, botID, skipUntil } = await openTossupWithBot({ isCorrect: true, willBuzz: true });
                game.joinAsPlayer("bob", "client-bob", "bob");
                await skipUntil(() => session.isWaitingForClueSelection);
                assert.equal(session.clueSelectorID, botID);

                game.voteToReverseDecision("ann", botID);
                const { numVotes, isOverturned } = session.getAppeal()!;
                assert.deepEqual([numVotes, isOverturned], [1, false]);

                mock.timers.tick(10000);
                await settle();
                assert.ok(session.isWaitingForClueSelection);

                await skipUntil(() => !session.isWaitingForClueSelection);
            });

            test("don't count as people", async () => {
                const session = new Session("test", "host", "client-host");
                const game = new GameFlow(session, new FakeAudience());

                for (let i = 0; i < MAX_BOTS; i++) {
                    assert.ok(game.bots.add(BotLevel.Easy));
                }
                assert.equal(game.bots.add(BotLevel.Easy), false);
                assert.equal(new Set(Object.values(session.players).map(player => player.name)).size, MAX_BOTS);

                await session.preparation.rollGame();
                assert.equal(session.gameStarterID, "");
                assert.equal(await game.start("host"), false);

                game.joinAsPlayer("ann", "client-ann", "ann");
                assert.equal(session.gameStarterID, "ann");

                assert.equal(getNumReversalVoters(session.players), 1);
            });
        });
    });
});

// ==================
// bot wagers
// ==================
describe("bot wagers", () => {
    const situation = { maxWager: 10000, confidence: 0.5, boldness: 0.5, isLateInGame: false };
    const final = (score: number, ...opponentScores: number[]) => chooseStrategicFinalWager({ ...situation, score, maxWager: score, opponentScores });

    test("the leader covers whoever's in second", () => {
        assert.equal(final(10000, 8000, 3000), 6001);
    });

    test("a lead that nobody can catch stays that way", () => {
        assert.ok(20000 - final(20000, 8000) > 16000);
        assert.equal(final(16000, 8000), 0);
        assert.ok(final(5000) < 5000);
    });

    test("second place wins if the leader misses, when they're close enough", () => {
        const wager = final(9000, 10000);
        const leaderScoreAfterMiss = 10000 - (18000 - 10000 + 1);
        assert.ok(9000 - wager > leaderScoreAfterMiss);
    });

    test("anyone too far behind has to go for it", () => {
        assert.ok(5000 + final(5000, 9000) > 9000);
        assert.ok(final(2000, 10000) >= 1600);
    });

    test("everyone who's tied wagers everything", () => {
        assert.equal(final(5000, 5000), 5000);
    });

    test("a wager bonus is worth more in a good category", () => {
        const bonus = (confidence: number) => chooseStrategicBonusWager({ ...situation, score: 10000, opponentScores: [8000], confidence });
        assert.ok(bonus(0.8) > bonus(0.5) && bonus(0.5) > bonus(0.2));
    });

    test("it's risky to be behind, and riskier to lose a sure thing", () => {
        const late = { ...situation, isLateInGame: true, confidence: 0.3 };
        assert.ok(4000 + chooseStrategicBonusWager({ ...late, score: 4000, maxWager: 4000, opponentScores: [7000] }) > 7000);
        assert.ok(10000 - chooseStrategicBonusWager({ ...late, score: 10000, opponentScores: [4000] }) > 8000);
    });
});
