import { bindings, defineConfig, exports } from "cf/config";

// not a secret. local databases are named after it too
export const CLUES_DATABASE_ID = "f86853e2-ba1e-41ec-ba7f-b53c645e539e";

// "--mode test" is a separate worker that only we can open, for trying things out on real devices. it reads the same clues
const getName = (mode: string | undefined) => (mode === "test" ? "clues-test" : "clues");

export default defineConfig(({ mode }) => ({
    worker: {
        name: getName(mode),
        // you have to sign in to open the test worker, but cloudflare access only knows about this one address. so there can't be any others
        workersDev: mode === "test",
        previewUrls: false,
        domains: mode === "test" ? [] : ["clues.tv"],
        compatibilityDate: "2026-12-17",
        compatibilityFlags: ["nodejs_compat"],
        entrypoint: "worker/index.ts",
        // everything besides the api is only a file, and those are free. wrangler.config.ts knows where they are.
        // the worker only hears about the ones that don't exist. if they turned into the home page, a browser could keep that instead of our code
        assets: { notFoundHandling: "none", runWorkerFirst: ["/api/*"] },
        // room codes are in the lookup path too, so don't record automatic request logs
        observability: { enabled: true, redactQueryString: true, logs: { invocationLogs: false }, traces: { enabled: false } },
        env: {
            CF_VERSION_METADATA: bindings.versionMetadata(),
            ROOMS: bindings.durableObject({ worker: getName(mode), exportName: "Room" }),
            // every clue, built from the database in /data (see server/api-requests/clue-edition.ts). without them, games are made of test clues
            CLUES: bindings.d1({ name: "clues", id: CLUES_DATABASE_ID }),
            // tests turn this on by themselves. it has to be off for anything that gets deployed
            DEBUG_MODE: bindings.text(mode === "debug" ? "true" : "")
        },
        exports: {
            Room: exports.durableObject({ storage: "sqlite" })
        }
    }
}));
