import { BotLevel, type Player, TriviaClueBonus, type TriviaCategory, type TriviaClue, TriviaCluePosition, type TriviaRound } from "jparty-shared";

import { chooseCasualBonusWager, chooseCasualFinalWager, chooseStrategicBonusWager, chooseStrategicFinalWager } from "./bot-wagers.js";

// everything that makes one bot different from another: what it knows, how fast it is, and how it likes to play. none of this knows anything about
// sessions or timers, see bots.ts for that

interface BotSkill {
    // how likely it is to know an average clue. this is on a log-odds scale: 0 is half of the time, and higher is more often
    knowledge: number;
    // how often it buzzes in anyway when it doesn't really know
    guessRate: number;
    // how long it usually takes to buzz in once the buzzers are open
    reactionTimeMs: number;
    // how often it goes looking for a wager bonus instead of starting from the top of a category
    huntRate: number;
    // how much of what it could wager it usually does
    boldness: number;
    // how often it thinks a wager through instead of going with its gut, see bot-wagers.ts
    strategyRate: number;
}

// a hard bot is as good as a typical contestant on the show: three of them together play a game that looks like a real one. across 9,336 real games,
// a player responded to 19 clues and got 86% of them right, and all three of them got 50 right between them.
// the other two are meant for people who aren't on the show
const BOT_SKILLS: Record<BotLevel, BotSkill> = {
    [BotLevel.Easy]: { knowledge: -1.6, guessRate: 0.09, reactionTimeMs: 2200, huntRate: 0, boldness: 0.3, strategyRate: 0 },
    [BotLevel.Medium]: { knowledge: -0.5, guessRate: 0.1, reactionTimeMs: 1300, huntRate: 0.15, boldness: 0.45, strategyRate: 0.5 },
    [BotLevel.Hard]: { knowledge: 0.65, guessRate: 0.21, reactionTimeMs: 550, huntRate: 0.4, boldness: 0.55, strategyRate: 1 }
};

// how much harder each row is than the one above it
const DIFFICULTY_STEP = 0.45;
const AVERAGE_DIFFICULTY = 3;

// everyone finds some clues harder than others, no matter what they're worth
const CLUE_SPREAD = 1;
// and everyone has their own best and worst categories
const CATEGORY_SPREAD = 0.8;
// two bots at the same level aren't the same player. some of them are just having a good day
const SKILL_SPREAD = 0.35;
const SPEED_SPREAD = 0.15;
const BOLDNESS_SPREAD = 0.12;

const REACTION_TIME_SPREAD = 0.35;
const MIN_REACTION_TIME_MS = 200;

// the final clue doesn't have a row, but it's about as hard as this one
const FINAL_CLUE_DIFFICULTY = 4;

// how a clue is going to go for one bot. this is decided once, so it can't change its mind between one chance to buzz in and the next
export interface BotPlan {
    isCorrect: boolean;
    willBuzz: boolean;
    // what it's going to say, once it's had to come up with something
    response?: string;
}

