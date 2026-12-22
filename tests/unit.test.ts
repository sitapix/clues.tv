import assert from "node:assert/strict";
import { test } from "node:test";

import {
    getEnumName,
    getPresetGameSettings,
    getWeightedRandomKey,
    LeaderboardType,
    SESSION_ANNOUNCEMENT_VOICE_LINES,
    SessionAnnouncement,
    TriviaClueBonus,
    TriviaClueDecision,
    TriviaGameSettings,
    TriviaGameSettingsPreset,
    VoiceLineType
} from "jparty-shared";

import "./no-services";
import { formatLocalVoiceText } from "../client/src/misc/local-voice-text";
import { generateTriviaGame, getNormalizedAnswer } from "../server/api-requests/generate-trivia-game";
import { getLeaderboardPeriodStartMs } from "../server/api-requests/leaderboard-db";
import { checkAnswer, isObviouslyCorrect } from "../server/misc/answer-checker";
import { chooseFreshVoiceLine } from "../server/misc/fresh-voice-lines";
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
        Object.assign(settings, { responseDurationSec: badValue });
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
    for (const announcement of Object.values(SessionAnnouncement)) {
        // wager bonuses choose from their own set of lines, and "start game" is covered by the welcome lines
        if (announcement !== SessionAnnouncement.ClueBonusWager && announcement !== SessionAnnouncement.StartGame) {
            assert.ok(SESSION_ANNOUNCEMENT_VOICE_LINES[announcement].length, getEnumName(SessionAnnouncement, announcement));
        }
    }
});

test("spoken lines keep single periods", () => {
    assert.equal(formatSpokenVoiceLine("The U.S. spent $3.5 million", VoiceLineType.ReadClue), "The U.S. spent $3.5 million");
    assert.equal(formatSpokenVoiceLine("wait.... what", VoiceLineType.ReadClue), "wait; what");
});

test("local voice text is spelled out", () => {
    const spokenTexts: Record<string, string> = {
        "Henry VIII & Louis XIV": "Henry the eighth & Louis the fourteenth",
        "Elizabeth II's coronation": "Elizabeth the second's coronation",
        "Rocky IV and World War II": "Rocky 4 and World War 2",
        "Super Bowl XLIX": "Super Bowl 49",
        "Act V": "Act 5",
        "WWI & WWII": "World War 1 & World War 2",
        "Malcolm X, Vitamin C and an IV": "Malcolm X, Vitamin C and an IV",
        "Then I left": "Then I left",
        "THE CIVIL WAR MIX": "THE CIVIL WAR MIX",
        "LeBron James & Leonardo DiCaprio": "Lebron James & Leonardo Dicaprio",
        "From 1914-1918": "From 1914 to 1918",
        "call 555-867-5309": "call 555-867-5309",
        "7:30, 7:05 and 7:00": "7 30, 7 oh 5 and 7",
        "5 1/2 cups, 3/4 full": "5 and one half cups, three quarters full",
        "on 1/2/1999": "on 1/2/1999",
        "St. Louis' #1 song, No. 5": "Saint Louis' number 1 song, number 5",
        "AT&T": "A.T. and T",
        "a 100 km race": "a 100 kilometers race",
        "The U.S. spent $3.5 million": "The U.S. spent $3.5 million"
    };

    for (const [text, spokenText] of Object.entries(spokenTexts)) {
        assert.equal(formatLocalVoiceText(text), spokenText);
    }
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
            if (parseInt(bonus, 10) !== TriviaClueBonus.None) {
                assert.equal(clues.filter(clue => clue.bonus === parseInt(bonus, 10)).length, count);
            }
        }
    });

    const boardCategoryIDs = game.rounds.slice(0, 2).flatMap(round => round.categories.map(category => category.id));
    assert.equal(new Set(boardCategoryIDs).size, boardCategoryIDs.length);
});

test("answers are judged fairly without any help from the AI", () => {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;
    const person = "He was the 16th president of the U.S.";
    const place = "It's the capital of Finland";

    const cases: [string, string, string, TriviaClueDecision][] = [
        [place, "Helsinki", "helsinki", Correct],
        [place, "Helsinki", "what is helsinki?", Correct],
        [place, "Helsinki", "helsinky", Correct],
        [place, "Helsinki", "stockholm", Incorrect],
        [place, "Helsinki", "", Incorrect],
        [place, "Helsinki", "correct", Incorrect],
        [place, "Helsinki", "helsinki or oslo", NeedsMoreDetail],
        [person, "Abraham Lincoln", "lincoln", Correct],
        [person, "Abraham Lincoln", "abraham", NeedsMoreDetail],
        [person, "(Abraham) Lincoln", "abe", Incorrect],
        ["This war ended in 1865", "the Civil War", "war", Incorrect],
        ["This war ended in 1865", "the Civil War", "civil", NeedsMoreDetail],
        ["Anne Boleyn's husband", "Henry VIII", "henry the 8th", Correct],
        ["Anne Boleyn's husband", "Henry VIII", "henry the seventh", Incorrect],
        ["The year Columbus sailed", "1492", "1493", Incorrect],
        ["It borders Iraq", "Iran", "iraq", Incorrect],
        ["A country in Africa", "Zambia", "gambia", Incorrect],
        ["A country in Europe", "the U.K. (or Great Britain)", "great britain", Correct],
        ["A country in Europe", "the U.K. (or Great Britain)", "uk", Correct],
        ["A breakfast", "ham & eggs", "ham and eggs", Correct],
        ["A singer", "Beyoncé", "beyonce", Correct],
        ["A sport", "basketball", "basket ball", Correct]
    ];

    for (const [question, answer, response, decision] of cases) {
        assert.equal(checkAnswer(question, answer, response), decision, `"${response}" for "${answer}"`);
    }

    // the AI gets to rule on anything that isn't exact
    assert.ok(isObviouslyCorrect("The Beatles", "who are the beatles"));
    assert.ok(!isObviouslyCorrect("Claude Monet", "claude manet"));
    assert.ok(!isObviouslyCorrect("Helsinki", "helsinky"));
});

test("a host hears every line before any of them repeat", () => {
    const lines = ["a", "b", "c"];
    const heard = lines.map(() => chooseFreshVoiceLine("host", lines));
    assert.deepEqual(heard.sort(), lines);
    assert.ok(lines.includes(chooseFreshVoiceLine("host", lines)));
});
