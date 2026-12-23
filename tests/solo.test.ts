import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import {
    AttemptReconnectResult,
    BotLevel,
    HostServerSocket,
    HostSocket,
    MAX_BOTS,
    PauseReason,
    PlayerResponseType,
    PlayerSocket,
    ServerSocket,
    SessionState,
    type SoloSetup,
    TriviaClueBonus,
    TriviaGameSettingsPreset
} from "jparty-shared";

import "./no-services";
import { getSocketGame, handleAttemptReconnect, handleDisconnect } from "../server/session/client-connections";
import handleHostEvent from "../server/session/handle-host-event";
import handlePlayerEvent from "../server/session/handle-player-event";
import { deleteSession, getGame } from "../server/session/sessions";
import type { GameSocket } from "../server/session/sockets";

console.log = () => {};

// what everyone was sent, by socket ID. there's no real server here, so rooms are only sets of IDs
let sent: { id: string; event: string; args: unknown[] }[] = [];
const rooms = new Map<string, Set<string>>();
const sockets = new Map<string, GameSocket>();

const emitTo = (ids: Iterable<string>) => ({
    emit: (event: string, ...args: unknown[]) => {
        for (const id of ids) {
            sent.push({ id, event, args });
        }
    }
});

const namespace = {
    sockets,
    to: (ids: string[]) => emitTo(ids),
    in: (room: string) => ({
        ...emitTo(rooms.get(room) ?? []),
        except: (ids: string[]) => emitTo([...(rooms.get(room) ?? [])].filter(id => !ids.includes(id)))
    })
};

function connect(id: string) {
    const socket = {
        id,
        connected: true,
        data: {},
        nsp: namespace,
        emit: (event: string, ...args: unknown[]) => sent.push({ id, event, args }),
        join: (room: string) => rooms.set(room, (rooms.get(room) ?? new Set()).add(id)),
        leave: (room: string) => rooms.get(room)?.delete(id)
    } as unknown as GameSocket;

    sockets.set(id, socket);
    return socket;
}

const getLast = (id: string, event: string) => sent.filter(message => message.id === id && message.event === event).at(-1)?.args;

const startSolo = (socket: GameSocket, setup: Partial<SoloSetup> = {}, name = "Sam") =>
    new Promise<boolean>(resolve =>
        handleHostEvent(
            socket,
            HostSocket.StartSolo,
            "client-sam",
            name,
            { numBots: 2, botLevel: BotLevel.Hard, preset: TriviaGameSettingsPreset.Party, ...setup },
            resolve
        )
    );

const reconnect = (socket: GameSocket, sessionName: string, clientID = "client-sam") =>
    new Promise<AttemptReconnectResult>(resolve => handleAttemptReconnect(socket, sessionName, clientID, resolve));

