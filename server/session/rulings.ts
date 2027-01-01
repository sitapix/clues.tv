import {
    canHostOverturnDecision,
    canReverseDecision,
    type ClueAppeal,
    getNumRequiredReversalVotes,
    getNumReversalVoters,
    type Player,
    PlayerResponseType,
    type SessionPlayers,
    type SocketID,
    type TriviaCategory,
    type TriviaClue,
    TriviaClueBonus,
    TriviaClueDecision,
    TriviaClueDecisionInfo
} from "clues-shared";

// a ruling is what happens to a player once we've decided whether their response was correct. this is the only place that knows what a decision
// is worth. every ruling remembers exactly what it did, so reversing one never has to guess

export interface Ruling {
    clue: TriviaClue; // the actual clue, unlike the copy that clients get to see
    stake: number;
    scoreChange: number;
}

const rulings = new WeakMap<TriviaClueDecisionInfo, Ruling>();

// a checkpoint needs to remember these too, otherwise nobody could change their mind after the server restarts
export const getRuling = (info: TriviaClueDecisionInfo) => rulings.get(info);
export const restoreRuling = (info: TriviaClueDecisionInfo, ruling: Ruling) => rulings.set(info, ruling);

function getValue(clue: TriviaClue, stake: number, decision: TriviaClueDecision) {
    // "all plays" are intended to be casual, don't penalize incorrect answers
    if (clue.bonus === TriviaClueBonus.AllPlay && decision === TriviaClueDecision.Incorrect) {
        return 0;
    }

    return stake;
}

function getScoreChange(clue: TriviaClue, stake: number, decision: TriviaClueDecision) {
    switch (decision) {
        case TriviaClueDecision.Correct:
            return getValue(clue, stake, decision);
        case TriviaClueDecision.Incorrect:
            return 0 - getValue(clue, stake, decision);
        default:
            return 0;
    }
}

function applyRuling(player: Player, info: TriviaClueDecisionInfo, clue: TriviaClue, stake: number, previousScoreChange: number) {
    const scoreChange = getScoreChange(clue, stake, info.decision);

    player.score += scoreChange - previousScoreChange;

    clue.setCorrectResponder(player.clientID, info.decision === TriviaClueDecision.Correct);
    rulings.set(info, { clue, stake, scoreChange });
}

// decide what this player's response to a clue was worth. returns the final decision, because it might not be the one that was asked for
export function rule(player: Player, category: TriviaCategory, clue: TriviaClue, decision: TriviaClueDecision) {
    const isFollowUpResponse = player.clueDecisionInfo?.decision === TriviaClueDecision.NeedsMoreDetail;

    // don't allow the decision to be "needs more detail" more than once in a row
    if (decision === TriviaClueDecision.NeedsMoreDetail && (isFollowUpResponse || clue.isAllPlayClue())) {
        decision = TriviaClueDecision.Incorrect;
    }

    const stake = clue.isWagerClue() ? player.responses[PlayerResponseType.Wager] : clue.value;
    const response = player.responses[PlayerResponseType.Clue];

    player.clueDecisionInfo = new TriviaClueDecisionInfo(category.id, category.name, clue, response, decision, getValue(clue, stake, decision));
    applyRuling(player, player.clueDecisionInfo, clue, stake, 0);
    player.decided = true;

    return decision;
}

// returns the ruling that takes its place
function reverseRuling(player: Player, info: TriviaClueDecisionInfo) {
    const ruling = rulings.get(info);
    if (!ruling) {
        return undefined;
    }

    const { clue, stake, scoreChange } = ruling;
    const decision = info.decision === TriviaClueDecision.Correct ? TriviaClueDecision.Incorrect : TriviaClueDecision.Correct;
    const value = getValue(clue, stake, decision);

    // reversing it again puts it back to how it was
    const isReversal = !info.isReversal;

    const newInfo = new TriviaClueDecisionInfo(info.categoryID, info.categoryName, clue, info.response, decision, value, isReversal);
    applyRuling(player, newInfo, clue, stake, scoreChange);
    return newInfo;
}

// players who left don't count anymore
function countReversalVotes(players: SessionPlayers, info: TriviaClueDecisionInfo) {
    return {
        numVotes: info.reversalVoterIDs.filter(voterID => players[voterID]?.connected).length,
        numVotesNeeded: getNumRequiredReversalVotes(getNumReversalVoters(players))
    };
}

