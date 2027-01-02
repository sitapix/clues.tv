import assert from "node:assert/strict";
import { describe, type TestContext, test } from "node:test";

import {
    getEnumName,
    HostServerSocket,
    PLACEHOLDER_TRIVIA_ROUND,
    packPlayers,
    Player,
    PlayerResponseType,
    PlayerSocket,
    PlayerState,
    type ServerEvent,
    type ServerEventArgs,
    type ServerEventHandler,
    type ServerEventHandlers,
    ServerSocket,
    SessionAnnouncement,
    type SessionPlayers,
    SessionState,
    type SignaturePath,
    TriviaClueBonus,
    TriviaClueDecision,
    TriviaClueDecisionInfo,
    TriviaGameSettingsPreset,
    TriviaRound
} from "clues-shared";

import { ClockSync } from "../client/src/misc/clock-sync";
import { getCurrentHelpTopicID, getHelpSections, type HelpAudience, HelpTopicID } from "../client/src/misc/help-topics";
import { BuzzTimer } from "../client/src/session/buzz-timer";
import {
    createWagerInput,
    eraseDigit,
    getSliderStep,
    getWagerAmount,
    moveCursor,
    selectWager,
    snapToSlider,
    stepSlider,
    typeDigit,
    type WagerInput
} from "../client/src/misc/wager-input";
import { getClueView } from "../client/src/session/clue-view";
import { clearResponseDraft, getResponseDraft, ResponseSender } from "../client/src/session/response-draft";
import { SessionSnapshotBuilder } from "../client/src/session/session-snapshot";

function createBuilder() {
    const builder = new SessionSnapshotBuilder();
    const handlers: ServerEventHandlers = builder.handlers;

    const send = <E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>) => {
        const handler: ServerEventHandler<E> | undefined = handlers[event];
        assert.ok(handler);
        handler(...args);
    };

    return { builder, send };
}

