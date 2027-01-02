import {
    createCluesByDifficulty,
    getRandomChoice,
    type TriviaCategorySchema,
    type TriviaClue,
    type TriviaClueDifficulty,
    type TriviaFinalClueSchema
} from "clues-shared";

import { decodeCategoryYears, FINAL_CLUE_ID_OFFSET, findCategoryIDs, getAnswerShard, type PackedClue } from "../server/api-requests/clue-edition-format.js";
import { getMinRequiredCluesPerDifficulty } from "../server/api-requests/clue-selection.js";
import { getTestCategorySchema, getTestFinalClueSchema } from "../server/api-requests/test-trivia-data.js";
import { logError, debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../server/misc/log.js";

// nobody should have to wait for this in order to join a game
const PREPARE_TIMEOUT_MS = 1000;

// every query takes a while to get there and back, so ask for more categories than we need right now
const CATEGORIES_PER_QUERY = 24;

const MAX_CACHED_CATEGORIES = 200;
const MAX_CACHED_SEARCHES = 20;
const MAX_CACHED_SIMILAR_ANSWERS = 500;

interface CategoryRow {
    id: number;
    name: string;
    clues: string;
}

interface Year {
    categories: Uint32Array;
    finalClueIDs: number[];
}

// the only parts of D1 that this needs
export interface ClueStatement {
    bind(...values: unknown[]): ClueStatement;
    first<T>(column?: string): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
}

export interface ClueDatabaseBinding {
    prepare(sql: string): ClueStatement;
}

// the same thing as server/api-requests/trivia-db.ts, but for a worker. see clue-edition.ts for where all of this comes from.
// other rooms could be running in the same place as this one. they can share whatever we've already loaded, but nobody's allowed to wait for someone
// else's request. so there are only ever finished results in here
export function createClueDatabase(db: ClueDatabaseBinding) {
    // null if there aren't any clues in here. undefined if we haven't looked yet
    let editionID: string | null | undefined;
    let years: Map<number, Year> | undefined;

    const categoryIDs = new Map<string, Uint32Array>();
    const categoryRows = new Map<number, CategoryRow>();
    // categories that were picked at random, but that nobody's used yet
    const nextCategoryIDs = new Map<string, number[]>();
    const similarAnswers = new Map<string, string[]>();

    function addToCache<K, V>(cache: Map<K, V>, key: K, value: V, maxSize: number) {
        // whatever was added last is always at the end
        cache.delete(key);
        cache.set(key, value);

        for (const oldKey of cache.keys()) {
            if (cache.size <= maxSize) {
                break;
            }

            cache.delete(oldKey);
        }
    }

    async function loadEdition() {
        if (editionID !== undefined) {
            return editionID;
        }

        try {
            editionID = (await db.prepare("SELECT id FROM edition").first<string>("id")) ?? null;
        } catch (e) {
            // anything else is a problem with the database, and that's no reason to start asking anyone about test clues
            if (!`${e}`.includes("no such table")) {
                throw e;
            }

            editionID = null;
        }

        debugLog(LogCategory.TriviaDatabase, `using ${editionID ? `clue edition ${editionID}` : "test clues"}`, LogVerbosity.Normal);
        return editionID;
    }

    // call this before anyone joins, so that we know whether these are real clues. if it doesn't work, making a game will say why
    async function prepareClues() {
        if (editionID !== undefined) {
            return;
        }

        let timeout: ReturnType<typeof setTimeout> | undefined;

        const timeLimit = new Promise<void>(resolve => {
            timeout = setTimeout(resolve, PREPARE_TIMEOUT_MS);
        });

        await Promise.race([loadEdition().catch(e => logError("loading clues", e)), timeLimit]);
        clearTimeout(timeout);
    }

    const isUsingTestClues = () => editionID === null;

    function getGameGenerationErrorMessage(error: unknown) {
        return `${error}`.includes("D1")
            ? "Couldn't read the clue database. Try again in a moment"
            : "Couldn't find enough clues for a game with those settings. Try a wider range of years";
    }

    async function getYears(minYear: number, maxYear: number) {
        if (!years) {
            const { results } = await db
                .prepare("SELECT year, categories, final_clues FROM years")
                .all<{ year: number; categories: string; final_clues: string }>();

            years = new Map(
                results.map(({ year, categories, final_clues }) => [
                    year,
                    { categories: decodeCategoryYears(categories), finalClueIDs: JSON.parse(final_clues) as number[] }
                ])
            );
        }

        return [...years].filter(([year]) => year >= minYear && year <= maxYear).map(([, year]) => year);
    }

    // ==================
    // categories
    // ==================
    async function loadCategories(ids: number[]) {
        const missingIDs = ids.filter(id => !categoryRows.has(id));

        if (missingIDs.length) {
            const { results } = await db
                .prepare(`SELECT id, name, clues FROM categories WHERE id IN (${missingIDs.map(() => "?").join(", ")})`)
                .bind(...missingIDs)
                .all<CategoryRow>();

            results.forEach(row => addToCache(categoryRows, row.id, row, MAX_CACHED_CATEGORIES));
        }
    }

    async function loadCategory(id: number) {
        await loadCategories([id]);
        return categoryRows.get(id);
    }

    function pickRandomIDs(ids: Uint32Array) {
        const pickedIDs = new Set<number>();
        const numIDs = Math.min(CATEGORIES_PER_QUERY, ids.length);

        while (pickedIDs.size < numIDs) {
            pickedIDs.add(getRandomChoice(ids as unknown as number[]));
        }

        return [...pickedIDs];
    }

    async function getRandomCategorySchema(minYear: number, maxYear: number, clueDifficultyOrder: TriviaClueDifficulty[]): Promise<TriviaCategorySchema> {
        if (!(await loadEdition())) {
            return getTestCategorySchema();
        }

        const minRequiredCluesPerDifficulty = getMinRequiredCluesPerDifficulty(clueDifficultyOrder);
        const searchKey = `${minYear}:${maxYear}:${minRequiredCluesPerDifficulty}`;

        let candidateIDs = categoryIDs.get(searchKey);

        if (!candidateIDs) {
            const matchingYears = await getYears(minYear, maxYear);
            candidateIDs = findCategoryIDs(
                matchingYears.map(({ categories }) => categories),
                minRequiredCluesPerDifficulty
            );
            addToCache(categoryIDs, searchKey, candidateIDs, MAX_CACHED_SEARCHES);
        }

        if (!candidateIDs.length) {
            throw new Error(formatDebugLog("couldn't generate a category with those settings"));
        }

        let nextIDs = nextCategoryIDs.get(searchKey);

        if (!nextIDs?.length) {
            nextIDs = pickRandomIDs(candidateIDs);
            await loadCategories(nextIDs);
            addToCache(nextCategoryIDs, searchKey, nextIDs, MAX_CACHED_SEARCHES);
        }

        // someone else might've needed the space in the meantime
        const id = nextIDs.pop() ?? getRandomChoice(candidateIDs as unknown as number[]);
        const row = categoryRows.get(id) ?? (await loadCategory(id));

        if (!row) {
            throw new Error(formatDebugLog(`category ${id} is missing`));
        }

        const clues = (JSON.parse(row.clues) as PackedClue[])
            .map(([id, question, answer, difficulty, year]) => ({ id, category_id: row.id, question, answer, difficulty, year }))
            .filter(({ year }) => year >= minYear && year <= maxYear);

        return { id: row.id, name: row.name, clues: createCluesByDifficulty(difficulty => clues.filter(clue => clue.difficulty === difficulty)) };
    }

    async function getRandomFinalClueSchema(minYear: number, maxYear: number): Promise<TriviaFinalClueSchema | undefined> {
        if (!(await loadEdition())) {
            return getTestFinalClueSchema();
        }

        const finalClueIDs = (await getYears(minYear, maxYear)).flatMap(year => year.finalClueIDs);

        if (!finalClueIDs.length) {
            debugLog(LogCategory.TriviaDatabase, `no final clues available between years: ${minYear} and ${maxYear}`, LogVerbosity.Verbose);
            return undefined;
        }

        const finalClue = await db
            .prepare("SELECT id, category_name, question, answer, year FROM final_clues WHERE id = ?")
            .bind(getRandomChoice(finalClueIDs))
            .first<TriviaFinalClueSchema>();

        return finalClue ?? undefined;
    }

    // ==================
    // answers
    // ==================

    // which of these are the answer to some other clue? undefined if there are no real clues
    async function getKnownAnswers(keys: string[]): Promise<Set<string> | undefined> {
        if (!(await loadEdition())) {
            return undefined;
        }

        const shards = [...new Set(keys.map(getAnswerShard))];
        const { results } = await db
            .prepare(`SELECT keys FROM known_answers WHERE shard IN (${shards.map(() => "?").join(", ")})`)
            .bind(...shards)
            .all<{ keys: string }>();

        const knownAnswers = new Set(results.flatMap(row => row.keys.split("\n")));
        return new Set(keys.filter(key => knownAnswers.has(key)));
    }

    // a bot has to think of something to say right away, so this needs to be ready before then
    async function prepareSimilarAnswers(categoryID: number, { id, question }: Pick<TriviaClue, "id" | "question">) {
        if (similarAnswers.has(question) || !(await loadEdition())) {
            return;
        }

        if (categoryID >= FINAL_CLUE_ID_OFFSET) {
            const answers = await db.prepare("SELECT similar_answers FROM final_clues WHERE id = ?").bind(categoryID).first<string>("similar_answers");
            addToCache(similarAnswers, question, JSON.parse(answers ?? "[]") as string[], MAX_CACHED_SIMILAR_ANSWERS);
            return;
        }

        const clues = JSON.parse((await loadCategory(categoryID))?.clues ?? "[]") as PackedClue[];
        const [, , , , , answers = []] = clues.find(([otherID]) => otherID === id) ?? [];
        addToCache(similarAnswers, question, answers, MAX_CACHED_SIMILAR_ANSWERS);
    }

    function getSimilarAnswers(question: string, _categoryName: string, isWrong: (answer: string) => boolean = () => true) {
        return (similarAnswers.get(question) ?? []).filter(isWrong);
    }

    return {
        prepareClues,
        isUsingTestClues,
        getGameGenerationErrorMessage,
        getKnownAnswers,
        getRandomCategorySchema,
        getRandomFinalClueSchema,
        prepareSimilarAnswers,
        getSimilarAnswers
    };
}
