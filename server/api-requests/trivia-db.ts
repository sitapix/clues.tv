import { existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";

import {
    createCluesByDifficulty,
    getEnumValues,
    getRandomChoice,
    type TriviaCategorySchema,
    type TriviaClue,
    TriviaClueDifficulty,
    type TriviaClueSchema,
    type TriviaFinalClueSchema
} from "clues-shared";

import { getMinRequiredCluesPerDifficulty, getSimilarCluePatterns, isInQuestion } from "./clue-selection";
import { getTestCategorySchema, getTestFinalClueSchema } from "./test-trivia-data";
import { openTriviaDatabase, TRIVIA_DB_PATH } from "./trivia-db-file";
import { getKnownAnswerKeys } from "../misc/answer-checker";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log";

const db: DatabaseSync | undefined = TRIVIA_DB_PATH && existsSync(TRIVIA_DB_PATH) ? openTriviaDatabase(TRIVIA_DB_PATH) : undefined;

// no database means no real trivia. that's fine for testing, but nobody should find out in the middle of a party
export const isUsingTestClues = () => !db;

export function getGameGenerationErrorMessage(error: unknown) {
    return error instanceof Error && "code" in error && error.code === "ERR_SQLITE_ERROR"
        ? "Couldn't read the clue database. Check the server's logs, and then shuffle to try again"
        : "Couldn't find enough clues for a game with those settings. Try a wider range of years";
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

// the answer to every clue we have, so we can tell when a "typo" is actually a different answer. these only get loaded once.
// a worker only looks for the keys that it was asked about (see worker/trivia-db.ts), but this always has all of them.
// undefined if there are no real clues
export function getKnownAnswers(_keys: string[] = []): Promise<Set<string> | undefined> {
    if (!db) {
        return Promise.resolve(undefined);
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

// only look through part of the database, so that nobody notices how long this takes
const SIMILAR_CLUES_SEARCH_SIZE = 50000;
const MAX_SIMILAR_ANSWERS = 8;

// this database is fast enough to look for these once a bot needs them. a worker has to ask for them ahead of time
export async function prepareSimilarAnswers(_categoryID: number, _clue: Pick<TriviaClue, "id" | "question">) {}

// the answers to other clues that are asking for the same kind of thing, or at least mention the same thing. the ones from the same category make the most
// sense. not all of them do, but that's trivia for you
export function getSimilarAnswers(question: string, categoryName: string, isWrong: (answer: string) => boolean = () => true) {
    if (!db) {
        return [];
    }

    const { subjects, keywords } = getSimilarCluePatterns(question);

    const categoryID = db.prepare("SELECT id FROM categories WHERE name = ?").get(categoryName)?.id ?? null;
    const categorySearch = db.prepare("SELECT DISTINCT answer FROM clues WHERE category_id = ? AND question LIKE ? ORDER BY RANDOM() LIMIT ?");
    const searchCategory = (text: string) => categorySearch.all(categoryID, `%${text}%`, MAX_SIMILAR_ANSWERS);

    const maxClueID = Number(db.prepare("SELECT MAX(id) AS id FROM clues").get()?.id ?? 0);
    const minClueID = Math.floor(Math.random() * Math.max(maxClueID - SIMILAR_CLUES_SEARCH_SIZE, 1));
    const everythingSearch = db.prepare("SELECT DISTINCT answer FROM clues WHERE id BETWEEN ? AND ? AND question LIKE ? LIMIT ?");
    const searchEverything = (text: string) => everythingSearch.all(minClueID, minClueID + SIMILAR_CLUES_SEARCH_SIZE, `%${text}%`, MAX_SIMILAR_ANSWERS);

    // the same kind of thing makes sense no matter where it's from, but only mentioning the same word doesn't say much outside of this category
    const searches = [
        ...subjects.flatMap(subject => [() => searchCategory(subject), () => searchEverything(subject)]),
        ...keywords.map(keyword => () => searchCategory(keyword)),
        ...keywords.map(keyword => () => searchEverything(keyword))
    ];

    for (const search of searches) {
        const answers = search()
            .map(row => String(row.answer))
            .filter(answer => !isInQuestion(question, answer) && isWrong(answer));

        if (answers.length) {
            return answers;
        }
    }

    return [];
}
