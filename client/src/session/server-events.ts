import { HostServerSocket, ServerSocket } from "jparty-shared";

import { isOffline } from "../misc/env";
import { onMockSocketEvent } from "../misc/mock-socket";
import { socket } from "../misc/socket";

// the only place that anything from the server comes in. an offline client gets the same events from its debug commands instead.
// returns a function that stops listening
export function onServerEvent(event: ServerSocket | HostServerSocket, handler: (...args: any[]) => void): () => void {
    if (isOffline) {
        return onMockSocketEvent(event, handler);
    }

    socket.on(event as string, handler);
    return () => { socket.off(event as string, handler); };
}

export function onServerEvents(handlers: { [event: string]: (...args: any[]) => void }) {
    const removeHandlers = Object.entries(handlers).map(([event, handler]) => onServerEvent(event as ServerSocket | HostServerSocket, handler));
    return () => removeHandlers.forEach(removeHandler => removeHandler());
}
