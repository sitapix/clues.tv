import { bindings, defineConfig, exports } from "cf/config";

const NAME = "clues";

export default defineConfig(({ mode }) => ({
    worker: {
        name: NAME,
        compatibilityDate: "2026-12-17",
        compatibilityFlags: ["nodejs_compat"],
        entrypoint: "worker/index.ts",
        // everything besides the api is only a file, and those are free. wrangler.config.ts knows where they are
        assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
        env: {
            ROOMS: bindings.durableObject({ worker: NAME, exportName: "Room" }),
            // every clue, built from the database in /data (see server/api-requests/clue-edition.ts). without them, games are made of test clues
            CLUES: bindings.d1({ name: "clues" }),
            // tests turn this on by themselves. it has to be off for anything that gets deployed
            DEBUG_MODE: bindings.text(mode === "debug" ? "true" : "")
        },
        exports: {
            Room: exports.durableObject({ storage: "sqlite" })
        }
    }
}));