// what they said, without anything that nobody would argue about
function getResponseKey({ response }: TriviaClueDecisionInfo) {
    return response.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

// everyone who gave the same answer to this all play and got the same ruling, starting with this player. it's the same argument for all of them, so nobody
// should have to win it more than once. on any other clue only one of them could've been first, so they're on their own
export function getSameResponderIDs(players: SessionPlayers, responderID: SocketID): SocketID[] {
    const info = players[responderID]?.clueDecisionInfo;
    if (info?.clue.bonus !== TriviaClueBonus.AllPlay || !getResponseKey(info)) {
        return [responderID];
    }

    const otherIDs = Object.entries(players)
        .filter(([playerID, { clueDecisionInfo: otherInfo }]) => {
            const isSameRuling = otherInfo?.clue.id === info.clue.id && otherInfo.decision === info.decision && otherInfo.isReversal === info.isReversal;
            return playerID !== responderID && isSameRuling && getResponseKey(otherInfo) === getResponseKey(info);
        })
        .map(([playerID]) => playerID);

    return [responderID, ...otherIDs];
}

// spectators don't get a vote
export function canVoteToReverseRuling(players: SessionPlayers, voterID: SocketID, responderID: SocketID) {
    const info = players[responderID]?.clueDecisionInfo;
    return !!players[voterID] && !!info && canReverseDecision(info);
}

// the voter wants to reverse the responder's latest ruling (they may be the same player), along with everyone else's who said the same thing.
// returns true if that was the deciding vote
export function voteToReverseRuling(players: SessionPlayers, voterID: SocketID, responderID: SocketID) {
    const info = players[responderID]?.clueDecisionInfo;

    if (!info || !canVoteToReverseRuling(players, voterID, responderID)) {
        return false;
    }

    for (const sameResponderID of getSameResponderIDs(players, responderID)) {
        const voterIDs = players[sameResponderID]?.clueDecisionInfo?.reversalVoterIDs;

        if (voterIDs && !voterIDs.includes(voterID)) {
            voterIDs.push(voterID);
        }
    }

    return recountReversalVotes(players, responderID);
}

// it takes fewer votes once someone leaves. returns true if there are enough of them to reverse this ruling
export function recountReversalVotes(players: SessionPlayers, responderID: SocketID) {
    // reversing one of them makes it different from the rest, so this has to come first
    return getSameResponderIDs(players, responderID)
        .map(sameResponderID => recountPlayerVotes(players, sameResponderID))
        .some(Boolean);
}

function recountPlayerVotes(players: SessionPlayers, responderID: SocketID) {
    const responder = players[responderID];
    const info = responder?.clueDecisionInfo;

    if (!responder || !info || !canReverseDecision(info)) {
        return false;
    }

    const { numVotes, numVotesNeeded } = countReversalVotes(players, info);
    const newInfo = numVotes >= numVotesNeeded && reverseRuling(responder, info);
    if (!newInfo) {
        return false;
    }

    responder.clueDecisionInfo = newInfo;
    return true;
}

// the host doesn't need anyone's vote. returns true if this player's ruling was overturned (or put back)
export function overturnRuling(player: Player, clueID: number) {
    // the game might've moved on to another clue since then
    const key = (["clueDecisionInfo", "previousClueDecisionInfo"] as const).find(key => player[key]?.clue.id === clueID);
    const info = key && player[key];
    const newInfo = info && canHostOverturnDecision(info) && reverseRuling(player, info);

    if (!newInfo) {
        return false;
    }

    player[key] = newInfo;
    return true;
}

// what the big screen should say about a ruling that players are voting on
export function getAppeal(players: SessionPlayers, responder: Player, numSameResponders: number, isAnswerSecret: boolean): ClueAppeal | undefined {
    const info = responder.clueDecisionInfo;
    if (!info) {
        return;
    }

    return {
        playerName: responder.name,
        numOthers: numSameResponders - 1,
        response: info.response,
        correctAnswer: isAnswerSecret ? undefined : info.clue.answer,
        wasRuledCorrect: (info.decision === TriviaClueDecision.Correct) !== info.isReversal,
        isOverturned: info.isReversal,
        ...countReversalVotes(players, info)
    };
}
