import {
    CLUE_DIFFICULTY_DISTRIBUTIONS,
    getEnumName,
    getEnumValues,
    getRandomChoice,
    getRandomNum,
    getWeightedRandomNum,
    RATED_CLUE_BONUS_POSITION_DISTRIBUTION,
    RATED_CLUE_DIFFICULTY_ORDER,
    TriviaCategory,
    TriviaClueBonus,
    TriviaClue,
    TriviaClueDifficulty,
    type TriviaClueSchema,
    TriviaGame,
    type TriviaGameSettings,
    type TriviaRoundSettings,
    TriviaRound
} from "clues-shared";

import { getRandomCategorySchema, getRandomFinalClueSchema } from "#trivia-db";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatText, getQuotedCategoryTexts, isGestureAnswer, isMediaClue } from "../misc/text-utils.js";

const GAME_GENERATION_TIMEOUT_DURATION_MS = 10000;
const MAX_CATEGORY_REPEAT_ATTEMPTS = 50;

// a worker's clock stands still while it's busy, so the deadline isn't enough to stop it from trying forever
const MAX_CATEGORY_ATTEMPTS_PER_ROUND = 1000;

function checkGameGenerationTimeout(deadlineMs: number) {
    if (Date.now() > deadlineMs) {
        throw new Error(formatDebugLog("the game generation process timed out"));
    }
}

function generateTriviaClue(roundSettings: TriviaRoundSettings, clueSchema: TriviaClueSchema, clueIndex: number) {
    clueSchema.question = formatText(clueSchema.question);
    clueSchema.answer = formatText(clueSchema.answer);

    return TriviaClue.fromSchema(clueSchema, roundSettings.clueValueStep, clueIndex);
}

/*
Clue difficulty order:
An array storing the increasing order of clue difficulties that will appear in a category

- For a rated game: this order is always: [1, 2, 3, 4, 5]. In other words, each category features one clue of each difficulty
- For a custom game: this order can be weighted to control the difficulty (i.e. [1, 1, 2, 2, 3] for an easier category or [2, 3, 4, 5, 5] for a harder category)
- This system is also how we support categories with more than 5 clues. In order to spread out the difficulty across a longer category the order may look like: [1, 1, 2, 3, 3, 4, 4, 5, 5, 5]
- Difficulty order is found prior to generating the category, then we use it as a filter to specifically select for a category that can accommodate those settings
*/
function rollClueDifficultyOrder(gameSettings: TriviaGameSettings, roundSettings: TriviaRoundSettings): TriviaClueDifficulty[] {
    if (gameSettings.getRating().isRated) {
        if (roundSettings.numClues === 1) {
            return [getRandomChoice([TriviaClueDifficulty.Normal, TriviaClueDifficulty.Hard])];
        }

        return RATED_CLUE_DIFFICULTY_ORDER;
    }

    const clueDifficultyDistribution = CLUE_DIFFICULTY_DISTRIBUTIONS[gameSettings.difficulty];

    const clueDifficultyOrder: TriviaClueDifficulty[] = [];
    for (let clueIndex = 0; clueIndex < roundSettings.numClues; clueIndex++) {
        clueDifficultyOrder.push(getWeightedRandomNum(clueDifficultyDistribution));
    }

    // clues should appear in increasing order of difficulty (and thus, value) i.e. $200, $400, $600...
    return clueDifficultyOrder.sort((a, b) => {
        return a - b;
    });
}

// "The Beatles" and "beatles" are the same answer
export function getNormalizedAnswer(answer: string) {
    return formatText(answer)
        .toLowerCase()
        .replace(/^(the|a|an) /, "")
        .replace(/[^a-z0-9]/g, "");
}

