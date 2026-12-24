import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Miniflare } from "miniflare";

import { CLUE_EDITION_PATH } from "./clue-edition-path";

// loads every clue into the database that "npm run dev:worker" uses. cf can only do this by itself for databases that also exist on cloudflare

const STATEMENTS_PER_BATCH = 50;

if (!existsSync(CLUE_EDITION_PATH)) {
    throw new Error(`there's nothing at ${CLUE_EDITION_PATH}. use "npm run build-clues" first`);
}

// without an id, a local database is named after its binding
const DATABASE_ID = "CLUES";

const miniflare = new Miniflare({
    resourcePersistencePath: path.resolve(import.meta.dirname, "../../.cloudflare/state/v3"),
    workers: [
        {
            config: {
                name: "load-clues",
                compatibilityDate: "2026-12-17",
                env: { CLUES: { type: "d1", id: DATABASE_ID } },
                manifest: { mainModule: "index.js", modules: { "index.js": { type: "esm", contents: "export default {};" } } }
            }
        }
    ]
});

try {
    const database = await miniflare.getD1Database("CLUES");
    // this is how the file was written. a line break inside of a clue is always escaped
    const statements = readFileSync(CLUE_EDITION_PATH, "utf8").split(/;\n/).filter(Boolean);

    for (let i = 0; i < statements.length; i += STATEMENTS_PER_BATCH) {
        await database.batch(statements.slice(i, i + STATEMENTS_PER_BATCH).map(statement => database.prepare(statement)));
    }

    console.log(await database.prepare("SELECT * FROM edition").first());
} finally {
    await miniflare.dispose();
}