describe("session snapshot", () => {
    test("the prompt, spotlight and players all arrive together", () => {
        const { builder, send } = createBuilder();
        send(ServerSocket.UpdateSession, packPlayers({ ann: new Player("1", "ann") }), SessionState.ClueResponse, "ann", "first");
        assert.equal(builder.snapshot.sessionState, SessionState.ClueResponse);
        assert.equal(builder.snapshot.spotlightResponderID, "ann");
        assert.equal(builder.snapshot.responseWindowID, "first");
        assert.equal(builder.snapshot.sessionPlayers.ann.name, "ann");
    });

    test("an announcement stays until the next update, unless it's told to leave right away", () => {
        const { builder, send } = createBuilder();

        send(HostServerSocket.ShowAnnouncement, SessionAnnouncement.StartRound);
        send(HostServerSocket.HideAnnouncement, false);
        assert.equal(builder.snapshot.announcement, SessionAnnouncement.StartRound);
        send(ServerSocket.UpdateSession, packPlayers({}), SessionState.Lobby, "", "");
        assert.equal(builder.snapshot.announcement, undefined);

        // a new announcement isn't the one that was on its way out
        send(HostServerSocket.ShowAnnouncement, SessionAnnouncement.StartRound);
        send(HostServerSocket.HideAnnouncement, false);
        send(HostServerSocket.ShowAnnouncement, SessionAnnouncement.FinalClue);
        send(ServerSocket.UpdateSession, packPlayers({}), SessionState.Lobby, "", "");
        assert.equal(builder.snapshot.announcement, SessionAnnouncement.FinalClue);

        send(HostServerSocket.HideAnnouncement, true);
        assert.equal(builder.snapshot.announcement, undefined);
    });

    test("the last clue's answer never shows up on a new clue, but a refresh doesn't hide it", () => {
        const { builder, send } = createBuilder();
        send(ServerSocket.SelectClue, 0, 0);
        send(HostServerSocket.RevealClueDecision, true);

        send(ServerSocket.SelectClue, 0, 0);
        assert.ok(builder.snapshot.showCorrectAnswer);
        send(ServerSocket.SelectClue, 0, 1);
        assert.ok(!builder.snapshot.showCorrectAnswer);
    });

    test("one clue at a time keeps the board and earlier snapshots intact", () => {
        const { builder, send } = createBuilder();
        const round = TriviaRound.clone(PLACEHOLDER_TRIVIA_ROUND);
        round.categories.length = 1;
        round.categories[0].clues.length = 2;
        const [first, second] = round.categories[0].clues;
        send(ServerSocket.UpdateTriviaRound, round);
        send(ServerSocket.UpdateTriviaClue, 0, 0, { ...first, completed: true });
        send(ServerSocket.SelectClue, 0, 0);
        const before = builder.snapshot.triviaRound!;
        assert.ok(!before.completed);

        send(ServerSocket.UpdateTriviaClue, 0, 1, { ...second, completed: true, answer: "" });
        const after = builder.snapshot.triviaRound!;
        assert.ok(after.completed && after.categories[0].completed);
        assert.equal(after.categories[0].clues[0].question, "");
        assert.equal(after.categories[0].clues[0].answer, "");
        assert.equal(after.categories[0].clues[1].question, second.question);
        assert.equal(after.categories[0].clues[1].answer, "");
        assert.equal(before.categories[0].clues[0].answer, first.answer);
        assert.ok(!before.categories[0].clues[1].completed);
    });

    test("live typing only replaces the responder in the latest snapshot", () => {
        const { builder, send } = createBuilder();
        send(ServerSocket.UpdateSession, packPlayers({ ann: new Player("1", "ann"), bob: new Player("2", "bob") }), SessionState.ClueResponse, "ann", "first");
        const before = builder.snapshot.sessionPlayers;
        send(HostServerSocket.UpdatePlayerResponses, "ann", { [PlayerResponseType.Clue]: "hi", [PlayerResponseType.Wager]: 0 });
        assert.equal(builder.snapshot.sessionPlayers.ann.responses[PlayerResponseType.Clue], "hi");
        assert.equal(builder.snapshot.sessionPlayers.bob, before.bob);
        assert.equal(before.ann.responses[PlayerResponseType.Clue], "");
    });

    test("signatures survive every other update", () => {
        const { builder, send } = createBuilder();
        const stroke: SignaturePath = { drawMode: true, strokeColor: "white", strokeWidth: 6, paths: [{ x: 1, y: 2 }] };
        send(ServerSocket.UpdatePlayerSignatures, { ann: { imageBase64: "image", canvasPath: [stroke] } });
        send(ServerSocket.UpdateSession, packPlayers({ ann: new Player("1", "ann") }), SessionState.Lobby, "", "");
        assert.equal(builder.snapshot.sessionPlayers.ann.signatureImageBase64, "image");

        // only whoever drew it gets the strokes, so an update without them doesn't mean they're gone
        send(ServerSocket.UpdatePlayerSignatures, { ann: { imageBase64: "new image" } });
        assert.equal(builder.snapshot.sessionPlayers.ann.signatureImageBase64, "new image");
        assert.deepEqual(builder.snapshot.sessionPlayers.ann.signatureCanvasPath, [stroke]);
    });

    test("new settings mean that there's a new preview on its way", () => {
        const { builder, send } = createBuilder();
        send(HostServerSocket.UpdateGamePreview, ["things"]);
        send(HostServerSocket.UpdateGameSettingsPreset, TriviaGameSettingsPreset.Party);
        assert.equal(builder.snapshot.gamePreviewCategoryNames, undefined);
        send(HostServerSocket.UpdateGamePreview, []);
        assert.deepEqual(builder.snapshot.gamePreviewCategoryNames, []);
        send(HostServerSocket.UpdateGamePreview, null);
        assert.equal(builder.snapshot.gamePreviewCategoryNames, undefined);
    });
});

