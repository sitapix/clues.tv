import { TriviaClueBonus, TriviaGameDifficulty, TriviaRoundType } from "./trivia-game-constants";
import { isEnumValue, getEnumName, getEnumValues, type Serialized } from "./utils";

export class TriviaGameSettings {
    static readonly MIN_CLUE_YEAR = 2000;
    // a worker doesn't know what year it is until someone asks it for something, so don't figure this out ahead of time
    static get MAX_CLUE_YEAR() {
        return Math.max(2026, new Date().getFullYear());
    }

    static readonly MIN_BUZZ_WINDOW_DURATION_SEC = 1;
    static readonly MAX_BUZZ_WINDOW_DURATION_SEC = 10;

    static readonly MIN_RESPONSE_DURATION_SEC = 1;
    static readonly MAX_RESPONSE_DURATION_SEC = 30;

    static readonly MIN_REVEAL_DECISION_DURATION_SEC = 1;
    static readonly MAX_REVEAL_DECISION_DURATION_SEC = 10;

    static readonly MIN_NUM_ROUNDS = 1;
    static readonly MAX_NUM_ROUNDS = 10;

    static readonly ESTIMATED_MINUTES_PER_CLUE = 0.6;

    constructor(
        public minClueYear: number,
        public maxClueYear: number,
        public difficulty: TriviaGameDifficulty,
        public buzzWindowDurationSec: number,
        public responseDurationSec: number,
        public revealDecisionDurationSec: number,
        public roundSettings: TriviaRoundSettings[]
    ) {}

    static clone(source: Serialized<TriviaGameSettings>) {
        const clonedRoundSettings = source.roundSettings.map(roundSettings => TriviaRoundSettings.clone(roundSettings));
        return new TriviaGameSettings(
            source.minClueYear,
            source.maxClueYear,
            source.difficulty,
            source.buzzWindowDurationSec,
            source.responseDurationSec,
            source.revealDecisionDurationSec,
            clonedRoundSettings
        );
    }

    getTotalNumClues() {
        let totalNumClues = 0;
        for (const roundSettings of this.roundSettings) {
            totalNumClues += roundSettings.getTotalNumClues();
        }

        return totalNumClues;
    }

    getEstimatedGameDuration() {
        const estimatedDuration = this.getTotalNumClues() * TriviaGameSettings.ESTIMATED_MINUTES_PER_CLUE;

        // round to the nearest 5 minutes
        return Math.max(Math.round(estimatedDuration / 5) * 5, 5);
    }

    getRating(): TriviaGameRating {
        if (this.difficulty !== TriviaGameDifficulty.Normal) {
            return { isRated: false, notRatedReason: "not normal difficulty" };
        }

        if (this.roundSettings.length !== NORMAL_GAME_SETTINGS.roundSettings.length) {
            return { isRated: false, notRatedReason: "wrong number of rounds" };
        }

        for (const [roundIndex, roundSettings] of this.roundSettings.entries()) {
            const defaultRoundSettings = NORMAL_GAME_SETTINGS.roundSettings[roundIndex];
            if (!defaultRoundSettings) {
                return { isRated: false, notRatedReason: "wrong number of rounds" };
            }

            if (roundSettings.type !== defaultRoundSettings.type) {
                return { isRated: false, notRatedReason: `round ${roundIndex + 1} has wrong type` };
            }

            if (roundSettings.numCategories !== defaultRoundSettings.numCategories) {
                return { isRated: false, notRatedReason: `round ${roundIndex + 1} has the wrong number of categories` };
            }

            if (roundSettings.numClues !== defaultRoundSettings.numClues) {
                return { isRated: false, notRatedReason: `round ${roundIndex + 1} has the wrong number of clues` };
            }

            if (roundSettings.clueValueStep !== defaultRoundSettings.clueValueStep) {
                return { isRated: false, notRatedReason: `round ${roundIndex + 1} has the wrong clue value step` };
            }

            for (const clueBonus of getEnumValues(TriviaClueBonus)) {
                const clueBonusName = getEnumName(TriviaClueBonus, clueBonus).toLowerCase();

                if (roundSettings.clueBonusCounts[clueBonus] !== defaultRoundSettings.clueBonusCounts[clueBonus]) {
                    return { isRated: false, notRatedReason: `round ${roundIndex + 1} has the wrong number of ${clueBonusName} bonuses` };
                }
            }
        }

        return { isRated: true };
    }

    canAddRound() {
        return this.roundSettings.length < TriviaGameSettings.MAX_NUM_ROUNDS;
    }

    canDeleteRound() {
        return this.roundSettings.length > TriviaGameSettings.MIN_NUM_ROUNDS;
    }

