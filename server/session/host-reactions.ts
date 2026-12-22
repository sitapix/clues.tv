import { HostReaction, type Player, type SessionPlayers, type TriviaClue, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";

// who (and how much money) a voice line is about
export interface VoiceLineSubject {
    name: string;
    amount?: number;
}

export interface HostReactionInfo extends VoiceLineSubject {
    reaction: HostReaction;
}

// everything the host is able to react to once a clue is over is based on what changed since that clue was selected
interface ClueStart {
    leaderClientID: string | undefined;
    scores: Record<string, number>;
}

// the host pays attention to how the game is going, and sometimes has something to say about it in between clues
export class HostReactions {
    private clueStart: ClueStart | undefined;

    private streakClientID = "";
    private streakCount = 0;

    private pendingReaction: HostReactionInfo | undefined;
    private didReactToPreviousClue = false;

    startClue(players: SessionPlayers) {
        this.pendingReaction = undefined;
        this.clueStart = {
            leaderClientID: getSoleLeader(players)?.clientID,
            scores: Object.fromEntries(Object.values(players).map(player => [player.clientID, player.score]))
        };
    }

    // finds the most interesting thing that happened, if it's worth mentioning. only counts once for each clue that was started
    finishClue(players: SessionPlayers, clue: TriviaClue, bigWager: number) {
        const { clueStart } = this;
        this.clueStart = undefined;

        if (!clueStart) {
            return;
        }

        const responders = Object.values(players).filter(player => !player.removed && player.clueDecisionInfo?.clue.id === clue.id);
        const correctResponder = responders.find(player => player.clueDecisionInfo?.decision === TriviaClueDecision.Correct);

        // several players can be right about an all play, so it doesn't say much about a streak either way
        if (!clue.isAllPlayClue()) {
            this.updateStreak(correctResponder);
        }

        const info =
            this.findBigWagerMiss(clue, responders, bigWager) ||
            this.findLeadChange(clueStart, players) ||
            this.findPersonalBest(clueStart, clue, correctResponder);

        // the host shouldn't have something to say about every single clue
        const isWorthMentioning = !!info && (!this.didReactToPreviousClue || info.reaction === HostReaction.BigWagerMiss);

        this.didReactToPreviousClue = isWorthMentioning;
        this.pendingReaction = isWorthMentioning ? info : undefined;
    }

    // the host only says it once
    take() {
        const reaction = this.pendingReaction;
        this.pendingReaction = undefined;
        return reaction;
    }

    private updateStreak(correctResponder: Player | undefined) {
        const isSameResponder = correctResponder?.clientID === this.streakClientID;

        this.streakCount = !correctResponder ? 0 : isSameResponder ? this.streakCount + 1 : 1;
        this.streakClientID = correctResponder?.clientID ?? "";
    }

    private findBigWagerMiss(clue: TriviaClue, responders: Player[], bigWager: number): HostReactionInfo | undefined {
        const [responder] = responders;
        const info = responder?.clueDecisionInfo;

        if (
            responder &&
            clue.bonus === TriviaClueBonus.Wager &&
            info &&
            info.decision === TriviaClueDecision.Incorrect &&
            info.clueValue > 0 &&
            info.clueValue >= bigWager
        ) {
            return { reaction: HostReaction.BigWagerMiss, name: responder.name, amount: info.clueValue };
        }

        return undefined;
    }

    private findLeadChange(clueStart: ClueStart, players: SessionPlayers): HostReactionInfo | undefined {
        const leader = getSoleLeader(players);

        if (leader && clueStart.leaderClientID && leader.clientID !== clueStart.leaderClientID) {
            return { reaction: HostReaction.LeadChange, name: leader.name, amount: leader.score };
        }

        return undefined;
    }

    // a comeback, or a streak
    private findPersonalBest(clueStart: ClueStart, clue: TriviaClue, correctResponder: Player | undefined): HostReactionInfo | undefined {
        if (!correctResponder || clue.isAllPlayClue()) {
            return undefined;
        }

        const { name, score, clientID } = correctResponder;

        if ((clueStart.scores[clientID] ?? 0) < 0 && score > 0) {
            return { reaction: HostReaction.BackInTheBlack, name, amount: score };
        }

        if (this.streakCount === 5) {
            return { reaction: HostReaction.LongStreak, name, amount: score };
        }

        if (this.streakCount === 3) {
            return { reaction: HostReaction.Streak, name, amount: score };
        }

        return undefined;
    }
}

// whoever is ahead, unless nobody is
function getSoleLeader(players: SessionPlayers) {
    const activePlayers = Object.values(players).filter(player => !player.removed);
    const topScore = Math.max(...activePlayers.map(player => player.score));
    const leaders = activePlayers.filter(player => player.score === topScore);

    return activePlayers.length > 1 && leaders.length === 1 && topScore > 0 ? leaders[0] : undefined;
}
