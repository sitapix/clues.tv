import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import dotenv from "dotenv";
import type { TriviaClueDifficulty } from "jparty-shared";

import { formatText } from "../misc/text-utils";

dotenv.config({ quiet: true });

const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");

// relative paths start at the root of the project, no matter where the server was started from. an empty path means no database at all
const configuredPath = process.env.TRIVIA_DB_PATH ?? "data/trivia.db";
export const TRIVIA_DB_PATH = configuredPath && path.resolve(PROJECT_ROOT, configuredPath);

// how long to wait if a game and an update both need the file at the same moment
const BUSY_TIMEOUT_MS = 5000;

// name_key and question_key are what we use to recognize a category or a clue that we already have
const CREATE_TABLES_SQL = `
    CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL UNIQUE
    ) STRICT;

    CREATE TABLE IF NOT EXISTS clues (
        id INTEGER PRIMARY KEY,
        category_id INTEGER NOT NULL REFERENCES categories (id),
        question TEXT NOT NULL,
        question_key TEXT NOT NULL,
        answer TEXT NOT NULL,
        difficulty INTEGER NOT NULL,
        year INTEGER NOT NULL,
        UNIQUE (category_id, question_key)
    ) STRICT;

    CREATE INDEX IF NOT EXISTS clues_by_category ON clues (category_id, difficulty, year);

    CREATE TABLE IF NOT EXISTS final_clues (
        id INTEGER PRIMARY KEY,
        category_name TEXT NOT NULL,
        question TEXT NOT NULL,
        question_key TEXT NOT NULL UNIQUE,
        answer TEXT NOT NULL,
        year INTEGER NOT NULL
    ) STRICT;

    CREATE INDEX IF NOT EXISTS final_clues_by_year ON final_clues (year);
`;

export interface ScrapedClue {
    question: string;
    answer: string;
    difficulty: TriviaClueDifficulty;
    year: number;
}

export interface ScrapedCategory {
    name: string;
    clues: ScrapedClue[];
}

export interface ScrapedFinalClue {
    categoryName: string;
    question: string;
    answer: string;
    year: number;
}

export interface ScrapedGame {
    categories: ScrapedCategory[];
    finalClue: ScrapedFinalClue | undefined;
}

// games only ever read clues
export function openTriviaDatabase(filePath: string) {
    const db = new DatabaseSync(filePath, { readOnly: true });
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    return db;
}

export function openTriviaDatabaseForUpdate(filePath: string) {
    if (filePath !== ":memory:") {
        mkdirSync(path.dirname(filePath), { recursive: true });
    }

    const db = new DatabaseSync(filePath);
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    db.exec(CREATE_TABLES_SQL);
    return db;
}

function getNormalizedKey(text: string) {
    const formattedText = formatText(text).toLowerCase();

    // a name that's nothing but symbols still needs a key of its own
    return formattedText.replace(/[^a-z0-9]/g, "") || formattedText;
}

// adds every clue that we don't already have. if anything goes wrong, then none of them are saved
export function saveScrapedGames(db: DatabaseSync, games: ScrapedGame[]) {
    const counts = { newCategories: 0, newClues: 0, newFinalClues: 0, duplicates: 0 };

    const insertCategory = db.prepare("INSERT INTO categories (name, name_key) VALUES (?, ?) ON CONFLICT DO NOTHING");
    const getCategoryID = db.prepare("SELECT id FROM categories WHERE name_key = ?");
    const insertClue = db.prepare(
        "INSERT INTO clues (category_id, question, question_key, answer, difficulty, year) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING"
    );
    const insertFinalClue = db.prepare(
        "INSERT INTO final_clues (category_name, question, question_key, answer, year) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING"
    );

    db.exec("BEGIN IMMEDIATE");

    try {
        for (const { categories, finalClue } of games) {
            for (const { name, clues } of categories) {
                const nameKey = getNormalizedKey(name);
                counts.newCategories += Number(insertCategory.run(name.toLowerCase(), nameKey).changes);
                const categoryID = Number(getCategoryID.get(nameKey)?.id);

                for (const { question, answer, difficulty, year } of clues) {
                    const isNew = insertClue.run(categoryID, question, getNormalizedKey(question), answer, difficulty, year).changes;
                    counts[isNew ? "newClues" : "duplicates"]++;
                }
            }

            if (finalClue) {
                const { categoryName, question, answer, year } = finalClue;
                const isNew = insertFinalClue.run(categoryName.toLowerCase(), question, getNormalizedKey(question), answer, year).changes;
                counts[isNew ? "newFinalClues" : "duplicates"]++;
            }
        }

        db.exec("COMMIT");
    } catch (e) {
        if (db.isTransaction) {
            db.exec("ROLLBACK");
        }

        throw e;
    }

    return counts;
}
