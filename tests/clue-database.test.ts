import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, test } from "node:test";

import { buildEdition, DIFFICULTIES, getClues, getGames } from "./clue-fixtures";
import { type ClueStatement, createClueDatabase } from "../worker/clue-database";

// this answers the same way that D1 does, and says which queries it got
function createBinding(statements: string[]) {
    const db = new DatabaseSync(":memory:");
    statements.forEach(statement => db.exec(statement));

    const queries: string[] = [];
    const status = { error: undefined as Error | undefined, isStuck: false };

    const createStatement = (sql: string, values: SQLInputValue[] = []): ClueStatement => {
        const run = async () => {
            queries.push(sql);

            if (status.isStuck) {
                await new Promise(() => {});
            }

            if (status.error) {
                throw status.error;
            }

            try {
                return db.prepare(sql).all(...values);
            } catch (e) {
                throw new Error(`D1_ERROR: ${(e as Error).message}: SQLITE_ERROR`);
            }
        };

        return {
            bind: (...newValues) => createStatement(sql, newValues as SQLInputValue[]),
            first: async <T>(column?: string) => {
                const [row] = await run();
                return (row && column ? row[column] : (row ?? null)) as T | null;
            },
            all: async <T>() => ({ results: (await run()) as T[] })
        };
    };

    return { binding: { prepare: (sql: string) => createStatement(sql) }, queries, status };
}

function createTestDatabase(statements: string[]) {
    const { binding, queries, status } = createBinding(statements);
    return { clues: createClueDatabase(binding), queries, status };
}

describe("reading an edition", () => {
    const { statements } = buildEdition([...getGames(60, 2015), ...getGames(5, 2005)]);

    test("categories are whole, and only from the chosen years", async () => {
        const { clues } = createTestDatabase(statements);

        for (let i = 0; i < 20; i++) {
            const category = await clues.getRandomCategorySchema(2001, 2010, DIFFICULTIES);
            assert.match(category.name, /^zoo [0-4]$/);

            for (const difficulty of DIFFICULTIES) {
                const [clue, ...others] = category.clues[difficulty];
                assert.equal(others.length, 0);
                assert.equal(clue?.year, 2005);
                assert.equal(clue?.difficulty, difficulty);
                assert.equal(clue?.category_id, category.id);
            }
        }

        // both years together have two clues of every difficulty
        assert.match((await clues.getRandomCategorySchema(2000, 2026, [1, 1, 2, 3, 4])).name, /^zoo [0-4]$/);
        await assert.rejects(clues.getRandomCategorySchema(2015, 2015, [1, 1, 2, 3, 4]));
        await assert.rejects(clues.getRandomCategorySchema(2020, 2026, DIFFICULTIES));
    });

    test("a whole game only takes a few queries", async () => {
        const { clues, queries } = createTestDatabase(statements);
        const names = new Set<string>();

        for (let i = 0; i < 12; i++) {
            names.add((await clues.getRandomCategorySchema(2000, 2026, DIFFICULTIES)).name);
        }

        assert.equal(names.size, 12, "nothing repeats until it has to");
        assert.equal((await clues.getRandomFinalClueSchema(2015, 2015))?.year, 2015);
        assert.equal(await clues.getRandomFinalClueSchema(2020, 2026), undefined);
        assert.ok(queries.length <= 4, queries.join("\n"));
    });

    test("known answers are only the ones that we asked about", async () => {
        const { clues, queries } = createTestDatabase(statements);
        assert.deepEqual(await clues.getKnownAnswers(["badger", "unicorn", "walrus"]), new Set(["badger", "walrus"]));
        assert.deepEqual(await clues.getKnownAnswers(["unicorn"]), new Set());
        assert.equal(queries.length, 3);
    });

    test("bots have something to say once it's ready", async () => {
        const { clues } = createTestDatabase(statements);
        const category = await clues.getRandomCategorySchema(2000, 2026, DIFFICULTIES);
        const finalClue = await clues.getRandomFinalClueSchema(2000, 2026);
        const clue = category.clues[DIFFICULTIES[0]!][0]!;
        assert.ok(finalClue);

        assert.deepEqual(clues.getSimilarAnswers(clue.question, category.name), [], "it isn't ready yet");

        await clues.prepareSimilarAnswers(category.id, clue);
        await clues.prepareSimilarAnswers(finalClue.id, finalClue);

        for (const { question, answer } of [clue, finalClue]) {
            const answers = clues.getSimilarAnswers(question, "");
            assert.ok(answers.length);
            assert.ok(!answers.includes(answer));
            assert.deepEqual(
                clues.getSimilarAnswers(question, "", () => false),
                []
            );
        }
    });
});

describe("when there's something wrong with the database", () => {
    const { statements } = buildEdition([{ categories: [{ name: "ONLY", clues: getClues("only", 2015) }], finalClue: undefined }]);

    test("an empty one means test clues", async () => {
        const { clues } = createTestDatabase([]);
        await clues.prepareClues();

        assert.equal(clues.isUsingTestClues(), true);
        assert.match((await clues.getRandomCategorySchema(2000, 2026, DIFFICULTIES)).name, /^test category/);
        assert.equal(await clues.getKnownAnswers(["badger"]), undefined);
    });

    test("one that doesn't work never means test clues, and it's fine once it works again", async () => {
        const { clues, status } = createTestDatabase(statements);
        status.error = new Error("D1_ERROR: D1 DB is overloaded. Too many requests queued.");
        await clues.prepareClues();

        assert.equal(clues.isUsingTestClues(), false);
        await assert.rejects(clues.getRandomCategorySchema(2000, 2026, DIFFICULTIES), error =>
            /clue database/.test(clues.getGameGenerationErrorMessage(error))
        );

        status.error = undefined;
        assert.equal((await clues.getRandomCategorySchema(2000, 2026, DIFFICULTIES)).name, "only");
        assert.match(clues.getGameGenerationErrorMessage(new Error("not enough")), /wider range of years/);
    });

    test("one that never answers doesn't keep anyone out", async () => {
        const { clues, status } = createTestDatabase(statements);
        status.isStuck = true;
        await clues.prepareClues();
        assert.equal(clues.isUsingTestClues(), false);
    });
});
