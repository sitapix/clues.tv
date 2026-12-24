import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
    AttemptReconnectResult,
    CheatSocket,
    ClientSocket,
    type ClueAppeal,
    getEnumName,
    HostServerSocket,
    HostSocket,
    PauseReason,
    type Player,
    type PlayerSignature,
    type PlayerSignatures,
    PlayerSocket,
    PlayerState,
    ServerSocket,
    type SessionPlayers,
    SessionState,
    type SessionTimeoutType,
    type TriviaRound
} from "jparty-shared";
import { io as connect, type Socket } from "socket.io-client";

import "./no-services";

// these tests run the real server, and play the game the same way that real clients do: over a socket
const PORT = 3999;

const sockets: Socket[] = [];

before(async () => {
    process.env.PORT = `${PORT}`;
    process.env.DEBUG_MODE = "true";

    console.log = () => {};
    await import("../server/controller");
});

after(() => {
    sockets.forEach(socket => socket.disconnect());
    setTimeout(() => process.exit(), 100).unref();
});

class Client {
    socket!: Socket;
    clientID = Math.random().toString(16).slice(2);
    sessionName = "";
    sessionState!: SessionState;
    players: SessionPlayers = {};
    round: TriviaRound | undefined;
    messages: string[] = [];
    canceled = false;
    numResponders = -1;
    preview: string[] | undefined;
    voiceLine = "";
    windowOpenTimeMs = 0;
    pauseReason: PauseReason | null | undefined;
    appeal: ClueAppeal | null | undefined;
    wasRemoved = false;

    constructor() {
        this.connect();
    }

    connect() {
        this.socket = connect(`http://localhost:${PORT}`, { forceNew: true, transports: ["websocket"] });
        sockets.push(this.socket);

        this.socket.on(ServerSocket.UpdateSessionName, name => (this.sessionName = name));
        this.socket.on(ServerSocket.UpdateSessionState, state => (this.sessionState = state));
        this.socket.on(ServerSocket.UpdateSessionPlayers, players => (this.players = players));
        this.socket.on(ServerSocket.UpdateTriviaRound, round => (this.round = round));
        this.socket.on(ServerSocket.Message, ({ message }) => this.messages.push(message));
        this.socket.on(ServerSocket.CancelGame, () => (this.canceled = true));
        this.socket.on(ServerSocket.UpdatePaused, reason => (this.pauseReason = reason));
        this.socket.on(ServerSocket.RemovedFromGame, () => (this.wasRemoved = true));
        this.socket.on(HostServerSocket.UpdateAppeal, appeal => (this.appeal = appeal));
        this.socket.on(HostServerSocket.UpdateNumSubmittedResponders, (_, total) => (this.numResponders = total));
        this.socket.on(HostServerSocket.UpdateGamePreview, names => (this.preview = names));
        this.socket.on(HostServerSocket.PlayVoice, (_, voiceLine) => (this.voiceLine = voiceLine));
        this.socket.on(ServerSocket.StartTimeout, (type: SessionTimeoutType, openTimeMs: number, _: number, windowID: number) => {
            this.windowOpenTimeMs = openTimeMs;
            this.socket.emit(PlayerSocket.ResponseWindowArrived, type, windowID, 0);
        });
    }

    get me(): Player {
        return this.players[this.socket.id!];
    }
}

async function until(condition: () => unknown, description: string, timeoutMs = 8000) {
    const deadlineMs = Date.now() + timeoutMs;

    while (!condition()) {
        if (Date.now() > deadlineMs) {
            throw new Error(`timed out waiting until: ${description}`);
        }

        await wait(10);
    }
}

const wait = (durationMs: number) => new Promise(resolve => setTimeout(resolve, durationMs));

async function createGame(...playerNames: string[]) {
    const host = new Client();
    host.socket.emit(HostSocket.Connect, host.clientID);
    await until(() => host.sessionName && host.preview?.length, "host has a session with a preview");

    const players: Client[] = [];
    for (const name of playerNames) {
        players.push(await joinGame(host, name));
    }

    return { host, players };
}

