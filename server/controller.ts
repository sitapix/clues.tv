import compression from "compression";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "node:http";
import { ReservedEvent, ServerSocket, SOCKET_PROTOCOL_VERSION, UPDATE_MESSAGE } from "clues-shared";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { Server } from "socket.io";
import { fileURLToPath } from "node:url";

import { streamVoiceAudio } from "./api-requests/tts.js";
import { getLANAddress } from "./misc/lan-address.js";
import { debugLog, LogCategory, LogVerbosity } from "./misc/log.js";
import { handleDisconnect } from "./session/client-connections.js";
import { handleEvent } from "./session/handle-event.js";
import { startExpiringSessions } from "./session/sessions.js";
import type { GameServer } from "./session/sockets.js";

dotenv.config({ quiet: true });

const app = express();
const server = createServer(app);

// both sides use these to find out that a connection is dead, which takes up to both of them combined. nobody can start over before they know
const io: GameServer = new Server(server, { pingInterval: 5000, pingTimeout: 5000 });
const port = process.env.PORT || 3000;

// gzip responses (most importantly the client JS bundle, which every new visitor downloads)
app.use(compression());

// serve react files from the client build folder
const clientDirname = path.join(path.dirname(fileURLToPath(import.meta.url)), "../client");
const buildDirname = path.join(clientDirname, "build");
// the same as client/public/_headers, which is only for cloudflare
app.use("/assets", express.static(path.join(buildDirname, "assets"), { immutable: true, maxAge: "1y" }));
app.use(express.static(buildDirname));

// serve the QA dashboard
if (process.env.DEBUG_MODE) {
    app.get("/qa", (_req, res) => res.sendFile(path.join(clientDirname, "qa-dashboard.html")));
}

app.get("/api/voice", streamVoiceAudio);

// a phone can't open "localhost". if that's how the host opened this page: tell them which address will work for everyone else on their wifi
app.get("/api/lan-address", (req, res) => {
    const isLocalRequest = !req.headers["x-forwarded-for"] && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "");

    res.json({ address: isLocalRequest ? getLANAddress(networkInterfaces()) : undefined });
});

io.use((socket, next) => {
    next(socket.handshake.query.version === SOCKET_PROTOCOL_VERSION ? undefined : new Error(UPDATE_MESSAGE));
});

io.on(ReservedEvent.Connection, socket => {
    if (process.env.DEBUG_MODE) {
        socket.emit(ServerSocket.EnableDebugMode);
    }

    socket.on(ReservedEvent.Disconnect, () => {
        handleDisconnect(socket);
    });

    socket.onAny((event: string, ...args: unknown[]) => handleEvent(socket, event, ...args));
});

startExpiringSessions();
server.listen(port, () => debugLog(LogCategory.Server, `server is running at port: ${port}`, LogVerbosity.Normal));

// how long to wait for connected clients to hear that we're shutting down
const SHUTDOWN_DELAY_MS = 500;

let isShuttingDown = false;

function shutdown(exitCode: number) {
    if (isShuttingDown) {
        return;
    }

    isShuttingDown = true;

    debugLog(LogCategory.Server, `server is shutting down`, LogVerbosity.Normal);

    // cancel any games in progress so all current players are notified. exiting immediately would cut this message off before it's sent
    io.emit(ServerSocket.CancelGame, true);
    setTimeout(() => process.exit(exitCode), SHUTDOWN_DELAY_MS);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGQUIT"]) {
    process.on(signal, () => shutdown(0));
}

// a non-zero exit code lets our host know that this wasn't on purpose
process.on("uncaughtException", error => {
    console.error(error);
    shutdown(1);
});
