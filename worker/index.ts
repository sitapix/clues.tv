import { isSessionNameAllowed, SESSION_NAME_LENGTH, SESSION_NAME_LETTERS } from "clues-shared";

import { generateSessionName } from "../server/session/handle-host-event.js";
import type { Room } from "./room.js";

export { Room } from "./room.js";

export interface Env {
    CF_VERSION_METADATA: WorkerVersionMetadata;
    ROOMS: DurableObjectNamespace<Room>;
    CLUES: D1Database;
}

const MAX_CREATE_ATTEMPTS = 10;

// it's impossible for this to be the name of a real room. anyone who's looking for one that couldn't exist ends up here, and finds out that it doesn't
const NOWHERE = "nowhere";

export function isSessionName(name: string) {
    return name.length === SESSION_NAME_LENGTH && [...name].every(letter => SESSION_NAME_LETTERS.includes(letter)) && isSessionNameAllowed(name);
}

// browsers let any website open a socket to any other one, so it's up to us to only accept our own
function isSameOrigin(request: Request, url: URL) {
    const origin = request.headers.get("Origin");
    return !origin || !!process.env.DEBUG_MODE || (URL.canParse(origin) && new URL(origin).host === url.host);
}

async function createRoom(request: Request, env: Env) {
    for (let i = 0; i < MAX_CREATE_ATTEMPTS; i++) {
        const name = generateSessionName();
        if (!isSessionNameAllowed(name)) {
            continue;
        }

        const headers = new Headers(request.headers);
        headers.set("X-New-Room", "true");

        // someone might already be using this name
        const response = await env.ROOMS.getByName(name).fetch(new Request(request, { headers }));
        if (response.status !== 409) {
            return response;
        }
    }

    return new Response("Couldn't find a free game code", { status: 503 });
}

function joinRoom(request: Request, env: Env, name: string) {
    // only we get to decide who's allowed to create a room
    const headers = new Headers(request.headers);
    headers.delete("X-New-Room");

    return env.ROOMS.getByName(isSessionName(name) ? name : NOWHERE).fetch(new Request(request, { headers }));
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        // everything that happens in a game happens over one of these. without a room, this creates a new one
        if (url.pathname === "/api/socket") {
            if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
                return new Response("Expected a websocket", { status: 426 });
            }

            if (!isSameOrigin(request, url)) {
                return new Response("Forbidden", { status: 403 });
            }

            const name = url.searchParams.get("room");
            return name === null ? createRoom(request, env) : joinRoom(request, env, name.toLowerCase());
        }

        // the client asks for this when it's open on "localhost". only this computer can reach a worker that's running on it, so there isn't another address
        if (url.pathname === "/api/lan-address") {
            return Response.json({});
        }

        const [, roomName] = /^\/api\/rooms\/([^/]+)$/.exec(url.pathname) ?? [];

        if (roomName !== undefined) {
            const name = roomName.toLowerCase();
            try {
                const exists = isSessionName(name) && (await env.ROOMS.getByName(name).exists());
                return Response.json({ exists }, { headers: { "Cache-Control": "no-store" } });
            } catch {
                // an unreadable room may still have a game. let the player try again
                return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
            }
        }

        // there's only one page, so whoever's looking for another one probably wants that. a missing file is really missing though
        const isPage = url.pathname !== "/" && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/assets/") && !url.pathname.includes(".");
        if (isPage && (request.method === "GET" || request.method === "HEAD")) {
            return new Response(null, { status: 302, headers: { Location: `/${url.search}` } });
        }

        if (url.pathname.startsWith("/assets/") && url.pathname.endsWith(".js")) {
            console.log({ event: "missing script", version: env.CF_VERSION_METADATA?.id });
        }
        return new Response("Not found", { status: 404 });
    }
} satisfies ExportedHandler<Env>;