async function joinGame(host: Client, name: string) {
    const player = new Client();
    await player.socket.emitWithAck(PlayerSocket.Connect, host.sessionName, player.clientID, name).catch(() => {});
    return player;
}

function connectAndGetError(player: Client, sessionName: string, name: string) {
    return new Promise<string>(resolve => {
        player.socket.emit(PlayerSocket.Connect, sessionName, player.clientID, name, (_session: boolean, _name: boolean, message = "") => resolve(message));
    });
}

// skip through all of the talking until the condition is met
async function skipUntil(host: Client, condition: () => unknown, description: string) {
    const deadlineMs = Date.now() + 15000;

    while (!condition()) {
        if (Date.now() > deadlineMs) {
            throw new Error(`timed out skipping until: ${description} (state: ${getEnumName(SessionState, host.sessionState)})`);
        }

        host.socket.emit(CheatSocket.SkipTimeout);
        await wait(25);
    }
}

async function startGame(host: Client, players: Client[]) {
    await until(() => players.some(player => player.me?.state === PlayerState.PromptStartGame), "someone can start the game");
    const starter = players.find(player => player.me?.state === PlayerState.PromptStartGame)!;
    assert.equal(await starter.socket.emitWithAck(PlayerSocket.StartGame), true);
    await skipUntil(host, () => players.some(player => player.me?.state === PlayerState.PromptClueSelection), "someone can select a clue");
}

const getSelector = (players: Client[]) => players.find(player => player.me?.state === PlayerState.PromptClueSelection)!;

// keep selecting clues until we land on a normal one that everyone can buzz in on
async function openTossup(host: Client, players: Client[]) {
    for (let categoryIndex = 0; categoryIndex < 6; categoryIndex++) {
        await until(() => getSelector(players), "someone can select a clue");
        getSelector(players).socket.emit(PlayerSocket.SelectClue, categoryIndex, 0);

        let isTossup = false;
        await skipUntil(
            host,
            () => {
                isTossup = host.sessionState === SessionState.ClueTossup;
                return (
                    isTossup ||
                    (host.sessionState === SessionState.PromptClueSelection && getSelector(players) && host.round?.categories[categoryIndex].clues[0].completed)
                );
            },
            "clue is open"
        );

        if (isTossup) {
            await until(() => players.every(player => player.windowOpenTimeMs && Date.now() > player.windowOpenTimeMs + 20), "buzzers are live");
            return { categoryIndex, clueIndex: 0 };
        }
    }

    throw new Error("never found a normal clue");
}

// buzz in, and respond as soon as it's allowed
async function answer(player: Client, response: string) {
    player.socket.emit(PlayerSocket.Buzz);
    await until(() => player.me.state === PlayerState.PromptClueResponse, "they can respond");
    await until(() => Date.now() > player.windowOpenTimeMs + 20, "response window is open");

    if (response) {
        player.socket.emit(PlayerSocket.UpdateResponse, response);
    }

    player.socket.emit(PlayerSocket.SubmitResponse);
}