async function generateTriviaCategory(gameSettings: TriviaGameSettings, roundSettings: TriviaRoundSettings, deadlineMs: number) {
    checkGameGenerationTimeout(deadlineMs);

    const clueDifficultyOrder = rollClueDifficultyOrder(gameSettings, roundSettings);

    const categorySchema = await getRandomCategorySchema(gameSettings.minClueYear, gameSettings.maxClueYear, clueDifficultyOrder);

    categorySchema.name = formatText(categorySchema.name);

    for (const difficulty of getEnumValues(TriviaClueDifficulty)) {
        categorySchema.clues[difficulty] = (categorySchema.clues[difficulty] || []).filter(
            (clueSchema: TriviaClueSchema) => !isMediaClue(clueSchema.question) && !isGestureAnswer(clueSchema.answer)
        );
    }

    const triviaCategory = new TriviaCategory(categorySchema.id, categorySchema.name);

    const usedClueIDs = new Set<number>();
    const usedAnswers = new Set<string>();

    // a category called "red or blue?" is supposed to repeat its answers
    const isDuplicateAnswer = (answer: string) => {
        const answerInCategoryName = triviaCategory.name.toLowerCase().includes(answer.toLowerCase());
        return !answerInCategoryName && usedAnswers.has(getNormalizedAnswer(answer));
    };

    // generate a clue for each difficulty in the rolled order
    for (const [clueIndex, difficulty] of clueDifficultyOrder.entries()) {
        const possibleClues = categorySchema.clues[difficulty].filter(
            (clueSchema: TriviaClueSchema) => !usedClueIDs.has(clueSchema.id) && !isDuplicateAnswer(clueSchema.answer)
        );

        if (!possibleClues.length) {
            debugLog(LogCategory.TriviaDatabase, `ran out of usable clues for "${triviaCategory.name}", trying a different category`, LogVerbosity.Verbose);
            return undefined;
        }

        const clueSchema = getRandomChoice<TriviaClueSchema>(possibleClues);

        usedClueIDs.add(clueSchema.id);
        usedAnswers.add(getNormalizedAnswer(clueSchema.answer));

        triviaCategory.clues.push(generateTriviaClue(roundSettings, clueSchema, clueIndex));
    }

    return triviaCategory;
}

function isFinalWagerRound(roundSettings: TriviaRoundSettings) {
    return roundSettings.numCategories === 1 && roundSettings.numClues === 1 && (roundSettings.clueBonusCounts[TriviaClueBonus.AllWager] || 0) > 0;
}

async function generateFinalWagerCategory(gameSettings: TriviaGameSettings, roundSettings: TriviaRoundSettings) {
    const finalClueSchema = await getRandomFinalClueSchema(gameSettings.minClueYear, gameSettings.maxClueYear);
    if (!finalClueSchema) {
        return undefined;
    }

    const clueSchema: TriviaClueSchema = {
        id: finalClueSchema.id,
        category_id: finalClueSchema.id,
        question: finalClueSchema.question,
        answer: finalClueSchema.answer,
        difficulty: TriviaClueDifficulty.Hardest,
        year: finalClueSchema.year
    };

    return new TriviaCategory(finalClueSchema.id, formatText(finalClueSchema.category_name), [generateTriviaClue(roundSettings, clueSchema, 0)]);
}

// usedCategoryIDs has every category that's already in this game, including the ones from previous rounds
async function generateTriviaRound(gameSettings: TriviaGameSettings, roundSettings: TriviaRoundSettings, usedCategoryIDs: Set<number>, deadlineMs: number) {
    const triviaRound = new TriviaRound(roundSettings, []);

    if (isFinalWagerRound(roundSettings)) {
        const finalWagerCategory = await generateFinalWagerCategory(gameSettings, roundSettings);

        if (finalWagerCategory) {
            triviaRound.categories.push(finalWagerCategory);
            return triviaRound;
        }

        debugLog(
            LogCategory.TriviaDatabase,
            `couldn't find a final clue between ${gameSettings.minClueYear} and ${gameSettings.maxClueYear}, falling back to a normal category`,
            LogVerbosity.Normal
        );
    }

    const roundCategoryIDs = new Set<number>();
    let hasQuotationCategory = false;
    let numRepeats = 0;
    let numAttempts = 0;

    while (triviaRound.categories.length < roundSettings.numCategories) {
        checkGameGenerationTimeout(deadlineMs);

        if (++numAttempts > MAX_CATEGORY_ATTEMPTS_PER_ROUND) {
            throw new Error(formatDebugLog("couldn't find enough different categories with those settings"));
        }

        const triviaCategory = await generateTriviaCategory(gameSettings, roundSettings, deadlineMs);

        if (!triviaCategory) {
            continue;
        }

        if (roundCategoryIDs.has(triviaCategory.id)) {
            continue;
        }

        // a very specific year range might not have enough categories to fill a whole game. in that case, repeating one from a previous round
        // is better than not having a game at all
        if (usedCategoryIDs.has(triviaCategory.id) && ++numRepeats <= MAX_CATEGORY_REPEAT_ATTEMPTS) {
            continue;
        }

        if (getQuotedCategoryTexts(triviaCategory.name).length) {
            const roundHasAllWager = (roundSettings.clueBonusCounts[TriviaClueBonus.AllWager] || 0) > 0;
            if (hasQuotationCategory || roundHasAllWager) {
                continue;
            }

            hasQuotationCategory = true;
        }

        triviaRound.categories.push(triviaCategory);
        roundCategoryIDs.add(triviaCategory.id);
        usedCategoryIDs.add(triviaCategory.id);
    }

    return triviaRound;
}

