import { DEFAULT_GAME_SETTINGS_PRESET, getPresetGameSettings, type TriviaGame, TriviaGameSettings, TriviaGameSettingsPreset } from "clues-shared";

import { generateTriviaGame } from "../api-requests/generate-trivia-game.js";

type GenerateGame = (settings: TriviaGameSettings, playedCategoryIDs: Iterable<number>) => Promise<TriviaGame>;

// everything about the next game that's decided in the lobby: which settings it uses, and which game we've already generated with them.
// generating a game takes a moment, and anything could change in the meantime. whatever finishes too late to matter is thrown out here,
// so nobody else ever has to worry about it
export class GamePreparation {
    settings = getPresetGameSettings(DEFAULT_GAME_SETTINGS_PRESET);
    preset: TriviaGameSettingsPreset = DEFAULT_GAME_SETTINGS_PRESET;

    private game: TriviaGame | undefined;
    private rollFailed = false;
    private pendingRoll: Promise<boolean> | undefined;
    private isTakingGame = false;

    // nobody wants to see the same category twice in one night
    private playedCategoryIDs = new Set<number>();

    // only the latest roll and the latest change get to do anything
    private rollID = 0;
    private changeID = 0;

    constructor(private generateGame: GenerateGame = generateTriviaGame) {}

    // the settings are locked in as soon as someone starts the game
    get isLocked() {
        return this.isTakingGame;
    }

    // undefined while we're still deciding, and empty if there aren't enough clues for these settings
    get previewCategoryNames(): string[] | undefined {
        const firstRound = this.game?.rounds[0];
        if (firstRound) {
            return firstRound.categories.map(category => category.name);
        }

        return this.rollFailed ? [] : undefined;
    }

    // for a checkpoint
    get rolledGame() {
        return this.game;
    }

    get playedCategories() {
        return [...this.playedCategoryIDs];
    }

    restore(preset: TriviaGameSettingsPreset, settings: TriviaGameSettings, playedCategoryIDs: number[], game: TriviaGame | undefined) {
        this.preset = preset;
        this.settings = settings;
        this.playedCategoryIDs = new Set(playedCategoryIDs);
        this.game = game;
    }

    // forget about the current game, but keep the settings. anything that's still being generated doesn't matter anymore
    discardGame() {
        this.changeID++;
        this.rollID++;
        this.game = undefined;
        this.rollFailed = false;
        this.pendingRoll = undefined;
    }

    usePreset(preset: TriviaGameSettingsPreset) {
        this.preset = preset;
        this.settings = getPresetGameSettings(preset);
        this.discardGame();
    }

    useClueYears(minClueYear: number, maxClueYear: number) {
        this.settings.minClueYear = minClueYear;
        this.settings.maxClueYear = maxClueYear;
        this.discardGame();
    }

    // custom settings only take effect if we can actually make a game with them. returns false if something else changed in the meantime
    async useCustomSettings(settings: TriviaGameSettings) {
        const changeID = ++this.changeID;
        const game = await this.generateGame(TriviaGameSettings.clone(settings), this.playedCategoryIDs);

        if (changeID !== this.changeID || this.isTakingGame) {
            return false;
        }

        this.discardGame();
        this.preset = TriviaGameSettingsPreset.Custom;
        this.settings = TriviaGameSettings.clone(settings);
        this.game = game;

        return true;
    }

    // generate a game (or a different one) with the current settings. returns false if the result doesn't matter anymore
    rollGame(): Promise<boolean> {
        const roll = this.rollGameInternal(++this.rollID).finally(() => {
            if (this.pendingRoll === roll) {
                this.pendingRoll = undefined;
            }
        });

        this.pendingRoll = roll;
        return roll;
    }

    private async rollGameInternal(rollID: number) {
        this.rollFailed = false;

        try {
            const game = await this.generateGame(TriviaGameSettings.clone(this.settings), this.playedCategoryIDs);
            if (rollID !== this.rollID) {
                return false;
            }

            this.game = game;
            return true;
        } catch (e) {
            if (rollID !== this.rollID) {
                return false;
            }

            this.rollFailed = true;
            throw e;
        }
    }

    // hand over the game that's about to be played, waiting for it if need be. returns undefined if someone else is already doing this,
    // or if the lobby was reset while we were waiting
    async takeGame() {
        if (this.isTakingGame) {
            return undefined;
        }

        this.isTakingGame = true;

        try {
            // whoever asked for this roll will hear about it if it fails
            await this.pendingRoll?.catch(() => {});

            if (!this.game) {
                await this.rollGame();
            }

            const game = this.game;
            this.discardGame();
            game?.rounds.forEach(round => round.categories.forEach(category => this.playedCategoryIDs.add(category.id)));
            return game;
        } finally {
            this.isTakingGame = false;
        }
    }
}
