import {
    AttemptReconnectResult,
    AudioType,
    canReverseDecision,
    getEnumName,
    HostServerSocket,
    PauseReason,
    type Player,
    PlayerState,
    ServerSocket,
    SessionAnnouncement,
    SessionState,
    SessionTimeoutType,
    type SocketID,
    TriviaClueBonus,
    VoiceLineType,
    type TriviaCluePosition,
    type TriviaGame
} from "clues-shared";

import type { Audience } from "./audience.js";
import { Bots } from "./bots.js";
import { Broadcast } from "./broadcast.js";
import { ClueFlow, type JudgeResponse } from "./clue-flow.js";
import { getTimerDurationMs } from "./pacing.js";
import { getSameResponderIDs } from "./rulings.js";
import { COMING_BACK_DURATION_MS, type Session } from "./session.js";
import { Stage } from "./stage.js";
import { didClueSelectorClearCategory } from "./voice-lines.js";
import { getClueDecision } from "../api-requests/clue-decision.js";
import { getGameGenerationErrorMessage } from "#trivia-db";
import { logError } from "../misc/log.js";
import { joinWithAnd } from "../misc/text-utils.js";

// gives the board time to fill up before the first category is read. the first round doesn't need this, because we welcome everyone to the game first
const BOARD_FILL_VOICE_DELAY_MS = 1500;

// there's nothing to do during any of these but wait. a clue isn't one of them, because the bots need to hear it too
const SKIPPABLE_TIMER_TYPES: SessionTimeoutType[] = [
    SessionTimeoutType.Announcement,
    SessionTimeoutType.ReadingCategoryName,
    SessionTimeoutType.ReadingClueDecision
];

const MAX_CLUE_SELECTION_NUDGES = 2;

// everyone should get to see who was right after all before the next clue covers it up
const RULING_REVERSED_DURATION_MS = 2500;

// everyone loses their connection when the server restarts. it only takes a moment to get it back, but someone might've left in the meantime
const RESTART_GRACE_PERIOD_MS = 5000;

// phones come and go all the time. give the host's a chance to come back before someone else's takes over
const HAND_OVER_DELAY_MS = 5000;

// a timer can go off a hair early, and then it'd look like they still have a moment left
const COMING_BACK_MARGIN_MS = 50;

const DEFAULT_ERROR_MESSAGE = "Something went wrong. Please try again";
const GAME_IN_PROGRESS_ERROR_MESSAGE = "Something went wrong with that clue. Let's move on";

// where a game was when its last checkpoint was made
export interface RestartPoint {
    // whose turn it was to pick a clue, if we'd already decided that
    clueSelectorID: SocketID | undefined;
    isQuiet: boolean;
    isPaused: boolean;
}

// decides what happens next in a game: which round it is, whose turn it is to pick a clue, and when it's over. playing the clues themselves is
// up to ClueFlow, and the state itself lives in Session
export class GameFlow {
    readonly broadcast: Broadcast;

    // players act on the current clue directly
    readonly clue: ClueFlow;

    readonly bots: Bots;

    private stage: Stage;

    // how many times in a row someone else got to pick because nobody was picking
    private numSelectionsPassed = 0;
    isWaitingQuietly = false;

    get isSelecting() {
        return this.restartPoint ? !!this.restartPoint.clueSelectorID : this.session.isClueLive || this.session.isWaitingForClueSelection;
    }

    // the next clue waits for this. it's over once there are enough votes, or once there's been enough time to get them
    private vote: Promise<void> | undefined;
    private lastVoteClueID: number | undefined;
    // everyone whose ruling it waited for during that clue, and the client ID of whoever started it
    private heldVotes = new Map<Player, string>();

    // whoever started a vote that nobody else agreed with. from then on, they can still vote, but the game only waits if someone else does too. otherwise
    // one person could hold up every single clue
    private loneVoterClientIDs = new Set<string>();

    // what they picked while everyone else was still voting
    private heldPick: object | undefined;

    private handOverTimeout: NodeJS.Timeout | undefined;

