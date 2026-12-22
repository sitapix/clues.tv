import assert from "node:assert/strict";
import { test } from "node:test";

import {
    getPresetGameSettings, getWeightedRandomKey, LeaderboardType, SESSION_ANNOUNCEMENT_VOICE_LINES, SessionAnnouncement, TriviaClueBonus,
    TriviaGameSettings, TriviaGameSettingsPreset, VoiceLineType
} from "jparty-shared";

import { generateTriviaGame, getNormalizedAnswer } from "../server/api-requests/generate-trivia-game";
import { getLeaderboardPeriodStartMs } from "../server/api-requests/leaderboard-db";
import { formatSpokenVoiceLine, validatePlayerName } from "../server/misc/text-utils";

test("weighted random never picks something with no weight", () => {
    for (let i = 0; i < 5000; i++) {
        assert.equal(getWeightedRandomKey({ a: 0, b: 0.1, c: 0 }), "b");
    }

    assert.throws(() => getWeightedRandomKey({}));
    assert.throws(() => getWeightedRandomKey({ a: 0 }));
});

test("game settings from an untrusted client are validated", () => {
    const getSettings = () => TriviaGameSettings.clone(getPresetGameSettings(TriviaGameSettingsPreset.Normal));

    assert.equal(getSettings().isInvalid(), false);

    for (const badValue of [NaN, undefined, "10", Infinity, 1.5]) {
        const settings = getSettings();
        (settings as any).responseDurationSec = badValue;
        assert.equal(settings.isInvalid(), true, `responseDurationSec: ${badValue}`);
    }

    const tooManyRounds = getSettings();
    tooManyRounds.roundSettings = Array(50).fill(tooManyRounds.roundSettings[0]);
    assert.equal(tooManyRounds.isInvalid(), true);

    const noRounds = getSettings();
    noRounds.roundSettings = [];
    assert.equal(noRounds.isInvalid(), true);
});

test("weekly and monthly leaderboards start over", () => {
    // tuesday
    const nowMs = Date.UTC(2026, 11, 22, 15, 30);
    assert.equal(getLeaderboardPeriodStartMs(LeaderboardType.AllTime, nowMs), 0);
    assert.equal(getLeaderboardPeriodStartMs(LeaderboardType.Weekly, nowMs), Date.UTC(2026, 11, 21));
    assert.equal(getLeaderboardPeriodStartMs(LeaderboardType.Monthly, nowMs), Date.UTC(2026, 11, 1));

    // a sunday belongs to the week before it, even if that week started last month
    assert.equal(getLeaderboardPeriodStartMs(LeaderboardType.Weekly, Date.UTC(2026, 10, 1)), Date.UTC(2026, 9, 26));
});

test("every announcement has something to say", () => {
    for (const announcement of Object.values(SessionAnnouncement).filter(value => typeof value === "number") as SessionAnnouncement[]) {
        // wager bonuses choose from their own set of lines, and "start game" is covered by the welcome lines
        if ((announcement !== SessionAnnouncement.ClueBonusWager) && (announcement !== SessionAnnouncement.StartGame)) {
            assert.ok(SESSION_ANNOUNCEMENT_VOICE_LINES[announcement].length, SessionAnnouncement[announcement]);
        }
    }
});

test("spoken lines keep single periods", () => {
    assert.equal(formatSpokenVoiceLine("The U.S. spent $3.5 million", VoiceLineType.ReadClue), "The U.S. spent $3.5 million");
    assert.equal(formatSpokenVoiceLine("wait.... what", VoiceLineType.ReadClue), "wait; what");
});

test("player names", () => {
    assert.equal(validatePlayerName("steven").isValid, true);
    assert.equal(validatePlayerName("").isValid, false);
    assert.equal(validatePlayerName("a".repeat(21)).isValid, false);
});

test("equivalent answers are treated as duplicates", () => {
    assert.equal(getNormalizedAnswer("The Beatles"), getNormalizedAnswer("beatles"));
    assert.notEqual(getNormalizedAnswer("Paris"), getNormalizedAnswer("London"));
});

test("generated games are complete and don't repeat categories", async () => {
    const settings = getPresetGameSettings(TriviaGameSettingsPreset.Normal);
    const game = await generateTriviaGame(settings);

    assert.equal(game.rounds.length, settings.roundSettings.length);

    game.rounds.forEach((round, roundIndex) => {
        const roundSettings = settings.roundSettings[roundIndex];
        assert.equal(round.categories.length, roundSettings.numCategories);

        const clues = round.categories.flatMap(category => category.clues);
        assert.equal(clues.length, roundSettings.numCategories * roundSettings.numClues);

        for (const [bonus, count] of Object.entries(roundSettings.clueBonusCounts)) {
            if (parseInt(bonus) !== TriviaClueBonus.None) {
                assert.equal(clues.filter(clue => clue.bonus === parseInt(bonus)).length, count);
            }
        }
    });

    const boardCategoryIDs = game.rounds.slice(0, 2).flatMap(round => round.categories.map(category => category.id));
    assert.equal(new Set(boardCategoryIDs).size, boardCategoryIDs.length);
});
