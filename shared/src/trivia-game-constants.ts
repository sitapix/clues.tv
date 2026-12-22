export const TriviaGameDifficulty = {
    Easy: 0,
    Normal: 1,
    Hard: 2
} as const;

export type TriviaGameDifficulty = (typeof TriviaGameDifficulty)[keyof typeof TriviaGameDifficulty];

export const TriviaRoundType = {
    Standard: 0
} as const;

export type TriviaRoundType = (typeof TriviaRoundType)[keyof typeof TriviaRoundType];

// DO NOT TOUCH: trivia database relies on these enum values
export const TriviaClueDifficulty = {
    Easiest: 1,
    Easy: 2,
    Normal: 3,
    Hard: 4,
    Hardest: 5
} as const;

export type TriviaClueDifficulty = (typeof TriviaClueDifficulty)[keyof typeof TriviaClueDifficulty];

export const RATED_CLUE_DIFFICULTY_ORDER = [
    TriviaClueDifficulty.Easiest,
    TriviaClueDifficulty.Easy,
    TriviaClueDifficulty.Normal,
    TriviaClueDifficulty.Hard,
    TriviaClueDifficulty.Hardest
];

export const EASY_CLUE_DIFFICULTY_DISTRIBUTION = {
    [TriviaClueDifficulty.Easiest]: 0.45,
    [TriviaClueDifficulty.Easy]: 0.45,
    [TriviaClueDifficulty.Normal]: 0.1,
    [TriviaClueDifficulty.Hard]: 0,
    [TriviaClueDifficulty.Hardest]: 0
};

export const NORMAL_CLUE_DIFFICULTY_DISTRIBUTION = {
    [TriviaClueDifficulty.Easiest]: 0.2,
    [TriviaClueDifficulty.Easy]: 0.2,
    [TriviaClueDifficulty.Normal]: 0.2,
    [TriviaClueDifficulty.Hard]: 0.2,
    [TriviaClueDifficulty.Hardest]: 0.2
};

export const HARD_CLUE_DIFFICULTY_DISTRIBUTION = {
    [TriviaClueDifficulty.Easiest]: 0,
    [TriviaClueDifficulty.Easy]: 0,
    [TriviaClueDifficulty.Normal]: 0.2,
    [TriviaClueDifficulty.Hard]: 0.4,
    [TriviaClueDifficulty.Hardest]: 0.4
};

export const CLUE_DIFFICULTY_DISTRIBUTIONS = {
    [TriviaGameDifficulty.Easy]: EASY_CLUE_DIFFICULTY_DISTRIBUTION,
    [TriviaGameDifficulty.Normal]: NORMAL_CLUE_DIFFICULTY_DISTRIBUTION,
    [TriviaGameDifficulty.Hard]: HARD_CLUE_DIFFICULTY_DISTRIBUTION
};

export const TriviaClueBonus = {
    None: 0,
    Wager: 1,
    AllWager: 2,
    AllPlay: 3
} as const;

export type TriviaClueBonus = (typeof TriviaClueBonus)[keyof typeof TriviaClueBonus];

// rated games only use wager bonuses, which we prefer to have on more difficult clues
// for custom games, we choose clue bonus positions randomly
export const RATED_CLUE_BONUS_POSITION_DISTRIBUTION = {
    0: 0,
    1: 0.25,
    2: 0.5,
    3: 0.25,
    4: 0
};

// DO NOT TOUCH: string values need to be the exact return format of the OpenAI decision bot
export const TriviaClueDecision = {
    Correct: "correct",
    Incorrect: "incorrect",
    NeedsMoreDetail: "needs more detail"
} as const;

export type TriviaClueDecision = (typeof TriviaClueDecision)[keyof typeof TriviaClueDecision];
