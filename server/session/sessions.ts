import { ServerSocket, type SocketID, VoiceType } from "clues-shared";

import type { Audience } from "./audience.js";
import { GameFlow } from "./game-flow.js";
import { Session } from "./session.js";

// don't let "the man" convince you that 1000 and 60 are magic numbers
const LOBBY_EXPIRATION_PERIOD_MS = 10 * 60 * 1000;
// dinner can take a while, and nobody should have to start over because of it
const GAME_EXPIRATION_PERIOD_MS = 12 * 60 * 60 * 1000;
const SESSION_EXPIRATION_CHECK_INTERVAL_MS = 1 * 60 * 1000;

// every active session on this server
// (this isn't a plain object because session names come from user input, and nobody should be able to join a session named "constructor")
const games = new Map<string, GameFlow>();

// how long a session sticks around once everyone's gone
export function getExpirationPeriodMs({ isGameInProgress }: Session) {
    return isGameInProgress ? GAME_EXPIRATION_PERIOD_MS : LOBBY_EXPIRATION_PERIOD_MS;
}

// every once in a while, check our sessions and delete any stale ones
function deleteStaleSessions() {
    for (const [sessionName, { session, broadcast }] of games) {
        if (Date.now() - session.lastUpdatedTimeMs <= getExpirationPeriodMs(session)) {
            continue;
        }

        const hasConnectedHost = Object.values(session.hosts).some(host => host.connected);
        if (hasConnectedHost || session.getConnectedPeopleIDs().length) {
            session.lastUpdatedTimeMs = Date.now();
            continue;
        }

        broadcast.toEveryone(ServerSocket.CancelGame);
        deleteSession(sessionName);
    }
}

export function startExpiringSessions() {
    setInterval(deleteStaleSessions, SESSION_EXPIRATION_CHECK_INTERVAL_MS).unref();
}

export function createSession(sessionName: string, hostID: SocketID, clientID: string, audience: Audience) {
    const session = new Session(sessionName, hostID, clientID);

    // modern masculine is normally the default, but we can't use it if open AI TTS is disabled. the local voice is the next best thing
    if (!process.env.USE_OPENAI_TTS) {
        session.voiceType = VoiceType.LocalFeminine;
    }

    return openGame(new GameFlow(session, audience));
}

export function openGame(game: GameFlow) {
    games.set(game.session.name, game);
    return game;
}

// this game belonged to a room that isn't running anymore, so there's nothing left to stop
export function forgetGame(sessionName: string) {
    games.delete(sessionName);
}

export function getGame(sessionName: string) {
    const game = games.get(sessionName);
    if (game) {
        game.session.lastUpdatedTimeMs = Date.now();
    }

    return game;
}

export function getSession(sessionName: string) {
    return getGame(sessionName)?.session;
}

export function deleteSession(sessionName: string) {
    games.get(sessionName)?.close();
    games.delete(sessionName);
}