// a bell curve around 0
function getRandomNormal() {
    return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

function getProbability(logOdds: number) {
    return 1 / (1 + Math.exp(-logOdds));
}

function getOrCreate<K extends object, V>(map: WeakMap<K, V>, key: K, create: () => V): V {
    let value = map.get(key);
    if (value === undefined) {
        value = create();
        map.set(key, value);
    }

    return value;
}

const clueOffsets = new WeakMap<TriviaClue, number>();

export class BotBrain {
    private skill: BotSkill;
    private skillOffset = getRandomNormal() * SKILL_SPREAD;
    private speedFactor = Math.exp(getRandomNormal() * SPEED_SPREAD);
    private categoryOffsets = new WeakMap<TriviaCategory, number>();
    private plans = new WeakMap<TriviaClue, BotPlan>();

    constructor(level: BotLevel) {
        this.skill = BOT_SKILLS[level];
    }

    // ==================
    // clues
    // ==================
    private getLogOdds(category: TriviaCategory, clue: TriviaClue) {
        const difficulty = clue.bonus === TriviaClueBonus.AllWager ? FINAL_CLUE_DIFFICULTY : clue.difficulty;
        const categoryOffset = getOrCreate(this.categoryOffsets, category, () => getRandomNormal() * CATEGORY_SPREAD);

        return this.skill.knowledge + this.skillOffset + categoryOffset - (difficulty - AVERAGE_DIFFICULTY) * DIFFICULTY_STEP;
    }

    // how likely it is to know a clue that it hasn't seen yet
    private getConfidence(category: TriviaCategory, clue: TriviaClue) {
        return getProbability(this.getLogOdds(category, clue));
    }

    private getChanceToKnow(category: TriviaCategory, clue: TriviaClue) {
        const clueOffset = getOrCreate(clueOffsets, clue, () => getRandomNormal() * CLUE_SPREAD);
        return getProbability(this.getLogOdds(category, clue) + clueOffset);
    }

    getPlan(category: TriviaCategory, clue: TriviaClue): BotPlan {
        return getOrCreate(this.plans, clue, () => {
            const isCorrect = Math.random() < this.getChanceToKnow(category, clue);
            return { isCorrect, willBuzz: isCorrect || Math.random() < this.skill.guessRate };
        });
    }

    // most of the time it's close to what's usual for this bot, but anyone can have a slow moment
    getReactionTimeMs(clue: TriviaClue) {
        const difficultyFactor = 1 + (clue.difficulty - AVERAGE_DIFFICULTY) * 0.08;
        const reactionTimeMs = this.skill.reactionTimeMs * this.speedFactor * difficultyFactor * Math.exp(getRandomNormal() * REACTION_TIME_SPREAD);

        return Math.max(reactionTimeMs, MIN_REACTION_TIME_MS);
    }

    // ==================
    // wagers
    // ==================
    chooseWager(player: Player, category: TriviaCategory, clue: TriviaClue, opponentScores: number[], isLateInGame: boolean) {
        const { score, minWager, maxWager } = player;

        const situation = {
            score,
            maxWager,
            opponentScores,
            // nobody's seen the clue yet, only its category
            confidence: this.getConfidence(category, clue),
            boldness: this.skill.boldness + getRandomNormal() * BOLDNESS_SPREAD,
            isLateInGame
        };

        const isStrategic = Math.random() < this.skill.strategyRate;
        let wager: number;

        if (clue.bonus === TriviaClueBonus.AllWager) {
            wager = isStrategic ? chooseStrategicFinalWager(situation) : chooseCasualFinalWager(situation);
        } else {
            wager = isStrategic ? chooseStrategicBonusWager(situation) : chooseCasualBonusWager(situation);
        }

        return Math.round(Math.min(Math.max(wager, minWager), maxWager));
    }

    // ==================
    // clue selection
    // ==================
    chooseClue(round: TriviaRound, lastCategoryIndex: number): TriviaCluePosition | undefined {
        const positions = round.categories.flatMap((category, categoryIndex) =>
            category.clues.flatMap((clue, clueIndex) => (clue.completed ? [] : [new TriviaCluePosition(categoryIndex, clueIndex)]))
        );

        const getRandomPosition = (choices: TriviaCluePosition[]) => choices[Math.floor(Math.random() * choices.length)];

        // these are never at the top of the board
        if (Math.random() < this.skill.huntRate) {
            const deepPosition = getRandomPosition(positions.filter(({ clueIndex }) => clueIndex >= 2));
            if (deepPosition) {
                return deepPosition;
            }
        }

        // otherwise start from the top, and usually stick with the same category
        const topPositions = positions.filter(
            (position, index) => positions.findIndex(({ categoryIndex }) => categoryIndex === position.categoryIndex) === index
        );
        const sameCategoryPosition = topPositions.find(({ categoryIndex }) => categoryIndex === lastCategoryIndex);

        return sameCategoryPosition && Math.random() < 0.7 ? sameCategoryPosition : getRandomPosition(topPositions);
    }
}