describe("clue view", () => {
    function createSession(sessionState: SessionState, spotlightResponderID = "") {
        const triviaRound = TriviaRound.clone(PLACEHOLDER_TRIVIA_ROUND);
        triviaRound.categories[0].clues[0].bonus = TriviaClueBonus.None;

        const sessionPlayers: SessionPlayers = { ann: new Player("1", "ann"), bob: new Player("2", "bob") };
        const decide = (playerID: string, decision: TriviaClueDecision, clueIndex = 0) => {
            const category = triviaRound.categories[0];
            sessionPlayers[playerID].clueDecisionInfo = new TriviaClueDecisionInfo(
                category.id,
                category.name,
                category.clues[clueIndex],
                "",
                decision,
                200,
                false
            );
        };

        return {
            session: { announcement: undefined, sessionState, spotlightResponderID, sessionPlayers, triviaRound, categoryIndex: 0, clueIndex: 0 },
            decide
        };
    }

    test("decisions only count for the clue they belong to", () => {
        const { session, decide } = createSession(SessionState.ClueTossup);
        decide("ann", TriviaClueDecision.Incorrect, 1);
        assert.equal(getClueView(session).getDecision(session.sessionPlayers.ann), undefined);
        assert.ok(getClueView(session).canStillBuzz("ann"));

        decide("ann", TriviaClueDecision.Incorrect);
        assert.ok(getClueView(session).getDecision(session.sessionPlayers.ann));
        assert.ok(!getClueView(session).canStillBuzz("ann"));
        assert.ok(getClueView(session).canStillBuzz("bob"));
    });

    test("the buzzer stays for as long as there's a chance to use it", () => {
        for (const [state, canStillBuzz] of [
            [SessionState.Lobby, false],
            [SessionState.PromptClueSelection, false],
            [SessionState.ReadingClueSelection, false],
            [SessionState.ReadingClue, true],
            [SessionState.ClueTossup, true]
        ] as const) {
            assert.equal(getClueView(createSession(state).session).canStillBuzz("bob"), canStillBuzz, getEnumName(SessionState, state));
        }

        const { session, decide } = createSession(SessionState.ReadingClueDecision, "ann");
        decide("ann", TriviaClueDecision.Incorrect);
        assert.ok(getClueView(session).canStillBuzz("bob"));

        // ...which could end because of a reversal
        decide("ann", TriviaClueDecision.Correct);
        assert.ok(!getClueView(session).canStillBuzz("bob"));
        assert.ok(!getClueView({ ...session, spotlightResponderID: "" }).canStillBuzz("bob"), "time ran out");
    });

    test("the last clue is only shown while the next one is being picked", () => {
        const { session } = createSession(SessionState.PromptClueSelection);
        const clue = session.triviaRound.categories[0].clues[0];

        clue.question = "This is a question";
        clue.completed = false;
        assert.ok(!getClueView(session).isLastClue, "a new round, where nothing's been played yet");

        clue.completed = true;
        assert.ok(getClueView(session).isLastClue);
        assert.ok(!getClueView({ ...session, sessionState: SessionState.ReadingClue }).isLastClue);

        clue.question = "";
        assert.ok(!getClueView(session).isLastClue, "someone who just reconnected doesn't know what it said");
    });

    test("the board is open while a clue is being picked, and until everyone's seen which one it was", () => {
        const { session } = createSession(SessionState.PromptClueSelection);
        const getBoard = (changes: { sessionState?: SessionState; announcement?: SessionAnnouncement }) => {
            const { isBoardOpen, isShowingPick } = getClueView({ ...session, ...changes });
            return { isBoardOpen, isShowingPick };
        };

        assert.deepEqual(getBoard({}), { isBoardOpen: true, isShowingPick: false });
        assert.deepEqual(getBoard({ sessionState: SessionState.ReadingClueSelection }), { isBoardOpen: true, isShowingPick: true });
        assert.deepEqual(
            getBoard({ sessionState: SessionState.ReadingClueSelection, announcement: SessionAnnouncement.ClueBonusWager }),
            { isBoardOpen: false, isShowingPick: false },
            "a bonus covers the board"
        );
        assert.deepEqual(getBoard({ announcement: SessionAnnouncement.StartRound }), { isBoardOpen: false, isShowingPick: false });
        assert.deepEqual(getBoard({ sessionState: SessionState.ReadingClue }), { isBoardOpen: false, isShowingPick: false });
    });

    test("nobody finds out how a score changed until it's revealed", () => {
        const { session, decide } = createSession(SessionState.WaitingForClueDecision, "ann");
        const getChange = (sessionState: SessionState, spotlightResponderID = "ann") =>
            getClueView({ ...session, sessionState, spotlightResponderID }).getScoreChange("ann");

        decide("ann", TriviaClueDecision.Correct);
        assert.equal(getChange(SessionState.WaitingForClueDecision), 0);
        assert.equal(getChange(SessionState.ReadingClueDecision), 200);
        assert.equal(getChange(SessionState.PromptClueSelection, ""), 200);

        decide("ann", TriviaClueDecision.Incorrect);
        assert.equal(getChange(SessionState.ReadingClueDecision), -200);
        assert.equal(getChange(SessionState.WaitingForClueDecision, "bob"), -200, "everyone already saw this one");

        decide("ann", TriviaClueDecision.NeedsMoreDetail);
        assert.equal(getChange(SessionState.ReadingClueDecision), 0);

        // the final decisions are revealed one player at a time
        session.triviaRound.categories[0].clues[0].bonus = TriviaClueBonus.AllWager;
        decide("ann", TriviaClueDecision.Correct);
        assert.equal(getChange(SessionState.ReadingClueDecision, "bob"), 0);
        assert.equal(getChange(SessionState.ReadingClueDecision, "ann"), 200);
    });

    test("nobody buzzes in for a bonus, or while they're answering", () => {
        const { session } = createSession(SessionState.ClueResponse, "ann");
        assert.ok(!getClueView(session).canStillBuzz("ann"));
        assert.ok(getClueView(session).canStillBuzz("bob"));

        session.sessionPlayers.bob.state = PlayerState.PromptClueResponse;
        assert.ok(!getClueView(session).canStillBuzz("bob"));

        session.sessionPlayers.bob.state = PlayerState.Idle;
        session.triviaRound.categories[0].clues[0].bonus = TriviaClueBonus.AllPlay;
        assert.ok(!getClueView(session).canStillBuzz("bob"));
    });
});

