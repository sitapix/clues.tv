import { CheatSocket, ClientSocket, HostSocket, isEnumValue, PlayerSocket } from "clues-shared";

import { handleAttemptReconnect, handleAttemptReturn } from "./client-connections.js";
import handleCheatEvent from "./handle-cheat-event.js";
import handleHostEvent from "./handle-host-event.js";
import handlePlayerEvent from "./handle-player-event.js";
import type { GameSocket } from "./sockets.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";

// everything that a client can say to us goes through here. these arguments could be anything (literally), so it's up to each handler to check its own
// biome-ignore lint/suspicious/noExplicitAny: there's no way to check the type of a callback
export function handleEvent(socket: GameSocket, event: string, ...args: any[]) {
    if (isEnumValue(ClientSocket, event)) {
        if (event === ClientSocket.AttemptReconnect) {
            handleAttemptReconnect(socket, ...args);
        } else if (event === ClientSocket.AttemptReturn) {
            handleAttemptReturn(socket, ...args);
        } else if (typeof args[0] === "function") {
            args[0](Date.now());
        }

        return;
    }

    if (isEnumValue(CheatSocket, event)) {
        if (process.env.DEBUG_MODE) {
            handleCheatEvent(socket, event);
        }

        return;
    }

    if (isEnumValue(HostSocket, event)) {
        handleHostEvent(socket, event, ...args);
        return;
    }

    if (isEnumValue(PlayerSocket, event)) {
        handlePlayerEvent(socket, event, ...args);
        return;
    }

    debugLog(LogCategory.Server, `couldn't find an event handler for event: ${event}`, LogVerbosity.Verbose);
}
