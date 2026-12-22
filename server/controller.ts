
import compression from "compression";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import { CheatSocket, ClientSocket, ClientSocketCallback, Feedback, HostSocket, PlayerSocket, ReservedEvent, ServerSocket } from "jparty-shared";
import { networkInterfaces } from "os";
import path from "path";
import { Server, Socket } from "socket.io";
import { fileURLToPath } from "url";

import { handleSubmitFeedback } from "./api-requests/feedback.js";
import { streamVoiceAudio } from "./api-requests/tts.js";
import { debugLog, LogCategory, LogVerbosity } from "./misc/log.js";
import { handleAttemptReconnect, handleDisconnect } from "./session/client-connections.js";
import handleCheatEvent from "./session/handle-cheat-event.js";
import handleHostEvent from "./session/handle-host-event.js";
import handlePlayerEvent from "./session/handle-player-event.js";
import { getAllSessions } from "./session/sessions.js";

dotenv.config({ quiet: true });

const app = express();
const server = createServer(app);

const io = new Server(server, { pingInterval: 10000, pingTimeout: 10000 });
const port = process.env.PORT || 3000;

// gzip responses (most importantly the client JS bundle, which every new visitor downloads)
app.use(compression());

// serve react files from the client build folder
const clientDirname = path.join(path.dirname(fileURLToPath(import.meta.url)), "../client");
app.use(express.static(path.join(clientDirname, "build")));

// serve the QA dashboard
if (process.env.DEBUG_MODE) {
    app.get("/qa", (_req, res) => res.sendFile(path.join(clientDirname, "qa-dashboard.html")));
}

app.get("/api/voice", streamVoiceAudio);

// a phone can't open "localhost". if that's how the host opened this page: tell them which address will work for everyone else on their wifi
app.get("/api/lan-address", (req, res) => {
    const isLocalRequest = !req.headers["x-forwarded-for"] && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "");
    const lanAddress = Object.values(networkInterfaces()).flat().find(info => info && (info.family === "IPv4") && !info.internal)?.address;

    res.json({ address: isLocalRequest ? lanAddress : undefined });
});

io.on(ReservedEvent.Connection, (socket: Socket) => {
    if (process.env.DEBUG_MODE) {
        socket.emit(ServerSocket.EnableDebugMode);
    }

    socket.on(ReservedEvent.Disconnect, () => {
        handleDisconnect(socket);
    });

    // client socket events can be emitted by any client so we don't handle them as host or player events specifically
    // todo: if there ends up being a lot more of these they should be in their own "handle-client-events" file
    socket.on(ClientSocket.AttemptReconnect, (sessionName: string, clientID: string, callback: ClientSocketCallback[ClientSocket.AttemptReconnect]) => {
        handleAttemptReconnect(socket, sessionName, clientID, callback);
    });

    socket.on(ClientSocket.SubmitFeedback, (feedback: Feedback, callback: ClientSocketCallback[ClientSocket.SubmitFeedback]) => {
        try {
            handleSubmitFeedback(socket, feedback, (typeof callback === "function") ? callback : () => { });
        }
        catch (e) {
            console.error(e);
        }
    });

    socket.on(ClientSocket.SyncClock, (callback: ClientSocketCallback[ClientSocket.SyncClock]) => {
        if (typeof callback === "function") {
            callback(Date.now());
        }
    });

    socket.onAny((event: string, ...args: any[]) => {
        if (Object.values(ClientSocket).includes(event as ClientSocket)) {
            // handled above
            return;
        }

        if (Object.values(CheatSocket).includes(event as CheatSocket)) {
            if (process.env.DEBUG_MODE) {
                handleCheatEvent(socket, event as CheatSocket);
            }

            return;
        }

        if (Object.values(HostSocket).includes(event as HostSocket)) {
            handleHostEvent(socket, event as HostSocket, ...args);
            return;
        }

        if (Object.values(PlayerSocket).includes(event as PlayerSocket)) {
            handlePlayerEvent(socket, event as PlayerSocket, ...args);
            return;
        }

        debugLog(LogCategory.Server, `couldn't find an event handler for event: ${event}`, LogVerbosity.Normal);
    });
});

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

    // if the server is shutting down for any reason, log all of the sessions in progress so we can assess the damage (if any)
    if (process.env.NODE_ENV === "production") {
        try {
            const sessionSnapshots = getAllSessions().map(session => ({
                name: session.name,
                state: session.state,
                gameCount: session.gameCount,
                players: Object.values(session.players).map(player => ({ name: player.name, score: player.score }))
            }));

            console.log(JSON.stringify(sessionSnapshots));
        }
        catch (e) {
            console.error(e);
        }
    }

    // finally, cancel any games in progress so all current players are notified. exiting immediately would cut this message off before it's sent
    io.emit(ServerSocket.CancelGame, true);
    setTimeout(() => process.exit(exitCode), SHUTDOWN_DELAY_MS);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGQUIT"]) {
    process.on(signal, () => shutdown(0));
}

// a non-zero exit code lets our host know that this wasn't on purpose
process.on("uncaughtException", (error) => {
    console.error(error);
    shutdown(1);
});