    isMinClueYearInvalid() {
        return (
            this.minClueYear < TriviaGameSettings.MIN_CLUE_YEAR || this.minClueYear > TriviaGameSettings.MAX_CLUE_YEAR || this.minClueYear > this.maxClueYear
        );
    }

    isMaxClueYearInvalid() {
        return (
            this.maxClueYear < TriviaGameSettings.MIN_CLUE_YEAR || this.maxClueYear > TriviaGameSettings.MAX_CLUE_YEAR || this.maxClueYear < this.minClueYear
        );
    }

    isBuzzWindowDurationInvalid() {
        return (
            this.buzzWindowDurationSec < TriviaGameSettings.MIN_BUZZ_WINDOW_DURATION_SEC ||
            this.buzzWindowDurationSec > TriviaGameSettings.MAX_BUZZ_WINDOW_DURATION_SEC
        );
    }

    isResponseDurationInvalid() {
        return (
            this.responseDurationSec < TriviaGameSettings.MIN_RESPONSE_DURATION_SEC || this.responseDurationSec > TriviaGameSettings.MAX_RESPONSE_DURATION_SEC
        );
    }

    isRevealDecisionDurationInvalid() {
        return (
            this.revealDecisionDurationSec < TriviaGameSettings.MIN_REVEAL_DECISION_DURATION_SEC ||
            this.revealDecisionDurationSec > TriviaGameSettings.MAX_REVEAL_DECISION_DURATION_SEC
        );
    }

    isInvalid() {
        // these settings may have come from an untrusted client. NaN, strings, etc. would slip through all of the range checks below
        const values = [
            this.minClueYear,
            this.maxClueYear,
            this.difficulty,
            this.buzzWindowDurationSec,
            this.responseDurationSec,
            this.revealDecisionDurationSec
        ];
        if (values.some(value => !Number.isInteger(value)) || !isEnumValue(TriviaGameDifficulty, this.difficulty)) {
            return true;
        }

        if (this.roundSettings.length < TriviaGameSettings.MIN_NUM_ROUNDS || this.roundSettings.length > TriviaGameSettings.MAX_NUM_ROUNDS) {
            return true;
        }

        if (
            this.isMinClueYearInvalid() ||
            this.isMaxClueYearInvalid() ||
            this.isBuzzWindowDurationInvalid() ||
            this.isResponseDurationInvalid() ||
            this.isRevealDecisionDurationInvalid()
        ) {
            return true;
        }

        return this.roundSettings.some(roundSettings => roundSettings.isInvalid());
    }
}

// "rated" means that this game follows the standard rules, which decides how its bonus clues get placed
export type TriviaGameRating = { isRated: true } | { isRated: false; notRatedReason: string };

// how many of each clue bonus will appear in a given round (if any)
export type TriviaClueBonusCounts = Partial<Record<TriviaClueBonus, number>>;

export class TriviaRoundSettings {
    static readonly MIN_NUM_CATEGORIES_PER_ROUND = 1;
    static readonly MAX_NUM_CATEGORIES_PER_ROUND = 10;

    static readonly MIN_NUM_CLUES_PER_CATEGORY = 1;
    static readonly MAX_NUM_CLUES_PER_CATEGORY = 10;

    static readonly MIN_CLUE_VALUE_STEP = 0;
    static readonly MAX_CLUE_VALUE_STEP = 1000;

    constructor(
        public type: TriviaRoundType,
        public numCategories: number,
        public numClues: number,
        public clueValueStep: number,
        public clueBonusCounts: TriviaClueBonusCounts
    ) {}

    static clone(source: Serialized<TriviaRoundSettings>) {
        return new TriviaRoundSettings(source.type, source.numCategories, source.numClues, source.clueValueStep, structuredClone(source.clueBonusCounts));
    }

    getTotalNumClues() {
        return this.numCategories * this.numClues;
    }

    getTotalNumCluesWithAnyBonus(exclude?: TriviaClueBonus) {
        let totalNumCluesWithBonus = 0;

        for (const [clueBonus, count] of Object.entries(this.clueBonusCounts)) {
            if (parseInt(clueBonus, 10) === exclude) {
                continue;
            }

            totalNumCluesWithBonus += count || 0;
        }

        return totalNumCluesWithBonus;
    }

    getTotalNumCluesWithoutBonus(exclude?: TriviaClueBonus) {
        return Math.abs(this.getTotalNumClues() - this.getTotalNumCluesWithAnyBonus(exclude));
    }

    isNumCategoriesInvalid() {
        return this.numCategories < TriviaRoundSettings.MIN_NUM_CATEGORIES_PER_ROUND || this.numCategories > TriviaRoundSettings.MAX_NUM_CATEGORIES_PER_ROUND;
    }

    isNumCluesInvalid() {
        return this.numClues < TriviaRoundSettings.MIN_NUM_CLUES_PER_CATEGORY || this.numClues > TriviaRoundSettings.MAX_NUM_CLUES_PER_CATEGORY;
    }

