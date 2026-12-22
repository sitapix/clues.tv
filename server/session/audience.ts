
import { HostServerSocket, ServerSocket, SocketID } from "jparty-shared";
import { Namespace } from "socket.io";

export type AudienceEvent = ServerSocket | HostServerSocket;

// everyone who can hear about a session. the game only ever talks to its clients through this, so it doesn't need a real server in order to run
export interface Audience {
    toEveryone(event: AudienceEvent, ...args: any[]): void;
    toEveryoneExcept(clientIDs: SocketID[], event: AudienceEvent, ...args: any[]): void;
    toClients(clientIDs: SocketID[], event: AudienceEvent, ...args: any[]): void;
}

export class SocketAudience implements Audience {
    constructor(private namespace: Namespace, private roomName: string) { }

    toEveryone(event: AudienceEvent, ...args: any[]) {
        this.namespace.in(this.roomName).emit(event, ...args);
    }

    toEveryoneExcept(clientIDs: SocketID[], event: AudienceEvent, ...args: any[]) {
        this.namespace.in(this.roomName).except(clientIDs).emit(event, ...args);
    }

    toClients(clientIDs: SocketID[], event: AudienceEvent, ...args: any[]) {
        // careful: socket.io treats an empty list of recipients as "everyone on the entire server"
        if (clientIDs.length) {
            this.namespace.to(clientIDs).emit(event, ...args);
        }
    }
}
