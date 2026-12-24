import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { getEnumValues, TriviaClueDifficulty, TriviaGameSettings } from "clues-shared";

import {
    CREATE_EDITION_TABLES_SQL,
    EDITION_TABLES,
    encodeCategoryYears,
    FINAL_CLUE_ID_OFFSET,
    getAnswerShard,
    NUM_ANSWER_SHARDS,
    type PackedClue,
    packCategoryYear
} from "./clue-edition-format";
import { getSimilarCluePatterns, isInQuestion } from "./clue-selection";
import { getKnownAnswerKeys } from "../misc/answer-checker";
import { formatText, isGestureAnswer, isMediaClue } from "../misc/text-utils";

// turns our own database into one that a worker can use (see clue-edition-format.ts). this only reads from it.
// the same clues always turn into the same edition

const DIFFICULTIES = getEnumValues(TriviaClueDifficulty);

// a single statement can't be any larger than 100 KB, and longer ones get split up
const MAX_VALUE_LENGTH = 40 * 1000;

// what a bot could say when it's wrong. once there are enough good ones, there's no need to look for worse ones
const MIN_SIMILAR_ANSWERS = 3;
const MAX_SIMILAR_ANSWERS = 6;
const MAX_SIMILAR_ANSWER_ATTEMPTS = 24;

interface SourceClue {
    id: number;
    categoryID: number;
    question: string;
    answer: string;
    difficulty: TriviaClueDifficulty;
    year: number;
}

interface SourceFinalClue {
    id: number;
    category_name: string;
    question: string;
    answer: string;
    year: number;
}

function quote(value: string | number) {
    return typeof value === "number" ? `${value}` : `'${value.replaceAll("'", "''")}'`;
}

// ==================
// similar answers
// ==================
const getWords = (question: string) => new Set(question.toLowerCase().match(/[a-z]{5,}/g) ?? []);
const getPhrases = (question: string) =>
    [...question.toLowerCase().matchAll(/\b(this|these) ([a-z'-]+)(?: ([a-z'-]+))?/g)].flatMap(([, determiner, first, second]) => [
        `${determiner} ${first}`,
        ...(second ? [`${determiner} ${first} ${second}`, `${determiner} ${second}`] : [])
    ]);

function addTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
    const values = map.get(key);

    if (values) {
        values.push(value);
    } else {
        map.set(key, [value]);
    }
}

class SimilarAnswers {
    private byPhrase = new Map<string, SourceClue[]>();
    private byWord = new Map<string, SourceClue[]>();

    // picking at random would make every edition different
    private seed = 1;

    constructor(clues: SourceClue[]) {
        for (const clue of clues) {
            for (const phrase of new Set(getPhrases(clue.question))) {
                addTo(this.byPhrase, phrase, clue);
            }

            for (const word of getWords(clue.question)) {
                addTo(this.byWord, word, clue);
            }
        }
    }

    private pickIndex(length: number) {
        this.seed = (Math.imul(this.seed, 48271) >>> 0) % 0x7fffffff || 1;
        return this.seed % length;
    }

    // the same kind of thing makes sense no matter where it's from, but only mentioning the same word doesn't say much outside of this category
    find(question: string, answer: string, categoryClues: SourceClue[]) {
        const { subjects, keywords } = getSimilarCluePatterns(question);
        const isMentionedIn = (text: string) => (clue: SourceClue) => clue.question.toLowerCase().includes(text.toLowerCase());

        const searches = [
            ...subjects.flatMap(subject => [() => categoryClues.filter(isMentionedIn(subject)), () => this.byPhrase.get(subject.toLowerCase()) ?? []]),
            ...keywords.map(keyword => () => categoryClues.filter(isMentionedIn(keyword))),
            ...keywords.map(keyword => () => this.byWord.get(keyword.toLowerCase()) ?? [])
        ];

        const answers = new Map<string, string>();

        for (const search of searches) {
            const clues = search();

            for (let i = 0; i < Math.min(clues.length, MAX_SIMILAR_ANSWER_ATTEMPTS) && answers.size < MAX_SIMILAR_ANSWERS; i++) {
                const otherAnswer = clues[this.pickIndex(clues.length)]?.answer ?? "";

                if (otherAnswer && otherAnswer.toLowerCase() !== answer.toLowerCase() && !isInQuestion(question, otherAnswer)) {
                    answers.set(otherAnswer.toLowerCase(), otherAnswer);
                }
            }

            if (answers.size >= MIN_SIMILAR_ANSWERS) {
                break;
            }
        }

        return [...answers.values()];
    }
}

// ==================
// edition
// ==================
export interface ClueEdition {
    id: string;
    numCategories: number;
    numClues: number;
    numFinalClues: number;
    numRows: number;
    // one at a time, because all of them together are larger than any string could be
    statements: string[];
}

