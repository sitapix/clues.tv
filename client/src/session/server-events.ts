import type { ServerEvent, ServerEventHandler, ServerEventHandlers } from "jparty-shared";

import { isOffline } from "../misc/env";
import { onMockSocketEvent } from "../misc/mock-socket";
import { socket } from "../misc/socket";

// the only place that anything from the server comes in. an offline client gets the same events from its debug commands instead.
// returns a function that stops listening
export function onServerEvent<E extends ServerEvent>(event: E, handler: ServerEventHandler<E>): () => void {
    if (isOffline) {
        return onMockSocketEvent(event, handler);
    }

    // socket.io can't tell that this is the right handler until it knows which event it's for
    const listener = handler as Parameters<typeof socket.on<E>>[1];
    socket.on(event, listener);
    return () => {
        socket.off(event, listener);
    };
}

// afterEach is called once an event has been handled, no matter which one it was
export function onServerEvents(handlers: ServerEventHandlers, afterEach?: () => void) {
    const listen = <E extends ServerEvent>(event: E) => {
        const handler: ServerEventHandler<E> | undefined = handlers[event];

        return (
            handler &&
            onServerEvent(event, (...args) => {
                handler(...args);
                afterEach?.();
            })
        );
    };

    const removeHandlers = (Object.keys(handlers) as ServerEvent[]).map(event => listen(event)).filter(removeHandler => !!removeHandler);
    return () => removeHandlers.forEach(removeHandler => removeHandler());
}
