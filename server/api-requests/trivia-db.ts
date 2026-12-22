import { existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";

import {
    createCluesByDifficulty,
    getEnumValues,
    getRandomChoice,
    type TriviaCategorySchema,
    TriviaClueDifficulty,
    type TriviaClueSchema,
    type TriviaFinalClueSchema
} from "jparty-shared";

import { getTestCategorySchema, getTestFinalClueSchema } from "./test-trivia-data";
import { openTriviaDatabase, TRIVIA_DB_PATH } from "./trivia-db-file";
import { getKnownAnswerKeys } from "../misc/answer-checker";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log";

const db: DatabaseSync | undefined = TRIVIA_DB_PATH && existsSync(TRIVIA_DB_PATH) ? openTriviaDatabase(TRIVIA_DB_PATH) : undefined;

// no database means no real trivia. that's fine for testing, but nobody should find out in the middle of a party
export const isUsingTestClues = !db;

export function getGameGenerationErrorMessage(error: unknown) {
    return error instanceof Error && "code" in error && error.code === "ERR_SQLITE_ERROR"
        ? "Couldn't read the clue database. Check the server's logs, and then shuffle to try again"
        : "Couldn't find enough clues for a game with those settings. Try a wider range of years";
}

function getMinRequiredCluesPerDifficulty(clueDifficultyOrder: TriviaClueDifficulty[]) {
    let minRequiredCluesPerDifficulty = 1;

    const clueCountPerDifficulty = new Map<TriviaClueDifficulty, number>();

    for (const difficulty of clueDifficultyOrder) {
        const clueCount = (clueCountPerDifficulty.get(difficulty) ?? 0) + 1;
        clueCountPerDifficulty.set(difficulty, clueCount);

        // the minimum number of clues we'll need of each difficulty, is the count of the difficulty that will appear the most in this category
        // i.e. if our difficulties are [2, 2, 2, 3, 5] then minPossibleCluesPerDifficulty should be 3 because we need at least 3 clues where difficulty=2
        minRequiredCluesPerDifficulty = Math.max(minRequiredCluesPerDifficulty, clueCount);
    }

    return minRequiredCluesPerDifficulty;
}

const CATEGORY_ID_CACHE_DURATION_MS = 10 * 60 * 1000;

type CategoryIDCacheEntry = { ids: number[]; expirationTimeMs: number };
const categoryIDCache = new Map<string, CategoryIDCacheEntry>();

// finds the categories that have enough clues at every difficulty, only counting clues from within the year range
function getCandidateCategoryIDs(db: DatabaseSync, minYear: number, maxYear: number, minRequiredCluesPerDifficulty: number) {
    const cacheKey = `${minYear}:${maxYear}:${minRequiredCluesPerDifficulty}`;

    const cachedEntry = categoryIDCache.get(cacheKey);
    if (cachedEntry && Date.now() < cachedEntry.expirationTimeMs) {
        return cachedEntry.ids;
    }

    const rows = db
        .prepare(
            `SELECT category_id FROM (
                SELECT category_id FROM clues
                WHERE year BETWEEN ? AND ?
                GROUP BY category_id, difficulty
                HAVING COUNT(*) >= ?
            )
            GROUP BY category_id
            HAVING COUNT(*) = ?`
        )
        .all(minYear, maxYear, minRequiredCluesPerDifficulty, getEnumValues(TriviaClueDifficulty).length);

    const ids = rows.map(row => Number(row.category_id));
    categoryIDCache.set(cacheKey, { ids: ids, expirationTimeMs: Date.now() + CATEGORY_ID_CACHE_DURATION_MS });

    return ids;
}

// there are hundreds of thousands of answers, so take breaks to let the server do everything else it needs to
const KNOWN_ANSWERS_BATCH_SIZE = 2000;

let knownAnswersPromise: Promise<Set<string>> | undefined;

async function loadKnownAnswers(db: DatabaseSync) {
    const knownAnswers = new Set<string>();
    const rows = db.prepare("SELECT answer FROM clues UNION SELECT answer FROM final_clues").all();

    for (const [rowIndex, row] of rows.entries()) {
        for (const key of getKnownAnswerKeys(String(row.answer))) {
            knownAnswers.add(key);
        }

        if ((rowIndex + 1) % KNOWN_ANSWERS_BATCH_SIZE === 0) {
            await new Promise(resolve => setImmediate(resolve));
        }
    }

    debugLog(LogCategory.TriviaDatabase, `loaded ${knownAnswers.size} known answers`, LogVerbosity.Verbose);
    return knownAnswers;
}

// the answer to every clue we have, so we can tell when a "typo" is actually a different answer. these only get loaded once
export function getKnownAnswers(): Promise<Set<string>> {
    if (!db) {
        return Promise.resolve(new Set());
    }

    if (!knownAnswersPromise) {
        knownAnswersPromise = loadKnownAnswers(db);

        // try again next time
        knownAnswersPromise.catch(() => {
            knownAnswersPromise = undefined;
        });
    }

    return knownAnswersPromise;
}

export async function getRandomCategorySchema(minYear: number, maxYear: number, clueDifficultyOrder: TriviaClueDifficulty[]) {
    // no database means no real trivia. serve test data instead
    if (!db) {
        return getTestCategorySchema();
    }

    // these take a moment to load, so get them ready before anyone has a chance to respond
    getKnownAnswers().catch(e => console.error(e));

    const minRequiredCluesPerDifficulty = getMinRequiredCluesPerDifficulty(clueDifficultyOrder);
    const candidateIDs = getCandidateCategoryIDs(db, minYear, maxYear, minRequiredCluesPerDifficulty);

    if (!candidateIDs.length) {
        throw new Error(formatDebugLog("couldn't generate a category with those settings"));
    }

    return getCategorySchema(db, getRandomChoice(candidateIDs), minYear, maxYear);
}

function getCategorySchema(db: DatabaseSync, categoryID: number, minYear: number, maxYear: number): TriviaCategorySchema {
    const category = db.prepare("SELECT name FROM categories WHERE id = ?").get(categoryID);
    const clues = db
        .prepare("SELECT id, category_id, question, answer, difficulty, year FROM clues WHERE category_id = ? AND year BETWEEN ? AND ?")
        .all(categoryID, minYear, maxYear) as unknown as TriviaClueSchema[];

    return {
        id: categoryID,
        name: String(category?.name),
        clues: createCluesByDifficulty(difficulty => clues.filter(clue => clue.difficulty === difficulty))
    };
}

export async function getRandomFinalClueSchema(minYear: number, maxYear: number) {
    if (!db) {
        return getTestFinalClueSchema();
    }

    const finalClueSchema = db
        .prepare("SELECT id, category_name, question, answer, year FROM final_clues WHERE year BETWEEN ? AND ? ORDER BY RANDOM() LIMIT 1")
        .get(minYear, maxYear) as unknown as TriviaFinalClueSchema | undefined;

    if (!finalClueSchema) {
        debugLog(LogCategory.TriviaDatabase, `no final clues available between years: ${minYear} and ${maxYear}`, LogVerbosity.Verbose);
        return undefined;
    }

    return finalClueSchema;
}

// i.e. "this gas", or "these small birds"
const CLUE_SUBJECT_REGEX = /\b(this|these)\s+([a-z'-]{3,})(?:\s+([a-z'-]{3,}))?/i;

