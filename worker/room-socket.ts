import type { SocketID } from "clues-shared";

import type { GameNamespace, GameSocket, SocketData } from "../server/session/sockets.js";

// what we remember about a connection while its room is asleep
export interface SocketAttachment {
    id: SocketID;
    version: string;
    isScreen?: boolean;
    newSessionName?: string | undefined;
    // whoever this is in the current game, if they're in it
    clientID?: string | undefined;
    connectTimeMs: number;
}

// an event looks like { e: name, a: arguments, k: which callback to answer, if there is one }, and an answer looks like { k, a }.
// see client/src/misc/room-socket.ts for the other side of this
export interface Frame {
    e?: string;
    a?: unknown[];
    k?: number;
}

// makes a websocket look like the kind of socket that the rest of the game already knows how to use
export class RoomSocket implements GameSocket {
    readonly id: SocketID;
    connected = true;
    data: SocketData = {};

    constructor(
        readonly ws: WebSocket,
        public attachment: SocketAttachment,
        readonly nsp: GameNamespace
    ) {
        this.id = attachment.id;
        this.data.newSessionName = attachment.newSessionName;
    }

    // rooms are only a name here, because everyone who's connected to us is in the same one (or hasn't joined it yet)
    join() {}
    leave() {}

    emit(event: string, ...args: unknown[]) {
        return this.send(JSON.stringify({ e: event, a: args } satisfies Frame));
    }

    send(message: string) {
        try {
            this.ws.send(message);
            return true;
        } catch {
            // it's already gone. we'll hear about that soon enough
            return false;
        }
    }

    remember(clientID: string | undefined, isScreen: boolean) {
        if (clientID !== this.attachment.clientID || isScreen !== this.attachment.isScreen) {
            this.attachment = { ...this.attachment, clientID, isScreen };
            this.ws.serializeAttachment(this.attachment);
        }
    }
}

const emitTo = (sockets: Iterable<RoomSocket>) => ({
    emit: (event: string, ...args: unknown[]) => {
        const message = JSON.stringify({ e: event, a: args } satisfies Frame);

        for (const socket of sockets) {
            socket.send(message);
        }

        return true;
    }
});

// the only parts of a socket.io namespace that the game uses
export function createNamespace(sockets: Map<SocketID, RoomSocket>): GameNamespace {
    const getSockets = (ids: SocketID[]) => ids.map(id => sockets.get(id)).filter(socket => socket !== undefined);
    const getRoom = (name: string) => [...sockets.values()].filter(socket => socket.data.sessionName === name);

    const namespace = {
        sockets,
        to: (ids: SocketID[]) => emitTo(getSockets(ids)),
        in: (name: string) => ({
            ...emitTo(getRoom(name)),
            except: (ids: SocketID[]) => emitTo(getRoom(name).filter(socket => !ids.includes(socket.id)))
        })
    };

    return namespace as unknown as GameNamespace;
}