    // only while we're waiting for everyone to come back after a restart
    private restartPoint: RestartPoint | undefined;
    private restartTimeout: NodeJS.Timeout | undefined;
    private isRestartOverdue = false;

    // called whenever there's something new that's worth saving
    onProgress: (() => void) | undefined;

    constructor(
        readonly session: Session,
        audience: Audience,
        judgeResponse: JudgeResponse = getClueDecision
    ) {
        this.broadcast = new Broadcast(session, audience);
        this.stage = new Stage(session, this.broadcast, (error, clientID) => this.handleError(error, clientID));
        this.clue = new ClueFlow(
            session,
            this.broadcast,
            this.stage,
            async (clue, response, category, responder) => this.bots.judge(responder) ?? judgeResponse(clue, response, category, responder)
        );

        this.clue.onSettled = () => this.onProgress?.();
        this.bots = new Bots(this);
        this.broadcast.onUpdate = () => this.bots.update();
    }

    // ==================
    // starting and stopping
    // ==================

    // returns true if the game was successfully started
    async start(clientID: SocketID) {
        const { session } = this;
        const { preparation } = session;

        // getting a game ready takes a moment, so make sure an impatient second tap doesn't start another one
        if (session.state !== SessionState.Lobby || preparation.isLocked || !session.getConnectedPeopleIDs().length) {
            return false;
        }

        let triviaGame: TriviaGame | undefined;

        try {
            triviaGame = await preparation.takeGame();
        } catch (e) {
            this.handleError(e, clientID, getGameGenerationErrorMessage(e));
            this.broadcast.gamePreview();
            return false;
        }

        if (!triviaGame || this.stage.isClosed || session.state !== SessionState.Lobby) {
            return false;
        }

        session.triviaGame = triviaGame;

        this.broadcast.round();

        this.run(() => this.readCategoryNames());

        // the player who started this game might not have noticed that the host isn't here
        this.updateHostDisconnectedPause();
        this.onProgress?.();
        return true;
    }

    // go back to the lobby with the same players, and the same settings
    playAgain() {
        this.stage.clear();
        this.session.resetGame();

        this.broadcast.appeal();
        this.broadcast.state();
        this.broadcast.round();
        this.broadcast.gameSettings();
        this.onProgress?.();
    }

    // nothing happens in this game after this
    close() {
        clearTimeout(this.handOverTimeout);
        clearTimeout(this.restartTimeout);
        this.bots.close();
        this.stage.close();
        this.session.endGame();
    }

    // ==================
    // restarting
    // ==================

    // pick up a game that's already in progress. nothing happens until everyone's had a chance to come back
    restart(restartPoint: RestartPoint) {
        this.restartPoint = restartPoint;
        this.isWaitingQuietly = restartPoint.isQuiet;
        this.stage.pause(PauseReason.Restarting);

        if (restartPoint.isPaused) {
            this.stage.pause(PauseReason.Manual);
        }

        this.updateHostDisconnectedPause();
        this.attemptFinishRestart();
    }

    private attemptFinishRestart() {
        const { restartPoint, session } = this;

        // any phone can take over from the host, but there's no replacement for a big screen
        const isReady = session.isPhonesOnly ? session.getConnectedPeopleIDs().length : session.isCreatorConnected;

        if (!restartPoint || !isReady) {
            return;
        }

        const isSomeoneMissing = Object.values(session.players).some(player => !player.connected && !player.removed && !player.queuedForDeletion);

        if (isSomeoneMissing && !this.isRestartOverdue) {
            this.restartTimeout ??= setTimeout(() => {
                this.isRestartOverdue = true;
                this.attemptFinishRestart();
            }, RESTART_GRACE_PERIOD_MS);

            return;
        }

        // someone else is about to
        if (!session.isCreatorConnected) {
            return;
        }

        clearTimeout(this.restartTimeout);
        this.restartPoint = undefined;

        this.run(() => this.continueFrom(restartPoint));
        this.setPaused(PauseReason.Restarting, false);
    }

