import {
    canReverseDecision,
    type Player,
    PlayerState,
    SessionState,
    type SocketID,
    TriviaClueBonus,
    TriviaClueDecision,
    type TriviaClueDecisionInfo
} from "clues-shared";

import type { SessionSnapshot } from "./session-snapshot";

// what's happening with the current clue. decisions stick around after a clue is over, so anything that asks about one needs to know
// whether it belongs to the clue that's on screen right now

type ClueSession = Pick<
    SessionSnapshot,
    "announcement" | "sessionState" | "sessionPlayers" | "spotlightResponderID" | "triviaRound" | "categoryIndex" | "clueIndex"
>;

export function getClueView({ announcement, sessionState, sessionPlayers, spotlightResponderID, triviaRound, categoryIndex, clueIndex }: ClueSession) {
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

    // everyone's finding out which clue was just picked. a bonus has a lot more to say than that, so it covers the board
    const isShowingPick = !!triviaClue && sessionState === SessionState.ReadingClueSelection && announcement === undefined;

    // is there any reason to look at the board? every other announcement has something else to say first
    const isBoardOpen = isShowingPick || (sessionState === SessionState.PromptClueSelection && announcement === undefined);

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

    // the last clue stays on a player's screen while the next one is being picked. a new round might have an unplayed clue in the same place,
    // and anyone who just reconnected never finds out what the last clue said
    const isLastClue = !!triviaClue?.completed && !!triviaClue.question && sessionState === SessionState.PromptClueSelection;

    // the money that a player just won or lost, for as long as we're still looking at the clue that it came from
    const getScoreChange = (playerID: SocketID) => {
        const info = getDecision(sessionPlayers[playerID]);
        if (!info || info.decision === TriviaClueDecision.NeedsMoreDetail) {
            return 0;
        }

        const isSpotlight = playerID === spotlightResponderID;

        // the final decisions are revealed one at a time
        const isRevealed =
            info.clue.bonus === TriviaClueBonus.AllWager
                ? isSpotlight && sessionState === SessionState.ReadingClueDecision
                : info.clue.bonus === TriviaClueBonus.AllPlay
                  ? sessionState === SessionState.ReadingClueDecision || sessionState === SessionState.PromptClueSelection
                  : // the big screen gets to reveal it first
                    !(isSpotlight && sessionState === SessionState.WaitingForClueDecision);

        if (!isRevealed) {
            return 0;
        }

        return info.decision === TriviaClueDecision.Correct ? info.clueValue : -info.clueValue;
    };

    // whoever's ruling everyone else is voting on, unless this player already did. if there's more than one, it's the one that's the closest to being
    // overturned. it's only once everyone's seen the ruling, and until there's another clue
    const getOpenVote = (voterID: SocketID): SocketID | undefined => {
        if (sessionState !== SessionState.ReadingClueDecision && sessionState !== SessionState.PromptClueSelection) {
            return undefined;
        }

        const [topVote] = Object.entries(sessionPlayers)
            .flatMap(([playerID, player]) => {
                const info = getDecision(player);
                if (!info || !canReverseDecision(info) || info.reversalVoterIDs.includes(voterID)) {
                    return [];
                }

                const numVotes = info.reversalVoterIDs.filter(voterID => sessionPlayers[voterID]?.connected).length;
                return numVotes ? [{ playerID, numVotes }] : [];
            })
            // someone who's being asked about their own answer would rather see that one than someone else's who said the same thing
            .sort((a, b) => b.numVotes - a.numVotes || Number(b.playerID === voterID) - Number(a.playerID === voterID));

        return topVote?.playerID;
    };

    // what everyone's waiting on this player to do
    const getActivity = (playerID: SocketID) => {
        if (sessionPlayers[playerID]?.state === PlayerState.PromptClueSelection && sessionState === SessionState.PromptClueSelection) {
            return "Picking";
        }

        if (playerID !== spotlightResponderID) {
            return undefined;
        }

        if (sessionState === SessionState.WagerResponse) {
            return "Wagering";
        }

        if (sessionState === SessionState.ClueResponse || sessionState === SessionState.WaitingForClueDecision) {
            // everyone already answered the final clue. we're only finding out what they said
            return triviaClue?.bonus === TriviaClueBonus.AllWager ? "Revealing" : "Answering";
        }

        return undefined;
    };

    return {
        triviaCategory,
        triviaClue,
        isPlaying,
        isLastClue,
        isShowingPick,
        isBoardOpen,
        spotlightResponder,
        spotlightDecision,
        getDecision,
        canStillBuzz,
        getScoreChange,
        getOpenVote,
        getActivity
    };
}
