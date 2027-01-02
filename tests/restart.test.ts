import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
    AttemptReconnectResult,
    BotLevel,
    CheatSocket,
    ClientSocket,
    HostSocket,
    PauseReason,
    PlayerSocket,
    PlayerState,
    ServerSocket,
    SessionState,
    SOCKET_PROTOCOL_VERSION,
    TriviaGameSettingsPreset
} from "clues-shared";

process.env.TEST_SERVER = "worker";

const { answer, Client, createGame, getSelector, openTossup, getRoomServer, skipUntil, startGame, startServer, stopServer, until, wait } = await import(
    "./game-client"
);

type Client = InstanceType<typeof Client>;

before(startServer);
after(stopServer);

// restarting a room is what cloudflare does to it whenever it needs to, i.e. for a deploy. everyone loses their connection at the same time, and the
// game is only as good as its last checkpoint
const getServer = () => getRoomServer()!;

// this is all that a real client does once it has a connection again
function stayConnected(...clients: Client[]) {
    for (const [index, { socket, clientID, sessionName }] of clients.entries()) {
        const role = index === 0 ? "host" : "player";
        socket.on("connect", () => socket.emit(ClientSocket.AttemptReconnect, sessionName || clients[0].sessionName, { clientID, role }, () => {}));
    }
}

async function restart(host: Client, players: Client[]) {
    const oldIDs = [host, ...players].map(({ socket }) => socket.id);
    await getServer().crash(host.sessionName);
    await until(() => [host, ...players].every(({ socket }, index) => socket.connected && socket.id !== oldIDs[index]), "everyone has a new connection");
    await until(() => players.every(player => player.me && host.players[player.socket.id!]?.connected), "everyone is back");
}

const getScores = (host: Client) => Object.fromEntries(Object.values(host.players).map(player => [player.name, player.score]));
const getCategoryNames = (host: Client) => host.round!.categories.map(category => category.name);
const getNumCompleted = (host: Client) => host.round!.categories.flatMap(category => category.clues).filter(clue => clue.completed).length;

async function startGameWith(...names: string[]) {
    const { host, players } = await createGame(...names);
    await until(() => players.every(player => player.me), "everyone is here");
    stayConnected(host, ...players);
    await startGame(host, players);
    return { host, players };
}

const isSelecting = (players: Client[]) => () => getSelector(players);