describe("help", () => {
    const flags = [true, false];
    const audiences = flags.flatMap(isPlayer =>
        flags.flatMap(isJoined =>
            flags.flatMap(isSolo =>
                flags.flatMap(hasBigScreen => flags.map((isInCharge): HelpAudience => ({ isPlayer, isJoined, isSolo, hasBigScreen, isInCharge })))
            )
        )
    );

    const getTopics = (audience: HelpAudience) => getHelpSections(audience).flatMap(({ topics }) => topics);

    test("every topic has something to say, and is only there once", () => {
        for (const audience of audiences) {
            const topics = getTopics(audience);

            assert.equal(new Set(topics.map(({ id }) => id)).size, topics.length);
            assert.ok(topics.every(({ title, details }) => title && details.length && details.every(Boolean)));
        }
    });

    test("nobody hears about a big screen that isn't there", () => {
        for (const audience of audiences.filter(({ isJoined, hasBigScreen }) => isJoined && !hasBigScreen)) {
            assert.doesNotMatch(JSON.stringify(getTopics(audience)), /big screen|Fix score/);
        }
    });

    test("it opens to whatever's going on", () => {
        const getTopicID = (sessionState: SessionState, bonus?: TriviaClueBonus) => {
            const triviaRound = TriviaRound.clone(PLACEHOLDER_TRIVIA_ROUND);

            if (bonus !== undefined) {
                triviaRound.categories[0].clues[0].bonus = bonus;
            }

            const { snapshot } = createBuilder().builder;
            const index = bonus === undefined ? -1 : 0;
            return getCurrentHelpTopicID(sessionState, getClueView({ ...snapshot, sessionState, triviaRound, categoryIndex: index, clueIndex: index }));
        };

        assert.equal(getTopicID(SessionState.Lobby), HelpTopicID.Basics);
        assert.equal(getTopicID(SessionState.PromptClueSelection), HelpTopicID.Picking);
        // the last clue doesn't matter anymore once they're picking the next one
        assert.equal(getTopicID(SessionState.PromptClueSelection, TriviaClueBonus.Wager), HelpTopicID.Picking);
        assert.equal(getTopicID(SessionState.ClueTossup, TriviaClueBonus.None), HelpTopicID.Buzzing);
        assert.equal(getTopicID(SessionState.ClueResponse, TriviaClueBonus.None), HelpTopicID.Answering);
        assert.equal(getTopicID(SessionState.ReadingClueDecision, TriviaClueBonus.None), HelpTopicID.WrongCall);
        assert.equal(getTopicID(SessionState.WagerResponse, TriviaClueBonus.Wager), HelpTopicID.WildWager);
        assert.equal(getTopicID(SessionState.ClueResponse, TriviaClueBonus.AllPlay), HelpTopicID.AllPlay);
        assert.equal(getTopicID(SessionState.WagerResponse, TriviaClueBonus.AllWager), HelpTopicID.FinalClue);
    });
});

