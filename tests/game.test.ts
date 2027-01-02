import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
    AttemptReconnectResult,
    CheatSocket,
    ClientSocket,
    getEnumName,
    HostServerSocket,
    HostSocket,
    PauseReason,
    type PlayerSignature,
    type PlayerSignatures,
    PlayerSocket,
    PlayerState,
    ServerSocket,
    SessionState,
    type TriviaRound,
    type PlayersUpdate,
    unpackPlayers
} from "clues-shared";

import {
    answer,
    Client,
    connectAndGetError,
    connectToNode,
    isWorker,
    createGame,
    getSelector,
    joinGame,
    openTossup,
    skipUntil,
    startGame,
    until,
    wait,
    startServer,
    stopServer
} from "./game-client";

before(startServer);
after(stopServer);

// every test plays in its own session, so they can all run at once (just like they would on a real server)
describe("game", { concurrency: true }, () => {
    if (!isWorker) {
        test("node refuses a missing or incompatible protocol before accepting any events", async () => {
            for (const version of [undefined, "unknown"]) {
                const socket = connectToNode(version);
                try {
                    const failure = new Promise<Error>((resolve, reject) => {
                        socket.once("connect_error", resolve);
                        socket.once("connect", () => reject(new Error("accepted an unsupported tab")));
                    });
                    socket.emit(HostSocket.Connect, "screen");
                    assert.match((await failure).message, /refresh/i);
                    assert.equal(socket.connected, false);
                } finally {
                    socket.disconnect();
                }
            }
        });
    }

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

    test("someone who watched a game before joining it comes back as a player", async () => {
        const { host } = await createGame();
        const viewer = new Client();
        const { clientID } = viewer;
        await new Promise(resolve => viewer.socket.emit(HostSocket.AttemptSpectate, host.sessionName, clientID, resolve));
        await viewer.socket.emitWithAck(HostSocket.LeaveSession);
        viewer.socket.disconnect();

        const refresh = () => Object.assign(new Client(), { clientID });
        const player = refresh();
        await player.socket.emitWithAck(PlayerSocket.Connect, host.sessionName, clientID, "ann").catch(() => {});
        player.socket.disconnect();

        const samePlayer = refresh();
        const result = await samePlayer.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID, role: "player" });
        assert.equal(result, AttemptReconnectResult.PlayerSuccess);
        await until(() => samePlayer.me?.name === "ann", "they're still playing");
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
        const getClue = (client: Client) => client.round!.categories[categoryIndex].clues[clueIndex];

        // nobody gets the answer early, and that includes the big screen
        for (const client of [host, ...players]) {
            assert.ok(getClue(client).question);
            assert.equal(getClue(client).answer, "");
        }

        // it needs to be there by the time that the big screen is told to show it
        let answerWhenRevealed: string | undefined;
        host.socket.on(HostServerSocket.RevealClueDecision, showCorrectAnswer => {
            if (showCorrectAnswer) {
                answerWhenRevealed ??= getClue(host).answer;
            }
        });

        await skipUntil(host, () => answerWhenRevealed !== undefined, "the answer is shown");
        assert.ok(answerWhenRevealed);
        await until(() => players.every(player => getClue(player).answer === answerWhenRevealed), "everyone knows the answer");
    });

    test("the category names can be skipped while testing", async () => {
        const { host, players } = await createGame("alice");
        await until(() => players[0].me?.state === PlayerState.PromptStartGame, "alice can start the game");
        assert.equal(await players[0].socket.emitWithAck(PlayerSocket.StartGame), true);
        await until(() => host.sessionState === SessionState.ReadingCategoryNames, "the category names are being read");

        host.socket.emit(CheatSocket.SkipCategoryNames);
        await until(() => players[0].me?.state === PlayerState.PromptClueSelection, "alice can select a clue", 5000);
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
                player.submitResponse(responses[index]);
            });
        };

        ann.socket.emit(CheatSocket.SkipToRound3);
        await respond(PlayerState.PromptWager, ["300", "50", "200"]);

        // bob is wrong, cat is right, and ann is wrong. nobody should be able to see a response before its turn
        const steps: string[] = [];
        let leaks = 0;
        let numRevealedDecisions = 0;
        let answerShownAfterFirstDecision = false;
        let numDecisionsWithAnswer = 0;
        host.socket.on(HostServerSocket.RevealClueDecision, (showCorrectAnswer: boolean) => (numDecisionsWithAnswer += showCorrectAnswer ? 1 : 0));
        cat.socket.on(ServerSocket.UpdateSession, (players: PlayersUpdate, _state: SessionState, spotlightID: string) => {
            const sessionPlayers = unpackPlayers(players);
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

    test("the clue selector can reconnect and still pick while someone else is here", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        const selector = getSelector(players);
        const oldID = selector.socket.id!;
        selector.socket.disconnect();
        await until(() => host.players[oldID]?.connected === false, "the host noticed the disconnect");
        assert.equal(host.players[oldID].state, PlayerState.PromptClueSelection);

        selector.connect();
        await selector.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: selector.clientID, role: "player" });
        await until(() => selector.me?.state === PlayerState.PromptClueSelection, "the new connection kept the turn");
        selector.socket.emit(PlayerSocket.SelectClue, 0, 0);
        await until(() => host.round?.categories[0].clues[0].completed, "their pick counted");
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
        // the big screen can be a few messages behind either phone
        await Promise.all(players.map(player => player.socket.emitWithAck(ClientSocket.SyncClock)));
        await host.socket.emitWithAck(ClientSocket.SyncClock);

        assert.equal(host.sessionState, SessionState.PromptClueSelection);
        assert.equal(host.canceled, false);
        assert.ok(!host.round!.categories[0].clues[0].completed);

        // an impatient double tap only selects the first clue
        selector.socket.emit(PlayerSocket.SelectClue, 1, 1);
        selector.socket.emit(PlayerSocket.SelectClue, 2, 2);
        await selector.socket.emitWithAck(ClientSocket.SyncClock);
        await host.socket.emitWithAck(ClientSocket.SyncClock);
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

        ann.socket.emit(PlayerSocket.UpdateResponse, { not: "a string" }, ann.responseWindowID);
        ann.socket.emit(PlayerSocket.SubmitResponse, 42, ann.responseWindowID);
        ann.socket.emit(PlayerSocket.SubmitResponse, "wrong");
        bob.updateResponse("sabotage");
        bob.submitResponse("sabotage");
        await wait(100);
        assert.equal(host.sessionState, SessionState.ClueResponse);

        ann.updateResponse("cor");
        await until(() => host.players[ann.socket.id!].responses[0] === "cor", "the big screen shows the draft");
        assert.equal(bob.players[ann.socket.id!].responses[0], "", "the other phones don't need live typing");
        ann.submitResponse("Correct");
        ann.submitResponse("incorrect");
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

    test("reconnecting keeps the same prompt, but a request for more detail ignores the first submission", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        await openTossup(host, players);
        const [ann] = players;
        const score = ann.me.score;
        await answer(ann, "detail");
        const first = ann.responseWindowID;
        assert.ok(first);
        await until(() => host.sessionState === SessionState.ReadingClueDecision, "ann needs more detail");
        await skipUntil(host, () => ann.me.state === PlayerState.PromptClueResponse, "ann gets another chance");
        const second = ann.responseWindowID;
        assert.ok(second && second !== first);
        await until(() => Date.now() > ann.windowOpenTimeMs + 20, "ann can add detail");

        ann.updateResponse("cor");
        await until(() => host.players[ann.socket.id!].responses[0] === "cor", "the server has part of the answer");
        host.socket.emit(HostSocket.UpdatePaused, true);
        await until(() => ann.pauseReason === PauseReason.Manual, "the game is paused");
        ann.socket.disconnect();
        const back = new Client();
        await back.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: ann.clientID, role: "player" });
        assert.equal(back.me.responses[0], "cor");
        assert.equal(back.responseWindowID, second);
        back.submitResponse("incorrect");
        await back.socket.emitWithAck(ClientSocket.SyncClock);
        host.socket.emit(HostSocket.UpdatePaused, false);
        await until(() => !back.pauseReason && back.windowOpenTimeMs, "the response window has resumed");

        back.socket.emit(PlayerSocket.UpdateResponse, "stale", first);
        back.socket.emit(PlayerSocket.SubmitResponse, "incorrect", first);
        await back.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: ann.clientID, role: "player" });
        assert.equal(back.me.responses[0], "cor");
        assert.equal(back.me.state, PlayerState.PromptClueResponse);
        back.submitResponse("correct");
        await until(() => back.me.score > score, "the full answer counted");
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
        // the big screen can hear about the answer before bob's phone hears about the score
        await until(() => bob.me.score < 0, "a pass counts as a miss");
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
        await host.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: host.clientID, role: "host" });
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

    test("the host can kick a player", async () => {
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
        assert.match(await connectAndGetError(ann, host.sessionName, "ann"), /kicked/);
        assert.equal(
            await ann.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: ann.clientID, role: "player" }),
            AttemptReconnectResult.InvalidClientID
        );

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
        ann.submitResponse("0");

        await skipUntil(host, () => players.every(player => player.me.state === PlayerState.PromptClueResponse), "everyone can respond");
        assert.ok(bob.me.playingAlong && !ann.me.playingAlong);
        await until(() => players.every(player => Date.now() > player.windowOpenTimeMs + 20), "response window is open");

        let wasSpoiled = false;
        let alsoGotIt: string[] = [];
        host.socket.on(ServerSocket.UpdateSession, (players: PlayersUpdate) => {
            const sessionPlayers = unpackPlayers(players);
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
            player.submitResponse(response);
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
        const result = await ann.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: ann.clientID, role: "player" });
        assert.equal(result, AttemptReconnectResult.PlayerSuccess);
        await until(() => ann.me?.name === "ann", "ann is back");
        assert.equal(Object.keys(host.players).length, 2);

        oldSocket.disconnect();
        await wait(100);
        assert.equal(host.players[ann.socket.id!].connected, true);
    });

    test("a tab finds out when another one takes over, no matter what it was doing", async () => {
        const {
            host,
            players: [ann, bob]
        } = await createGame("ann", "bob");

        const openAnotherTab = async (client: Client) => {
            const tab = Object.assign(new Client(), { clientID: client.clientID });
            await tab.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, {
                clientID: client.clientID,
                role: client === host ? "host" : "player"
            });
            await until(() => client.wasReplaced, "the last tab knows that it was replaced");
            assert.equal(tab.wasReplaced, false);
            return tab;
        };

        // the last tab hangs up, and nobody else should notice
        const newHost = await openAnotherTab(host);
        host.socket.disconnect();
        const newAnn = await openAnotherTab(ann);
        ann.socket.disconnect();
        await wait(100);

        assert.equal(newHost.pauseReason, null);
        assert.equal(newHost.players[newAnn.socket.id!].connected, true);
        assert.equal(bob.wasReplaced, false);

        // asking for a refresh isn't the same as opening another tab
        await newHost.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: host.clientID, role: "host" });
        await wait(100);
        assert.equal(newHost.wasReplaced, false);
    });

    test("the same browser can be the big screen in one tab, and a player in another", async () => {
        const { host } = await createGame("ann");
        const player = Object.assign(new Client(), { clientID: host.clientID });
        await player.socket.emitWithAck(PlayerSocket.Connect, host.sessionName, host.clientID, "bob");
        await until(() => player.me?.name === "bob", "bob is here");
        await wait(100);
        assert.equal(host.wasReplaced, false);
        assert.equal(Object.keys(host.players).length, 2);
    });

    test("an unexpected error doesn't end the game", async () => {
        const { host, players } = await createGame("ann", "bob");
        await startGame(host, players);
        await openTossup(host, players);

        players[0].socket.emit(PlayerSocket.Buzz);
        await until(() => players[0].me.state === PlayerState.PromptClueResponse, "ann can respond");
        await until(() => Date.now() > players[0].windowOpenTimeMs + 20, "response window is open");
        players[0].submitResponse("error");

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
        const checkForSpoilers = (round: TriviaRound | undefined) => {
            if (!round) {
                return;
            }

            const finalClue = round.categories[0].clues[0];
            const isSpoiler = host.sessionState === SessionState.ReadingClueDecision || host.sessionState === SessionState.WagerResponse;

            if (round.categories.length === 1 && isSpoiler && !host.players[players[0].socket.id!].responses[1] && (finalClue.question || finalClue.answer)) {
                finalClueSpoilers++;
            }
        };
        host.socket.on(ServerSocket.UpdateTriviaRound, () => checkForSpoilers(host.round));
        host.socket.on(ServerSocket.UpdateTriviaClue, () => checkForSpoilers(host.round));

        players[0].socket.emit(CheatSocket.SkipToRound3);
        await skipUntil(host, () => host.sessionState === SessionState.WagerResponse, "final wager");
        assert.equal(finalClueSpoilers, 0);
        await until(() => players[0].me.state === PlayerState.PromptWager, "ann can wager");

        // bob doesn't have any money, so we should only be waiting on ann
        await until(() => host.numResponders === 1, "one responder");
        await until(() => Date.now() > players[0].windowOpenTimeMs + 20, "wager window is open");
        players[0].updateResponse("30");
        await players[0].socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: players[0].clientID, role: "player" });
        assert.equal(players[0].me.responses[1], 30, "ann gets their own wager on a refresh");
        assert.equal(host.players[players[0].socket.id!].responses[1], 0, "but the host doesn't");
        players[0].submitResponse("300");

        await skipUntil(host, () => host.sessionState === SessionState.ClueResponse, "final clue");
        await until(() => Date.now() > players[0].windowOpenTimeMs + 20, "response window is open");
        players[0].submitResponse("correct");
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
