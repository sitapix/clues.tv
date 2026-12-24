import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { describe, test } from "node:test";

import { buildEdition, DIFFICULTIES, getClues, getGames } from "./clue-fixtures";
import {
    decodeCategoryYears,
    encodeCategoryYears,
    FINAL_CLUE_ID_OFFSET,
    findCategoryIDs,
    getAnswerShard,
    MAX_CATEGORY_ID,
    type PackedClue,
    packCategoryYear
} from "../server/api-requests/clue-edition-format";

const MAX_STATEMENT_LENGTH = 100 * 1000;

function load(games: Parameters<typeof buildEdition>[0]) {
    const edition = buildEdition(games);
    const db = new DatabaseSync(":memory:");
    edition.statements.forEach(statement => db.exec(statement));

    const getCategoryClues = (name: string) =>
        JSON.parse(String(db.prepare("SELECT clues FROM categories WHERE name = ?").get(name)?.clues ?? "[]")) as PackedClue[];

    return { edition, db, getCategoryClues };
}

const finalClue = undefined;

describe("finding categories by year", () => {
    test("counts only add up within the chosen years", () => {
        const first = decodeCategoryYears(encodeCategoryYears([packCategoryYear(3, [1, 1, 1, 1, 1]), packCategoryYear(9, [1, 1, 0, 0, 0])]));
        const second = decodeCategoryYears(encodeCategoryYears([packCategoryYear(3, [1, 1, 1, 1, 1]), packCategoryYear(9, [0, 0, 1, 1, 1])]));

        assert.deepEqual([...findCategoryIDs([first], 1)], [3]);
        assert.deepEqual([...findCategoryIDs([first, second], 1)], [3, 9]);
        assert.deepEqual([...findCategoryIDs([first, second], 2)], [3]);
        assert.deepEqual([...findCategoryIDs([first, second], 3)], []);
        assert.deepEqual([...findCategoryIDs([], 1)], []);
    });

    test("the largest numbers still fit", () => {
        const year = decodeCategoryYears(encodeCategoryYears([packCategoryYear(MAX_CATEGORY_ID, [100, 7, 7, 7, 7])]));
        assert.deepEqual([...findCategoryIDs([year], 7)], [MAX_CATEGORY_ID]);
        assert.throws(() => packCategoryYear(MAX_CATEGORY_ID + 1, [1, 1, 1, 1, 1]));
    });
});

describe("building an edition", () => {
    test("the same clues always make the same edition", () => {
        const games = getGames(10, 2015);
        assert.deepEqual(buildEdition(games), buildEdition(games));
        assert.notEqual(buildEdition(games).id, buildEdition(getGames(10, 2016)).id);
    });

    test("only has clues that a game could use", () => {
        const [video, ...otherClues] = getClues("video", 2010);
        const [gesture, ...restOfGestures] = getClues("gesture", 2010);

        const { edition, db, getCategoryClues } = load([
            {
                categories: [
                    { name: "GOOD", clues: getClues("good", 2010) },
                    { name: "TOO OLD", clues: getClues("old", 1995) },
                    { name: "INCOMPLETE", clues: getClues("incomplete", 2010, DIFFICULTIES.slice(1)) },
                    { name: "VIDEO", clues: [{ ...video!, question: "The animal seen here" }, ...otherClues] },
                    { name: "GESTURE", clues: [{ ...gesture!, answer: "[Points at a zebra]" }, ...restOfGestures] }
                ],
                finalClue
            }
        ]);

        assert.deepEqual(
            db
                .prepare("SELECT name FROM categories")
                .all()
                .map(({ name }) => name),
            ["good"]
        );
        assert.equal(edition.numClues, 5);
        assert.deepEqual(
            getCategoryClues("good").map(([, , , difficulty]) => difficulty),
            DIFFICULTIES
        );
        assert.deepEqual(
            db
                .prepare("SELECT year FROM years")
                .all()
                .map(({ year }) => year),
            [2010]
        );
    });

    test("a huge category gets split up, and is still the same", () => {
        const clues = Array.from({ length: 40 }, (_, i) =>
            getClues("huge", 2010).map(clue => ({ ...clue, question: `It's "clue" ${i} ${clue.question} ${"'long' ".repeat(150)}end` }))
        ).flat();
        const { edition, getCategoryClues } = load([{ categories: [{ name: "HUGE", clues }], finalClue }]);

        assert.ok(edition.statements.every(statement => Buffer.byteLength(statement) < MAX_STATEMENT_LENGTH));
        assert.ok(edition.statements.some(statement => statement.startsWith("UPDATE categories")));
        assert.equal(getCategoryClues("huge").length, clues.length);
        assert.ok(getCategoryClues("huge").every(([, question]) => question.endsWith("'long' end")));
    });

    test("bots have something wrong to say", () => {
        const { db, getCategoryClues } = load(getGames(10, 2015));

        const clues = getCategoryClues("zoo 3");
        assert.equal(clues.length, DIFFICULTIES.length);

        for (const [, question, answer, , , similarAnswers] of clues) {
            assert.ok(similarAnswers.length, question);
            assert.ok(!similarAnswers.includes(answer));
            assert.equal(new Set(similarAnswers).size, similarAnswers.length);
        }

        const finalClues = db.prepare("SELECT id, similar_answers FROM final_clues").all();
        assert.equal(finalClues.length, 10);
        assert.ok(finalClues.every(({ id }) => Number(id) > FINAL_CLUE_ID_OFFSET));
        assert.ok(finalClues.every(({ similar_answers }) => (JSON.parse(String(similar_answers)) as string[]).length));
    });

    test("every answer is where we'd look for it", () => {
        const { db } = load(getGames(10, 2015));
        const hasAnswer = (key: string) =>
            String(db.prepare("SELECT keys FROM known_answers WHERE shard = ?").get(getAnswerShard(key))?.keys)
                .split("\n")
                .includes(key);

        assert.ok(hasAnswer("badger"));
        assert.ok(hasAnswer("walrus"));
        assert.ok(!hasAnswer("unicorn"));
    });
});