test("quick edits share an update and locking in replaces any pending edit", t => {
    t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
    t.after(clearResponseDraft);
    const sent: string[][] = [];
    const sender = new ResponseSender("first", (...args) => sent.push(args));
    sender.edit("m", 5000);
    sender.edit("me", 5000);
    sender.edit("mer", 5000);
    assert.deepEqual(sent, [[PlayerSocket.UpdateResponse, "m", "first"]]);
    t.mock.timers.tick(150);
    assert.deepEqual(sent[1], [PlayerSocket.UpdateResponse, "mer", "first"]);

    sender.edit("merc", 5000);
    sender.lockIn("mercury");
    assert.deepEqual(sent[2], [PlayerSocket.SubmitResponse, "mercury", "first"]);
    sender.edit("late edit", 5000);
    sender.lockIn("");
    t.mock.timers.tick(500);
    assert.equal(sent.length, 3);

    const back = new ResponseSender("first", (...args) => sent.push(args));
    back.flush();
    assert.deepEqual(sent[3], sent[2]);
    new ResponseSender("next", (...args) => sent.push(args)).flush();
    assert.equal(sent.length, 4);
});

test("the last letters before time runs out and an empty pass go out immediately", t => {
    t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 900 });
    t.after(clearResponseDraft);
    const sent: string[][] = [];
    const sender = new ResponseSender("last", (...args) => sent.push(args));
    sender.edit("a", 1000);
    sender.edit("ab", 1000);
    sender.lockIn("");
    assert.deepEqual(sent, [
        [PlayerSocket.UpdateResponse, "a", "last"],
        [PlayerSocket.UpdateResponse, "ab", "last"],
        [PlayerSocket.SubmitResponse, "", "last"]
    ]);
});

test("a locked draft survives a reconnect but not another prompt on the same clue", () => {
    const { builder, send } = createBuilder();
    const prompt = (windowID: string) => {
        send(ServerSocket.UpdateSession, packPlayers({}), SessionState.ClueResponse, "ann", windowID);
        return getResponseDraft(builder.snapshot.responseWindowID);
    };

    prompt("first");
    const sender = new ResponseSender(builder.snapshot.responseWindowID, () => {});
    sender.lockIn("mercury");
    assert.equal(prompt("first")?.response, "mercury");
    assert.equal(prompt("first")?.isLockedIn, true);
    assert.equal(prompt("more detail"), undefined);

    clearResponseDraft();
    assert.equal(getResponseDraft("first"), undefined);
});