describe("restarting a room", { concurrency: true }, () => {
    test("in the lobby", async () => {
        const { host, players } = await createGame("ann", "bob");
        await until(() => players.every(player => player.me), "everyone is here");
        stayConnected(host, ...players);

        const { sessionName, preview } = host;
        await restart(host, players);

        assert.equal(host.sessionName, sessionName);
        assert.deepEqual(host.preview, preview, "it's still the same game");
        assert.ok(!host.canceled);

        await startGame(host, players);
        assert.deepEqual(getCategoryNames(host), preview);
    });

    test("in between clues", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        const { categoryIndex, clueIndex } = await openTossup(host, players);
        await answer(players[1], "correct");
        await skipUntil(host, () => host.sessionState === SessionState.PromptClueSelection, "bob can select a clue");

        const scores = getScores(host);
        const names = getCategoryNames(host);
        const numCompleted = getNumCompleted(host);
        assert.ok(scores.bob > 0);

        await restart(host, players);
        await until(isSelecting(players), "someone can select a clue");

        assert.deepEqual(getScores(host), scores);
        assert.deepEqual(getCategoryNames(host), names);
        assert.equal(getNumCompleted(host), numCompleted);
        assert.ok(host.round!.categories[categoryIndex].clues[clueIndex].completed);
        assert.equal(getSelector(players), players[1], "it's still bob's turn");
        // bob might find out before the host does
        await until(() => !host.pauseReason, "the game isn't paused anymore");

        // and the game goes on
        await openTossup(host, players.slice().reverse());
    });

    test("while everyone is buzzing in, the same player gets to pick again", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        const selector = getSelector(players);
        const { categoryIndex, clueIndex } = await openTossup(host, players);
        const numCompleted = getNumCompleted(host);
        const scores = getScores(host);

        await restart(host, players);
        await until(isSelecting(players), "someone can select a clue");

        const clue = host.round!.categories[categoryIndex].clues[clueIndex];
        assert.ok(!clue.completed, "nobody ever got to play this one");
        assert.ok(!clue.question && !clue.answer);
        assert.equal(getNumCompleted(host), numCompleted - 1);
        assert.deepEqual(getScores(host), scores);

        if (numCompleted === 1) {
            assert.equal(getSelector(players), selector);
        }

        getSelector(players).socket.emit(PlayerSocket.SelectClue, categoryIndex, clueIndex);
        await skipUntil(host, () => host.sessionState === SessionState.ClueTossup, "the same clue is open again");
    });

    test("a wrong answer doesn't count until everyone's done with that clue", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        await openTossup(host, players);
        const scores = getScores(host);
        await answer(players[0], "incorrect");
        await until(() => getScores(host).ann < scores.ann, "ann is wrong");

        await restart(host, players);
        await until(isSelecting(players), "someone can select a clue");
        assert.deepEqual(getScores(host), scores);
    });

    test("once everyone can see the answer, that clue is over", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        const { categoryIndex, clueIndex } = await openTossup(host, players);
        await answer(players[0], "correct");
        await until(() => getScores(host).ann > 0, "ann is right");
        assert.equal(host.sessionState, SessionState.ReadingClueDecision);
        const scores = getScores(host);

        await restart(host, players);
        await until(isSelecting(players), "someone can select a clue");
        assert.deepEqual(getScores(host), scores, "it only counts once");
        assert.ok(host.round!.categories[categoryIndex].clues[clueIndex].completed);
        assert.equal(getSelector(players), players[0]);
    });

    test("a ruling can still be reversed afterwards", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        await openTossup(host, players);
        const [ann] = players;
        await answer(ann, "correct");
        await skipUntil(host, () => host.sessionState === SessionState.PromptClueSelection, "someone can select a clue");
        const { value, id } = ann.me.clueDecisionInfo!.clue;
        assert.equal(getScores(host).ann, value);

        for (const expectedScore of [-value, value]) {
            await restart(host, players);
            host.socket.emit(HostSocket.OverturnRuling, ann.socket.id, id);
            await until(() => getScores(host).ann === expectedScore, `ann has ${expectedScore}`);
        }

        await restart(host, players);
        assert.equal(getScores(host).ann, value);
    });

    test("in the middle of the final clue", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        const amounts: Record<string, number> = { ann: 300, bob: 200 };

        for (const player of players) {
            for (let i = 0; i < amounts[player.me.name] / 100; i++) {
                player.socket.emit(CheatSocket.AddMoney);
            }
        }

        const respond = async (state: PlayerState, responses: string[]) => {
            await skipUntil(host, () => players.every(player => player.me.state === state), `everyone is in state ${state}`);
            await until(() => players.every(player => Date.now() > player.windowOpenTimeMs + 20), "window is open");
            players.forEach((player, index) => {
                player.submitResponse(responses[index]);
            });
        };

        players[0].socket.emit(CheatSocket.SkipToRound3);
        await respond(PlayerState.PromptWager, ["100", "200"]);
        await skipUntil(host, () => players.every(player => player.me.state === PlayerState.PromptClueResponse), "everyone can respond");

        // nobody's answered it yet, so everyone gets to start over
        await restart(host, players);
        assert.deepEqual(getScores(host), amounts);
        await respond(PlayerState.PromptWager, ["100", "200"]);
        await respond(PlayerState.PromptClueResponse, ["correct", "correct"]);

        // from the lowest score up. bob has heard his, but ann is still waiting
        await skipUntil(host, () => getScores(host).bob === 400, "bob is right");
        assert.equal(getScores(host).ann, 300);

        // only one phone makes it back before another restart. saving a change to the roster can't lose ann's ruling
        const [ann, bob] = players;
        host.socket.disconnect();
        bob.socket.disconnect();
        const oldID = ann.socket.id;
        await getServer().crash(host.sessionName);
        await until(() => ann.socket.id !== oldID && ann.me?.connected, "ann is back on her own");
        const viewer = new Client();
        const saves = getServer().getSaves(host.sessionName).length;
        assert.equal(await viewer.socket.emitWithAck(HostSocket.AttemptSpectate, host.sessionName, viewer.clientID), true);
        await until(() => getServer().getSaves(host.sessionName).length > saves, "the new spectator was saved");
        viewer.socket.disconnect();
        await getServer().crash(host.sessionName);
        host.socket.connect();
        bob.socket.connect();
        await until(() => players.every(player => player.me && host.players[player.socket.id!]?.connected), "everyone is back");
        await skipUntil(host, () => host.sessionState === SessionState.GameOver, "game is over");
        assert.deepEqual(getScores(host), { ann: 400, bob: 400 }, "every wager counts exactly once");
    });

    test("falling asleep isn't a restart, so nobody has to reconnect", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        const scores = getScores(host);
        const ids = players.map(player => player.socket.id);
        const selector = getSelector(players);

        // there's nothing to wait for while it's paused
        host.socket.emit(HostSocket.UpdatePaused, true);
        await until(() => host.pauseReason === PauseReason.Manual, "the game is paused");
        await getServer().sleep(host.sessionName);

        host.socket.emit(HostSocket.UpdatePaused, false);
        await until(() => !host.pauseReason, "the game goes on");
        assert.equal(getSelector(players), selector);

        assert.deepEqual(
            players.map(player => player.socket.id),
            ids
        );
        assert.deepEqual(getScores(host), scores);
        await openTossup(host, players);
    });

    test("a paused game stays paused, and it waits for the host", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        host.socket.emit(HostSocket.UpdatePaused, true);
        await until(() => host.pauseReason === PauseReason.Manual, "the game is paused");

        await restart(host, players);
        await wait(300);
        assert.equal(players[0].pauseReason, PauseReason.Manual);

        host.socket.emit(HostSocket.UpdatePaused, false);
        await until(() => !players[0].pauseReason && getSelector(players), "the game goes on");
    });

    test("the game goes on without anyone who doesn't come back", async () => {
        const { host, players } = await startGameWith("ann", "bob", "cat");
        const [cat] = players.splice(2, 1);

        cat.socket.disconnect();
        await until(() => !Object.values(host.players).find(player => player.name === "cat")?.connected, "cat is gone");
        await restart(host, players);
        await until(isSelecting(players), "someone can select a clue");
        await until(() => !host.pauseReason, "the game isn't paused anymore");

        // cat finds out about everything as soon as they're back
        cat.socket.connect();
        const result = await cat.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: cat.clientID, role: "player" });
        assert.equal(result, AttemptReconnectResult.PlayerSuccess);
        await until(() => cat.me?.connected && cat.round, "cat is back");
    });

    test("one phone losing its connection doesn't bother anyone else", async () => {
        const { host, players } = await startGameWith("ann", "bob");
        const [ann, bob] = players;
        await openTossup(host, players);

        ann.socket.disconnect();
        await until(() => Object.values(host.players).some(player => !player.connected), "ann is gone");
        ann.socket.connect();
        await until(() => ann.me?.connected, "ann is back");

        assert.equal(host.sessionState, SessionState.ClueTossup);
        await answer(bob, "correct");
        await until(() => getScores(host).bob > 0, "bob is right");
    });

    for (const solo of [true, false]) {
        test(`a ${solo ? "solo" : "phones-only"} host keeps both roles through hibernation and a crash`, async () => {
            const phone = new Client();
            const { socket, clientID } = phone;
            if (solo) {
                const setup = { numBots: 1, botLevel: BotLevel.Hard, preset: TriviaGameSettingsPreset.Party };
                assert.ok(await socket.emitWithAck(HostSocket.StartSolo, clientID, "ann", setup));
            } else {
                assert.ok(await socket.emitWithAck(HostSocket.CreatePhoneGame, clientID, "ann", 1));
                assert.ok(await socket.emitWithAck(PlayerSocket.StartGame));
            }
            await until(() => phone.me?.name === "ann" && phone.round, "ann is playing");
            const { sessionName } = phone;
            socket.emit(HostSocket.UpdatePaused, true);
            await until(() => phone.pauseReason === PauseReason.Manual, "the host paused the game");
            await getServer().sleep(sessionName);
            socket.emit(HostSocket.UpdatePaused, false);
            await until(() => !phone.pauseReason && phone.me?.connected, "the host can still resume");
            await getServer().crash(sessionName);
            socket.disconnect();
            const back = new Client();
            const result = await back.socket.emitWithAck(ClientSocket.AttemptReconnect, sessionName, { clientID, role: "player" });
            assert.equal(result, AttemptReconnectResult.HostSuccess);
            assert.equal(back.me?.name, "ann");
            back.socket.emit(HostSocket.UpdatePaused, true);
            await until(() => back.pauseReason === PauseReason.Manual, "ann still has both roles");
        });
    }

    test("a player and big screen sharing a browser keep separate seats through sleep and reconnect", async () => {
        const { host } = await createGame("ann");
        const player = new Client();
        await player.socket.emitWithAck(PlayerSocket.Connect, host.sessionName, host.clientID, "bob");
        await until(() => !!host.players[player.socket.id!]?.connected, "bob is here");
        await getServer().sleep(host.sessionName);

        const resume = (tab: Client, role: string) =>
            tab.socket.emitWithAck(ClientSocket.AttemptReconnect, host.sessionName, { clientID: host.clientID, role });
        assert.equal(await resume(player, "player"), AttemptReconnectResult.AlreadyConnected);
        assert.equal(await resume(host, "host"), AttemptReconnectResult.AlreadyConnected);
        const other = new Client();
        assert.equal(await resume(other, "player"), AttemptReconnectResult.PlayerSuccess);
        await until(() => player.wasReplaced && other.me?.name === "bob", "bob changed tabs");
        assert.equal(host.wasReplaced, false);
        assert.equal(host.me, undefined);
        assert.equal(await resume(new Client(), "host"), AttemptReconnectResult.AlreadyConnected);
        await until(() => host.wasReplaced, "the big screen changed tabs");
        assert.equal(other.wasReplaced, false);
    });

    test("an incompatible tab gets a refusal before it can send anything or see the game", async () => {
        const { host } = await createGame("ann");
        for (const version of ["", "&version=unknown"]) {
            const ws = new WebSocket(`${getServer().url}/api/socket?room=${host.sessionName}${version}`);
            const messages: string[] = [];
            ws.addEventListener("message", ({ data }) => messages.push(data));
            await until(() => ws.readyState === WebSocket.CLOSED, "the incompatible socket was closed");
            assert.equal(messages.length, 1);
            const frame = JSON.parse(messages[0]);
            assert.equal(frame.refusal, "version");
            assert.equal(frame.id, undefined);
            assert.equal(frame.e, ServerSocket.Message);
            assert.match(frame.a[0].message, /refresh/i);
        }
    });

    test("nobody can create a game in someone else's room, or one that doesn't exist", async () => {
        const { host } = await createGame("ann");
        const { url } = getServer();

        for (const room of [host.sessionName, "zzzz", "bcdf"]) {
            const ws = new WebSocket(`${url}/api/socket?room=${room}&version=${SOCKET_PROTOCOL_VERSION}`);
            await new Promise(resolve => ws.addEventListener("message", resolve, { once: true }));
            const messages: string[] = [];
            ws.addEventListener("message", ({ data }) => messages.push(data));

            for (const garbage of ["", "{", "null", "[]", '{"e":5}', '{"e":"host_connect","a":5}', "x".repeat(10)]) {
                ws.send(garbage);
            }

            ws.send(JSON.stringify({ e: HostSocket.Connect, a: ["intruder"] }));
            await wait(150);
            assert.deepEqual(
                messages.filter(message => !message.includes("debug_mode")),
                []
            );
            ws.close();
        }

        assert.ok(!host.canceled);
    });

    test("a full game doesn't write much", async t => {
        const { host, players } = await startGameWith("ann", "bob");
        const numSavesBefore = getServer().getSaves(host.sessionName).length;
        let numClues = 0;

        while (numClues < 5) {
            await openTossup(host, players);
            numClues = getNumCompleted(host);
            await answer(players[numClues % 2], numClues % 2 ? "correct" : "incorrect");
            await skipUntil(host, () => host.sessionState === SessionState.PromptClueSelection, "next clue");
        }

        const saves = getServer().getSaves(host.sessionName);
        t.diagnostic(`${numSavesBefore} writes to get started, and ${saves.length - numSavesBefore} for ${numClues} clues`);
        t.diagnostic(`largest: ${JSON.stringify(saves.toSorted((a, b) => b.size - a.size)[0])}`);
        assert.ok(saves.length - numSavesBefore <= numClues + 1, "once for each clue");
    });
});
