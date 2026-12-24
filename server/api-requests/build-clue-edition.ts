import { closeSync, existsSync, openSync, statSync, writeSync } from "node:fs";

import { createClueEdition } from "./clue-edition";
import { CLUE_EDITION_PATH } from "./clue-edition-path";
import { openTriviaDatabase, TRIVIA_DB_PATH } from "./trivia-db-file";

// writes every clue to a file that can be loaded into a worker's database, i.e. with "npm run load-clues:local".

if (!TRIVIA_DB_PATH || !existsSync(TRIVIA_DB_PATH)) {
    throw new Error("there's no clue database to build this from. see TRIVIA_DB_PATH");
}

const { statements, ...counts } = createClueEdition(openTriviaDatabase(TRIVIA_DB_PATH));

const file = openSync(CLUE_EDITION_PATH, "w");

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
console.log({ ...counts, sizeMB: Math.round(statSync(CLUE_EDITION_PATH).size / 1e5) / 10, longestStatement, outputPath: CLUE_EDITION_PATH });
