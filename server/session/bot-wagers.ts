// how bots decide what to wager. these are the same strategies that contestants use on the show.
//
// none of this gets clamped or rounded to a whole number, that's up to whoever's asking

export interface WagerSituation {
    score: number;
    maxWager: number;
    opponentScores: number[];
    // how likely this bot thinks it is to know the answer, judging by the category. from 0 to 1
    confidence: number;
    // how much of what it could wager it usually does. from 0 to 1
    boldness: number;
}

export interface BonusWagerSituation extends WagerSituation {
    // there's hardly anything left on the board before the final clue
    isLateInGame: boolean;
}

const MIN_BONUS_WAGER = 100;

// a wager that nobody could regret too much
const SAFE_WAGER_PORTION = 0.1;

function clampPortion(portion: number) {
    return Math.min(Math.max(portion, 0), 1);
}

// people like round numbers, unless there's a reason not to
function roundToHundred(wager: number) {
    return Math.round(wager / 100) * 100;
}

function getBestScore(scores: number[]) {
    return Math.max(0, ...scores);
}

// ==================
// one player finds a wager bonus
// ==================

// go with your gut: only what you usually do, and how you feel about the category
export function chooseCasualBonusWager({ maxWager, confidence, boldness }: BonusWagerSituation) {
    return Math.max(roundToHundred(maxWager * clampPortion(boldness + (confidence - 0.5) * 0.4)), MIN_BONUS_WAGER);
}

export function chooseStrategicBonusWager(situation: BonusWagerSituation) {
    const { score, maxWager, opponentScores, confidence, boldness, isLateInGame } = situation;
    const bestOpponentScore = getBestScore(opponentScores);

    // the better the odds, the more it's worth
    let wager = maxWager * clampPortion(boldness + (confidence - 0.5) * 1.2);

    if (bestOpponentScore > score) {
        // there won't be many more chances to catch up
        const gap = bestOpponentScore - score;
        wager = Math.max(wager, isLateInGame ? gap + MIN_BONUS_WAGER : Math.min(gap, maxWager * boldness));
    } else if (isLateInGame && score > bestOpponentScore * 2) {
        // nobody can catch us on the final clue. keep it that way, even if we get this wrong
        return Math.max(Math.floor((score - bestOpponentScore * 2 - 1) / 100) * 100, 0);
    } else if (isLateInGame && confidence >= 0.5) {
        // getting this right would mean that nobody can catch us
        wager = Math.max(wager, bestOpponentScore * 2 - score + MIN_BONUS_WAGER);
    }

    return Math.max(roundToHundred(wager), MIN_BONUS_WAGER);
}

// ==================
// everyone wagers on the final clue
// ==================
export function chooseCasualFinalWager({ score, confidence, boldness }: WagerSituation) {
    return roundToHundred(score * clampPortion(boldness + (confidence - 0.5) * 0.6 + (Math.random() - 0.5) * 0.4));
}

export function chooseStrategicFinalWager(situation: WagerSituation) {
    const { score, opponentScores, confidence, boldness } = situation;
    const bestOpponentScore = getBestScore(opponentScores);

    // in the lead, and nobody can catch up even if they double their score. there's nothing to win by risking that
    if (score >= bestOpponentScore * 2) {
        const mostWeCanLose = Math.max(score - bestOpponentScore * 2 - 1, 0);
        return Math.min(mostWeCanLose, roundToHundred(score * boldness));
    }

    // in the lead. a right answer always wins, even if whoever's in second wagers everything and gets it too
    if (score > bestOpponentScore) {
        return bestOpponentScore * 2 - score + 1;
    }

    // tied for the lead. everyone else who's tied has to wager everything, so we do too
    if (score === bestOpponentScore) {
        return score;
    }

    // behind. we can expect the leader to wager just enough to stay ahead of us, so this is what they'll have if they get it wrong
    const leaderScoreAfterMiss = bestOpponentScore - (score * 2 - bestOpponentScore + 1);
    const mostWeCanLose = score - leaderScoreAfterMiss - 1;

    // close enough that a miss from the leader is all we need. it doesn't even matter if we miss it too
    if (score * 2 > bestOpponentScore && mostWeCanLose >= 0 && confidence < 0.6) {
        return Math.min(mostWeCanLose, roundToHundred(score * SAFE_WAGER_PORTION));
    }

    // too far behind for that, or we really like this category. the only way to win is to get it right, so make it count
    return Math.max(bestOpponentScore - score + 1, roundToHundred(score * clampPortion(0.8 + boldness * 0.2)));
}
