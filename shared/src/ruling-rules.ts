import type { SessionPlayers } from "./session-constants";
import type { TriviaClueDecisionInfo } from "./trivia-game";
import { TriviaClueBonus, TriviaClueDecision } from "./trivia-game-constants";

// the rules about rulings that both the server and the players' screens need to agree on

// bots know better than to argue with the judge
export function getNumReversalVoters(players: SessionPlayers) {
    return Object.values(players).filter(player => player.connected && !player.botLevel).length;
}

// reversing a decision takes a majority of the players who are here right now
export function getNumRequiredReversalVotes(numConnectedPlayers: number) {
    return Math.floor(numConnectedPlayers / 2) + 1;
}

// anything more than this is a typo
export const MAX_SCORE_ADJUSTMENT = 1000000;

// the host has the last word on every ruling, including the final wagers. a player who's about to try again doesn't have a ruling yet
export function canHostOverturnDecision(info: TriviaClueDecisionInfo) {
    return info.decision !== TriviaClueDecision.NeedsMoreDetail;
}

// players may only vote to reverse a decision once, and final wagers stand. there's nothing to argue about if they didn't answer
export function canReverseDecision(info: TriviaClueDecisionInfo) {
    return !!info.response && !info.isReversal && info.decision !== TriviaClueDecision.NeedsMoreDetail && info.clue.bonus !== TriviaClueBonus.AllWager;
}
