import { closeSync, existsSync, openSync, statSync, writeSync } from "node:fs";
import path from "node:path";

import { createClueEdition } from "./clue-edition";
import { openTriviaDatabase, TRIVIA_DB_PATH } from "./trivia-db-file";

// writes every clue to a file that can be loaded into a worker's database, i.e. with "npm run load-clues:local".
// these clues aren't ours to give away, so this has to stay somewhere that git ignores

if (!TRIVIA_DB_PATH || !existsSync(TRIVIA_DB_PATH)) {
    throw new Error("there's no clue database to build this from. see TRIVIA_DB_PATH");
}

const { statements, ...counts } = createClueEdition(openTriviaDatabase(TRIVIA_DB_PATH));

const outputPath = path.resolve(import.meta.dirname, "../../data/clue-edition.sql");
const file = openSync(outputPath, "w");

for (let i = 0; i < statements.length; i += 1000) {
    writeSync(
        file,
        statements
            .slice(i, i + 1000)
            .map(statement => `${statement};\n`)
            .join("")
    );
}

closeSync(file);

const longestStatement = statements.reduce((max, statement) => Math.max(max, Buffer.byteLength(statement)), 0);
console.log({ ...counts, sizeMB: Math.round(statSync(outputPath).size / 1e5) / 10, longestStatement, outputPath });
