import dotenv from "dotenv";
import { getEnumValues, getRandomChoice, type TriviaCategorySchema, TriviaClueDifficulty, type TriviaFinalClueSchema } from "jparty-shared";
import { type Document, MongoClient, MongoError, type ObjectId } from "mongodb";

import { getTestCategorySchema, getTestFinalClueSchema } from "./test-trivia-data";
import { getKnownAnswerKeys } from "../misc/answer-checker";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log";

dotenv.config({ quiet: true });

export const TRIVIA_DB_NAME = process.env.TRIVIA_DB_NAME || "trivia";
export const CATEGORY_COLLECTION_NAME = "categories";
export const FINAL_CLUE_COLLECTION_NAME = "final-clues";

// the default is 30 seconds, and everyone's staring at the lobby in the meantime
const SERVER_SELECTION_TIMEOUT_MS = 5000;

const client: MongoClient | undefined = process.env.MONGO_CONNECTION_STRING
    ? new MongoClient(process.env.MONGO_CONNECTION_STRING, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS })
    : undefined;

// no database means no real trivia. that's fine for testing, but nobody should find out in the middle of a party
export const isUsingTestClues = !client;

export function getGameGenerationErrorMessage(error: unknown) {
    return error instanceof MongoError
        ? "Couldn't reach the clue database. Check the server's connection, and then shuffle to try again"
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

type CategoryIDCacheEntry = { idsPromise: Promise<ObjectId[]>; expirationTimeMs: number };
const categoryIDCache = new Map<string, CategoryIDCacheEntry>();

function getCandidateCategoryIDs(client: MongoClient, minYear: number, maxYear: number, minRequiredCluesPerDifficulty: number) {
    const cacheKey = `${minYear}:${maxYear}:${minRequiredCluesPerDifficulty}`;

    const cachedEntry = categoryIDCache.get(cacheKey);
    if (cachedEntry && Date.now() < cachedEntry.expirationTimeMs) {
        return cachedEntry.idsPromise;
    }

    const db = client.db(TRIVIA_DB_NAME);
    const categoryCollection = db.collection<TriviaCategorySchema>(CATEGORY_COLLECTION_NAME);

    // build a filter to remove the clues from each difficulty that fall outside of the year range
    const clueYearFilter: Document = {};
    for (const difficulty of getEnumValues(TriviaClueDifficulty)) {
        clueYearFilter[`clues.${difficulty}`] = {
            $filter: {
                input: `$clues.${difficulty}`,
                as: "clue",
                cond: {
                    $and: [{ $gte: ["$$clue.year", minYear] }, { $lte: ["$$clue.year", maxYear] }]
                }
            }
        };
    }

    // build a filter to find categories that have enough clues at each difficulty to meet the specifications
    const minRequiredCluesMatch: Document = {};

    for (const difficulty of getEnumValues(TriviaClueDifficulty)) {
        // i.e. a difficulty level is sure to have at least 3 clues in it if there's an element in its 2nd array position
        minRequiredCluesMatch[`clues.${difficulty}.${minRequiredCluesPerDifficulty - 1}`] = { $exists: true };
    }

    const idsPromise = categoryCollection
        .aggregate<{ _id: ObjectId }>([{ $set: clueYearFilter }, { $match: minRequiredCluesMatch }, { $project: { _id: 1 } }])
        .toArray()
        .then(docs => docs.map(doc => doc._id));

    idsPromise.catch(() => categoryIDCache.delete(cacheKey));
    categoryIDCache.set(cacheKey, { idsPromise: idsPromise, expirationTimeMs: Date.now() + CATEGORY_ID_CACHE_DURATION_MS });

    return idsPromise;
}

let knownAnswersPromise: Promise<Set<string>> | undefined;

async function loadKnownAnswers(client: MongoClient) {
    const db = client.db(TRIVIA_DB_NAME);
    const knownAnswers = new Set<string>();

    const addAnswer = (answer: string) => {
        for (const key of getKnownAnswerKeys(answer)) {
            knownAnswers.add(key);
        }
    };

    const answerProjection = Object.fromEntries(getEnumValues(TriviaClueDifficulty).map(difficulty => [`clues.${difficulty}.answer`, 1]));

    for await (const { clues } of db.collection<TriviaCategorySchema>(CATEGORY_COLLECTION_NAME).find({}, { projection: answerProjection })) {
        for (const difficulty of getEnumValues(TriviaClueDifficulty)) {
            for (const clue of clues?.[difficulty] ?? []) {
                addAnswer(clue.answer);
            }
        }
    }

    for await (const { answer } of db.collection<TriviaFinalClueSchema>(FINAL_CLUE_COLLECTION_NAME).find({}, { projection: { answer: 1 } })) {
        addAnswer(answer);
    }

    debugLog(LogCategory.TriviaDatabase, `loaded ${knownAnswers.size} known answers`, LogVerbosity.Verbose);
    return knownAnswers;
}

// the answer to every clue we have, so we can tell when a "typo" is actually a different answer. these only get loaded once
export function getKnownAnswers(): Promise<Set<string>> {
    if (!client) {
        return Promise.resolve(new Set());
    }

    if (!knownAnswersPromise) {
        knownAnswersPromise = loadKnownAnswers(client);

        // try again next time
        knownAnswersPromise.catch(() => {
            knownAnswersPromise = undefined;
        });
    }

    return knownAnswersPromise;
}

export async function getRandomCategorySchema(minYear: number, maxYear: number, clueDifficultyOrder: TriviaClueDifficulty[]) {
    // no database means no real trivia. serve test data instead
    if (!client) {
        return getTestCategorySchema();
    }

    // these take a moment to load, so get them ready before anyone has a chance to respond
    getKnownAnswers().catch(e => console.error(e));

    const db = client.db(TRIVIA_DB_NAME);
    const categoryCollection = db.collection<TriviaCategorySchema>(CATEGORY_COLLECTION_NAME);

    const minRequiredCluesPerDifficulty = getMinRequiredCluesPerDifficulty(clueDifficultyOrder);

    const candidateIDs = await getCandidateCategoryIDs(client, minYear, maxYear, minRequiredCluesPerDifficulty);

    for (let attempt = 0; attempt < 3 && candidateIDs.length; attempt++) {
        const categoryID = getRandomChoice(candidateIDs);
        const categorySchema = await categoryCollection.findOne({ _id: categoryID });
        if (!categorySchema) {
            continue;
        }

        let hasEnoughClues = true;

        for (const difficulty of getEnumValues(TriviaClueDifficulty)) {
            const filteredClues = (categorySchema.clues[difficulty] || []).filter(clue => clue.year >= minYear && clue.year <= maxYear);
            categorySchema.clues[difficulty] = filteredClues;

            if (filteredClues.length < minRequiredCluesPerDifficulty) {
                hasEnoughClues = false;
            }
        }

        if (hasEnoughClues) {
            return categorySchema;
        }
    }

    throw new Error(formatDebugLog("couldn't generate a category with those settings"));
}

export async function getRandomFinalClueSchema(minYear: number, maxYear: number) {
    if (!client) {
        return getTestFinalClueSchema();
    }

    const db = client.db(TRIVIA_DB_NAME);
    const finalClueCollection = db.collection<TriviaFinalClueSchema>(FINAL_CLUE_COLLECTION_NAME);

    const [finalClueSchema] = await finalClueCollection
        .aggregate<TriviaFinalClueSchema>([{ $match: { year: { $gte: minYear, $lte: maxYear } } }, { $sample: { size: 1 } }])
        .toArray();

    if (!finalClueSchema) {
        debugLog(LogCategory.TriviaDatabase, `no final clues available between years: ${minYear} and ${maxYear}`, LogVerbosity.Verbose);
        return undefined;
    }

    return finalClueSchema;
}