// rated games prefer their bonuses in the middle of the board. that preference only means something if the round is
// deep enough to have those positions in the first place: a final round is a single clue sitting at position 0
function canUseRatedClueBonusPosition(roundSettings: TriviaRoundSettings) {
    return Object.entries(RATED_CLUE_BONUS_POSITION_DISTRIBUTION).some(([_, weight]) => parseInt(_, 10) < roundSettings.numClues && weight > 0);
}

// apply clue bonuses to the specified number of clues after the game is fully generated from static data
function addClueBonuses(triviaGame: TriviaGame) {
    for (const [roundIndex, round] of triviaGame.rounds.entries()) {
        const roundSettings = round.settings;

        const usedCategoryIDs: number[] = [];
        const usedClues = new Set<TriviaClue>();

        for (const clueBonus of getEnumValues(TriviaClueBonus)) {
            const bonusCount = roundSettings.clueBonusCounts[clueBonus];

            // skip any clue bonus that doesn't have a specified count
            if (bonusCount === undefined) {
                continue;
            }

            let cluesAssigned = 0;

            let assignAttempts = 0;
            const maxAssignAttempts = 1000;

            const useRatedCluePosition = triviaGame.settings.getRating().isRated && canUseRatedClueBonusPosition(roundSettings);

            while (cluesAssigned < bonusCount && ++assignAttempts <= maxAssignAttempts) {
                const categoryIndex = getRandomNum(roundSettings.numCategories);
                const clueIndex = useRatedCluePosition ? getWeightedRandomNum(RATED_CLUE_BONUS_POSITION_DISTRIBUTION) : getRandomNum(roundSettings.numClues);

                // our weight RNG may give us an index that doesn't exist within this category
                if (clueIndex >= roundSettings.numClues) {
                    continue;
                }

                // prefer to prevent the same bonus from showing up twice in the same category unless we have no other choice
                if (usedCategoryIDs.includes(categoryIndex) && usedCategoryIDs.length < roundSettings.numCategories) {
                    continue;
                }

                const category = round.categories[categoryIndex];
                const clue = category?.clues[clueIndex];

                if (!clue || usedClues.has(clue)) {
                    continue;
                }

                debugLog(
                    LogCategory.TriviaDatabase,
                    `adding ${getEnumName(TriviaClueBonus, clueBonus)} to "${category.name}" for $${clue.value}`,
                    LogVerbosity.Verbose
                );

                clue.bonus = clueBonus;

                usedCategoryIDs.push(categoryIndex);
                usedClues.add(clue);
                cluesAssigned++;
            }

            if (cluesAssigned < bonusCount) {
                debugLog(
                    LogCategory.TriviaDatabase,
                    `failed to add ${bonusCount - cluesAssigned}/${bonusCount} ${getEnumName(TriviaClueBonus, clueBonus)} bonuses to round ${roundIndex + 1}`,
                    LogVerbosity.Normal
                );
            }
        }
    }
}

// playedCategoryIDs has the categories that this group has already seen. they're avoided for as long as there's something else to play
export async function generateTriviaGame(gameSettings: TriviaGameSettings, playedCategoryIDs: Iterable<number> = []) {
    debugLog(LogCategory.TriviaDatabase, `started generating trivia game`, LogVerbosity.Normal);

    const triviaGame = new TriviaGame(gameSettings, []);

    // terminate this game generation attempt if it takes too long
    const deadlineMs = Date.now() + GAME_GENERATION_TIMEOUT_DURATION_MS;

    const usedCategoryIDs = new Set(playedCategoryIDs);

    for (const roundSettings of gameSettings.roundSettings) {
        checkGameGenerationTimeout(deadlineMs);
        triviaGame.rounds.push(await generateTriviaRound(gameSettings, roundSettings, usedCategoryIDs, deadlineMs));
    }

    debugLog(LogCategory.TriviaDatabase, `finished generating trivia game`, LogVerbosity.Normal);
    debugLog(LogCategory.TriviaDatabase, triviaGame, LogVerbosity.VeryVerbose);

    addClueBonuses(triviaGame);

    return triviaGame;
}