// every test plays in its own session, so they can all run at once (just like they would on a real server)
describe("game", { concurrency: true }, () => {
    test("joining", async () => {
        const {
            host,
            players: [ann]
        } = await createGame("ann");
        await until(() => host.players[ann.socket.id!], "host sees ann");

        const impostor = new Client();
        assert.match(await connectAndGetError(impostor, host.sessionName, "Ann"), /already named "Ann"/);
        assert.equal(Object.keys(host.players).length, 1);

        // names that exist on every JS object aren't sessions
        for (const name of ["constructor", "tostring", "nope"]) {
            const lost = new Client();
            assert.match(await connectAndGetError(lost, name, "bob"), /Couldn't find/);
            assert.deepEqual(lost.messages, [], "it's only shown once");
        }
    });

    test("names are kept the way they were typed", async () => {
        const { host, players } = await createGame("Renée O'Brien", "DJ McDonald");
        await until(() => players.every(player => host.players[player.socket.id!]), "everyone is here");
        assert.deepEqual(
            players.map(player => host.players[player.socket.id!].name),
            ["Renée O'Brien", "DJ McDonald"]
        );
    });

    test("a code can be checked without leaving a game", async () => {
        const { host } = await createGame("ann");
        const { host: otherHost } = await createGame();
        const check = (name: string) => otherHost.socket.emitWithAck(HostSocket.CheckSessionName, name);

        assert.match(host.sessionName, /^[b-df-hj-np-tv-xz]{4}$/);
        assert.equal(await check(host.sessionName.toUpperCase()), true);
        assert.equal(await check("nope"), false);
        const didSpectate = (name: string) =>
            new Promise<boolean>(resolve => otherHost.socket.emit(HostSocket.AttemptSpectate, name, otherHost.clientID, resolve));
        assert.equal(await didSpectate("nope"), false);
        assert.equal(otherHost.canceled, false);
        assert.equal(await didSpectate(host.sessionName), true);
    });

    test("practice buzzes light up a name in the lobby, and do nothing after that", async () => {
        const { host, players } = await createGame("ann", "bob");
        const buzzedIDs: string[] = [];
        host.socket.on(HostServerSocket.PracticeBuzz, playerID => buzzedIDs.push(playerID));

        players[1].socket.emit(PlayerSocket.PracticeBuzz);
        await until(() => buzzedIDs.length, "the host sees the buzz");
        assert.deepEqual(buzzedIDs, [players[1].socket.id]);

        await startGame(host, players);
        players[1].socket.emit(PlayerSocket.PracticeBuzz);
        await wait(100);
        assert.equal(buzzedIDs.length, 1);
    });

    test("clients only find out what they're allowed to know", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);

        for (const client of [host, ...players]) {
            const clues = client.round!.categories.flatMap(category => category.clues);
            assert.ok(clues.length && clues.every(clue => !clue.answer && !clue.question && !clue.bonus && clue.value > 0));
            assert.ok(Object.values(client.players).every(player => !players.some(({ clientID }) => clientID === player.clientID)));
        }

        const { categoryIndex, clueIndex } = await openTossup(host, players);
        assert.ok(host.round!.categories[categoryIndex].clues[clueIndex].answer);
        assert.ok(players[0].round!.categories[categoryIndex].clues[clueIndex].question);
        assert.equal(players[0].round!.categories[categoryIndex].clues[clueIndex].answer, "");
    });

    test("the category names can be skipped while testing", async () => {
        const { host, players } = await createGame("alice");
        await until(() => players[0].me?.state === PlayerState.PromptStartGame, "alice can start the game");
        assert.equal(await players[0].socket.emitWithAck(PlayerSocket.StartGame), true);
        await until(() => host.sessionState === SessionState.ReadingCategoryNames, "the category names are being read");

        host.socket.emit(CheatSocket.SkipCategoryNames);
        await until(() => players[0].me?.state === PlayerState.PromptClueSelection, "alice can select a clue", 1500);
    });

    test("the final clue is revealed one player at a time, from the lowest score up", async () => {
        const {
            host,
            players: [ann, bob, cat]
        } = await createGame("ann", "bob", "cat");
        const players = [ann, bob, cat];
        await startGame(host, players);

        [3, 1, 2].forEach((amount, index) => {
            for (let i = 0; i < amount; i++) {
                players[index].socket.emit(CheatSocket.AddMoney);
            }
        });

        const respond = async (state: PlayerState, responses: string[]) => {
            await skipUntil(host, () => players.every(player => player.me.state === state), getEnumName(PlayerState, state));
            await until(() => players.every(player => Date.now() > player.windowOpenTimeMs + 20), "window is open");
            players.forEach((player, index) => {
                player.socket.emit(PlayerSocket.UpdateResponse, responses[index]);
                player.socket.emit(PlayerSocket.SubmitResponse);
            });
        };

        ann.socket.emit(CheatSocket.SkipToRound3);
        await respond(PlayerState.PromptWager, ["300", "50", "200"]);

        // bob is wrong, cat is right, and ann is wrong. nobody should be able to see a response before its turn
        const steps: string[] = [];
        let leaks = 0;
        let spotlightID = "";
        let numRevealedDecisions = 0;
        let answerShownAfterFirstDecision = false;
        let numDecisionsWithAnswer = 0;
        host.socket.on(HostServerSocket.RevealClueDecision, (showCorrectAnswer: boolean) => (numDecisionsWithAnswer += showCorrectAnswer ? 1 : 0));
        cat.socket.on(ServerSocket.UpdateSpotlightResponderID, (id: string) => (spotlightID = id));
        cat.socket.on(ServerSocket.UpdateSessionPlayers, (sessionPlayers: SessionPlayers) => {
            const annSeenByCat = sessionPlayers[ann.socket.id!];
            if (
                cat.sessionState < SessionState.GameOver &&
                spotlightID !== ann.socket.id &&
                (annSeenByCat.responses[0] || annSeenByCat.responses[1] || annSeenByCat.clueDecisionInfo)
            ) {
                leaks++;
            }

            const responder = sessionPlayers[spotlightID];
            if (responder && cat.sessionState >= SessionState.WaitingForClueDecision && cat.sessionState <= SessionState.ReadingClueDecision) {
                const step = [responder.name, responder.responses[1], responder.responses[0], responder.score].join(" ");
                if (steps.at(-1) !== step) {
                    steps.push(step);

                    if (cat.sessionState === SessionState.ReadingClueDecision && ++numRevealedDecisions === 1) {
                        // bob was wrong, but the correct answer shows up anyway
                        setTimeout(() => (answerShownAfterFirstDecision = numDecisionsWithAnswer === 1), 10);
                    }
                }
            }
        });

        await respond(PlayerState.PromptClueResponse, ["incorrect", "incorrect", "correct"]);
        await until(() => host.sessionState === SessionState.WaitingForClueDecision, "nobody waits for the timer once everyone has answered", 1000);
        await skipUntil(host, () => host.sessionState === SessionState.GameOver, "game over");

        assert.equal(leaks, 0);
        assert.ok(answerShownAfterFirstDecision);
        assert.deepEqual(steps, [
            // cat already knows their own answer
            "bob 50  100",
            "bob 50 incorrect 100",
            "bob 50 incorrect 50",
            "cat 200 correct 200",
            "cat 200 correct 400",
            "ann 300  300",
            "ann 300 incorrect 300",
            "ann 300 incorrect 0"
        ]);
    });

    test("signatures can be edited and erased by whoever drew them", async () => {
        const {
            players: [alice, bob]
        } = await createGame("alice", "bob");

        const received: Record<string, PlayerSignature> = {};
        for (const [name, client] of Object.entries({ alice, bob })) {
            client.socket.on(ServerSocket.UpdatePlayerSignatures, (signatures: PlayerSignatures) => {
                received[name] = { ...received[name], ...signatures[alice.socket.id!] };
            });
        }

        const image = "data:image/png;base64,AAAA";
        const strokes = [{ drawMode: true, strokeColor: "white", strokeWidth: 6, paths: [{ x: 1, y: 2 }] }];

        alice.socket.emit(PlayerSocket.UpdateSignature, image, strokes);
        await until(() => received.alice?.canvasPath && received.bob, "both players receive the signature");

        assert.deepEqual(received.alice, { imageBase64: image, canvasPath: strokes });
        assert.deepEqual(received.bob, { imageBase64: image }, "nobody else needs the strokes");

        alice.socket.emit(PlayerSocket.UpdateSignature, "", []);
        await until(() => !received.bob.imageBase64 && !received.alice.canvasPath?.length, "the signature is erased");
        assert.deepEqual(alice.messages, []);

        alice.socket.emit(PlayerSocket.UpdateSignature, "https://example.com/image.png", strokes);
        await until(() => alice.messages.length, "anything other than an image is rejected");
    });

    test("only the right player can act, and players can't control the host", async () => {
        const { host, players } = await createGame("ann", "bob");
        await until(() => players.some(player => player.me?.state === PlayerState.PromptStartGame), "someone can start");

        const notStarter = players.find(player => player.me?.state !== PlayerState.PromptStartGame)!;
        assert.equal(await notStarter.socket.emitWithAck(PlayerSocket.StartGame), false);
        assert.equal(host.sessionState, SessionState.Lobby);

        await startGame(host, players);
        const selector = getSelector(players);
        const other = players.find(player => player !== selector)!;

        other.socket.emit(PlayerSocket.SelectClue, 0, 0);
        selector.socket.emit(PlayerSocket.SelectClue, 99, 0);
        selector.socket.emit(PlayerSocket.SelectClue, "constructor", 0);
        other.socket.emit(HostSocket.PlayAgain);
        other.socket.emit(HostSocket.LeaveSession);
        await wait(200);

        assert.equal(host.sessionState, SessionState.PromptClueSelection);
        assert.equal(host.canceled, false);

        // an impatient double tap only selects the first clue
        selector.socket.emit(PlayerSocket.SelectClue, 1, 1);
        selector.socket.emit(PlayerSocket.SelectClue, 2, 2);
        await wait(200);
        assert.equal(host.round!.categories[1].clues[1].completed, true);
        assert.ok(!host.round!.categories[2].clues[2].completed);
    });

    test("buzz, respond, score, and garbage input", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        const { categoryIndex, clueIndex } = await openTossup(host, players);
        const [ann, bob] = players;
        const scoreBefore = ann.me.score;

        ann.socket.emit(PlayerSocket.Buzz);
        await until(() => ann.me.state === PlayerState.PromptClueResponse, "ann can respond");
        await until(() => Date.now() > ann.windowOpenTimeMs + 20, "response window is open");

        ann.socket.emit(PlayerSocket.UpdateResponse, { not: "a string" });
        bob.socket.emit(PlayerSocket.UpdateResponse, "sabotage");
        bob.socket.emit(PlayerSocket.SubmitResponse);
        await wait(100);
        assert.equal(host.sessionState, SessionState.ClueResponse);

        ann.socket.emit(PlayerSocket.UpdateResponse, "Correct");
        ann.socket.emit(PlayerSocket.SubmitResponse);
        await until(() => ann.me.score !== scoreBefore, "ann scored");
        assert.equal(ann.me.score - scoreBefore, host.round!.categories[categoryIndex].clues[clueIndex].value);

        // the clue is over, so the big screen can show what they said next to the correct answer
        assert.ok(!host.appeal);

        // the host isn't a player, so it can't vote. a majority (2/2) can
        host.socket.emit(PlayerSocket.VoteToReverseDecision, ann.socket.id);
        ann.socket.emit(PlayerSocket.VoteToReverseDecision, ann.socket.id);
        ann.socket.emit(PlayerSocket.VoteToReverseDecision, ann.socket.id);
        await wait(100);
        assert.ok(ann.me.score > scoreBefore);
        assert.equal(host.appeal!.response, "correct");
        assert.equal(host.appeal!.correctAnswer, host.round!.categories[categoryIndex].clues[clueIndex].answer);
        assert.deepEqual([host.appeal!.numVotes, host.appeal!.numVotesNeeded, host.appeal!.isOverturned], [1, 2, false]);
        bob.socket.emit(PlayerSocket.VoteToReverseDecision, ann.socket.id);
        await until(() => ann.me.score < scoreBefore, "decision was reversed");
        assert.ok(host.appeal!.isOverturned);
    });

    test("an appeal doesn't spoil a clue that others can still answer", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        await openTossup(host, players);
        const [ann, bob] = players;

        await answer(ann, "incorrect");
        await until(() => host.sessionState === SessionState.ReadingClueDecision, "ann was wrong");
        bob.socket.emit(PlayerSocket.VoteToReverseDecision, ann.socket.id);
        await until(() => host.appeal, "the appeal is on the big screen");
        assert.equal(host.appeal!.correctAnswer, undefined);

        // bob passes, so now there's nothing left to spoil
        await skipUntil(host, () => bob.me.state === PlayerState.PromptBuzz, "bob can buzz");
        await until(() => Date.now() > bob.windowOpenTimeMs + 20, "buzzers are live");
        await answer(bob, "");
        await until(() => host.appeal?.correctAnswer, "the correct answer is shown");
        assert.ok(bob.me.score < 0, "a pass counts as a miss");
    });

    test("a phone finds out whether its buzz counted", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        const [ann, bob] = players;

        assert.equal(await ann.socket.emitWithAck(PlayerSocket.Buzz, 100), false, "there's nothing to buzz in for");

        await openTossup(host, players);
        assert.equal(await ann.socket.emitWithAck(PlayerSocket.Buzz, 100), true);
        assert.equal(await ann.socket.emitWithAck(PlayerSocket.Buzz, 100), true, "asking twice is fine");
        await until(() => ann.me.state === PlayerState.PromptClueResponse, "ann can respond");
        assert.equal(await bob.socket.emitWithAck(PlayerSocket.Buzz, 1), false, "bob is too late");
    });

    test("the game waits for the big screen to come back", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        await openTossup(host, players);
        const [ann, bob] = players;

        host.socket.disconnect();
        await until(() => ann.pauseReason === PauseReason.HostDisconnected, "the game is paused");
        assert.equal(await ann.socket.emitWithAck(PlayerSocket.Buzz, 100), false);

        // someone who joins in the meantime knows what's going on
        const cat = await joinGame(host, "cat");
        await until(() => cat.pauseReason === PauseReason.HostDisconnected, "cat knows it's paused");

        // the buzz window is only 5 seconds long
        await wait(6000);
        assert.equal(ann.sessionState, SessionState.ClueTossup);

        const windowOpenTimeMs = ann.windowOpenTimeMs;
        host.connect();
        await host.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, host.clientID);
        await until(() => !ann.pauseReason, "the game is back");
        await until(() => ann.windowOpenTimeMs >= windowOpenTimeMs + 6000, "the window moved too");

        await answer(bob, "correct");
        await until(() => bob.me.score > 0, "bob scored");
    });

    test("only the host can pause", async () => {
        const { host, players } = await createGame("ann");
        host.socket.emit(HostSocket.UpdatePaused, true);
        await wait(50);
        assert.ok(!players[0].pauseReason, "there's nothing to pause in the lobby");

        await startGame(host, players);
        players[0].socket.emit(HostSocket.UpdatePaused, true);
        await wait(50);
        assert.ok(!players[0].pauseReason);

        host.socket.emit(HostSocket.UpdatePaused, true);
        await until(() => players[0].pauseReason === PauseReason.Manual, "paused");
        players[0].socket.emit(PlayerSocket.SelectClue, 0, 0);
        await wait(50);
        assert.equal(host.sessionState, SessionState.PromptClueSelection);

        host.socket.emit(HostSocket.UpdatePaused, false);
        await until(() => !players[0].pauseReason, "resumed");
        players[0].socket.emit(PlayerSocket.SelectClue, 0, 0);
        await until(() => host.sessionState !== SessionState.PromptClueSelection, "clues can be selected again");
    });

    test("the host can remove a player", async () => {
        const { host, players } = await createGame("ann", "bob", "cat");
        const [ann, bob, cat] = players;

        // nobody has a score in the lobby, so there's nothing to keep
        const catID = cat.socket.id!;
        bob.socket.emit(HostSocket.RemovePlayer, catID);
        await wait(50);
        assert.ok(host.players[catID]);
        host.socket.emit(HostSocket.RemovePlayer, catID);
        await until(() => cat.wasRemoved && !host.players[catID], "cat is gone");

        await startGame(host, [ann, bob]);
        await openTossup(host, [ann, bob]);
        ann.socket.emit(CheatSocket.AddMoney);

        // nobody should have to wait on them
        ann.socket.emit(PlayerSocket.Buzz);
        await until(() => ann.me.state === PlayerState.PromptClueResponse, "ann can respond");
        const annID = ann.socket.id!;
        host.socket.emit(HostSocket.RemovePlayer, annID);
        await until(() => host.sessionState === SessionState.ReadingClueDecision, "the game moves on", 2500);
        assert.equal(host.players[annID].removed, true, "their score stays up");

        // they can't come back
        assert.match(await connectAndGetError(ann, host.sessionName, "ann"), /removed/);
        assert.equal(await ann.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, ann.clientID), AttemptReconnectResult.InvalidClientID);

        await skipUntil(host, () => bob.me.state === PlayerState.PromptClueSelection || bob.me.state === PlayerState.PromptBuzz, "bob keeps playing");
    });

    test("a player without any money can answer the final clue for fun", async () => {
        const { host, players } = await createGame("ann", "bob", "cat");
        const [ann, bob, cat] = players;
        await startGame(host, players);
        ann.socket.emit(CheatSocket.AddMoney);
        cat.socket.emit(CheatSocket.SubtractMoney);

        ann.socket.emit(CheatSocket.SkipToRound3);
        await skipUntil(host, () => ann.me.state === PlayerState.PromptWager, "ann can wager");
        assert.equal(bob.me.state, PlayerState.Idle);
        await until(() => Date.now() > ann.windowOpenTimeMs + 20, "wager window is open");
        ann.socket.emit(PlayerSocket.SubmitResponse);

        await skipUntil(host, () => players.every(player => player.me.state === PlayerState.PromptClueResponse), "everyone can respond");
        assert.ok(bob.me.playingAlong && !ann.me.playingAlong);
        await until(() => players.every(player => Date.now() > player.windowOpenTimeMs + 20), "response window is open");

        let wasSpoiled = false;
        let alsoGotIt: string[] = [];
        host.socket.on(ServerSocket.UpdateSessionPlayers, (sessionPlayers: SessionPlayers) => {
            const names = Object.values(sessionPlayers)
                .filter(player => player.playedAlongCorrectly)
                .map(player => player.name);
            alsoGotIt = names.length ? names : alsoGotIt;
            wasSpoiled ||= host.sessionState < SessionState.GameOver && !!sessionPlayers[bob.socket.id!].responses[0];
        });

        for (const [player, response] of [
            [ann, "incorrect"],
            [bob, "correct"],
            [cat, "incorrect"]
        ] as [Client, string][]) {
            player.socket.emit(PlayerSocket.UpdateResponse, response);
            player.socket.emit(PlayerSocket.SubmitResponse);
        }

        await skipUntil(host, () => alsoGotIt.length, "bob gets some credit");
        await skipUntil(host, () => host.sessionState === SessionState.GameOver, "game over");
        assert.deepEqual(alsoGotIt, ["bob"]);
        assert.equal(wasSpoiled, false);
        assert.deepEqual([bob.me.score, cat.me.score], [0, -100]);
    });

    test("the game goes on when whoever buzzed in disconnects", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        await openTossup(host, players);
        const [ann, bob] = players;

        ann.socket.emit(PlayerSocket.Buzz);
        await wait(30);
        ann.socket.disconnect();
        await wait(900);
        assert.equal(host.sessionState, SessionState.ClueTossup);

        bob.socket.emit(PlayerSocket.Buzz);
        await until(() => bob.me.state === PlayerState.PromptClueResponse, "bob can still buzz in");
    });

    test("reconnecting on a new socket takes over from the old one", async () => {
        const {
            host,
            players: [ann, bob]
        } = await createGame("ann", "bob");
        await startGame(host, [ann, bob]);

        const oldSocket = ann.socket;
        ann.connect();
        const result = await ann.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, ann.clientID);
        assert.equal(result, AttemptReconnectResult.PlayerSuccess);
        await until(() => ann.me?.name === "ann", "ann is back");
        assert.equal(Object.keys(host.players).length, 2);

        oldSocket.disconnect();
        await wait(100);
        assert.equal(host.players[ann.socket.id!].connected, true);
    });

    test("an unexpected error doesn't end the game", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        await openTossup(host, players);

        players[0].socket.emit(PlayerSocket.Buzz);
        await until(() => players[0].me.state === PlayerState.PromptClueResponse, "ann can respond");
        await until(() => Date.now() > players[0].windowOpenTimeMs + 20, "response window is open");
        players[0].socket.emit(PlayerSocket.UpdateResponse, "error");
        players[0].socket.emit(PlayerSocket.SubmitResponse);

        await until(() => host.sessionState === SessionState.PromptClueSelection && getSelector(players), "players can choose another clue");
    });

    test("a full game reaches the end, and can be played again", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);

        // give ann something to wager
        for (let i = 0; i < 5; i++) {
            players[0].socket.emit(CheatSocket.AddMoney);
        }

        // the final round can start while the previous clue's answer is still being shown. that's no excuse for showing the final answer too
        await openTossup(host, players);
        await skipUntil(host, () => host.sessionState === SessionState.ReadingClueDecision, "answer is shown");

        let finalClueSpoilers = 0;
        host.socket.on(ServerSocket.UpdateTriviaRound, (round: TriviaRound | null) => {
            if (!round) {
                return;
            }

            const finalClue = round.categories[0].clues[0];
            const isSpoiler = host.sessionState === SessionState.ReadingClueDecision || host.sessionState === SessionState.WagerResponse;

            if (round.categories.length === 1 && isSpoiler && !host.players[players[0].socket.id!].responses[1] && (finalClue.question || finalClue.answer)) {
                finalClueSpoilers++;
            }
        });

        players[0].socket.emit(CheatSocket.SkipToRound3);
        await skipUntil(host, () => host.sessionState === SessionState.WagerResponse, "final wager");
        assert.equal(finalClueSpoilers, 0);
        await until(() => players[0].me.state === PlayerState.PromptWager, "ann can wager");

        // bob doesn't have any money, so we should only be waiting on ann
        await until(() => host.numResponders === 1, "one responder");
        await until(() => Date.now() > players[0].windowOpenTimeMs + 20, "wager window is open");
        players[0].socket.emit(PlayerSocket.UpdateResponse, "300");
        await until(() => players[0].me.responses[1] === 300, "ann sees their own wager");
        assert.equal(host.players[players[0].socket.id!].responses[1], 0, "but the host doesn't");
        players[0].socket.emit(PlayerSocket.SubmitResponse);

        await skipUntil(host, () => host.sessionState === SessionState.ClueResponse, "final clue");
        await until(() => Date.now() > players[0].windowOpenTimeMs + 20, "response window is open");
        players[0].socket.emit(PlayerSocket.UpdateResponse, "correct");
        players[0].socket.emit(PlayerSocket.SubmitResponse);
        await wait(50);
        await skipUntil(host, () => host.sessionState === SessionState.GameOver, "game over");
        assert.equal(players[0].me.score, 800);

        // only whoever started this game can start another one from their phone
        const starter = players.find(({ me }) => me.state === PlayerState.PromptStartGame)!;
        const notStarter = players.find(player => player !== starter);
        assert.ok(starter);
        notStarter?.socket.emit(PlayerSocket.PlayAgain);
        await wait(100);
        assert.equal(host.sessionState, SessionState.GameOver);

        // the game over announcement is still up. it used to start a new game by itself
        starter.socket.emit(PlayerSocket.PlayAgain);
        await until(() => host.sessionState === SessionState.Lobby, "back to the lobby");
        await wait(300);
        host.socket.emit(CheatSocket.SkipTimeout);
        await wait(4000);
        assert.equal(host.sessionState, SessionState.Lobby);
        assert.equal(players[0].me.score, 0);

        assert.equal(await host.socket.emitWithAck(HostSocket.StartGame), true, "the host can start the game too");
    });
});
