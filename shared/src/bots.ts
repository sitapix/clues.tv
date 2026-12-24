import type { TriviaGameSettingsPreset } from "./trivia-game-settings";

// how good a computer player is. see server/session/bot-brain.ts for what each of these really means
export const BotLevel = {
    Easy: "easy",
    Medium: "medium",
    Hard: "hard"
} as const;

export type BotLevel = (typeof BotLevel)[keyof typeof BotLevel];

export const MAX_BOTS = 5;

// what someone who's playing by themselves gets to choose
export interface SoloSetup {
    numBots: number;
    botLevel: BotLevel;
    preset: TriviaGameSettingsPreset;
    // otherwise, the ones that come with the preset
    minClueYear?: number;
    maxClueYear?: number;
    voiceSpeed?: number;
}
