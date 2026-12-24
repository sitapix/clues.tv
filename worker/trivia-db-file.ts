import type { DatabaseSync } from "node:sqlite";

// a worker doesn't have any files. until it has a database of its own, every game is made of test clues (see trivia-db.ts)
export const TRIVIA_DB_PATH = "";

export function openTriviaDatabase(filePath: string): DatabaseSync {
    throw new Error(`a worker can't open ${filePath}`);
}