describe("typing a wager", () => {
    const MAX_WAGER = 11237;

    // "<" is the delete key. anything that's more than they have is ignored
    const press = (input: WagerInput, keys: string) =>
        [...keys].reduce((current, key) => (key === "<" ? eraseDigit(current) : (typeDigit(current, key, MAX_WAGER) ?? current)), input);

    test("nothing isn't the same as $0", () => {
        assert.equal(getWagerAmount(createWagerInput()), undefined);
        assert.equal(getWagerAmount(press(createWagerInput(), "0")), 0);
        assert.equal(getWagerAmount(press(createWagerInput(), "5<")), undefined);
        assert.equal(getWagerAmount(press(createWagerInput(), "<")), undefined);
    });

    test("it never goes over the max", () => {
        assert.equal(typeDigit(press(createWagerInput(), "4000"), "0", MAX_WAGER), undefined);
        assert.equal(getWagerAmount(press(createWagerInput(), "11237")), MAX_WAGER);
        assert.equal(getWagerAmount(press(createWagerInput(), "11238")), 1123);
        assert.equal(getWagerAmount(press(createWagerInput(), "007")), 7);
    });

    test("one digit can be replaced without typing the rest again", () => {
        const erased = press(moveCursor(press(createWagerInput(), "4000"), 1), "<");
        assert.equal(erased.digits, "000");
        assert.deepEqual(press(erased, "5"), { digits: "5000", cursor: 1, isReplacing: false, isSelected: false });
    });

    test("the cursor stays next to the same digit when a zero in front of it goes away", () => {
        const input = press(moveCursor(press(createWagerInput(), "4000"), 1), "<");
        assert.deepEqual(press(moveCursor(input, 3), "2"), { digits: "2", cursor: 1, isReplacing: false, isSelected: false });
        assert.equal(moveCursor(input, 99).cursor, 3);
        assert.equal(moveCursor(input, -1).cursor, 0);
    });

    test("the next digit starts over after sliding, but deleting only takes one away", () => {
        const slid = createWagerInput("5500");
        assert.equal(getWagerAmount(press(slid, "3")), 3);
        assert.equal(getWagerAmount(press(slid, "<")), 550);
    });

    test("selecting all of it replaces or deletes all of it", () => {
        const selected = selectWager(press(createWagerInput(), "4000"));
        assert.equal(getWagerAmount(press(selected, "7")), 7);
        assert.equal(getWagerAmount(press(selected, "<")), undefined);
        assert.equal(selectWager(createWagerInput()).isSelected, false);
    });
});

test("a wager slider has round amounts, and it always gets to all of it", () => {
    assert.equal(snapToSlider(5230, 11237), 5000);
    assert.equal(snapToSlider(11000, 11237), 11000);
    assert.equal(snapToSlider(11100, 11237), 11237);
    assert.equal(snapToSlider(-50, 11237), 0);
    assert.equal(snapToSlider(99999, 11237), 11237);

    // from an odd amount, it's the next one that's round
    assert.equal(stepSlider(4210, 1, 11237), 4500);
    assert.equal(stepSlider(4210, -1, 11237), 4000);
    assert.equal(stepSlider(11000, 1, 11237), 11237);
    assert.equal(stepSlider(11237, -1, 11237), 11000);
    assert.equal(stepSlider(0, -1, 11237), 0);

    for (const maxWager of [0, 1, 7, 200, 1000, 2000, 23600, 150000, 987654]) {
        const step = getSliderStep(maxWager);
        assert.ok(step >= 1 && maxWager / step <= 30, `${maxWager}: ${step}`);
        assert.equal(snapToSlider(maxWager, maxWager), maxWager);
    }
});

test("a browser that blocks storage gets a replacement that works the same way", async () => {
    const names = ["localStorage", "sessionStorage"] as const;
    const originals = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));

    const workingStorage = { length: 0, setItem() {}, removeItem() {} };
    const getBlockedStorage = () => {
        throw new Error("The operation is insecure");
    };

    Object.defineProperty(globalThis, "localStorage", { get: getBlockedStorage, configurable: true });
    Object.defineProperty(globalThis, "sessionStorage", { value: workingStorage, configurable: true });

    try {
        await import("../client/src/misc/fake-storage");
        // there's nothing wrong with this one
        assert.equal(Reflect.get(globalThis, "sessionStorage"), workingStorage);

        const storage = Reflect.get(globalThis, "localStorage");
        assert.equal(storage.getItem("name"), null);
        assert.equal(storage.name, undefined);

        storage.name = "ann";
        assert.equal(storage.getItem("name"), "ann");
        storage.setItem("name", "bob");
        assert.equal(storage.name, "bob");
        assert.equal(storage.length, 1);
        storage.removeItem("name");
        assert.equal(storage.length, 0);
    } finally {
        names.forEach((name, i) => {
            const original = originals[i];
            Reflect.deleteProperty(globalThis, name);
            original && Object.defineProperty(globalThis, name, original);
        });
    }
});

