// how good a computer player is. see server/session/bot-brain.ts for what each of these really means
export const BotLevel = {
    Easy: "easy",
    Medium: "medium",
    Hard: "hard"
} as const;

export type BotLevel = (typeof BotLevel)[keyof typeof BotLevel];

export const MAX_BOTS = 5;
