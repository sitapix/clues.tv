import { existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";

import { getEnumValues, TriviaClueDifficulty } from "jparty-shared";

import { openTriviaDatabaseForUpdate, type ScrapedCategory, type ScrapedFinalClue, type ScrapedGame, saveScrapedGames, TRIVIA_DB_PATH } from "./trivia-db-file";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log";
import { formatText } from "../misc/text-utils";

const J_ARCHIVE_BASE_URL = "https://j-archive.com";
// j-archive.com/robots.txt asks for this long between requests
const J_ARCHIVE_REQUEST_DELAY_MS = 20 * 1000;
const J_ARCHIVE_USER_AGENT = "jparty-trivia-db-updater (jparty.io)";

const CLUE_DIFFICULTIES = getEnumValues(TriviaClueDifficulty);
const FIRST_JEOPARDY_SEASON_YEAR = 1983;
const IMAGE_CLUE_KEYWORDS = ["seen here", "pictured here", "featured here", "shown here", "heard here"];

// save as we go, so that a connection problem doesn't throw away hours of scraping
const GAMES_PER_SAVE = 10;

// ======================
// text cleaning
// ======================

const NAMED_HTML_ENTITIES: Record<string, string> = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&apos;": "'",
    "&nbsp;": " "
};

function decodeHTMLEntities(text: string) {
    text = text.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    text = text.replace(/&#(\d+);/g, (_, decimal) => String.fromCharCode(parseInt(decimal, 10)));

    for (const [entity, character] of Object.entries(NAMED_HTML_ENTITIES)) {
        text = text.replaceAll(entity, character);
    }

    return text;
}

function fixPunctuationSpacing(text: string) {
    text = text.replace(/,(?=[A-Za-z])/g, ", ");
    text = text.replace(/(?<=[a-z]{2})\.(?=[A-Z][a-z])/g, ". ");
    text = text.replace(/([;?!])(?=[A-Za-z])/g, "$1 ");
    text = text.replace(/:(?=[A-Za-z])/g, ": ");
    text = text.replace(/(?<= )&(?=[A-Za-z])/g, "& ");

    return text.replace(/\s+/g, " ").trim();
}

function cleanScrapedHTML(html: string) {
    return formatText(decodeHTMLEntities(html.replace(/<br\s*\/?>/g, " ")))
        .replace(/\s+/g, " ")
        .trim();
}

function cleanClueText(html: string) {
    return fixPunctuationSpacing(cleanScrapedHTML(html));
}

// ======================
// j-archive.com scraper
// ======================

let lastFetchTimeMs = 0;

async function fetchPage(url: string) {
    const timeSinceLastFetchMs = Date.now() - lastFetchTimeMs;
    if (timeSinceLastFetchMs < J_ARCHIVE_REQUEST_DELAY_MS) {
        await new Promise(resolve => setTimeout(resolve, J_ARCHIVE_REQUEST_DELAY_MS - timeSinceLastFetchMs));
    }

    lastFetchTimeMs = Date.now();

    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const response = await fetch(url, { headers: { "User-Agent": J_ARCHIVE_USER_AGENT } });
            if (response.ok) {
                return await response.text();
            }

            debugLog(LogCategory.TriviaDatabase, `got status: ${response.status} while fetching: ${url}`, LogVerbosity.Normal);
        } catch {
            debugLog(LogCategory.TriviaDatabase, `network error while fetching: ${url}`, LogVerbosity.Normal);
        }

        await new Promise(resolve => setTimeout(resolve, J_ARCHIVE_REQUEST_DELAY_MS * (attempt + 1)));
    }

    throw new Error(formatDebugLog(`failed to fetch: ${url}`));
}

// parses one board (single or double jeopardy) out of a game page. roundPrefix is "J" or "DJ" to match j-archive's clue IDs
function parseRound(roundHTML: string, roundPrefix: string, year: number): ScrapedCategory[] {
    const categoryNames = [...roundHTML.matchAll(/<td class="category_name">([\s\S]*?)<\/td>/g)].map(([_, name = ""]) => cleanScrapedHTML(name));

    const categories: ScrapedCategory[] = categoryNames.map(name => ({ name: name, clues: [] }));

    const clueMatches = [...roundHTML.matchAll(new RegExp(`<td id="clue_${roundPrefix}_(\\d+)_(\\d+)" class="clue_text">([\\s\\S]*?)<\\/td>`, "g"))];

    for (const [_, column = "", row = "", clueHTML = ""] of clueMatches) {
        const category = categories[parseInt(column, 10) - 1];
        const difficulty = CLUE_DIFFICULTIES.find(difficulty => difficulty === parseInt(row, 10));

        // clues that reference video/image/audio media (i.e. "the film seen here...") are unplayable as text-only trivia
        if (clueHTML.includes("j-archive.com/media")) {
            continue;
        }

        const question = cleanClueText(clueHTML);

        // the correct response lives in a hidden sibling cell with the same ID plus an "_r" suffix
        const responseMatch = roundHTML.match(
            new RegExp(`<td id="clue_${roundPrefix}_${column}_${row}_r" class="clue_text"[^>]*>[\\s\\S]*?<em class="correct_response">([\\s\\S]*?)<\\/em>`)
        );
        const answer = cleanClueText(responseMatch?.[1] ?? "");

        if (!question || !answer || !category || !difficulty) {
            continue;
        }

        category.clues.push({ question: question, answer: answer, difficulty: difficulty, year: year });
    }

    return categories.filter(category => category.name && category.clues.length);
}

