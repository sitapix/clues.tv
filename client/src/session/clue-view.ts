import { type Player, PlayerState, SessionState, type SocketID, TriviaClueBonus, TriviaClueDecision, type TriviaClueDecisionInfo } from "jparty-shared";

import type { SessionSnapshot } from "./session-snapshot";

// what's happening with the current clue. decisions stick around after a clue is over, so anything that asks about one needs to know
// whether it belongs to the clue that's on screen right now

type ClueSession = Pick<SessionSnapshot, "sessionState" | "sessionPlayers" | "spotlightResponderID" | "triviaRound" | "categoryIndex" | "clueIndex">;

export function getClueView({ sessionState, sessionPlayers, spotlightResponderID, triviaRound, categoryIndex, clueIndex }: ClueSession) {
    const triviaCategory = triviaRound?.categories[categoryIndex];
    const triviaClue = triviaCategory?.clues[clueIndex];

    // how this player's response to the current clue was ruled, if they've had a turn
    const getDecision = (player: Player | undefined): TriviaClueDecisionInfo | undefined => {
        const info = player?.clueDecisionInfo;
        return info && triviaClue && info.clue.id === triviaClue.id ? info : undefined;
    };

    const spotlightResponder: Player | undefined = sessionPlayers[spotlightResponderID];
    const spotlightDecision = getDecision(spotlightResponder);

    // is there a clue on screen right now?
    const isPlaying = !!triviaClue && sessionState >= SessionState.ReadingClueSelection && sessionState <= SessionState.ReadingClueDecision;

    // the buzzer shows up while a clue is still being read, and stays until this player has had their turn or the clue is over
    const canStillBuzz = (playerID: SocketID) => {
        const player = sessionPlayers[playerID];

        const isClueLive =
            (sessionState >= SessionState.ReadingClue && sessionState <= SessionState.WaitingForClueDecision) ||
            // if this player can still answer, the buzzers will open again after an incorrect response. there's no spotlight if time ran out instead
            (sessionState === SessionState.ReadingClueDecision && !!spotlightResponderID && spotlightDecision?.decision !== TriviaClueDecision.Correct);

        return (
            isClueLive &&
            triviaClue?.bonus === TriviaClueBonus.None &&
            !!player &&
            !getDecision(player) &&
            spotlightResponderID !== playerID &&
            player.state !== PlayerState.PromptClueResponse
        );
    };

    return { triviaCategory, triviaClue, isPlaying, spotlightResponder, spotlightDecision, getDecision, canStillBuzz };
}