export function createClueEdition(db: DatabaseSync, minYear: number = TriviaGameSettings.MIN_CLUE_YEAR): ClueEdition {
    const isUsable = ({ question, answer }: { question: string; answer: string }) => !isMediaClue(question) && !isGestureAnswer(answer);
    const cleanUp = <T extends { question: string; answer: string }>(clue: T) => ({
        ...clue,
        question: formatText(clue.question),
        answer: formatText(clue.answer)
    });

    const allClues = db
        .prepare("SELECT id, category_id AS categoryID, question, answer, difficulty, year FROM clues WHERE year >= ? ORDER BY id")
        .all(minYear) as unknown as SourceClue[];
    const allFinalClues = db
        .prepare("SELECT id, category_name, question, answer, year FROM final_clues WHERE year >= ? ORDER BY id")
        .all(minYear) as unknown as SourceFinalClue[];

    // an answer is still an answer, even if we can't use its clue
    const answerKeys = new Set([...allClues, ...allFinalClues].flatMap(({ answer }) => getKnownAnswerKeys(answer)));

    const usableClues = allClues.filter(isUsable).map(cleanUp);
    const finalClues = allFinalClues.filter(isUsable).map(cleanUp);
    const similarAnswers = new SimilarAnswers(usableClues);

    const cluesByCategory = new Map<number, SourceClue[]>();
    usableClues.forEach(clue => addTo(cluesByCategory, clue.categoryID, clue));

    const names = new Map(
        db
            .prepare("SELECT id, name FROM categories")
            .all()
            .map(({ id, name }) => [Number(id), String(name)])
    );

    const statements = [...EDITION_TABLES.map(table => `DROP TABLE IF EXISTS ${table}`), ...CREATE_EDITION_TABLES_SQL];
    let numRows = 0;

    const insert = (table: string, values: (string | number)[]) => {
        statements.push(`INSERT INTO ${table} VALUES (${values.map(quote).join(", ")})`);
        numRows++;
    };

    const categoryYears = new Map<number, number[]>();
    let numCategories = 0;
    let numClues = 0;

    for (const [categoryID, clues] of [...cluesByCategory].sort(([a], [b]) => a - b)) {
        // a game always needs every difficulty, so there's no way that anyone could get this one
        if (!DIFFICULTIES.every(difficulty => clues.some(clue => clue.difficulty === difficulty))) {
            continue;
        }

        const packedClues = clues.map(
            ({ id, question, answer, difficulty, year }): PackedClue => [id, question, answer, difficulty, year, similarAnswers.find(question, answer, clues)]
        );

        const [firstPart = "", ...otherParts] = splitText(JSON.stringify(packedClues));
        insert("categories", [categoryID, names.get(categoryID) ?? "", firstPart]);

        for (const part of otherParts) {
            statements.push(`UPDATE categories SET clues = clues || ${quote(part)} WHERE id = ${categoryID}`);
            numRows++;
        }

        for (const year of new Set(clues.map(clue => clue.year))) {
            const counts = DIFFICULTIES.map(difficulty => clues.filter(clue => clue.year === year && clue.difficulty === difficulty).length);
            addTo(categoryYears, year, packCategoryYear(categoryID, counts));
        }

        numCategories++;
        numClues += clues.length;
    }

    const finalClueIDs = new Map<number, number[]>();

    for (const { id, category_name, question, answer, year } of finalClues) {
        const finalClueID = FINAL_CLUE_ID_OFFSET + id;
        insert("final_clues", [finalClueID, category_name, question, answer, year, JSON.stringify(similarAnswers.find(question, answer, []))]);
        addTo(finalClueIDs, year, finalClueID);
    }

    for (const year of [...new Set([...categoryYears.keys(), ...finalClueIDs.keys()])].sort()) {
        insert("years", [year, encodeCategoryYears(categoryYears.get(year) ?? []), JSON.stringify(finalClueIDs.get(year) ?? [])]);
    }

    const answerShards = Array.from({ length: NUM_ANSWER_SHARDS }, (): string[] => []);
    [...answerKeys].sort().forEach(key => answerShards[getAnswerShard(key)]?.push(key));
    answerShards.forEach((keys, shard) => insert("known_answers", [shard, keys.join("\n")]));

    const hash = createHash("sha256");
    statements.forEach(statement => hash.update(statement));
    const id = hash.digest("hex").slice(0, 12);

    insert("edition", [id, numClues, finalClues.length]);

    return { id, numCategories, numClues, numFinalClues: finalClues.length, numRows, statements };
}

function splitText(text: string) {
    return Array.from({ length: Math.ceil(text.length / MAX_VALUE_LENGTH) }, (_, i) => text.slice(i * MAX_VALUE_LENGTH, (i + 1) * MAX_VALUE_LENGTH));
}
