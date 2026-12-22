import { readFileSync } from "node:fs";

import { getEnumValues, TriviaClueDifficulty } from "jparty-shared";

import { openTriviaDatabaseForUpdate, type ScrapedGame, saveScrapedGames, TRIVIA_DB_PATH } from "./trivia-db-file";
import { formatText } from "../misc/text-utils";

// fills the trivia database using a .tsv file from github.com/jwolle1/jeopardy_clue_dataset

const EXPECTED_COLUMNS = ["round", "clue_value", "daily_double_value", "category", "comments", "answer", "question", "air_date", "notes"];
const FINAL_ROUND = 3;

// every clue was worth twice as much from this day on
const DOUBLED_VALUES_DATE = "2001-11-26";

function parseRow(row: string): ScrapedGame | undefined {
    // on the show, the "answer" is what's on the board, and the "question" is how a player responds. we have those the other way around
    const [round = "", clueValue = "", , category = "", , boardText = "", response = "", airDate = ""] = row.split("\t");

    const categoryName = formatText(category);
    const question = formatText(boardText);
    const answer = formatText(response);
    const year = parseInt(airDate.slice(0, 4), 10);

    if (!categoryName || !question || !answer || !year) {
        return undefined;
    }

    if (Number(round) === FINAL_ROUND) {
        return { categories: [], finalClue: { categoryName, question, answer, year } };
    }

    const valueStep = (airDate < DOUBLED_VALUES_DATE ? 100 : 200) * Number(round);
    const difficulty = getEnumValues(TriviaClueDifficulty).find(difficulty => difficulty === Number(clueValue) / valueStep);

    return difficulty && { categories: [{ name: categoryName, clues: [{ question, answer, difficulty, year }] }], finalClue: undefined };
}

const filePath = process.argv[2];
if (!filePath || !TRIVIA_DB_PATH) {
    console.log("usage: npm run import-clue-dataset -- path/to/combined_season1-42.tsv");
    process.exit(1);
}

const [header = "", ...rows] = readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean);
if (header !== EXPECTED_COLUMNS.join("\t")) {
    throw new Error(`these aren't the columns we were expecting: ${header}`);
}

const clues = rows.map(parseRow).filter(clue => !!clue);

const db = openTriviaDatabaseForUpdate(TRIVIA_DB_PATH);
const counts = saveScrapedGames(db, clues);
db.close();

console.log(
    `saved ${counts.newClues} clues, ${counts.newCategories} new categories, and ${counts.newFinalClues} final clues to ${TRIVIA_DB_PATH} (${counts.duplicates} duplicates and ${rows.length - clues.length} unusable rows skipped). restart the server to use them`
);