function parseFinalJeopardy(roundHTML: string, year: number): ScrapedFinalClue | undefined {
    const categoryNameHTML = roundHTML.match(/<td class="category_name">([\s\S]*?)<\/td>/)?.[1];
    const questionHTML = roundHTML.match(/<td id="clue_FJ" class="clue_text">([\s\S]*?)<\/td>/)?.[1];
    const responseHTML = roundHTML.match(/<td id="clue_FJ_r" class="clue_text"[^>]*>[\s\S]*?<em class="correct_response">([\s\S]*?)<\/em>/)?.[1];

    if (!categoryNameHTML || !questionHTML || !responseHTML || questionHTML.includes("j-archive.com/media")) {
        return undefined;
    }

    const categoryName = cleanScrapedHTML(categoryNameHTML);
    const question = cleanClueText(questionHTML);
    const answer = cleanClueText(responseHTML);

    if (!categoryName || !question || !answer || IMAGE_CLUE_KEYWORDS.some(keyword => question.toLowerCase().includes(keyword))) {
        return undefined;
    }

    return { categoryName: categoryName, question: question, answer: answer, year: year };
}

function parseGame(gameHTML: string, airDate: string): ScrapedGame {
    const year = parseInt(airDate.slice(0, 4), 10);

    const jeopardyRoundStart = gameHTML.indexOf('id="jeopardy_round"');
    const doubleJeopardyRoundStart = gameHTML.indexOf('id="double_jeopardy_round"');
    const finalJeopardyRoundStart = gameHTML.indexOf('id="final_jeopardy_round"');

    let categories: ScrapedCategory[] = [];

    if (jeopardyRoundStart >= 0) {
        const roundEnd = doubleJeopardyRoundStart >= 0 ? doubleJeopardyRoundStart : finalJeopardyRoundStart >= 0 ? finalJeopardyRoundStart : gameHTML.length;
        categories = categories.concat(parseRound(gameHTML.slice(jeopardyRoundStart, roundEnd), "J", year));
    }

    if (doubleJeopardyRoundStart >= 0) {
        const roundEnd = finalJeopardyRoundStart >= 0 ? finalJeopardyRoundStart : gameHTML.length;
        categories = categories.concat(parseRound(gameHTML.slice(doubleJeopardyRoundStart, roundEnd), "DJ", year));
    }

    const finalClue = finalJeopardyRoundStart >= 0 ? parseFinalJeopardy(gameHTML.slice(finalJeopardyRoundStart), year) : undefined;

    return { categories: categories, finalClue: finalClue };
}