// only look through part of the database, so that nobody notices how long this takes
const SIMILAR_CLUES_SEARCH_SIZE = 50000;
const MAX_SIMILAR_ANSWERS = 8;

const MAX_KEYWORDS = 3;

// the words that say the most about what a clue is about. names come first (but any word could be at the start of a sentence), and then long words
function getKeywords(question: string) {
    const words = [...new Set(question.match(/[a-z]{5,}/gi) ?? [])];
    const isName = (word: string) => /^[A-Z]/.test(word) && !question.startsWith(word);

    return words.sort((a, b) => Number(isName(b)) - Number(isName(a)) || b.length - a.length).slice(0, MAX_KEYWORDS);
}

// from the most similar to the least
function getSimilarCluePatterns(question: string) {
    const [, determiner, firstWord, secondWord] = CLUE_SUBJECT_REGEX.exec(question) ?? [];
    const subjects = secondWord ? [`${firstWord} ${secondWord}`, secondWord, firstWord] : firstWord ? [firstWord] : [];

    return [...subjects.map(subject => `%${determiner} ${subject}%`), ...getKeywords(question).map(keyword => `%${keyword}%`)];
}

// the answers to other clues that are asking for the same kind of thing, or at least mention the same thing. not all of them make sense, but that's trivia for you
export function getSimilarAnswers(question: string, isWrong: (answer: string) => boolean = () => true) {
    const patterns = getSimilarCluePatterns(question);
    if (!db || !patterns.length) {
        return [];
    }

    const maxClueID = Number(db.prepare("SELECT MAX(id) AS id FROM clues").get()?.id ?? 0);
    const minClueID = Math.floor(Math.random() * Math.max(maxClueID - SIMILAR_CLUES_SEARCH_SIZE, 1));
    const search = db.prepare("SELECT DISTINCT answer FROM clues WHERE id BETWEEN ? AND ? AND question LIKE ? LIMIT ?");

    for (const pattern of patterns) {
        const answers = search
            .all(minClueID, minClueID + SIMILAR_CLUES_SEARCH_SIZE, pattern, MAX_SIMILAR_ANSWERS)
            .map(row => String(row.answer))
            .filter(isWrong);

        if (answers.length) {
            return answers;
        }
    }

    return [];
}
