import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { getEnumValues, TriviaClueDifficulty } from "clues-shared";

import "./no-services";
import { createClueEdition } from "../server/api-requests/clue-edition";
import { openTriviaDatabaseForUpdate, type NewClue, type NewGame, saveGames } from "../server/api-requests/trivia-db-file";

export const DIFFICULTIES = getEnumValues(TriviaClueDifficulty);

// none of these are real. the real ones never belong in a test
const ANIMALS = ["badger", "walrus", "ferret", "ostrich", "gibbon", "lobster", "panther", "sparrow", "tortoise", "weasel"];

export function getClues(name: string, year: number, difficulties: TriviaClueDifficulty[] = DIFFICULTIES): NewClue[] {
    return difficulties.map((difficulty, index) => ({
        question: `This animal is number ${index} of ${name} in ${year}, isn't it`,
        answer: `${ANIMALS[(index + name.length + year) % ANIMALS.length]}`,
        difficulty,
        year
    }));
}

export function getGames(numCategories: number, year: number, difficulties?: TriviaClueDifficulty[]): NewGame[] {
    return Array.from({ length: numCategories }, (_, i) => ({
        categories: [{ name: `ZOO ${i}`, clues: getClues(`zoo ${i}`, year, difficulties) }],
        finalClue: { categoryName: `FINAL ZOO ${i}`, question: `This animal is the last of zoo ${i}`, answer: `${ANIMALS[i % ANIMALS.length]}`, year }
    }));
}

export function buildEdition(games: NewGame[]) {
    const directory = mkdtempSync(path.join(tmpdir(), "clues-edition-"));

    try {
        const db = openTriviaDatabaseForUpdate(path.join(directory, "trivia.db"));
        saveGames(db, games);
        const edition = createClueEdition(db);
        db.close();

        return edition;
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}
