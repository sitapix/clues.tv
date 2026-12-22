/*
Mock socket:
A tool for debugging a client that isn't connected to a real web socket

- Debugging with an offline client is convenient because it can utilize hot-reloading, but in the absence of a real server we need to simulate game events somehow
- To do this: an offline client listens to these events instead of the real ones (see server-events.ts)
- Then, we use a suite of debug commands to send those events with dummy data in order to test the client under realistic conditions
*/

import type { ServerEvent, ServerEventArgs, ServerEventHandler } from "jparty-shared";

const mockSocketEventHandlers: { [E in ServerEvent]?: Set<ServerEventHandler<E>> } = {};

export function onMockSocketEvent<E extends ServerEvent>(event: E, handler: ServerEventHandler<E>) {
    const allHandlers: { [Event in E]?: Set<ServerEventHandler<Event>> } = mockSocketEventHandlers;
    const handlers: Set<ServerEventHandler<E>> = allHandlers[event] ?? new Set();
    allHandlers[event] = handlers;
    handlers.add(handler);

    return () => {
        handlers.delete(handler);
    };
}

export function emitMockSocketEvent<E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>) {
    mockSocketEventHandlers[event]?.forEach(handler => handler(...args));
}