    private async continueFrom({ clueSelectorID }: RestartPoint) {
        const { session } = this;

        // everyone had already answered the final clue, so all that's left is to find out who won
        if (this.clue.pendingRulings.length) {
            for (const { responder, decision } of this.clue.pendingRulings) {
                session.ruleOnResponse(session.getPlayerID(responder), decision);
            }
            this.clue.pendingRulings = [];
            this.onProgress?.();
        }

        const round = session.getCurrentRound();

        if (round?.completed) {
            return this.finishRound();
        }

        if (!clueSelectorID && session.isFirstClueSelection()) {
            return this.readCategoryNames();
        }

        session.resetClueSelection();

        // a reconnect may have changed their socket ID while we were waiting
        const clueSelector = clueSelectorID ? session.players[session.clueSelectorID] : undefined;

        if (!clueSelector?.connected || this.lastCluePosition) {
            return this.moveOnToNextClue();
        }

        // it's still their turn
        session.state = SessionState.PromptClueSelection;
        session.clueSelectorID = session.getPlayerID(clueSelector);
        clueSelector.state = PlayerState.PromptClueSelection;

        if (!this.isWaitingQuietly) {
            this.startClueSelectionNudges();
        }
        this.broadcast.state();
    }

    // ==================
    // errors
    // ==================

    run(callback: () => unknown, clientID?: SocketID) {
        this.stage.run(callback, clientID);
    }

    handleError(error: unknown, clientID?: SocketID, userMessage?: string) {
        const { session } = this;

        logError(`game error during ${getEnumName(SessionState, session.state)}`, error);

        if (this.stage.isClosed) {
            return;
        }

        const { isGameInProgress } = session;

        // internal errors don't mean anything to players, so only show them while debugging
        let message = userMessage || (isGameInProgress ? GAME_IN_PROGRESS_ERROR_MESSAGE : DEFAULT_ERROR_MESSAGE);
        if (process.env.DEBUG_MODE && error instanceof Error) {
            message = error.message;
        }

        new Set([...Object.keys(session.hosts), ...(clientID ? [clientID] : [])]).forEach(id => this.broadcast.message(id, message, true));

        if (isGameInProgress) {
            this.recover();
        }
    }

    // put this session back into a stable state and hope for the best
    private recover() {
        this.stage.clear();
        this.session.resetClueSelection();

        // prompting a clue selection on an empty board would leave the game stuck forever
        if (this.session.getCurrentRound()?.completed) {
            this.run(() => this.finishRound());
            return;
        }

        this.session.promptClueSelection();
        this.startClueSelectionNudges();
        this.broadcast.state();
    }

    // ==================
    // pausing
    // ==================
    setPaused(reason: PauseReason, shouldPause: boolean) {
        shouldPause &&= this.session.isGameInProgress;

        if (shouldPause === this.session.pauseReasons.has(reason)) {
            return;
        }

        if (shouldPause) {
            this.stage.pause(reason);
        } else {
            this.stage.resume(reason);

            this.session.expectEveryoneBack();
            this.waitForMissingPlayers();
            this.clue.handleResumed();
        }

        this.bots.update();

        if (reason === PauseReason.Manual) {
            if (!shouldPause && this.isWaitingQuietly && !this.restartPoint) {
                this.numSelectionsPassed = 0;
                this.startClueSelectionNudges();
            }
            this.onProgress?.();
        }
    }

    // this isn't a pause. everything else goes on, but there's nothing else going on
    setReviewingAnswer(isReviewingAnswer: boolean) {
        this.session.isReviewingAnswer = isReviewingAnswer && this.session.isSolo && this.session.isWaitingForClueSelection;
        this.bots.update();
    }

    // nobody can play without the big screen, so everything waits until it's back
    private updateHostDisconnectedPause() {
        this.setPaused(PauseReason.HostDisconnected, !this.session.isCreatorConnected);
    }

    // the only thing that makes the host's phone special is that it's in charge, so any other phone can do its job
    private handOver() {
        const { session, broadcast } = this;

        clearTimeout(this.handOverTimeout);
        this.handOverTimeout = undefined;

        if (!session.isPhonesOnly || session.isCreatorConnected || !session.passCreator()) {
            return;
        }

        this.onProgress?.();
        broadcast.spectatorStatus();
        broadcast.message(session.creatorSocketID, "You're the host now, so the sound comes from your phone");
        broadcast.state();
        this.updateHostDisconnectedPause();
        this.attemptFinishRestart();
    }

