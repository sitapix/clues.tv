export const MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD = 2000;
export const NUM_LEADERBOARD_SPOTS = 10;

// DO NOT TOUCH: leaderboard database relies on these enum values
export const LeaderboardType = {
    AllTime: "all-time",
    Monthly: "monthly",
    Weekly: "weekly"
} as const;

export type LeaderboardType = (typeof LeaderboardType)[keyof typeof LeaderboardType];

export const LEADERBOARD_TYPE_DISPLAY_NAMES: Record<LeaderboardType, string> = {
    [LeaderboardType.AllTime]: "all time",
    [LeaderboardType.Monthly]: "monthly",
    [LeaderboardType.Weekly]: "weekly"
};

export interface ClaimedLeaderboardSpot {
    type: LeaderboardType;
    spot: number;
}

// DO NOT TOUCH: leaderboard database relies on this schema signature
export interface LeaderboardPlayerSchema {
    name: string;
    score: number;
    timestampMs: number;
}

// DO NOT TOUCH: leaderboard database relies on this schema signature
export interface LeaderboardStatsSchema {
    gamesPlayed: number;
    moneyEarned: number;
}

export type LeaderboardPlayers = LeaderboardPlayerSchema[];
export const PLACEHOLDER_LEADERBOARD_PLAYERS: LeaderboardPlayers = [
    {
        name: "luffy",
        score: 10,
        timestampMs: 0
    },
    {
        name: "zoro",
        score: 9,
        timestampMs: 0
    },
    {
        name: "nami",
        score: 8,
        timestampMs: 0
    },
    {
        name: "usopp",
        score: 7,
        timestampMs: 0
    },
    {
        name: "sanji",
        score: 6,
        timestampMs: 0
    },
    {
        name: "chopper",
        score: 5,
        timestampMs: 0
    },
    {
        name: "robin",
        score: 4,
        timestampMs: 0
    },
    {
        name: "franky",
        score: 3,
        timestampMs: 0
    },
    {
        name: "brook",
        score: 2,
        timestampMs: 0
    },
    {
        name: "jinbe",
        score: 1,
        timestampMs: 0
    }
];
