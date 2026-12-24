import { getEnumValues, TriviaClueDifficulty } from "clues-shared";

// a clue database has to be cheap to read from a worker: it can't keep half a million clues in memory, and every row that it looks at counts towards
// a daily limit. so all of the searching happens ahead of time (see clue-edition.ts), and a whole game only takes a few dozen rows

export const CREATE_EDITION_TABLES_SQL = [
    // every category that has at least one clue from this year, and how many there are (see packCategoryYear)
    "CREATE TABLE years (year INTEGER PRIMARY KEY, categories TEXT NOT NULL, final_clues TEXT NOT NULL) STRICT",
    "CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL, clues TEXT NOT NULL) STRICT",
    `CREATE TABLE final_clues (
        id INTEGER PRIMARY KEY, category_name TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, year INTEGER NOT NULL, similar_answers TEXT NOT NULL
    ) STRICT`,
    // see getAnswerShard
    "CREATE TABLE known_answers (shard INTEGER PRIMARY KEY, keys TEXT NOT NULL) STRICT",
    // this is the last thing to be saved, so an edition that has one is complete
    "CREATE TABLE edition (id TEXT PRIMARY KEY, num_clues INTEGER NOT NULL, num_final_clues INTEGER NOT NULL) STRICT"
];

export const EDITION_TABLES = ["edition", "years", "categories", "final_clues", "known_answers"];

// final clues are in a table of their own, so without this they'd have the same IDs as regular ones
export const FINAL_CLUE_ID_OFFSET = 1_000_000;

export type PackedClue = [id: number, question: string, answer: string, difficulty: TriviaClueDifficulty, year: number, similarAnswers: string[]];

const DIFFICULTIES = getEnumValues(TriviaClueDifficulty);

// ==================
// years
// ==================

// a category's ID, and how many clues it has at each difficulty, all in 32 bits
const COUNT_BITS = 3;
const MAX_COUNT = 2 ** COUNT_BITS - 1;
const ID_SHIFT = COUNT_BITS * DIFFICULTIES.length;
export const MAX_CATEGORY_ID = 2 ** (32 - ID_SHIFT) - 1;

export function packCategoryYear(categoryID: number, countsByDifficulty: number[]) {
    if (categoryID > MAX_CATEGORY_ID) {
        throw new Error(`category ID ${categoryID} is too large`);
    }

    // more than this many in the same year is rare enough that it's fine to lose count
    const counts = countsByDifficulty.reduce((bits, count, index) => bits | (Math.min(count, MAX_COUNT) << (index * COUNT_BITS)), 0);
    return ((categoryID << ID_SHIFT) | counts) >>> 0;
}

export function encodeCategoryYears(packed: number[]) {
    return Buffer.from(new Uint32Array(packed).buffer).toString("base64");
}

export function decodeCategoryYears(encoded: string) {
    // this could be anywhere in a larger buffer, and numbers need to be aligned
    return new Uint32Array(new Uint8Array(Buffer.from(encoded, "base64")).buffer);
}

// finds the categories that have enough clues at every difficulty, only counting clues from these years
export function findCategoryIDs(years: Uint32Array[], minRequiredCluesPerDifficulty: number) {
    const maxID = years.reduce((max, year) => year.reduce((yearMax, packed) => Math.max(yearMax, packed >>> ID_SHIFT), max), 0);
    const counts = new Uint16Array((maxID + 1) * DIFFICULTIES.length);

    for (const year of years) {
        for (const packed of year) {
            const offset = (packed >>> ID_SHIFT) * DIFFICULTIES.length;

            for (let i = 0; i < DIFFICULTIES.length; i++) {
                counts[offset + i] = (counts[offset + i] ?? 0) + ((packed >>> (i * COUNT_BITS)) & MAX_COUNT);
            }
        }
    }

    const ids: number[] = [];

    for (let id = 0; id <= maxID; id++) {
        const offset = id * DIFFICULTIES.length;

        if (DIFFICULTIES.every((_, i) => (counts[offset + i] ?? 0) >= minRequiredCluesPerDifficulty)) {
            ids.push(id);
        }
    }

    return Uint32Array.from(ids);
}

// ==================
// known answers
// ==================
export const NUM_ANSWER_SHARDS = 256;

// there are too many answers to load all of them just to look for one, so each of these has its share of them (FNV-1a)
export function getAnswerShard(key: string) {
    let hash = 0x811c9dc5;

    for (let i = 0; i < key.length; i++) {
        hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193);
    }

    return (hash >>> 0) % NUM_ANSWER_SHARDS;
}