    startHandOver() {
        clearTimeout(this.handOverTimeout);
        this.handOverTimeout = setTimeout(() => this.run(() => this.handOver()), HAND_OVER_DELAY_MS);
        this.handOverTimeout.unref();
    }

    // ==================
    // clients coming and going
    // ==================

    // whether connecting for the first time or re-connecting, update this client with all the game state it needs
    // if this is a re-connect, the goal is to put the client directly back into the flow of the game, as if they never left
    sync(clientID: SocketID) {
        this.stage.sendWindowsTo(clientID);
        this.broadcast.snapshotTo(clientID);
    }

    disconnectHost(hostID: SocketID) {
        this.session.disconnectHost(hostID);
        this.session.isReviewingAnswer = false;
        this.updateHostDisconnectedPause();

        // the game is paused until they're back, so there's nobody to pass anything on to
        if (this.session.isSolo) {
            this.session.disconnectPlayer(hostID);
        }
    }

    // whether this host is new, or they reconnected with a different socket ID
    welcomeHost(hostID: SocketID) {
        this.sync(hostID);
        this.updateHostDisconnectedPause();
        this.attemptFinishRestart();
    }

    joinAsPlayer(playerID: SocketID, clientID: string, playerName: string) {
        const { session } = this;

        if (session.isPhonesOnly) {
            session.connectPlayerAsHost(playerID, clientID);
        } else {
            session.forgetViewer(clientID);
        }

        // if this player was already in this session (i.e. they left and came back) let them pick up where they left off instead of starting over
        const isNewPlayer = session.attemptReconnectPlayer(playerID, clientID) === AttemptReconnectResult.InvalidClientID;
        const existingPlayer = session.players[playerID];

        if (isNewPlayer) {
            session.connectPlayer(playerID, clientID, playerName);
        } else if (existingPlayer) {
            existingPlayer.name = playerName;
        }

        this.welcomePlayer(playerID);
    }

    // everyone else needs to hear about this player, whether they're new or they reconnected with a different socket ID
    welcomePlayer(playerID: SocketID) {
        const { session, broadcast } = this;

        // there's definitely someone here now
        this.numSelectionsPassed = 0;

        // the host left while there was nobody else to take over
        if (!this.handOverTimeout) {
            this.handOver();
        }

        // check if this player needs to become the game starter
        session.promptGameStarter();

        // if the room was empty, there might be nobody left to pick. a returning selector keeps their turn
        if (!this.restartPoint && session.isWaitingForClueSelection && (session.replaceMissingClueSelector() || session.clueSelectorID === playerID)) {
            this.startClueSelectionNudges();
        }

        this.sync(playerID);
        broadcast.signatures([playerID]);
        broadcast.state();
        this.attemptFinishRestart();
    }

    disconnectPlayer(playerID: SocketID) {
        const { session } = this;

        if (session.isPhonesOnly) {
            session.disconnectHost(playerID);
            this.updateHostDisconnectedPause();

            if (playerID === session.creatorSocketID) {
                this.startHandOver();
            }
        }

        session.disconnectPlayer(playerID);

        // don't let the last nudge pass their turn on while we're still waiting for them
        if (session.isWaitingForClueSelection && playerID === session.clueSelectorID) {
            this.stage.cancelTimer(SessionTimeoutType.ClueSelectionNudge);
        }

        this.clue.handlePlayerDisconnected();
        this.waitForMissingPlayers();
    }

    // most phones are back within a second or two. once we're sure that one isn't, the game goes on without it
    private waitForMissingPlayers() {
        const { session, stage } = this;

        if (!session.isGameInProgress || !session.isSomeoneComingBack) {
            return;
        }

        stage.run(async () => {
            await stage.sleep(COMING_BACK_DURATION_MS + COMING_BACK_MARGIN_MS);
            this.handlePlayerGone();
        });
    }

