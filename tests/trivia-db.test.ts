import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { getEnumValues, TriviaClueDifficulty } from "clues-shared";

import "./no-services";

const DIFFICULTIES = getEnumValues(TriviaClueDifficulty);

const directory = mkdtempSync(path.join(tmpdir(), "clues-trivia-db-"));
after(() => rmSync(directory, { recursive: true, force: true }));

// the database gets opened as soon as it's imported, so it needs to exist first
process.env.TRIVIA_DB_PATH = path.join(directory, "trivia.db");
const { openTriviaDatabaseForUpdate, saveScrapedGames, TRIVIA_DB_PATH } = await import("../server/api-requests/trivia-db-file");

function getCategory(name: string, year: number, difficulties: TriviaClueDifficulty[] = DIFFICULTIES) {
    return { name, clues: difficulties.map(difficulty => ({ question: `${name} ${year} #${difficulty}`, answer: `${name} answer`, difficulty, year })) };
}

const games = [
    {
        categories: [getCategory("OLD", 1990), getCategory("BOTH", 1990), getCategory("???", 1990)],
        finalClue: { categoryName: "OLD FINAL", question: "old final", answer: "Mark Twain", year: 1990 }
    },
    { categories: [getCategory("Both", 2020), getCategory("INCOMPLETE", 2020, [1, 2]), getCategory("!!!", 2020, [1])], finalClue: undefined }
];

const db = openTriviaDatabaseForUpdate(TRIVIA_DB_PATH);
const firstCounts = saveScrapedGames(db, games);
const secondCounts = saveScrapedGames(db, games);

const { getGameGenerationErrorMessage, getKnownAnswers, getRandomCategorySchema, getRandomFinalClueSchema, getSimilarAnswers, isUsingTestClues } = await import(
    "../server/api-requests/trivia-db"
);

test("clues are only saved once", () => {
    // "BOTH" and "Both" are the same category, but "???" and "!!!" aren't
    assert.deepEqual(firstCounts, { newCategories: 5, newClues: 23, newFinalClues: 1, duplicates: 0 });
    assert.deepEqual(secondCounts, { newCategories: 0, newClues: 0, newFinalClues: 0, duplicates: 24 });
});

test("a failed save doesn't leave anything behind", () => {
    const getClueCount = () => db.prepare("SELECT COUNT(*) AS count FROM clues").get()?.count;
    const clueCount = getClueCount();

    const badClue = { question: "bad", answer: "bad", difficulty: 1 as const, year: "not a year" as unknown as number };
    assert.throws(() => saveScrapedGames(db, [{ categories: [getCategory("NEW", 2020), { name: "BAD", clues: [badClue] }], finalClue: undefined }]));

    assert.equal(getClueCount(), clueCount);
});

test("categories only include clues from the chosen years", async () => {
    assert.equal(isUsingTestClues(), false);

    for (let i = 0; i < 50; i++) {
        const category = await getRandomCategorySchema(2015, 2025, DIFFICULTIES);
        assert.equal(category.name, "both");

        for (const difficulty of DIFFICULTIES) {
            assert.deepEqual(
                category.clues[difficulty].map(clue => clue.year),
                [2020]
            );
        }
    }
});

test("categories need enough clues at every difficulty", async () => {
    // this needs two clues of the same difficulty, and only one category has that
    assert.equal((await getRandomCategorySchema(1983, 2026, [1, 1, 2, 3, 4])).name, "both");
    await assert.rejects(getRandomCategorySchema(1983, 2026, [1, 1, 1, 2, 3]));
    await assert.rejects(getRandomCategorySchema(2000, 2010, DIFFICULTIES));
});

test("final clues come from the chosen years", async () => {
    assert.equal((await getRandomFinalClueSchema(1983, 2026))?.question, "old final");
    assert.equal(await getRandomFinalClueSchema(2000, 2026), undefined);
});

test("known answers include final clues", async () => {
    const knownAnswers = await getKnownAnswers();
    assert.ok(knownAnswers?.has("twain"));
    assert.ok(knownAnswers?.has("bothanswer"));
});

test("a database problem isn't mistaken for a lack of clues", () => {
    let error: unknown;

    try {
        db.prepare("SELECT * FROM missing_table");
    } catch (e) {
        error = e;
    }

    assert.match(getGameGenerationErrorMessage(error), /clue database/);
    assert.match(getGameGenerationErrorMessage(new Error("not enough")), /wider range of years/);
});

test("similar answers come from clues that mention the same thing", () => {
    assert.deepEqual(getSimilarAnswers("Name this incomplete puzzle", "both"), ["INCOMPLETE answer"]);
    assert.deepEqual(
        getSimilarAnswers("Name this incomplete puzzle", "both", answer => answer !== "INCOMPLETE answer"),
        []
    );
    assert.deepEqual(getSimilarAnswers("Zzzzz", "both"), []);
});

test("similar answers come from the same category if they can", () => {
    const getClue = (question: string, answer: string) => ({ question, answer, difficulty: DIFFICULTIES[0]!, year: 2020 });

    saveScrapedGames(db, [
        {
            categories: [
                { name: "HOLIDAYS", clues: [getClue("In May, Americans honor this one", "Mothers"), getClue("Thermometers measure temperature", "a fever")] },
                { name: "THE ELEMENTS", clues: [getClue("It melts at room temperature", "gallium"), getClue("The temperature of mercury", "mercury")] }
            ],
            finalClue: undefined
        }
    ]);

    // "this one" could be anything, and nobody would guess something that the clue already says
    const question = "2 elements are liquid at room temperature: mercury & this one";
    assert.deepEqual(getSimilarAnswers(question, "the elements"), ["gallium"]);

    // if there's nothing like that, anything else that mentions it is fine
    assert.deepEqual(getSimilarAnswers("A temperature", "both").sort(), ["a fever", "gallium", "mercury"]);
});
