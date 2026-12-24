import { mkdirSync } from "node:fs";
import path from "node:path";
import { createTestHarness } from "wrangler";

// the worker's own types don't mix with node's, so this is only the part that we need (see worker/room.ts)
interface Env {
    ROOMS: { getByName(name: string): { crash(): Promise<void> } };
}

export type RoomServer = Awaited<ReturnType<typeof startRoomServer>>;

// the real worker, running on this computer. nothing that happens in here ever leaves it
export async function startRoomServer() {
    // the worker won't start without this, but none of these tests need to build a client first
    mkdirSync(path.resolve(import.meta.dirname, "../client/dist"), { recursive: true });

    const harness = createTestHarness({
        workers: [{ configPath: path.resolve(import.meta.dirname, "../wrangler.jsonc"), vars: { DEBUG_MODE: "true" } }]
    });

    const { url } = await harness.listen();
    const worker = harness.getWorker();

    return {
        url: `ws://${url.host}`,
        getLogs: () => harness.getLogs(),
        close: () => harness.close(),

        // what happens to a room when cloudflare restarts it, no matter what it's in the middle of
        async crash(name: string) {
            const { ROOMS } = (await worker.getEnv()) as Env;
            // it's not around anymore to tell us how that went
            await ROOMS.getByName(name)
                .crash()
                .catch(() => {});
        },

        // when nothing's going on, a room gets removed from memory without anyone losing their connection. this waits until it's able to
        sleep: (name: string) => worker.evictDurableObject("ROOMS", { name, webSockets: "hibernate" }),

        // everything that this room has written to storage, and how big it was
        getSaves: (name: string) =>
            harness
                .getLogs()
                .map(({ message }) => new RegExp(`\\(${name}\\) saved ([a-z]+)\\S* \\((\\d+) characters\\)`).exec(`${message}`))
                .filter(match => match !== null)
                .map(([, key, size]) => ({ key, size: Number(size) }))
    };
}
