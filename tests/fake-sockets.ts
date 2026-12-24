import { deleteSession } from "../server/session/sessions";
import type { GameSocket } from "../server/session/sockets";

// what everyone was sent, by socket ID. there's no real server here, so rooms are only sets of IDs
export const sent: { id: string; event: string; args: unknown[] }[] = [];
const rooms = new Map<string, Set<string>>();
const sockets = new Map<string, GameSocket>();

const emitTo = (ids: Iterable<string>) => ({
    emit: (event: string, ...args: unknown[]) => {
        for (const id of ids) {
            sent.push({ id, event, args });
        }
    }
});

const namespace = {
    sockets,
    to: (ids: string[]) => emitTo(ids),
    in: (room: string) => ({
        ...emitTo(rooms.get(room) ?? []),
        except: (ids: string[]) => emitTo([...(rooms.get(room) ?? [])].filter(id => !ids.includes(id)))
    })
};

export function connect(id: string) {
    const socket = {
        id,
        connected: true,
        data: {},
        nsp: namespace,
        emit: (event: string, ...args: unknown[]) => sent.push({ id, event, args }),
        join: (room: string) => rooms.set(room, (rooms.get(room) ?? new Set()).add(id)),
        leave: (room: string) => rooms.get(room)?.delete(id)
    } as unknown as GameSocket;

    sockets.set(id, socket);
    return socket;
}

export const getLast = (id: string, event: string) => sent.filter(message => message.id === id && message.event === event).at(-1)?.args;

export function reset() {
    for (const room of rooms.keys()) {
        deleteSession(room);
    }

    rooms.clear();
    sockets.clear();
    sent.length = 0;
}