    isClueValueStepInvalid() {
        return this.clueValueStep < TriviaRoundSettings.MIN_CLUE_VALUE_STEP || this.clueValueStep > TriviaRoundSettings.MAX_CLUE_VALUE_STEP;
    }

    areClueBonusCountsInvalid() {
        return this.getTotalNumCluesWithAnyBonus() > this.getTotalNumClues();
    }

    isInvalid() {
        const values = [this.numCategories, this.numClues, this.clueValueStep, ...Object.values(this.clueBonusCounts)];
        if (values.some(value => !Number.isInteger(value) || value < 0)) {
            return true;
        }

        return this.isNumCategoriesInvalid() || this.isNumCluesInvalid() || this.isClueValueStepInvalid() || this.areClueBonusCountsInvalid();
    }
}

export const TriviaGameSettingsPreset = {
    Normal: 0,
    Party: 1,
    Custom: 2
} as const;

export type TriviaGameSettingsPreset = (typeof TriviaGameSettingsPreset)[keyof typeof TriviaGameSettingsPreset];

// what a new room starts with. it's shorter and easier, so it's a better first game
export const DEFAULT_GAME_SETTINGS_PRESET = TriviaGameSettingsPreset.Party;

// normal game settings
export const NORMAL_SINGLE_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 6, 5, 200, { [TriviaClueBonus.Wager]: 1 });
export const NORMAL_DOUBLE_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 6, 5, 400, { [TriviaClueBonus.Wager]: 2 });
export const NORMAL_FINAL_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 1, 1, 0, { [TriviaClueBonus.AllWager]: 1 });
export const NORMAL_ROUND_SETTINGS = [NORMAL_SINGLE_ROUND_SETTINGS, NORMAL_DOUBLE_ROUND_SETTINGS, NORMAL_FINAL_ROUND_SETTINGS];
export const NORMAL_GAME_SETTINGS = new TriviaGameSettings(
    2010,
    TriviaGameSettings.MAX_CLUE_YEAR,
    TriviaGameDifficulty.Normal,
    5,
    15,
    3,
    NORMAL_ROUND_SETTINGS
);

// party game settings
export const PARTY_SINGLE_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 5, 3, 200, {
    [TriviaClueBonus.Wager]: 1,
    [TriviaClueBonus.AllPlay]: 2
});
export const PARTY_DOUBLE_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 5, 3, 400, {
    [TriviaClueBonus.Wager]: 2,
    [TriviaClueBonus.AllPlay]: 3
});
export const PARTY_FINAL_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 1, 1, 0, { [TriviaClueBonus.AllWager]: 1 });
export const PARTY_ROUND_SETTINGS = [PARTY_SINGLE_ROUND_SETTINGS, PARTY_DOUBLE_ROUND_SETTINGS, PARTY_FINAL_ROUND_SETTINGS];
export const PARTY_GAME_SETTINGS = new TriviaGameSettings(2020, TriviaGameSettings.MAX_CLUE_YEAR, TriviaGameDifficulty.Easy, 5, 15, 3, PARTY_ROUND_SETTINGS);

// test game settings (use as a scratchpad for testing, only available in debug mode)
export const TEST_SINGLE_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 1, 2, 500, { [TriviaClueBonus.AllPlay]: 1 });
export const TEST_DOUBLE_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 2, 1, 1000, { [TriviaClueBonus.Wager]: 0 });
export const TEST_FINAL_ROUND_SETTINGS = new TriviaRoundSettings(TriviaRoundType.Standard, 1, 1, 0, { [TriviaClueBonus.AllWager]: 1 });
export const TEST_ROUND_SETTINGS = [TEST_SINGLE_ROUND_SETTINGS, TEST_DOUBLE_ROUND_SETTINGS, TEST_FINAL_ROUND_SETTINGS];
export const TEST_GAME_SETTINGS = new TriviaGameSettings(2010, TriviaGameSettings.MAX_CLUE_YEAR, TriviaGameDifficulty.Easy, 5, 15, 3, TEST_ROUND_SETTINGS);

export function getPresetGameSettings(preset: TriviaGameSettingsPreset) {
    return TriviaGameSettings.clone(preset === TriviaGameSettingsPreset.Party ? PARTY_GAME_SETTINGS : NORMAL_GAME_SETTINGS);
}

export function isClueYearRangeValid(minClueYear: number, maxClueYear: number) {
    return (
        Number.isInteger(minClueYear) &&
        Number.isInteger(maxClueYear) &&
        minClueYear >= TriviaGameSettings.MIN_CLUE_YEAR &&
        maxClueYear <= TriviaGameSettings.MAX_CLUE_YEAR &&
        minClueYear <= maxClueYear
    );
}