// finds every archived game that aired on or after January 1st of the given year
async function getGameListSinceYear(sinceYear: number) {
    const sinceDate = `${sinceYear}-01-01`;
    const seasonListHTML = await fetchPage(`${J_ARCHIVE_BASE_URL}/listseasons.php`);

    // each season row looks like: <a href="showseason.php?season=41">Season 41</a></td><td class="left_padded">2024-09-09 to 2025-07-25</td>
    const seasonMatches = [
        ...seasonListHTML.matchAll(/showseason\.php\?season=([^"]+)"[^>]*>[\s\S]*?<\/a><\/td><td[^>]*>(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})/g)
    ];

    const games: { gameID: number; airDate: string }[] = [];

    for (const [_, season = "", _startDate, endDate = ""] of seasonMatches) {
        if (!/^\d+$/.test(season) || endDate < sinceDate) {
            continue;
        }

        const seasonHTML = await fetchPage(`${J_ARCHIVE_BASE_URL}/showseason.php?season=${season}`);

        // each game row looks like: <a href="showgame.php?game_id=9262" ...>&#35;9385, aired&#160;2025-07-25</a>
        const gameMatches = [...seasonHTML.matchAll(/showgame\.php\?game_id=(\d+)"[^>]*>[\s\S]*?aired(?:&#160;|&nbsp;|\s)*(\d{4}-\d{2}-\d{2})/g)];

        for (const [_, gameID = "", airDate = ""] of gameMatches) {
            if (airDate >= sinceDate) {
                games.push({ gameID: parseInt(gameID, 10), airDate: airDate });
            }
        }

        debugLog(LogCategory.TriviaDatabase, `season ${season}: found ${gameMatches.length} archived games`, LogVerbosity.Normal);
    }

    // oldest first so a partial run still fills the database in chronological order
    return games.sort((a, b) => a.airDate.localeCompare(b.airDate));
}

async function scrapeGames(gameList: { gameID: number; airDate: string }[], onGamesScraped: (games: ScrapedGame[]) => void) {
    let unsavedGames: ScrapedGame[] = [];

    for (const [gameIndex, { gameID, airDate }] of gameList.entries()) {
        const gameHTML = await fetchPage(`${J_ARCHIVE_BASE_URL}/showgame.php?game_id=${gameID}`);
        unsavedGames.push(parseGame(gameHTML, airDate));

        debugLog(LogCategory.TriviaDatabase, `scraped game ${gameIndex + 1}/${gameList.length} (game ID: ${gameID}, aired: ${airDate})`, LogVerbosity.Verbose);

        if (unsavedGames.length === GAMES_PER_SAVE || gameIndex === gameList.length - 1) {
            onGamesScraped(unsavedGames);
            unsavedGames = [];

            debugLog(LogCategory.TriviaDatabase, `scraping progress: ${gameIndex + 1}/${gameList.length} games`, LogVerbosity.Normal);
        }
    }
}

// ==========================
// command line interface
// =========================

const USAGE = `usage: npm run update-trivia-db -- [year] [--latest=N] [--write]
    year          get every game since this year. picks up from the latest year in the database by default
    --latest=N    only get the N most recent of those games
    --write       save the clues. without this, it's only a dry run`;

function getDefaultSinceYear(db: DatabaseSync) {
    const latestYear = db.prepare("SELECT MAX(year) AS year FROM clues").get()?.year;
    return latestYear ? Number(latestYear) : FIRST_JEOPARDY_SEASON_YEAR;
}

// a dry run shouldn't leave anything behind, including an empty database
function openDatabase(write: boolean) {
    if (write) {
        return openTriviaDatabaseForUpdate(TRIVIA_DB_PATH);
    }

    const db = openTriviaDatabaseForUpdate(":memory:");

    if (existsSync(TRIVIA_DB_PATH)) {
        db.prepare("ATTACH DATABASE ? AS saved").run(TRIVIA_DB_PATH);

        for (const table of ["categories", "clues", "final_clues"]) {
            db.exec(`INSERT INTO main.${table} SELECT * FROM saved.${table}`);
        }

        db.exec("DETACH DATABASE saved");
    }

    return db;
}

async function runCli() {
    const args = process.argv.slice(2);
    const write = args.includes("--write");
    const latestArg = args.find(arg => /^--latest=[1-9]\d*$/.test(arg));
    const yearArg = args.find(arg => /^\d{4}$/.test(arg));

    if (args.some(arg => arg !== "--write" && arg !== latestArg && arg !== yearArg)) {
        console.log(USAGE);
        process.exit(1);
    }

    if (!TRIVIA_DB_PATH) {
        throw new Error(formatDebugLog("TRIVIA_DB_PATH is empty, so there's nowhere to save any clues"));
    }

    console.log(`targeting trivia database: ${TRIVIA_DB_PATH}`);

    const db = openDatabase(write);

    const sinceYear = yearArg ? parseInt(yearArg, 10) : getDefaultSinceYear(db);
    if (!yearArg) {
        console.log(`no year given: starting from ${sinceYear}`);
    }

    let gameList = await getGameListSinceYear(sinceYear);
    if (latestArg) {
        gameList = gameList.slice(-parseInt(latestArg.replace("--latest=", ""), 10));
    }

    console.log(`scraping ${gameList.length} games`);

    const totals = { newCategories: 0, newClues: 0, newFinalClues: 0, duplicates: 0 };

    await scrapeGames(gameList, games => {
        // a dry run writes to a copy that only exists in memory, so its counts are still right
        const counts = saveScrapedGames(db, games);

        totals.newCategories += counts.newCategories;
        totals.newClues += counts.newClues;
        totals.newFinalClues += counts.newFinalClues;
        totals.duplicates += counts.duplicates;
    });

    db.close();

    console.log(
        `${totals.newClues} new clues, ${totals.newCategories} new categories, ${totals.newFinalClues} new final clues (${totals.duplicates} duplicates skipped)`
    );
    console.log(write ? "finished saving. restart the server to use the new clues" : "dry run finished. nothing was saved (re-run with --write to save)");
}

runCli().catch(e => {
    console.error(e);
    process.exit(1);
});