    private handlePlayerGone() {
        if (!this.restartPoint && this.session.replaceMissingClueSelector()) {
            this.startClueSelectionNudges();
            this.onProgress?.();
        }

        this.clue.handlePlayerDisconnected();

        // someone else might be about to come back, and they might not agree
        const responderID = this.session.isSomeoneComingBack ? undefined : this.session.recountReversalVotes();
        if (responderID) {
            this.handleRulingReversed(responderID);
        }
    }

    // the host doesn't want this player here anymore
    removePlayer(playerID: SocketID) {
        this.session.removePlayer(playerID);

        if (this.session.isPhonesOnly) {
            delete this.session.hosts[playerID];
        }

        this.handlePlayerGone();
    }

    // this player left on purpose. unlike one who disconnected, we don't expect them to come back
    leave(playerID: SocketID) {
        if (!this.session.players[playerID]) {
            return;
        }

        this.disconnectPlayer(playerID);
        this.session.deletePlayer(playerID);

        if (this.session.isPhonesOnly) {
            delete this.session.hosts[playerID];
            this.handOver();
        }

        this.handlePlayerGone();
    }

    // the host's browser is the only one who knows how long a voice line really takes
    updateVoiceDuration(voiceLine: string, durationMs: number) {
        this.stage.updateVoiceDuration(voiceLine, durationMs);
    }

    // ==================
    // rounds
    // ==================
    private async readCategoryNames() {
        const { session, broadcast, stage } = this;

        session.readCategoryNames();
        broadcast.state();

        const lastCluePosition = this.lastCluePosition;
        if (lastCluePosition) {
            return this.playLastClue(lastCluePosition);
        }

        const numCategories = session.getCurrentRound()?.settings.numCategories || 0;

        for (; session.readingCategoryIndex < numCategories; session.readingCategoryIndex++) {
            const isFillingBoard = session.readingCategoryIndex === 0 && session.roundIndex > 0;

            broadcast.toHosts(HostServerSocket.UpdateReadingCategoryIndex, session.readingCategoryIndex);
            stage.playVoiceLine(VoiceLineType.ReadCategoryName, isFillingBoard ? BOARD_FILL_VOICE_DELAY_MS : 0);
            await stage.wait(SessionTimeoutType.ReadingCategoryName);
        }

        session.resetClueSelection();
        this.promptClueSelection(true);
    }

    // announce whichever round we're on now, and get it going
    private async startRound() {
        const { session, broadcast } = this;

        broadcast.toHosts(HostServerSocket.UpdateReadingCategoryIndex, -1);
        broadcast.state();

        const isFinalRound = session.isFinalRound();

        const lastCluePosition = this.lastCluePosition;
        // the final clue comes with an announcement of its own
        if (isFinalRound && lastCluePosition) {
            broadcast.round();
            return this.playLastClue(lastCluePosition);
        }

        await this.stage.announce(isFinalRound ? SessionAnnouncement.StartFinalRound : SessionAnnouncement.StartRound);

        broadcast.round();
        await this.readCategoryNames();
    }

    private async finishRound() {
        this.session.advanceRound();

        if (this.session.state === SessionState.GameOver) {
            await this.finishGame();
        } else {
            await this.startRound();
        }
    }

    private async finishGame() {
        const { session, broadcast, stage } = this;

        this.onProgress?.();

        // there's nothing left to pause
        stage.stopPausing();

        broadcast.toHosts(HostServerSocket.UpdateReadingCategoryIndex, -1);
        broadcast.state();

        session.phaseTimer.logSummary(session.name);
        stage.playAudio(AudioType.LongApplause);

        await stage.announce(SessionAnnouncement.GameOver);

        broadcast.round();
    }

    // ==================
    // clue selection
    // ==================
    private promptClueSelection(promptLowestScorePlayer: boolean = false) {
        const { session } = this;

        if (session.promptClueSelection(promptLowestScorePlayer)) {
            this.onProgress?.();
        }

        if (!session.getCurrentRound()?.getFinalCluePosition() && didClueSelectorClearCategory(session)) {
            this.stage.playAudio(AudioType.Applause);
        }

        this.stage.playVoiceLine(VoiceLineType.PromptClueSelection);
        this.startClueSelectionNudges();

        this.broadcast.state();
    }