describe("timing a buzz", () => {
    test("two phones can show red on different frames", t => {
        t.mock.timers.enable({ apis: ["Date"], now: 1000 });
        const ann = new BuzzTimer();
        const bob = new BuzzTimer();
        ann.schedule("first", 1000);
        bob.schedule("first", 1000);
        ann.recordFrame(1000, 0);
        t.mock.timers.tick(90);
        bob.recordFrame(1000, 0);

        // ann tapped first, but bob was quicker once he saw red
        t.mock.timers.tick(150);
        assert.equal(ann.getReactionTimeMs(), 240);
        t.mock.timers.tick(30);
        assert.equal(bob.getReactionTimeMs(), 180);
    });

    test("a stalled screen only gets a tenth of a second, and an early buzz gets no credit", t => {
        t.mock.timers.enable({ apis: ["Date"], now: 1150 });
        const timer = new BuzzTimer();
        timer.schedule("first", 1000);
        timer.recordFrame(1000, 0);
        assert.equal(timer.getReactionTimeMs(), 50);

        timer.schedule("after a miss", 2000);
        t.mock.timers.tick(1000);
        timer.recordFrame(2000, 2150);
        assert.equal(timer.getReactionTimeMs(), 150);
    });

    test("reconnecting and resuming keep the first frame, but a new window starts fresh", t => {
        t.mock.timers.enable({ apis: ["Date"], now: 1020 });
        const timer = new BuzzTimer();
        assert.equal(timer.getReactionTimeMs(), undefined);
        timer.schedule("first", 1000);
        timer.recordFrame(1000, 0);
        t.mock.timers.tick(1100);
        timer.schedule("first", 2000);
        timer.recordFrame(2000, 0);
        assert.equal(timer.getReactionTimeMs(), 100);

        timer.schedule("next", 2110);
        timer.recordFrame(2000, 0);
        assert.equal(timer.getReactionTimeMs(), 10, "a tap can beat the first frame");
    });
});

describe("the server's clock", () => {
    const SERVER_OFFSET_MS = 60000;

    // the server always answers right away, and then it takes this long for each answer to get here
    const syncWithDelays = (t: TestContext, delaysMs: number[]) => {
        t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
        const remainingMs = [...delaysMs];

        const clockSync = new ClockSync(callback => {
            const serverTimeMs = Date.now() + SERVER_OFFSET_MS;
            setTimeout(() => callback(serverTimeMs), remainingMs.shift() ?? 20);
        });

        const getErrorMs = () => Math.abs(clockSync.offsetMs - SERVER_OFFSET_MS);

        const run = (durationMs: number) => {
            for (let i = 0; i < durationMs; i += 10) {
                t.mock.timers.tick(10);
            }
        };

        return { clockSync, remainingMs, getErrorMs, run };
    };

    test("a slow answer while the page is loading doesn't make it late for the rest of the game", t => {
        const { clockSync, getErrorMs, run } = syncWithDelays(t, [1800, 1500, 1900]);
        clockSync.start();
        run(1800);
        assert.equal(getErrorMs(), 900);
        run(6000);
        assert.ok(getErrorMs() <= 10);
    });

    test("an answer that never gets here doesn't stop it from asking again", t => {
        const { clockSync, getErrorMs, run } = syncWithDelays(t, [60000]);
        clockSync.start();
        run(4000);
        assert.ok(getErrorMs() <= 10);
    });

    test("a slow connection right after waking up doesn't replace a good guess", t => {
        const { clockSync, remainingMs, getErrorMs, run } = syncWithDelays(t, []);
        clockSync.start();
        run(1000);
        assert.ok(getErrorMs() <= 10);

        remainingMs.push(1800, 1500);
        clockSync.check();

        for (let i = 0; i < 6; i++) {
            run(1000);
            assert.ok(getErrorMs() <= 10);
        }
    });
});
