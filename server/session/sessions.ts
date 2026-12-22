
import { ServerSocket, type SocketID, VoiceType } from "jparty-shared";

import type { Audience } from "./audience.js";
import { GameFlow } from "./game-flow.js";
import { Session } from "./session.js";

// don't let "the man" convince you that 1000 and 60 are magic numbers
const SESSION_EXPIRATION_PERIOD_MS = 10 * 60 * 1000;
const SESSION_EXPIRATION_CHECK_INTERVAL_MS = 1 * 60 * 1000;

// every active session on this server
// (this isn't a plain object because session names come from user input, and nobody should be able to join a session named "constructor")
const games = new Map<string, GameFlow>();

// every once in a while, check our sessions and delete any stale ones
setInterval(() => {
    for (const [sessionName, { session, broadcast }] of games) {
        if ((Date.now() - session.lastUpdatedTimeMs) <= SESSION_EXPIRATION_PERIOD_MS) {
            continue;
        }

        const hasConnectedHost = Object.values(session.hosts).some(host => host.connected);
        if (hasConnectedHost || session.getConnectedPlayerIDs().length) {
            session.lastUpdatedTimeMs = Date.now();
            continue;
        }

        broadcast.toEveryone(ServerSocket.CancelGame);
        deleteSession(sessionName);
    }
}, SESSION_EXPIRATION_CHECK_INTERVAL_MS).unref();

export function createSession(sessionName: string, hostID: SocketID, clientID: string, audience: Audience) {
    const session = new Session(sessionName, hostID, clientID);

    // modern masculine is normally the default, but we can't use it if open AI TTS is disabled. the local voice is the next best thing
    if (!process.env.USE_OPENAI_TTS) {
        session.voiceType = VoiceType.LocalFeminine;
    }

    const game = new GameFlow(session, audience);
    games.set(sessionName, game);

    return game;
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

export function getAllSessions() {
    return [...games.values()].map(game => game.session);
}

export function deleteSession(sessionName: string) {
    games.get(sessionName)?.close();
    games.delete(sessionName);
}