    // call on whoever is supposed to be picking a clue if they're taking a while. this starts over if it was already in progress
    private startClueSelectionNudges() {
        const { session, stage, broadcast } = this;

        this.isWaitingQuietly = false;
        stage.run(async () => {
            for (let i = 0; i < MAX_CLUE_SELECTION_NUDGES; i++) {
                await stage.wait(SessionTimeoutType.ClueSelectionNudge);

                const clueSelector = session.players[session.clueSelectorID];

                // a bot is only waiting for everyone else to finish voting
                if (clueSelector?.connected && !clueSelector.botLevel) {
                    stage.playVoiceLine(VoiceLineType.ClueSelectionNudge);
                    broadcast.toClient(session.clueSelectorID, ServerSocket.NudgeClueSelector);
                }
            }

            await stage.wait(SessionTimeoutType.ClueSelectionNudge);
            this.passClueSelection();
        });
    }

    // whoever is supposed to be picking isn't here, and everyone else shouldn't have to wait for them
    private passClueSelection() {
        const passed = this.session.passClueSelection();
        this.numSelectionsPassed++;

        // after a full rotation, let the room sleep with the next player's turn intact
        this.isWaitingQuietly = !passed || this.numSelectionsPassed >= this.session.getConnectedPeopleIDs().length;
        this.onProgress?.();
        if (passed) {
            this.stage.playVoiceLine(VoiceLineType.PromptClueSelection);
            if (!this.isWaitingQuietly) {
                this.startClueSelectionNudges();
            }
            this.broadcast.state();
        }
    }

    selectClue(playerID: SocketID, categoryIndex: number, clueIndex: number) {
        if (this.session.canSelectClue(playerID, categoryIndex, clueIndex)) {
            this.run(() => this.pickClue(playerID, categoryIndex, clueIndex));
        }
    }

    private async pickClue(playerID: SocketID, categoryIndex: number, clueIndex: number) {
        const { session } = this;

        if (this.isVoteOpen || this.heldPick) {
            const clueSelector = session.players[playerID];

            // they can still change their mind until then
            const pick = {};
            this.heldPick = pick;
            session.waitingPicker = clueSelector;
            this.broadcast.waitingPicker();
            await this.waitForVote();

            if (this.heldPick !== pick) {
                return;
            }

            this.heldPick = undefined;
            session.waitingPicker = undefined;
            this.broadcast.waitingPicker();

            // it might not be their turn anymore, or maybe they have a new socket ID
            if (!clueSelector || !session.canSelectClue(session.getPlayerID(clueSelector), categoryIndex, clueIndex)) {
                return;
            }
        }

        await this.playClue(categoryIndex, clueIndex);
    }

    private async playClue(categoryIndex: number, clueIndex: number) {
        const { session, stage } = this;

        stage.cancelTimer(SessionTimeoutType.ClueSelectionNudge);
        this.numSelectionsPassed = 0;
        this.isWaitingQuietly = false;

        await this.clue.play(categoryIndex, clueIndex);

        // nobody's about to pick anything, so this is their only chance
        if (session.getCurrentRound()?.completed || this.lastCluePosition) {
            await this.waitForVote();
        }

        session.finishClue();

        if (session.getCurrentRound()?.completed) {
            return this.finishRound();
        }

        session.resetClueSelection();
        this.broadcast.state();

        await this.moveOnToNextClue();
    }

    private async moveOnToNextClue() {
        const lastCluePosition = this.lastCluePosition;
        if (lastCluePosition) {
            await this.playLastClue(lastCluePosition);
        } else {
            this.promptClueSelection();
        }
    }

    // if there's only one clue remaining in the current round, this is where it is
    private get lastCluePosition() {
        const position = this.session.getCurrentRound()?.getFinalCluePosition();
        return position?.validate() ? position : undefined;
    }

