import type { ServerEvent, ServerEventArgs, SocketID } from "jparty-shared";

import type { GameNamespace } from "./sockets.js";

// everyone who can hear about a session. the game only ever talks to its clients through this, so it doesn't need a real server in order to run
export interface Audience {
    toEveryone<E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>): void;
    toEveryoneExcept<E extends ServerEvent>(clientIDs: SocketID[], event: E, ...args: ServerEventArgs<E>): void;
    toClients<E extends ServerEvent>(clientIDs: SocketID[], event: E, ...args: ServerEventArgs<E>): void;
}

export class SocketAudience implements Audience {
    constructor(
        private namespace: GameNamespace,
        private roomName: string
    ) {}

    toEveryone<E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>) {
        this.namespace.in(this.roomName).emit(event, ...args);
    }

    toEveryoneExcept<E extends ServerEvent>(clientIDs: SocketID[], event: E, ...args: ServerEventArgs<E>) {
        this.namespace
            .in(this.roomName)
            .except(clientIDs)
            .emit(event, ...args);
    }

    toClients<E extends ServerEvent>(clientIDs: SocketID[], event: E, ...args: ServerEventArgs<E>) {
        // careful: socket.io treats an empty list of recipients as "everyone on the entire server"
        if (clientIDs.length) {
            this.namespace.to(clientIDs).emit(event, ...args);
        }
    }
}
