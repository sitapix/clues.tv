import { MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD } from "./leaderboard-constants";
import type { Player } from "./session-constants";
import type { TriviaClueDecisionInfo } from "./trivia-game";
import { TriviaClueBonus, TriviaClueDecision } from "./trivia-game-constants";
import { TriviaGameSettingsPreset } from "./trivia-game-settings";

// the rules about rulings that both the server and the players' screens need to agree on

// reversing a decision takes a majority of the players who are here right now
export function getNumRequiredReversalVotes(numConnectedPlayers: number) {
    return Math.floor(numConnectedPlayers / 2) + 1;
}

// a decision may only be reversed once, and final wagers stand
export function canReverseDecision(info: TriviaClueDecisionInfo) {
    return !info.isReversal && info.decision !== TriviaClueDecision.NeedsMoreDetail && info.clue.bonus !== TriviaClueBonus.AllWager;
}

// only the normal preset plays by the same rules as everyone else on the leaderboard
export function countsForLeaderboard(preset: TriviaGameSettingsPreset) {
    return preset === TriviaGameSettingsPreset.Normal;
}

// would reversing this player's current decision give them too much reversal money for the leaderboard?
export function wouldReversalDisqualify(player: Player) {
    const info = player.clueDecisionInfo;

    if (!player.isLeaderboardGame || !info || info.decision !== TriviaClueDecision.Incorrect) {
        return false;
    }

    return (
        player.earnedReversalScore <= MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD &&
        player.earnedReversalScore + info.clueValue > MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD
    );
}