    // save some time by selecting the last clue automatically, on behalf of the current clue selector
    private async playLastClue({ categoryIndex, clueIndex }: TriviaCluePosition) {
        const { session } = this;

        // give the players some warning first. clue bonuses are always announced, so we don't have to worry about it in that case
        if (!session.getCurrentRound()?.categories[categoryIndex]?.clues[clueIndex]?.bonus) {
            await this.stage.announce(SessionAnnouncement.FinalClue);
        }

        // someone might've only just started one during the announcement
        await this.waitForVote();

        // because this isn't a "real" clue selection, we may not have chosen a clue selector or reset clue selection yet
        session.updateClueSelector();
        session.resetClueSelection();

        // the previous clue's answer might still be on screen. we're done with it, and we don't want to reveal this clue the same way
        session.state = SessionState.PromptClueSelection;

        await this.playClue(categoryIndex, clueIndex);
    }

    // ==================
    // overturning rulings
    // ==================

    // players can still vote on the last clue while they're picking the next one. the next clue waits for a moment if there's a vote going on
    voteToReverseDecision(voterID: SocketID, responderID: SocketID) {
        if (!this.session.voteToReverseDecision(voterID, responderID)) {
            this.attemptHoldVote(voterID, responderID);
            this.broadcast.state();
            return;
        }

        this.handleRulingReversed(responderID);
    }

    private get isVoteOpen() {
        return this.stage.isTimerRunning(SessionTimeoutType.ReversalVote);
    }

    private getNumVotes(responder: Player) {
        return responder.clueDecisionInfo?.reversalVoterIDs.filter(voterID => this.session.players[voterID]?.connected).length ?? 0;
    }

    // every ruling gets its own time, because more than one of them could be wrong. but that only happens once for each, and nobody can ask for more than
    // one of them by themselves
    private attemptHoldVote(voterID: SocketID, responderID: SocketID) {
        const { session, stage } = this;
        const responder = session.players[responderID];
        const voter = session.players[voterID];
        const clueID = responder?.clueDecisionInfo?.clue.id;

        if (!responder || !voter || clueID === undefined) {
            return;
        }

        if (clueID !== this.lastVoteClueID) {
            this.lastVoteClueID = clueID;
            this.heldVotes.clear();
        }

        const numVotes = this.getNumVotes(responder);
        const isAlone = numVotes < 2 && (this.loneVoterClientIDs.has(voter.clientID) || [...this.heldVotes.values()].includes(voter.clientID));

        if (!numVotes || isAlone || this.heldVotes.has(responder)) {
            return;
        }

        for (const sameResponderID of getSameResponderIDs(session.players, responderID)) {
            const sameResponder = session.players[sameResponderID];
            if (sameResponder) {
                this.heldVotes.set(sameResponder, voter.clientID);
            }
        }

        if (this.isVoteOpen) {
            stage.restartTimer(SessionTimeoutType.ReversalVote, getTimerDurationMs(session, SessionTimeoutType.ReversalVote));
            return;
        }

        this.vote = stage.wait(SessionTimeoutType.ReversalVote);

        stage.run(async () => {
            await this.vote;

            for (const [responder, voterClientID] of this.heldVotes) {
                if (responder.clueDecisionInfo?.isReversal || this.getNumVotes(responder) >= 2) {
                    this.loneVoterClientIDs.delete(voterClientID);
                } else {
                    this.loneVoterClientIDs.add(voterClientID);
                }
            }
        });
    }

    // there might be another ruling that they're still voting on
    private attemptFinishVote() {
        const isStillVoting = [...this.heldVotes.keys()].some(responder => {
            const info = responder.clueDecisionInfo;
            return !!info && canReverseDecision(info) && this.getNumVotes(responder) > 0;
        });

        if (!isStillVoting) {
            this.stage.finishTimer(SessionTimeoutType.ReversalVote);
        }
    }

    private async waitForVote() {
        if (!this.isVoteOpen) {
            return;
        }

        await this.vote;

        if (this.session.getAppeal()?.isOverturned) {
            await this.stage.sleep(RULING_REVERSED_DURATION_MS);
        }
    }

