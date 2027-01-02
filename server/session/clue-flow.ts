import {
    AudioType,
    FinalRevealStage,
    getEnumName,
    HostServerSocket,
    type Player,
    PlayerResponseType,
    ServerSocket,
    SessionAnnouncement,
    SessionState,
    SessionTimeoutType,
    type SocketID,
    type TriviaClue,
    TriviaClueBonus,
    TriviaClueDecision,
    VoiceLineType
} from "clues-shared";

import type { Broadcast } from "./broadcast.js";
import type { Session } from "./session.js";
import type { Stage } from "./stage.js";
import { getClueDecision } from "../api-requests/clue-decision.js";
import { logError, debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { joinWithAnd } from "../misc/text-utils.js";

// used any time we want to make sure a voice line waits for the end of a sound effect before starting.
// the longest one that this has to wait for is what you hear when someone locks in their answer, which takes 0.63 seconds
const VOICE_DELAY_MS = 650;
const WAGER_BONUS_VOICE_DELAY_MS = 1250;
const ALL_WAGER_VOICE_DELAY_MS = 1000;

// the sound of a miss is short, so the host only has to wait for a moment
const MISS_VOICE_DELAY_MS = 350;

// most decisions are made before anyone notices. if not, the host should say something
const CHECKING_RESPONSE_DELAY_MS = 3000;

// how long to linger on a response window that nobody can actually respond to (i.e. nobody has any money to wager)
const EMPTY_RESPONSE_WINDOW_DURATION_MS = 4000;

export type JudgeResponse = (clue: TriviaClue, response: string, category: string | undefined, responder: Player) => Promise<TriviaClueDecision>;

// a decision that's been made, but that nobody's heard about yet
export interface PendingRuling {
    responder: Player;
    decision: TriviaClueDecision;
}

// a response to the final clue. its decision might not be here yet
interface FinalResponse {
    responder: Player;
    decision: Promise<TriviaClueDecision>;
}

// plays one clue at a time, from the moment it's selected until everyone's seen its answer. it doesn't know anything about the rest of the game.
//
// this file goes from the big picture down to the details: how each kind of clue is played, the steps they're made of, and what players can do
export class ClueFlow {
    // whoever wins the current tossup, once we know who that is
    private tossup: Promise<SocketID | undefined> | undefined;

    // every final response is decided before the first one is revealed
    pendingRulings: PendingRuling[] = [];

    // called right before everyone sees the correct answer. from here on, this clue can't be played again
    onSettled: (() => void) | undefined;

    constructor(
        private session: Session,
        private broadcast: Broadcast,
        private stage: Stage,
        private judgeResponse: JudgeResponse = getClueDecision
    ) {}

    // ==================
    // how each kind of clue is played
    // ==================

    // returns once we're done with this clue
    async play(categoryIndex: number, clueIndex: number) {
        this.select(categoryIndex, clueIndex);

        switch (this.session.getCurrentClue()?.bonus) {
            case TriviaClueBonus.Wager:
                return this.playWager();
            case TriviaClueBonus.AllPlay:
                return this.playAllPlay();
            case TriviaClueBonus.AllWager:
                return this.playAllWager();
            default:
                return this.playNormalClue();
        }
    }

    // anyone can buzz in. if they're wrong, everyone else gets another chance
    private async playNormalClue() {
        await this.readClueSelection();

        // phones hear about the buzzers while the host finishes the last few words, so that even a slow one is ready by the time that they open
        this.showClue();
        this.stage.playVoiceLine(VoiceLineType.ReadClue);
        let openTimeMs = await this.stage.waitForBuzzableClue();

        let isAnswered = false;

        while (!isAnswered) {
            const responderID = await this.waitForBuzz(openTimeMs);
            openTimeMs = undefined;

            const winner = this.getOverturnedWinner();
            if (winner) {
                return this.revealOverturnedAnswer(winner);
            }

            if (!responderID) {
                this.stage.playAudio(AudioType.BuzzWindowTimeout);

                // everyone passed, or whoever tried was wrong
                const didAnyoneRespond = this.session.previousResponderIDs.length > 0;
                return this.revealUnclaimedAnswer(didAnyoneRespond ? VoiceLineType.ShowCorrectAnswer : VoiceLineType.NobodyBuzzed);
            }

            isAnswered = await this.hearResponse(responderID);
        }
    }

    // only the player who found this clue gets to respond, and they decide how much it's worth
    private async playWager() {
        const { session, stage } = this;

        // keep track of them right away, just in case their socket ID happens to change during the announcement
        session.spotlightResponderID = session.clueSelectorID;
        session.wagerBonusCount++;

        stage.playAudio(AudioType.Applause);
        stage.playAudio(AudioType.FoundWagerBonus);
        await this.announceBonus(SessionAnnouncement.ClueBonusWager, WAGER_BONUS_VOICE_DELAY_MS);

        // if they're already gone, everyone else still wants to hear the clue
        if (session.isStillPlaying(session.spotlightResponderID)) {
            await this.waitForResponses(PlayerResponseType.Wager, session.spotlightResponderID);
        }

        await this.readClue();
        await this.hearResponse(session.spotlightResponderID);
    }

    // everyone responds at the same time
    private async playAllPlay() {
        const { session } = this;

        session.currentResponderIDs = session.getRemainingPlayerIDs();
        await this.announceBonus(SessionAnnouncement.ClueBonusAllPlay);

        await this.readClue();
        await this.waitForResponses(PlayerResponseType.Clue, ...session.currentResponderIDs);
        await this.revealAllPlayDecisions();
    }

    // the final clue. everyone with any money decides how much it's worth, and then they all respond at the same time. anyone else can still
    // respond for fun
    private async playAllWager() {
        const { session, stage } = this;

        await this.announceBonus(SessionAnnouncement.ClueBonusAllWager);

        stage.playAudio(AudioType.AllWagerCategoryRevealed);
        stage.playVoiceLine(VoiceLineType.RevealAllWagerCategory, ALL_WAGER_VOICE_DELAY_MS);
        await this.waitForResponses(PlayerResponseType.Wager, ...session.getSolventPlayerIDs());

        this.showClue();
        await this.readAloud(VoiceLineType.IntroduceAllWagerClue);
        stage.playAudio(AudioType.AllWagerCategoryRevealed);
        await this.readAloud(VoiceLineType.ReadClue, ALL_WAGER_VOICE_DELAY_MS);

        await this.waitForResponses(PlayerResponseType.Clue, ...session.currentResponderIDs);
        await this.revealFinalResponses();
    }

    // one player responds, and then everyone finds out if they were right. returns false if someone else can still respond
    private async hearResponse(responderID: SocketID): Promise<boolean> {
        const { session, stage } = this;

        // they left before they could say anything
        if (!session.isStillPlaying(responderID)) {
            return this.skipResponse();
        }

        await this.waitForResponses(PlayerResponseType.Clue, responderID);

        const responder = this.getResponders()[0];
        if (!responder) {
            return this.skipResponse();
        }

        // whoever tried before them was right after all, so it doesn't matter what this one says
        let winner = this.getOverturnedWinner();

        if (!winner) {
            const [decision] = await Promise.all([this.judgeOutLoud(responder), stage.sleep(VOICE_DELAY_MS)]);
            winner = this.getOverturnedWinner();

            if (!winner) {
                await this.revealDecision(responder, decision);

                if (session.displayingCorrectAnswer) {
                    return true;
                }

                // it could also happen while everyone's looking at this decision
                winner = this.getOverturnedWinner();
            }
        }

        if (winner) {
            stage.withdrawBuzzers();
        }

        if (winner === responder) {
            // everyone just saw it happen, so all that's missing is the answer
            this.revealCorrectAnswer();
            await stage.wait(SessionTimeoutType.ReadingClueDecision);
            return true;
        }

        if (winner) {
            await this.revealOverturnedAnswer(winner);
            return true;
        }

        // the same player gets to try again
        if (responder.clueDecisionInfo?.decision === TriviaClueDecision.NeedsMoreDetail) {
            return this.hearResponse(session.spotlightResponderID);
        }

        return false;
    }

    // whoever was supposed to respond is gone. returns false if someone else can still respond
    private async skipResponse(): Promise<boolean> {
        const { session, stage } = this;

        if (!session.getCurrentClue()?.isPersonalClue() && session.getNumEligibleResponders()) {
            return false;
        }

        // everyone else still wants to know the answer
        stage.playAudio(AudioType.BuzzWindowTimeout);
        await this.revealUnclaimedAnswer();
        return true;
    }

    // ==================
    // reading
    // ==================
    private select(categoryIndex: number, clueIndex: number) {
        const { session, broadcast } = this;
        this.pendingRulings = [];

        // everyone hears about this along with whatever happens next, so that nothing in between ever shows up on screen
        session.setPlayersIdle();
        session.selectClue(categoryIndex, clueIndex);

        // it's too late to appeal the last clue's decisions
        broadcast.appeal();

        // clients don't know which bonus a clue has until it's been selected
        broadcast.clue();
        broadcast.toEveryone(ServerSocket.SelectClue, categoryIndex, clueIndex);

        // the last clue's answer was revealed, but this one's wasn't
        broadcast.toHosts(HostServerSocket.RevealClueDecision, false);

        if (session.getCurrentClue()?.bonus !== TriviaClueBonus.AllWager) {
            this.stage.playAudio(AudioType.ClueSelected);
        }
    }

    // the clue selector has the slight advantage of knowing the category and clue value before everyone else... so we read it out to make sure everyone's
    // on the same page. bonus clues are an exception to this rule, because that info will be presented somehow else in those cases
    private async readClueSelection() {
        this.session.readClueSelection();
        this.stage.playVoiceLine(VoiceLineType.ReadClueSelection);
        this.broadcast.state();

        await this.stage.wait(SessionTimeoutType.ReadingClueSelection);
    }

    private async announceBonus(announcement: SessionAnnouncement, voiceDelayMs?: number) {
        const announced = this.stage.announce(announcement, voiceDelayMs);
        this.broadcast.state();

        await announced;
    }

    private async readClue() {
        this.showClue();
        await this.readAloud(VoiceLineType.ReadClue);
    }

    private showClue() {
        this.session.readClue();

        // now that everyone's about to see this clue, let them know what it says
        this.broadcast.clue();
        this.broadcast.state();
    }

    private async readAloud(type: VoiceLineType, voiceDelayMs?: number) {
        this.stage.playVoiceLine(type, voiceDelayMs);
        await this.stage.wait(SessionTimeoutType.ReadingClue);
    }

    // ==================
    // waiting for players
    // ==================

    // returns whoever gets to respond, or undefined if time ran out
    private async waitForBuzz(openTimeMs?: number) {
        this.tossup = undefined;
        this.session.displayTossupClue(openTimeMs, this.stage.takeAnnouncedBuzzers());

        const buzzWindow = this.stage.wait(SessionTimeoutType.BuzzWindow);
        this.broadcast.state();
        await buzzWindow;

        // someone might have buzzed in at the last moment. there's no time left for anyone else to join them
        this.stage.finishTimer(SessionTimeoutType.TossupWindow);
        return this.tossup;
    }

    // the first player to buzz in doesn't win right away. everyone else gets a moment to buzz in too, and then we choose one of them
    private async holdTossup() {
        await this.stage.wait(SessionTimeoutType.TossupWindow);

        // if everyone who buzzed in is gone, the buzz window stays open for someone else
        const winnerID = this.session.getFinalBuzzPlayerID();
        if (winnerID) {
            this.stage.finishTimer(SessionTimeoutType.BuzzWindow);
        }

        return winnerID;
    }

    // returns once everyone's submitted their response, or they ran out of time
    private async waitForResponses(type: PlayerResponseType, ...responderIDs: SocketID[]) {
        const { session, broadcast, stage } = this;

        session.promptResponse(type, ...responderIDs);

        const responseWindow = stage.wait(SessionTimeoutType.ResponseWindow, session.isAnyoneResponding ? undefined : EMPTY_RESPONSE_WINDOW_DURATION_MS);
        broadcast.numSubmittedResponders();
        broadcast.state();
        await responseWindow;

        broadcast.toEveryone(ServerSocket.StopTimeout);
        session.resetPlayerSubmissions();

        const isWager = type === PlayerResponseType.Wager;

        if (session.getCurrentClue()?.bonus !== TriviaClueBonus.AllWager) {
            stage.playAudio(isWager ? AudioType.WagerResponseSubmitted : AudioType.ClueResponseSubmitted);
        }

        if (!isWager) {
            session.finishClueResponseWindow();
            broadcast.state();
        }
    }

    // ==================
    // decisions
    // ==================
    private settle() {
        this.session.isClueLive = false;
        this.onSettled?.();
    }

    private judge(responder: Player, handleDecided?: () => void) {
        const clue = this.session.getCurrentClue();
        const request = clue
            ? this.judgeResponse(clue, responder.responses[PlayerResponseType.Clue], this.session.getCurrentCategory()?.name, responder)
            : Promise.reject<TriviaClueDecision>(new Error("there's no clue to judge this response to"));

        return this.stage.until(request.finally(handleDecided));
    }

    // if this takes a while, the host has something to say about it
    private judgeOutLoud(responder: Player) {
        const { stage } = this;
        let isDecided = false;

        stage.run(async () => {
            await stage.sleep(CHECKING_RESPONSE_DELAY_MS);

            if (!isDecided) {
                stage.playVoiceLine(VoiceLineType.CheckingResponse);
            }
        });

        return this.judge(responder, () => (isDecided = true));
    }

    private ruleOnResponse(responder: Player, decision: TriviaClueDecision) {
        return this.session.ruleOnResponse(this.session.getPlayerID(responder), decision);
    }

    private playDecisionSound(decision: TriviaClueDecision) {
        if (decision === TriviaClueDecision.Correct) {
            this.stage.playAudio(AudioType.CorrectDecision);
        } else if (decision === TriviaClueDecision.Incorrect) {
            this.stage.playAudio(AudioType.IncorrectDecision);
        }
    }

    // everyone's waiting to hear whether this player was right
    private async revealDecision(responder: Player, requestedDecision: TriviaClueDecision) {
        const { session, broadcast, stage } = this;

        const decision = this.ruleOnResponse(responder, requestedDecision);
        const isCorrect = decision === TriviaClueDecision.Correct;
        const isIncorrect = decision === TriviaClueDecision.Incorrect;

        session.state = SessionState.ReadingClueDecision;

        // show the correct answer once nobody else can respond. a responder who needs to be more specific is about to get another chance
        session.displayingCorrectAnswer = isCorrect || (isIncorrect && !session.getNumEligibleResponders());

        if (session.displayingCorrectAnswer) {
            this.settle();
        }

        this.playDecisionSound(decision);
        broadcast.answer();
        stage.animatePositionChanges();

        const voiceLineType = session.displayingCorrectAnswer && isIncorrect ? VoiceLineType.ShowCorrectAnswerAfterMiss : VoiceLineType.RevealClueDecision;
        stage.playVoiceLine(voiceLineType, isIncorrect ? MISS_VOICE_DELAY_MS : 0);

        if (isCorrect && session.getCurrentClue()?.bonus === TriviaClueBonus.Wager) {
            stage.playAudio(AudioType.Applause);
        }

        if (isIncorrect && !session.displayingCorrectAnswer && session.getCurrentClue()?.bonus === TriviaClueBonus.None) {
            await stage.waitForMiss();
        } else {
            await stage.wait(SessionTimeoutType.ReadingClueDecision);
        }
    }

    // this always goes out before the state that it belongs to. a TV doesn't show an answer until then, but the other way around, it would spend a moment
    // on a clue that's over without an answer, and everything would flicker
    private revealCorrectAnswer() {
        this.settle();
        this.session.displayingCorrectAnswer = true;
        this.broadcast.answer();
    }

    // nobody responded to this clue, so we have to say it ourselves
    private async revealUnclaimedAnswer(voiceLineType: VoiceLineType = VoiceLineType.ShowCorrectAnswer) {
        this.session.finishBuzzWindow();
        this.revealCorrectAnswer();
        this.broadcast.state();
        this.stage.playVoiceLine(voiceLineType);

        await this.stage.wait(SessionTimeoutType.ReadingClueDecision);
    }

    // someone was ruled wrong, and then it was overturned while everyone else still had a chance to respond. it's already theirs
    private getOverturnedWinner() {
        const { players } = this.session;
        const clue = this.session.getCurrentClue();

        // every other kind of clue is over by the time anyone can argue about it
        if (!clue || clue.bonus !== TriviaClueBonus.None) {
            return undefined;
        }

        return Object.values(players).find(
            ({ clueDecisionInfo }) => clueDecisionInfo?.clue.id === clue.id && clueDecisionInfo.decision === TriviaClueDecision.Correct
        );
    }

    private async revealOverturnedAnswer(winner: Player) {
        const { session, broadcast, stage } = this;

        session.finishBuzzWindow();
        session.spotlightResponderID = session.getPlayerID(winner);
        this.revealCorrectAnswer();
        broadcast.state();
        stage.playVoiceLine(VoiceLineType.RulingReversed, 0, { name: winner.name });

        await stage.wait(SessionTimeoutType.ReadingClueDecision);
    }

    // once we've shown or spoken the answer, even a restart mustn't let anyone play this clue again
    private async revealAllPlayDecisions() {
        const { session, stage } = this;

        const responders = this.getResponders();
        const rulings = await Promise.all(responders.map(async responder => ({ responder, decision: await this.judge(responder) })));
        for (const { responder, decision } of rulings) {
            this.ruleOnResponse(responder, decision);
        }

        this.revealCorrectAnswer();
        stage.playVoiceLine(VoiceLineType.ShowCorrectAnswer, VOICE_DELAY_MS);
        await stage.wait(SessionTimeoutType.ReadingClueDecision);

        // no spotlight responder on an all play clue. we just show a list of all the correct responder names
        session.spotlightResponderID = "";
        session.state = SessionState.ReadingClueDecision;

        // this emits a state update, revealing every decision and score change at once
        stage.animatePositionChanges();

        await stage.wait(SessionTimeoutType.ReadingClueDecision);
    }

    // the final clue goes one player at a time
    private async revealFinalResponses() {
        const { session } = this;

        session.sortRespondersForFinalReveal();

        // request every decision at once, so that nobody has to wait for them later
        const responses = this.getResponders().map(responder => this.judgeFinalResponse(responder));
        const playAlongResponses = Object.values(session.players)
            .filter(player => player.playingAlong)
            .map(player => this.judgeFinalResponse(player));

        // take a breath before the first one
        await this.waitInSilence();

        this.pendingRulings = await Promise.all(responses.map(async ({ responder, decision }) => ({ responder, decision: await decision })));
        this.settle();

        for (const response of responses) {
            await this.revealFinalResponse(response);
        }

        if (!responses.length) {
            await this.revealUnclaimedAnswer();
        }

        await this.creditPlayAlongResponses(playAlongResponses);
    }

    private getResponders() {
        const { players, currentResponderIDs } = this.session;
        return currentResponderIDs.map(responderID => players[responderID]).filter(responder => !!responder);
    }

    private judgeFinalResponse(responder: Player): FinalResponse {
        // one bad request shouldn't keep everyone from finding out who won
        const decision = this.judge(responder).catch(e => {
            logError("judging the final response", e);
            return TriviaClueDecision.Incorrect;
        });

        return { responder, decision };
    }

    // first their wager, then their response, and then the decision
    private async revealFinalResponse({ responder, decision: requestedDecision }: FinalResponse) {
        const { session, broadcast, stage } = this;

        session.state = SessionState.WaitingForClueDecision;
        session.spotlightResponderID = session.getPlayerID(responder);
        responder.finalRevealStage = FinalRevealStage.Wager;

        // it's only a name, so there's no need to wait for it. the response shows up in silence anyway
        stage.playVoiceLine(VoiceLineType.RevealFinalWager);
        broadcast.state();
        await this.waitInSilence();

        responder.finalRevealStage = FinalRevealStage.Response;
        broadcast.state();
        await this.waitInSilence();

        const decision = this.ruleOnResponse(responder, await requestedDecision);
        this.pendingRulings = this.pendingRulings.filter(ruling => ruling.responder !== responder);

        session.state = SessionState.ReadingClueDecision;

        this.playDecisionSound(decision);

        // everyone's response is locked in, so the correct answer goes up with the first decision and stays there
        if (!session.displayingCorrectAnswer) {
            this.revealCorrectAnswer();
        }

        stage.playVoiceLine(VoiceLineType.RevealClueDecision, decision === TriviaClueDecision.Correct ? 0 : MISS_VOICE_DELAY_MS);
        stage.animatePositionChanges();
        await stage.wait(SessionTimeoutType.ReadingClueDecision);
    }

    // if anyone who had nothing to wager got it anyway, they deserve to hear their name
    private async creditPlayAlongResponses(responses: FinalResponse[]) {
        const { session, broadcast, stage } = this;
        const names: string[] = [];

        for (const { responder, decision } of responses) {
            if ((await decision) === TriviaClueDecision.Correct && !responder.removed) {
                responder.playedAlongCorrectly = true;
                names.push(responder.name);
            }
        }

        if (!names.length) {
            return;
        }

        session.state = SessionState.ReadingClueDecision;
        session.spotlightResponderID = "";

        stage.playVoiceLine(VoiceLineType.PlayedAlongCorrectly, 0, { name: joinWithAnd(names) });
        broadcast.state();
        await stage.wait(SessionTimeoutType.ReadingClueDecision);
    }

    // each step of the final reveal takes a fixed amount of time, no matter what the host has to say about it
    private async waitInSilence() {
        this.session.currentVoiceLineFinished = true;
        await this.stage.wait(SessionTimeoutType.ReadingClueDecision);
    }

    // ==================
    // what players can do
    // ==================

    // returns whether this player's buzz counted, so that their phone never has to pretend that it did
    buzz(playerID: SocketID, reactionTimeMs?: unknown) {
        const { session, stage } = this;

        // we already heard this player the first time
        if (session.hasBuzzed(playerID)) {
            return true;
        }

        if (!session.canBuzz(playerID)) {
            return false;
        }

        const isFirst = !session.buzzPlayerIDs.length;
        if (isFirst) {
            stage.playAudio(AudioType.Buzz);
            this.tossup = stage.run(() => this.holdTossup());
        }

        session.buzz(playerID, reactionTimeMs);
        this.broadcast.state();
        return true;
    }

    updateResponse(playerID: SocketID, response: string) {
        if (this.session.canRespond(playerID)) {
            this.session.updateResponse(playerID, response);
            this.broadcast.response(playerID);
        }
    }

    submitResponse(playerID: SocketID, response: string) {
        if (this.session.canRespond(playerID)) {
            // the last edit might never have made it here. once they're idle even a retry can't change their answer
            this.session.updateResponse(playerID, response);
            this.session.submitResponse(playerID);
            this.broadcast.state();

            this.attemptFinishResponseWindow();
        }
    }

    confirmWindow(playerID: SocketID, windowID: string) {
        this.session.actionWindow.confirm(playerID, windowID);
        this.attemptAccelerateWindow();
    }

    // a ruling was just overturned. if that makes someone right about this clue, stop waiting for anyone else
    handleRulingReversed() {
        if (this.session.isClueLive && this.getOverturnedWinner()) {
            this.stage.finishTimer(SessionTimeoutType.BuzzWindow);
            this.stage.finishTimer(SessionTimeoutType.ResponseWindow);
        }
    }

    // everything that couldn't happen while we were paused
    handleResumed() {
        this.attemptAccelerateWindow();
        this.attemptFinishResponseWindow();
    }

    // everyone else shouldn't have to wait for a player who isn't here anymore
    handlePlayerDisconnected() {
        // if this player was the last one holding a pending action window closed, it can open for everyone else now
        this.attemptAccelerateWindow();

        this.broadcast.state();

        // similarly, their response isn't coming
        this.attemptFinishResponseWindow();
    }

    // open the current window early if everyone already knows about it
    attemptAccelerateWindow() {
        const { actionWindow, players, isPaused } = this.session;

        // if there's nobody to wait for, this window already has a shorter duration of its own (see waitForResponses)
        const isEmptyResponseWindow = actionWindow.type === SessionTimeoutType.ResponseWindow && !this.session.isAnyoneResponding;

        if (isPaused || isEmptyResponseWindow || actionWindow.type === undefined || !this.stage.isTimerRunning(actionWindow.type)) {
            return;
        }

        if (actionWindow.accelerate(playerID => !!players[playerID]?.connected)) {
            debugLog(
                LogCategory.Timeout,
                `every potential responder confirmed ${getEnumName(SessionTimeoutType, actionWindow.type)}. accelerating its open time`,
                LogVerbosity.VeryVerbose
            );
            this.stage.restartTimer(actionWindow.type, actionWindow.remainingMs);
        }
    }

    // finish the response window early if we aren't waiting for any more submissions
    private attemptFinishResponseWindow() {
        const { session, stage } = this;

        // whoever's missing might be back by the time we continue
        if (session.isPaused || !stage.isTimerRunning(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        if (!session.spotlightResponderID) {
            this.broadcast.numSubmittedResponders();
        }

        // if every responder disconnected, leave the window open. it won't be holding anyone up
        const numSubmittedResponders = session.getNumSubmittedResponders();

        if (numSubmittedResponders && numSubmittedResponders >= session.getNumActiveResponders()) {
            stage.finishTimer(SessionTimeoutType.ResponseWindow);
        }
    }
}