describe("solo", () => {
    afterEach(() => {
        for (const room of rooms.keys()) {
            deleteSession(room);
        }

        rooms.clear();
        sockets.clear();
        sent = [];
    });

    for (const numBots of [0, 2, MAX_BOTS]) {
        test(`one tap starts a game with ${numBots} bots`, async () => {
            const socket = connect("phone");
            assert.ok(await startSolo(socket, { numBots }));

            const { session } = getSocketGame(socket)!;
            assert.equal(session.state, SessionState.ReadingCategoryNames);
            assert.equal(session.players.phone.name, "Sam");
            assert.equal(Object.values(session.players).filter(player => player.botLevel === BotLevel.Hard).length, numBots);
            assert.equal(session.preparation.preset, TriviaGameSettingsPreset.Party);
            assert.ok(!session.isPaused, "there's no big screen to wait for");
            assert.deepEqual(getLast("phone", ServerSocket.UpdateSoloStatus), [true]);
        });
    }

    test("the host talks as fast as last time, from the very first line", async () => {
        const socket = connect("phone");
        assert.ok(await startSolo(socket, { voiceSpeed: 1.5 }));
        assert.equal(getSocketGame(socket)!.session.voiceSpeed, 1.5);
        assert.deepEqual(getLast("phone", HostServerSocket.UpdateVoiceSpeed), [1.5]);

        handleHostEvent(socket, HostSocket.UpdateVoiceSpeed, 0.75);
        assert.equal(getSocketGame(socket)!.session.voiceSpeed, 0.75);

        const newSocket = connect("phone-2");
        assert.ok(await startSolo(newSocket, { voiceSpeed: "fast" as unknown as number }));
        assert.equal(getSocketGame(newSocket)!.session.voiceSpeed, 1);
    });

    test("nothing starts with a setup that doesn't make sense", async () => {
        const socket = connect("phone");

        for (const setup of [
            { numBots: -1 },
            { numBots: 1.5 },
            { numBots: MAX_BOTS + 1 },
            { botLevel: "genius" as BotLevel },
            { preset: TriviaGameSettingsPreset.Custom }
        ]) {
            assert.equal(await startSolo(socket, setup), false);
        }

        assert.equal(await startSolo(socket, {}, " "), false);
        assert.equal(await new Promise(resolve => handleHostEvent(socket, HostSocket.StartSolo, "client-sam", "Sam", undefined, resolve)), false);
        assert.equal(getSocketGame(socket), undefined);
    });

    test("the game waits for a phone that went to sleep, and picks up where it left off", async () => {
        const socket = connect("phone");
        await startSolo(socket);
        const { session } = getSocketGame(socket)!;
        session.players.phone.score = 600;

        handleDisconnect(socket);
        assert.equal(session.pauseReason, PauseReason.HostDisconnected);
        assert.equal(session.getConnectedPeopleIDs().length, 0, "otherwise this session would never expire");

        const newSocket = connect("phone-2");
        assert.equal(await reconnect(newSocket, session.name), AttemptReconnectResult.HostSuccess);

        assert.ok(!session.isPaused);
        assert.equal(session.creatorSocketID, "phone-2");
        assert.equal(session.players.phone, undefined);
        assert.equal(session.players["phone-2"].score, 600);
        assert.ok(session.players["phone-2"].connected);

        // the old connection might take a while to notice that it's gone
        handleDisconnect(socket);
        assert.ok(!session.isPaused);
    });

    test("nobody else gets in", async () => {
        const socket = connect("phone");
        await startSolo(socket);
        const { session } = getSocketGame(socket)!;
        const numPlayers = Object.keys(session.players).length;

        const stranger = connect("stranger");
        handlePlayerEvent(stranger, PlayerSocket.Connect, session.name, "client-stranger", "bob", () => {});
        handleHostEvent(stranger, HostSocket.AttemptSpectate, session.name, "client-stranger");
        assert.equal(await reconnect(stranger, session.name, "client-stranger"), AttemptReconnectResult.InvalidClientID);

        assert.equal(Object.keys(session.players).length, numPlayers);
        assert.equal(Object.keys(session.hosts).length, 1);
    });

    test("a player only ever sees their own answer while everyone's answering", async () => {
        const socket = connect("phone");
        await startSolo(socket);
        const { session, broadcast } = getSocketGame(socket)!;
        const botID = Object.keys(session.players).find(playerID => session.players[playerID].botLevel)!;

        session.getCurrentClue()!.bonus = TriviaClueBonus.AllPlay;
        session.state = SessionState.ClueResponse;
        session.players.phone.responses[PlayerResponseType.Clue] = "mine";
        session.players[botID].responses[PlayerResponseType.Clue] = "secret";
        sent = [];
        broadcast.state();

        const updates = sent.filter(({ event }) => event === ServerSocket.UpdateSessionPlayers);
        assert.equal(updates.length, 1);

        const [players] = updates[0].args as [typeof session.players];
        assert.equal(players.phone.responses[PlayerResponseType.Clue], "mine");
        assert.equal(players[botID].responses[PlayerResponseType.Clue], "");
    });

    test("playing again starts right away with the same bots", async () => {
        const socket = connect("phone");
        await startSolo(socket);
        const { session } = getSocketGame(socket)!;
        const playerIDs = Object.keys(session.players);

        session.players.phone.score = 1000;
        session.endGame();
        handleHostEvent(socket, HostSocket.PlayAgain);

        for (let i = 0; i < 100 && session.state !== SessionState.ReadingCategoryNames; i++) {
            await new Promise(resolve => setImmediate(resolve));
        }

        assert.equal(session.state, SessionState.ReadingCategoryNames);
        assert.deepEqual(Object.keys(session.players), playerIDs);
        assert.equal(session.players.phone.score, 0);
    });

    test("starting a solo game leaves the one that someone else is hosting", async () => {
        const host = connect("tv");
        handleHostEvent(host, HostSocket.Connect, "client-tv");
        const { session } = getSocketGame(host)!;

        const socket = connect("phone");
        handlePlayerEvent(socket, PlayerSocket.Connect, session.name, "client-sam", "sam", () => {});
        assert.ok(session.players.phone);

        await startSolo(socket);
        assert.equal(session.players.phone, undefined);
        assert.equal(getSocketGame(host)!.session, session);
        assert.ok(getSocketGame(socket)!.session.isSolo);
    });

    test("starting another game, or leaving, puts an end to the last one", async () => {
        const socket = connect("phone");
        handleHostEvent(socket, HostSocket.Connect, "client-sam");
        const hostedName = getSocketGame(socket)!.session.name;

        await startSolo(socket);
        const soloName = getSocketGame(socket)!.session.name;
        assert.equal(getGame(hostedName), undefined);

        handleHostEvent(socket, HostSocket.LeaveSession, () => {});
        assert.equal(getGame(soloName), undefined);
        assert.equal(getSocketGame(socket), undefined);
    });
});