    private handleRulingReversed(responderID: SocketID) {
        const { session, stage } = this;

        this.onProgress?.();
        stage.animatePositionChanges();
        this.clue.handleRulingReversed();
        this.attemptFinishVote();

        // don't interrupt a clue for this. everyone can already see what happened
        const responder = session.players[responderID];
        if (responder && session.isWaitingForClueSelection && !session.isPaused) {
            const names = getSameResponderIDs(session.players, responderID).flatMap(playerID => session.players[playerID]?.name ?? []);
            stage.playVoiceLine(VoiceLineType.RulingReversed, 0, { name: joinWithAnd(names) });
            this.startClueSelectionNudges();
        }
    }

    // the host has the last word, even after the game is over
    overturnRuling(responderID: SocketID, clueID: number) {
        if (this.session.overturnRuling(responderID, clueID)) {
            this.onProgress?.();
            this.broadcast.appeal();
            this.stage.animatePositionChanges();
            this.clue.handleRulingReversed();
            this.attemptFinishVote();
        }
    }

    adjustScore(playerID: SocketID, amount: number) {
        this.session.adjustScore(playerID, amount);
        this.onProgress?.();
        this.stage.animatePositionChanges();
    }

    // ==================
    // shortcuts for testing
    // ==================

    // finish every category in this round except for the first one
    private completeMostOfRound() {
        const { session } = this;
        const round = session.getCurrentRound();

        round?.categories.slice(1).forEach((category, index) =>
            category.clues.forEach((clue, clueIndex) => {
                if (clue.bonus === TriviaClueBonus.Wager) {
                    session.wagerBonusCount++;
                }

                round.setClueCompleted(index + 1, clueIndex);
            })
        );
    }

    skipToRound(roundIndex: number, completeBoard: boolean = false) {
        const { session } = this;

        // only skip forward
        if (!session.isGameInProgress || !session.triviaGame || roundIndex <= session.roundIndex || roundIndex >= session.triviaGame.rounds.length) {
            return;
        }

        this.stage.clear();

        session.roundIndex = roundIndex;
        session.wagerBonusCount = roundIndex === 1 ? 1 : 3;

        if (completeBoard) {
            this.completeMostOfRound();
        }

        session.resetClueSelection();
        this.onProgress?.();
        this.run(() => this.startRound());
    }

    skipToEndOfRound(roundIndex: number) {
        const { session, broadcast } = this;

        if (!session.isGameInProgress || roundIndex !== session.roundIndex) {
            this.skipToRound(roundIndex, true /* completeBoard */);
            return;
        }

        this.stage.clear();
        this.completeMostOfRound();
        session.resetClueSelection();

        broadcast.toHosts(HostServerSocket.UpdateReadingCategoryIndex, -1);
        broadcast.round();

        this.run(() => this.moveOnToNextClue());
    }

    // skip to the part where someone gets to pick a clue
    skipCategoryNames() {
        const currentRound = this.session.getCurrentRound();

        if (currentRound && this.stage.isTimerRunning(SessionTimeoutType.ReadingCategoryName)) {
            // pretend that we're already on the last one
            this.session.readingCategoryIndex = currentRound.settings.numCategories - 1;
            this.stage.restartTimer(SessionTimeoutType.ReadingCategoryName, 0);
        }
    }

    // nobody else is waiting in a solo game, so they don't have to sit through anything they've already read. it only works if they're still looking at
    // the same thing, otherwise a double tap would skip whatever comes next too
    skipAhead(sessionState: unknown, announcement: unknown) {
        const { session, stage } = this;

        if (!session.isSolo || session.isPaused || sessionState !== session.state || announcement !== session.currentAnnouncement) {
            return;
        }

        const type = SKIPPABLE_TIMER_TYPES.find(type => stage.isTimerRunning(type));
        if (type === undefined) {
            return;
        }

        // this might not have started yet, and it'd be about something that's already over
        session.setCurrentVoiceLine("");
        session.currentVoiceLineFinished = true;

        // they're all on the board anyway
        if (type === SessionTimeoutType.ReadingCategoryName) {
            this.skipCategoryNames();
        } else {
            stage.finishTimer(type);
        }
    }

    skipTimer() {
        this.stage.skipTimer();
    }
}
