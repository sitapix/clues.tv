
/*
Mock socket:
A tool for debugging a client that isn't connected to a real web socket

- Debugging with an offline client is convenient because it can utilize hot-reloading, but in the absence of a real server we need to simulate game events somehow
- To do this: an offline client listens to these events instead of the real ones (see server-events.ts)
- Then, we use a suite of debug commands to send those events with dummy data in order to test the client under realistic conditions
*/

import { HostServerSocket, ServerSocket } from "jparty-shared";

type MockSocketEventHandler = (...args: any[]) => void;

const mockSocketEventHandlers = new Map<string, Set<MockSocketEventHandler>>();

export function onMockSocketEvent(event: ServerSocket | HostServerSocket, handler: MockSocketEventHandler) {
    const handlers = mockSocketEventHandlers.get(event) || new Set();
    mockSocketEventHandlers.set(event, handlers);
    handlers.add(handler);

    return () => { handlers.delete(handler); };
}

export function emitMockSocketEvent(event: ServerSocket | HostServerSocket, ...args: any[]) {
    mockSocketEventHandlers.get(event)?.forEach(handler => handler(...args));
}
