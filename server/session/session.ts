
import {
    AttemptReconnectResult, ClueAppeal, DEFAULT_VOICE_SPEED, getEnumSize, getRandomChoice, getSortedSessionPlayerIDs, getVoiceDurationMs, getWeightedRandomKey, Host, HostReaction, MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD,
    getPresetGameSettings, PauseReason, Player, PlayerResponseType, PlayerState, SessionAnnouncement, SessionHosts, SessionPlayers, SessionState, SessionTimeoutType, SocketID,
    TriviaClue, TriviaClueBonus, TriviaClueDecision, TriviaClueDecisionInfo, TriviaGame, TriviaGameSettings, TriviaGameSettingsPreset, VoiceType
} from "jparty-shared";

import { getClueDecision } from "../api-requests/clue-decision.js";
import { generateTriviaGame } from "../api-requests/generate-trivia-game.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { PhaseTimer } from "../misc/phase-timer.js";
import { formatClueResponse } from "../misc/text-utils.js";

// this is a wrapper for Node timeouts. we utilize it to keep track of timeouts that are in progress, start/stop/restart them in an abstract way, and delay them if needed
export class TimeoutInfo {
    type: SessionTimeoutType;
    id: string;
    timeout: NodeJS.Timeout;
    callback: Function;
    durationMs: number;
    endTimeMs: number;
    // how much time was left when this was paused, if it's paused right now
    pausedRemainingMs: number | undefined;

    constructor(type: SessionTimeoutType, callback: Function, durationMs: number, isPaused: boolean = false) {
        this.type = type;
        this.id = Math.random().toString(16).slice(2, 6);
        this.callback = callback;
        this.durationMs = durationMs;

        debugLog(LogCategory.Timeout, `(${this.getDisplayName()}) was constructed`, LogVerbosity.VeryVerbose);

        if (isPaused) {
            this.resetEndTimeMs();
            this.pausedRemainingMs = durationMs;
        }
        else {
            this.startTimeout();
        }
    }

    getDisplayName() {
        return `${SessionTimeoutType[this.type]}-${this.id}`;
    }

    getRemainingDurationMs() {
        if (this.pausedRemainingMs !== undefined) {
            return this.pausedRemainingMs;
        }

        return Math.max(this.endTimeMs - Date.now(), 0);
    }

    resetEndTimeMs() {
        this.endTimeMs = Date.now() + this.durationMs;
    }

    startTimeout() {
        debugLog(LogCategory.Timeout, `(${this.getDisplayName()}) has started`, LogVerbosity.VeryVerbose);
        debugLog(LogCategory.Timeout, `--------------------------------------`, LogVerbosity.VeryVerbose);

        this.resetEndTimeMs();
        this.timeout = setTimeout(() => this.callback(), this.durationMs);
    }

    pause() {
        if (this.pausedRemainingMs === undefined) {
            this.pausedRemainingMs = this.getRemainingDurationMs();
            clearTimeout(this.timeout);
        }
    }

    resume() {
        if (this.pausedRemainingMs === undefined) {
            return;
        }

        const remainingMs = this.pausedRemainingMs;
        this.pausedRemainingMs = undefined;

        this.endTimeMs = Date.now() + remainingMs;
        this.timeout = setTimeout(() => this.callback(), remainingMs);
    }
}

type SessionTimeoutInfo = Record<number, TimeoutInfo>;

// everything the host is able to react to once a clue is over is based on what changed since that clue was selected
interface ClueStartSnapshot {
    leaderClientID: string | undefined;
    scores: Record<string, number>;
}

export interface HostReactionInfo {
    reaction: HostReaction;
    playerName: string;
    amount: number;
}

export class Session {
    // keep this in memory so we can clear out sessions that have been idle for too long
    lastUpdatedTimeMs: number;

    // telemetry bookkeeping
    creationTimeMs: number;
    gameStartTimeMs: number;
    gameCount: number;

    // this game can be spectated by any number of hosts simultaneously, but only the creator of the session has certain privileges
    creatorSocketID: SocketID;
    hosts: SessionHosts;

    name: string;
    state: SessionState;
    triviaGameSettingsPreset: TriviaGameSettingsPreset;

    triviaGameSettings: TriviaGameSettings;
    triviaGame: TriviaGame | undefined;

    gamePreviewToken: number = 0;
    isStartingGame: boolean;
    gamePreviewFailed: boolean;
    players: SessionPlayers;
    timeoutInfo: SessionTimeoutInfo;

    // store transient data that needs to be restored for clients in the event that they disconnect and reconnect
    readingCategoryIndex: number;
    currentAnnouncement: SessionAnnouncement | undefined;
    buzzPlayerIDs: SocketID[];
    // how long it took each player to buzz in once the buzzers were open
    buzzReactionTimesMs: Record<SocketID, number>;
    buzzWindowOpenTimeMs: number;
    responseWindowOpenTimeMs: number;
    displayingCorrectAnswer: boolean;
    voiceType: VoiceType;
    voiceSpeed: number;
    currentVoiceLine: string;
    currentVoiceLineFinished: boolean;
    // this voice line started while the game was paused, so nobody has heard any of it yet
    currentVoiceLineHeld: boolean;

    // clue selection info
    gameStarterID: SocketID;
    previousClueSelectorClientID: SocketID;
    clueSelectorID: SocketID;
    roundIndex: number;
    categoryIndex: number;
    clueIndex: number;
    wagerBonusCount: number;

    // response info
    currentResponderIDs: SocketID[];
    previousResponderIDs: SocketID[];
    spotlightResponderID: SocketID;

    windowID: number;
    pendingWindowAckType: SessionTimeoutType | undefined;
    pendingWindowAckPlayerIDs: SocketID[];
    windowAckWaitStartTimeMs: number;
    maxWindowAckRttMs: number;
    windowAckRttsMs: Record<SocketID, number>;

    pauseReasons: Set<PauseReason> = new Set();
    pauseStartTimeMs: number = 0;
    resumeCallbacks: Function[] = [];

    // clients that the host doesn't want in this game anymore
    removedClientIDs: Set<string> = new Set();

    // the decision that players are currently voting on
    appealResponderID: SocketID;

    // a final response from each player who had nothing to wager. they're only playing for fun, so these never affect the score
    playAlongDecisions: { responderID: SocketID, decision: Promise<TriviaClueDecision> }[];

    // what the host knows about how the game is going
    clueStartSnapshot: ClueStartSnapshot | undefined;
    correctStreakClientID: string;
    correctStreakCount: number;
    didReactToPreviousClue: boolean;
    pendingReaction: HostReactionInfo | undefined;
    reactionName: string = "";
    reactionAmount: number = 0;

    phaseTimer: PhaseTimer = new PhaseTimer();

    constructor(name: string, creatorSocketID: SocketID, creatorClientID: SocketID) {
        this.creatorSocketID = creatorSocketID;
        this.connectHost(creatorSocketID, creatorClientID);
        this.name = name;
        this.creationTimeMs = Date.now();
        this.gameStartTimeMs = 0;
        this.gameCount = 0;
        this.triviaGameSettingsPreset = TriviaGameSettingsPreset.Normal;
        this.triviaGameSettings = getPresetGameSettings(TriviaGameSettingsPreset.Normal);
        this.resetGame();
        this.voiceType = VoiceType.ModernMasculine;
        this.voiceSpeed = DEFAULT_VOICE_SPEED;
    }

    // note that game settings are intentionally left alone, so playing again uses whatever settings this group already chose
    resetGame() {
        this.lastUpdatedTimeMs = Date.now();

        this.clearPause();
        this.phaseTimer.reset();

        // a timeout that survives into the next game (i.e. the "game over" announcement) could advance the lobby into a game nobody started
        if (this.timeoutInfo) {
            this.stopAllTimeouts();
        }

        this.state = SessionState.Lobby;
        this.triviaGame = undefined;
        this.gamePreviewToken++; // invalidates any preview that's still being generated
        this.gamePreviewFailed = false;
        this.isStartingGame = false;
        this.resetPlayers();
        this.timeoutInfo = {};
        this.readingCategoryIndex = 0;
        this.currentAnnouncement = undefined;
        this.buzzPlayerIDs = [];
        this.buzzReactionTimesMs = {};
        this.buzzWindowOpenTimeMs = 0;
        this.responseWindowOpenTimeMs = 0;
        this.displayingCorrectAnswer = false;
        this.currentVoiceLine = "";
        this.currentVoiceLineFinished = true;
        this.currentVoiceLineHeld = false;

        this.gameStarterID = "";
        this.previousClueSelectorClientID = "";
        this.clueSelectorID = "";
        this.roundIndex = 0;
        this.categoryIndex = 0;
        this.clueIndex = 0;
        this.wagerBonusCount = 0;

        this.currentResponderIDs = [];
        this.previousResponderIDs = [];
        this.spotlightResponderID = "";

        this.windowID = 0;
        this.pendingWindowAckType = undefined;
        this.pendingWindowAckPlayerIDs = [];
        this.windowAckWaitStartTimeMs = 0;
        this.maxWindowAckRttMs = 0;
        this.windowAckRttsMs = {};

        this.appealResponderID = "";
        this.playAlongDecisions = [];
        this.clueStartSnapshot = undefined;
        this.correctStreakClientID = "";
        this.correctStreakCount = 0;
        this.didReactToPreviousClue = false;
        this.pendingReaction = undefined;

        this.promptGameStarter();
    }

    resetPlayers() {
        if (!this.players) {
            this.players = {};
            return;
        }

        for (const playerID in this.players) {
            if (this.players[playerID].queuedForDeletion || this.players[playerID].removed) {
                delete this.players[playerID];
                continue;
            }

            this.players[playerID].reset();
        }
    }

    // =================
    // host logistics
    // =================
    connectHost(hostID: SocketID, clientID: string) {
        if (!this.hosts) {
            this.hosts = {};
        }

        this.hosts[hostID] = new Host(clientID);
    }

    disconnectHost(hostID: SocketID) {
        let host = this.hosts[hostID];
        if (host) {
            host.connected = false;
        }
    }

    attemptReconnectHost(newHostID: SocketID, clientID: string) {
        let oldHostID = "";
        for (const hostID in this.hosts) {
            if (this.hosts[hostID].clientID === clientID) {
                oldHostID = hostID;
                break;
            }
        }

        if (oldHostID === newHostID) {
            return AttemptReconnectResult.AlreadyConnected;
        }

        const disconnectedHost = this.hosts[oldHostID];
        if (!disconnectedHost) {
            return AttemptReconnectResult.InvalidClientID;
        }

        const wasStillConnected = disconnectedHost.connected;

        this.hosts[newHostID] = disconnectedHost;
        delete this.hosts[oldHostID];
        this.hosts[newHostID].connected = true;
        this.updateHostSocketID(oldHostID, newHostID);

        return wasStillConnected ? AttemptReconnectResult.AlreadyConnected : AttemptReconnectResult.HostSuccess;
    }

    updateHostSocketID(oldHostID: SocketID, newHostID: SocketID) {
        this.creatorSocketID = (this.creatorSocketID === oldHostID) ? newHostID : this.creatorSocketID;
    }

    isCreatorConnected() {
        return !!this.hosts[this.creatorSocketID]?.connected;
    }

    // =================
    // pause logistics
    // =================
    isPaused() {
        return this.pauseReasons.size > 0;
    }

    getPauseReason(): PauseReason | undefined {
        return this.pauseReasons.has(PauseReason.HostDisconnected) ? PauseReason.HostDisconnected : [...this.pauseReasons][0];
    }

    isGameInProgress() {
        return (this.state !== SessionState.Lobby) && (this.state !== SessionState.GameOver);
    }

    // freeze every timer exactly where it is
    addPauseReason(reason: PauseReason) {
        const wasPaused = this.isPaused();
        this.pauseReasons.add(reason);

        if (wasPaused) {
            return;
        }

        this.pauseStartTimeMs = Date.now();

        for (const timeoutType in this.timeoutInfo) {
            this.timeoutInfo[timeoutType].pause();
        }
    }

    // returns how long the game was paused for, or undefined if it's still paused (or never was)
    removePauseReason(reason: PauseReason) {
        if (!this.pauseReasons.delete(reason) || this.isPaused()) {
            return;
        }

        const pauseDurationMs = Date.now() - this.pauseStartTimeMs;

        // these are points in real time, so they have to move forward by however much time we missed
        this.buzzWindowOpenTimeMs += pauseDurationMs;
        this.responseWindowOpenTimeMs += pauseDurationMs;
        this.windowAckWaitStartTimeMs += pauseDurationMs;

        for (const timeoutType in this.timeoutInfo) {
            this.timeoutInfo[timeoutType].resume();
        }

        this.flushResumeCallbacks();
        return pauseDurationMs;
    }

    clearPause() {
        this.pauseReasons.clear();
        this.flushResumeCallbacks();
    }

    flushResumeCallbacks() {
        const callbacks = this.resumeCallbacks;
        this.resumeCallbacks = [];
        callbacks.forEach(callback => callback());
    }

    async waitUntilResumed() {
        while (this.isPaused()) {
            await new Promise<void>(resolve => this.resumeCallbacks.push(resolve));
        }
    }

    // =================
    // player logistics
    // =================
    promptGameStarter() {
        if (this.gameStarterID || (this.state !== SessionState.Lobby)) {
            return;
        }

        const connectedPlayerIDs = this.getConnectedPlayerIDs();
        if (connectedPlayerIDs.length) {
            this.gameStarterID = getRandomChoice(connectedPlayerIDs);
        }

        const gameStarter = this.players[this.gameStarterID];
        if (!gameStarter) {
            return;
        }

        gameStarter.state = PlayerState.PromptStartGame;
    }

    connectPlayer(playerID: SocketID, clientID: string, playerName: string) {
        this.players[playerID] = new Player(clientID, playerName);

        // this player missed the start of the buzz window but should still be allowed to buzz in if they are eligible to do so
        if ((this.state === SessionState.ClueTossup) && !this.previousResponderIDs.includes(playerID)) {
            this.players[playerID].state = PlayerState.PromptBuzz;
        }

        this.promptGameStarter();
    }

    updatePlayerSignature(playerID: SocketID, imageBase64: string, canvasPath: any[]) {
        let player = this.players[playerID];
        if (!player) {
            return;
        }

        player.signatureImageBase64 = imageBase64;
        player.signatureCanvasPath = canvasPath;
    }

    disconnectPlayer(playerID: SocketID) {
        let player = this.players[playerID];
        if (player) {
            player.connected = false;

            // someone else is about to be given this responsibility
            if (player.state === PlayerState.PromptStartGame) {
                player.setIdle();
            }
        }

        // the session is waiting for a clue selection from this player so we need to pass that responsibility off to another player
        if ((this.currentAnnouncement === undefined) && (this.state === SessionState.PromptClueSelection) && (playerID === this.clueSelectorID)) {
            this.clueSelectorID = "";
            this.resetClueSelection();
            this.promptClueSelection();
        }

        if (playerID === this.gameStarterID) {
            this.gameStarterID = "";
            this.promptGameStarter();
        }
    }

    attemptReconnectPlayer(newPlayerID: SocketID, clientID: string) {
        let oldPlayerID = "";
        for (const playerID in this.players) {
            if (this.players[playerID].clientID === clientID) {
                oldPlayerID = playerID;
                break;
            }
        }

        const disconnectedPlayer = this.players[oldPlayerID];
        if (!disconnectedPlayer) {
            return AttemptReconnectResult.InvalidClientID;
        }

        // a player who left on purpose but changed their mind should be allowed to stick around
        disconnectedPlayer.queuedForDeletion = false;

        if (oldPlayerID === newPlayerID) {
            const wasConnected = disconnectedPlayer.connected;
            disconnectedPlayer.connected = true;
            return wasConnected ? AttemptReconnectResult.AlreadyConnected : AttemptReconnectResult.PlayerSuccess;
        }

        // note that this player might still look connected: a new connection often beats the server noticing that the old one died.
        // the newest connection always wins

        this.players[newPlayerID] = disconnectedPlayer;
        delete this.players[oldPlayerID];
        this.players[newPlayerID].connected = true;
        this.updatePlayerSocketID(oldPlayerID, newPlayerID);

        return AttemptReconnectResult.PlayerSuccess;
    }

    updatePlayerSocketID(oldPlayerID: SocketID, newPlayerID: SocketID) {
        this.buzzPlayerIDs = this.buzzPlayerIDs.map(playerID => (playerID === oldPlayerID) ? newPlayerID : playerID);

        for (const record of [this.buzzReactionTimesMs, this.windowAckRttsMs]) {
            if (oldPlayerID in record) {
                record[newPlayerID] = record[oldPlayerID];
                delete record[oldPlayerID];
            }
        }

        this.appealResponderID = (this.appealResponderID === oldPlayerID) ? newPlayerID : this.appealResponderID;

        for (const playAlongDecision of this.playAlongDecisions) {
            if (playAlongDecision.responderID === oldPlayerID) {
                playAlongDecision.responderID = newPlayerID;
            }
        }

        this.gameStarterID = (this.gameStarterID === oldPlayerID) ? newPlayerID : this.gameStarterID;
        this.clueSelectorID = (this.clueSelectorID === oldPlayerID) ? newPlayerID : this.clueSelectorID;
        this.spotlightResponderID = (this.spotlightResponderID === oldPlayerID) ? newPlayerID : this.spotlightResponderID;

        this.currentResponderIDs = this.currentResponderIDs.map(playerID => (playerID === oldPlayerID) ? newPlayerID : playerID);
        this.previousResponderIDs = this.previousResponderIDs.map(playerID => (playerID === oldPlayerID) ? newPlayerID : playerID);
        this.pendingWindowAckPlayerIDs = this.pendingWindowAckPlayerIDs.map(playerID => (playerID === oldPlayerID) ? newPlayerID : playerID);

        // votes follow the player too, otherwise anyone could vote twice by refreshing their page
        for (const playerID in this.players) {
            const clueDecisionInfo = this.players[playerID].clueDecisionInfo;
            if (clueDecisionInfo) {
                clueDecisionInfo.reversalVoterIDs = clueDecisionInfo.reversalVoterIDs.map(voterID => (voterID === oldPlayerID) ? newPlayerID : voterID);
            }
        }
    }

    deletePlayer(playerID: SocketID) {
        let player = this.players[playerID];
        if (!player) {
            return;
        }

        // only delete a player if the session is in a stable state, as a precaution to avoid mutating data that's actively in-use
        if ((this.state === SessionState.Lobby) || (this.state === SessionState.PromptClueSelection) || (this.state === SessionState.GameOver)) {
            delete this.players[playerID];
            return;
        }

        // alternatively, queue them for deletion so their player object can be safely deleted once the game is back in a stable state
        player.queuedForDeletion = true;
    }

    // the host doesn't want this player here anymore. unlike a player who left, they can't come back, and their score stays on the board until the end of the game
    removePlayer(playerID: SocketID) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        this.removedClientIDs.add(player.clientID);

        // don't make everyone wait on a response that isn't coming
        if (this.canRespond(playerID)) {
            this.submitResponse(playerID);
        }

        this.disconnectPlayer(playerID);

        if (this.isGameInProgress()) {
            player.removed = true;
            player.setIdle();
        }
        else {
            delete this.players[playerID];
        }
    }

    getConnectedPlayerIDs() {
        return Object.keys(this.players).filter(playerID => this.players[playerID].connected);
    }

    getSolventPlayerIDs(): SocketID[] {
        let solventPlayerIDs = [];

        for (const playerID in this.players) {
            const player = this.players[playerID];

            if ((player.score > 0) && !player.removed) {
                solventPlayerIDs.push(playerID);
            }
        }

        return solventPlayerIDs;
    }

    setPlayersIdle() {
        for (const playerID in this.players) {
            this.players[playerID].setIdle();
        }
    }

    resetPlayerSubmissions() {
        for (const playerID in this.players) {
            this.players[playerID].resetSubmission();
        }
    }

    clearPlayerResponses() {
        for (const playerID in this.players) {
            this.players[playerID].clearResponses();
        }
    }

    clearPlayerClueDecisions() {
        for (const playerID in this.players) {
            this.players[playerID].clearClueDecision();
        }
    }

    getPlayerPosition(playerID: SocketID) {
        const sortedPlayerIDs = getSortedSessionPlayerIDs(this.players);
        return sortedPlayerIDs.indexOf(playerID);
    }

    updatePlayerScore(playerID: SocketID, value: number, decision?: TriviaClueDecision, modifier: number = 1) {
        let player = this.players[playerID];
        if (!player) {
            return;
        }

        const prevSortedPlayerIDs = getSortedSessionPlayerIDs(this.players);

        const isCorrect = decision === TriviaClueDecision.Correct;
        const decisionModifier = isCorrect ? 1 : -1;
        player.score += (value * modifier * decisionModifier);

        if (this.triviaGameSettingsPreset === TriviaGameSettingsPreset.Normal) {
            if (isCorrect && player.clueDecisionInfo?.isReversal) {
                player.earnedReversalScore += value;
            }
        }
        else {
            // kind of a hack: this session will not count for the leaderboard. communicate this to the client for each player by setting their
            // earned reversal score to an amount that would disqualify them individually
            player.earnedReversalScore = MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD + 1;
        }

        this.updatePlayerPositionChanges(prevSortedPlayerIDs);

        // if this player happens to be wagering right now, their current wager limits and wager response should be udpated with their updated score
        if (player.state === PlayerState.PromptWager) {
            this.updateWagerLimits(playerID);
            this.updateResponse(playerID, player.responses[PlayerResponseType.Wager] + "");
        }
    }

    updatePlayerPositionChanges(prevSortedPlayerIDs: string[]) {
        const newSortedPlayerIDs = getSortedSessionPlayerIDs(this.players);

        for (const playerID of newSortedPlayerIDs) {
            let player = this.players[playerID];
            if (!player) {
                continue;
            }

            const prevPosition = prevSortedPlayerIDs.indexOf(playerID);
            const newPosition = newSortedPlayerIDs.indexOf(playerID);

            if (prevPosition >= 0) {
                player.positionChange = prevPosition - newPosition;
            }
            else {
                player.positionChange = 0;
            }
        }
    }

    updateWagerLimits(responderID: SocketID) {
        let responder = this.players[responderID];
        if (!responder) {
            return;
        }

        const minWager = 0;
        let maxWager = 0;

        switch (this.getCurrentClue()?.bonus) {
            case TriviaClueBonus.Wager:
                {
                    const maxClueValue = this.getCurrentRound()?.getMaxClueValue() || 0;
                    maxWager = Math.max(responder.score, maxClueValue);
                }
                break;
            case TriviaClueBonus.AllWager:
                {
                    maxWager = Math.max(0, responder.score);
                }
                break;
        }

        responder.minWager = minWager;
        responder.maxWager = maxWager;
    }

    // ==================
    // timeout/announcement logistics
    // ==================

    // we should never need to fall back on this but just in case...
    static DEFAULT_TIMEOUT_DURATION_MS = 3000;

    // announcements animate in and out of frame. never let one end before it's had real time on screen, even if its voice line finished quickly
    static MIN_ANNOUNCEMENT_DURATION_MS = 3000;

    static MIN_ANNOUNCEMENT_DURATION_MS_OVERRIDES: { [key in SessionAnnouncement]?: number } = {
        [SessionAnnouncement.ClueBonusAllWager]: 6000
    };

    // an all play reveal puts everyone's decisions on screen at once. this warrants extra reading time
    static ALL_PLAY_DECISION_READING_PAD_MS = 2000;

    static FINAL_REVEAL_STEP_DURATION_MS = 2000;
    static FINAL_REVEAL_DECISION_DURATION_MS = 3000;

    // the first buzz doesn't always come from the fastest player, it might just be the fastest connection. so give everyone else's a moment to get here
    static TOSSUP_WINDOW_DURATION_MS = 300;

    // nobody can tell who was first when it's this close, and neither can our clocks
    static BUZZ_TIE_MARGIN_MS = 40;

    // clocks are only synced to within a few milliseconds of each other, so a perfectly timed buzz can look like it's early
    static BUZZ_EARLY_TOLERANCE_MS = 50;

    // how much of a buzz's delay we're willing to blame on the connection instead of the player
    static MAX_BUZZ_LATENCY_CREDIT_MS = 500;
    static BUZZ_LATENCY_CREDIT_SLACK_MS = 100;

    static CLUE_SELECTION_NUDGE_DELAY_MS = 12000;

    static MAX_WINDOW_OPEN_DURATION_MS = 5000;
    static RESPONSE_WINDOW_OPEN_DELAY_MS = 500;
    static RESPONSE_WINDOW_OPEN_SLACK_MS = 250;
    static RESPONSE_WINDOW_CLOSE_SLACK_MS = 500;

    getResponseWindowDurationMs() {
        if (!this.triviaGame) {
            return 0;
        }

        let durationMs = this.triviaGame.settings.responseDurationSec * 1000;

        if (this.getCurrentClue()?.bonus === TriviaClueBonus.AllWager) {
            durationMs *= 2;
        }

        return durationMs;
    }

    getMinAnnouncementDurationMs() {
        if (this.currentAnnouncement !== undefined) {
            const overrideDurationMs = Session.MIN_ANNOUNCEMENT_DURATION_MS_OVERRIDES[this.currentAnnouncement];
            if (overrideDurationMs !== undefined) {
                return overrideDurationMs;
            }
        }

        return Session.MIN_ANNOUNCEMENT_DURATION_MS;
    }

    getCurrentVoiceLineDurationMs() {
        return getVoiceDurationMs(this.currentVoiceLine) / this.voiceSpeed;
    }

    getTimeoutDurationMs(timeoutType: SessionTimeoutType) {
        let durationMs = 0;

        if (!this.triviaGame) {
            return durationMs;
        }

        switch (timeoutType) {
            case SessionTimeoutType.ReadingCategoryName:
            case SessionTimeoutType.ReadingClueSelection:
                {
                    durationMs = this.getCurrentVoiceLineDurationMs();
                }
                break;
            case SessionTimeoutType.Announcement:
                {
                    durationMs = Math.max(this.getCurrentVoiceLineDurationMs(), this.getMinAnnouncementDurationMs());
                }
                break;
            case SessionTimeoutType.ReadingClue:
                {
                    // this is either the clue question itself, or the short intro line that precedes an all wager clue
                    if (this.currentVoiceLine) {
                        durationMs = this.getCurrentVoiceLineDurationMs();
                    }
                }
                break;
            case SessionTimeoutType.BuzzWindow:
                {
                    durationMs = Session.MAX_WINDOW_OPEN_DURATION_MS + (this.triviaGame.settings.buzzWindowDurationSec * 1000) + Session.RESPONSE_WINDOW_CLOSE_SLACK_MS;
                }
                break;
            case SessionTimeoutType.TossupWindow:
                {
                    durationMs = Session.TOSSUP_WINDOW_DURATION_MS;
                }
                break;
            case SessionTimeoutType.ClueSelectionNudge:
                {
                    durationMs = Session.CLUE_SELECTION_NUDGE_DELAY_MS;
                }
                break;
            case SessionTimeoutType.ResponseWindow:
                {
                    durationMs = Session.MAX_WINDOW_OPEN_DURATION_MS + this.getResponseWindowDurationMs() + Session.RESPONSE_WINDOW_CLOSE_SLACK_MS;
                }
                break;
            case SessionTimeoutType.ReadingClueDecision:
                {
                    durationMs = this.getRevealClueDecisionDurationMs();

                    if (!this.currentVoiceLineFinished) {
                        durationMs = Math.max(durationMs, this.getCurrentVoiceLineDurationMs());
                    }
                }
                break;
        }

        if (!durationMs) {
            durationMs = Session.DEFAULT_TIMEOUT_DURATION_MS;
        }

        return durationMs;
    }

    getRevealClueDecisionDurationMs() {
        // the final reveal has a few steps for every single player, so keep it moving
        if (this.getCurrentClue()?.bonus === TriviaClueBonus.AllWager) {
            if (this.state === SessionState.WaitingForClueDecision) {
                return Session.FINAL_REVEAL_STEP_DURATION_MS;
            }

            if (this.spotlightResponderID) {
                return Session.FINAL_REVEAL_DECISION_DURATION_MS;
            }
        }

        if (!this.triviaGame) {
            return Session.DEFAULT_TIMEOUT_DURATION_MS;
        }

        return this.triviaGame.settings.revealDecisionDurationSec * 1000;
    }

    getTimeoutElapsedMs(timeoutType: SessionTimeoutType) {
        const timeoutInfo = this.timeoutInfo[timeoutType];
        if (!timeoutInfo) {
            return 0;
        }

        return Math.max(Date.now() - (timeoutInfo.endTimeMs - timeoutInfo.durationMs), 0);
    }

    getTimeoutDisplayWindowMs(timeoutType: SessionTimeoutType) {
        const timeoutInfo = this.timeoutInfo[timeoutType];
        if (!timeoutInfo) {
            return;
        }

        if ((timeoutType === SessionTimeoutType.BuzzWindow) && this.triviaGame) {
            return { openTimeMs: this.buzzWindowOpenTimeMs, closeTimeMs: this.buzzWindowOpenTimeMs + (this.triviaGame.settings.buzzWindowDurationSec * 1000) };
        }

        if ((timeoutType === SessionTimeoutType.ResponseWindow) && this.triviaGame) {
            return { openTimeMs: this.responseWindowOpenTimeMs, closeTimeMs: this.responseWindowOpenTimeMs + this.getResponseWindowDurationMs() };
        }

        return { openTimeMs: Date.now(), closeTimeMs: timeoutInfo.endTimeMs };
    }

    beginWindowAckWait(timeoutType: SessionTimeoutType, playerIDs: SocketID[]) {
        this.windowID++;
        this.pendingWindowAckType = timeoutType;
        this.pendingWindowAckPlayerIDs = playerIDs;
        this.windowAckWaitStartTimeMs = Date.now();
        this.maxWindowAckRttMs = 0;
        this.windowAckRttsMs = {};
    }

    // returns true if we were still waiting on this player to confirm the current window
    receiveWindowAck(playerID: SocketID, windowID: number) {
        if ((windowID !== this.windowID) || (this.pendingWindowAckType === undefined)) {
            return false;
        }

        if (!this.pendingWindowAckPlayerIDs.includes(playerID)) {
            return false;
        }

        this.pendingWindowAckPlayerIDs = this.pendingWindowAckPlayerIDs.filter(pendingPlayerID => pendingPlayerID !== playerID);
        this.windowAckRttsMs[playerID] = Math.max(Date.now() - this.windowAckWaitStartTimeMs, 0);
        this.maxWindowAckRttMs = Math.max(this.maxWindowAckRttMs, this.windowAckRttsMs[playerID]);
        return true;
    }

    // always delay a response window opening by at least RESPONSE_WINDOW_OPEN_DELAY_MS unless we need to wait longer for a slow client
    getWindowOpenPadMs() {
        return Math.max(Session.RESPONSE_WINDOW_OPEN_DELAY_MS, (this.maxWindowAckRttMs / 2) + Session.RESPONSE_WINDOW_OPEN_SLACK_MS);
    }

    isWindowAckWaitFinished() {
        return (this.pendingWindowAckType !== undefined) && !this.pendingWindowAckPlayerIDs.some(playerID => this.players[playerID]?.connected);
    }

    finishWindowAckWait() {
        const timeoutType = this.pendingWindowAckType;

        this.pendingWindowAckType = undefined;
        this.pendingWindowAckPlayerIDs = [];

        return timeoutType;
    }

    startTimeout(timeoutType: SessionTimeoutType, callback: Function) {
        debugLog(LogCategory.Timeout, `start timeout: ${SessionTimeoutType[timeoutType]}`, LogVerbosity.VeryVerbose);
        this.stopTimeout(timeoutType);

        // forget about a timeout as soon as it fires, so a finished timeout can never be mistaken for one that's still in progress
        const wrappedCallback = () => {
            this.stopTimeout(timeoutType);
            callback();
        };

        this.timeoutInfo[timeoutType] = new TimeoutInfo(timeoutType, wrappedCallback, this.getTimeoutDurationMs(timeoutType), this.isPaused());
    }

    stopTimeout(timeoutType: SessionTimeoutType) {
        let timeoutInfo = this.timeoutInfo[timeoutType];
        if (timeoutInfo) {
            debugLog(LogCategory.Timeout, `stop timeout: ${SessionTimeoutType[timeoutType]}`, LogVerbosity.VeryVerbose);
            clearTimeout(timeoutInfo.timeout);
            delete this.timeoutInfo[timeoutType];
        }
    }

    stopAllTimeouts() {
        for (let timeoutType = 0; timeoutType < getEnumSize(SessionTimeoutType); timeoutType++) {
            this.stopTimeout(timeoutType);
        }
    }

    restartTimeout(timeoutType: SessionTimeoutType, newDurationMs: number) {
        let timeoutInfo = this.timeoutInfo[timeoutType];
        if (timeoutInfo) {
            const oldTimeoutID = timeoutInfo.id;

            this.stopTimeout(timeoutType);
            this.timeoutInfo[timeoutType] = new TimeoutInfo(timeoutType, timeoutInfo.callback, newDurationMs, this.isPaused());

            const newTimeoutID = this.timeoutInfo[timeoutType].id;

            debugLog(LogCategory.Timeout, `restart timeout: ${SessionTimeoutType[timeoutType]} was (${oldTimeoutID}) but is now (${newTimeoutID})`, LogVerbosity.VeryVerbose);
        }
    }

    setCurrentAnnouncement(announcement: SessionAnnouncement | undefined) {
        this.currentAnnouncement = announcement;
    }

    setCurrentVoiceLine(voiceLine: string) {
        this.currentVoiceLine = voiceLine;
        this.currentVoiceLineFinished = false;
        this.currentVoiceLineHeld = false;
    }

    // ======================
    // trivia game logistics
    // ======================
    setGameSettings(gameSettings: TriviaGameSettings) {
        this.triviaGameSettings = TriviaGameSettings.clone(gameSettings);
    }

    setClueYearRange(minClueYear: number, maxClueYear: number) {
        this.triviaGameSettings.minClueYear = minClueYear;
        this.triviaGameSettings.maxClueYear = maxClueYear;
    }

    async generateTriviaGame(gameSettings: TriviaGameSettings) {
        this.triviaGame = await generateTriviaGame(TriviaGameSettings.clone(gameSettings));
    }

    getCurrentRound() {
        if (this.triviaGame) {
            return this.triviaGame.rounds[this.roundIndex];
        }
    }

    getReadingCategory() {
        const currentRound = this.getCurrentRound();
        if (currentRound && this.readingCategoryIndex >= 0 && this.readingCategoryIndex < currentRound.settings.numCategories) {
            return currentRound.categories[this.readingCategoryIndex];
        }
    }

    getCurrentCategory() {
        const currentRound = this.getCurrentRound();
        if (currentRound) {
            return currentRound.categories[this.categoryIndex];
        }
    }

    getCurrentClue() {
        const currentCategory = this.getCurrentCategory();
        if (currentCategory) {
            return currentCategory.clues[this.clueIndex];
        }
    }

    // the value of a clue depends on the responder, and possibly on the decision to their response
    getClueValue(clue: TriviaClue | undefined, responderID: SocketID, decision: TriviaClueDecision) {
        if (!clue) {
            return 0;
        }

        let responder = this.players[responderID];
        if (!responder) {
            return clue.value;
        }

        switch (clue.bonus) {
            case TriviaClueBonus.Wager:
            case TriviaClueBonus.AllWager:
                {
                    return responder.responses[PlayerResponseType.Wager];
                }
            case TriviaClueBonus.AllPlay:
                {
                    // "all plays" are intended to be casual, don't penalize incorrect answers
                    if (decision === TriviaClueDecision.Incorrect) {
                        return 0;
                    }
                    else {
                        return clue.value;
                    }
                }
            default:
                {
                    return clue.value;
                }
        }
    }

    isFinalRound() {
        if (!this.triviaGame) {
            return false;
        }

        return this.roundIndex === (this.triviaGame.rounds.length - 1);
    }

    advanceRound() {
        if (!this.triviaGame) {
            return;
        }

        this.setPlayersIdle();
        this.pendingReaction = undefined;

        if (this.isFinalRound()) {
            this.endGame();
        }
        else {
            this.roundIndex++;
        }
    }

    forcePromptClueSelection() {
        this.stopAllTimeouts();
        this.resetClueSelection();
        this.promptClueSelection();
    }

    getCurrentLeader() {
        const sortedPlayerIDs = getSortedSessionPlayerIDs(this.players);
        if (sortedPlayerIDs.length > 0) {
            return this.players[sortedPlayerIDs[0]];
        }
    }

    getLowestScorePlayerID() {
        const sortedPlayerIDs = getSortedSessionPlayerIDs(this.players).filter(playerID => this.players[playerID].connected);
        if (sortedPlayerIDs.length > 0) {
            return sortedPlayerIDs[sortedPlayerIDs.length - 1];
        }

        return "";
    }

    getSessionDurationSec() {
        return Math.round((Date.now() - this.creationTimeMs) / 1000);
    }

    getGameDurationSec() {
        return Math.round((Date.now() - this.gameStartTimeMs) / 1000);
    }

    endGame() {
        this.state = SessionState.GameOver;
        this.setPlayersIdle();
        this.stopAllTimeouts();
        this.clearPause();

        // someone who was removed can't win
        for (const playerID in this.players) {
            if (this.players[playerID].removed) {
                delete this.players[playerID];
            }
        }
    }

    readCategoryNames() {
        this.state = SessionState.ReadingCategoryNames;
        this.setPlayersIdle();
    }

    isFirstClueSelection() {
        const currentRound = this.getCurrentRound();
        if (!currentRound) {
            return false;
        }

        return !currentRound.categories.some(category => category.clues.some(clue => clue.completed));
    }

    hasNewClueSelector() {
        const clueSelector = this.players[this.clueSelectorID];
        if (!clueSelector) {
            return false;
        }

        return this.previousClueSelectorClientID !== clueSelector.clientID;
    }

    // clue selection is a stable state, so we want to make sure any unexpected behavior during the game resolves back here
    // and that all relevant session data is reset back to a clean slate for the next clue
    resetClueSelection() {
        this.setPlayersIdle();
        this.clearPlayerResponses();
        this.spotlightResponderID = "";
        this.readingCategoryIndex = 0;
        this.displayingCorrectAnswer = false;

        for (const playerID in this.players) {
            if (this.players[playerID].queuedForDeletion) {
                this.deletePlayer(playerID);
            }
        }

        this.currentResponderIDs = [];
        this.previousResponderIDs = [];
    }

    promptClueSelection(promptLowestScorePlayer: boolean = false) {
        this.state = SessionState.PromptClueSelection;
        this.updateClueSelector(promptLowestScorePlayer);

        // make sure we actually have a clue selector. if we don't: that probably means there are no connected players right now
        if (this.clueSelectorID && this.players[this.clueSelectorID]) {
            this.players[this.clueSelectorID].state = PlayerState.PromptClueSelection;
        }
    }

    updateClueSelector(promptLowestScorePlayer: boolean = false) {
        const connectedPlayerIDs = this.getConnectedPlayerIDs();
        const previousCorrectResponderIDs = connectedPlayerIDs.filter((playerID: SocketID) => {
            const player = this.players[playerID];
            if (!player || !player.connected || !player.clueDecisionInfo) {
                return false;
            }

            if (player.clueDecisionInfo.clue.id === this.getCurrentClue()?.id) {
                return player.clueDecisionInfo.decision === TriviaClueDecision.Correct;
            }

            return false;
        });

        this.previousClueSelectorClientID = this.players[this.clueSelectorID] ? `${this.players[this.clueSelectorID].clientID}` : "";

        // a new round is starting, we need to set the clue selector to be the player with the lowest value
        if (promptLowestScorePlayer) {
            this.clueSelectorID = this.getLowestScorePlayerID();
        }
        // otherwise: give clue selector privileges to a connected player who responded correctly to the previous clue
        // in most cases, there will be exactly one previous correct responder but if there are multiple, choose one of them randomly
        else if (previousCorrectResponderIDs.length > 0) {
            this.clueSelectorID = getRandomChoice(previousCorrectResponderIDs);
        }

        // default to our previous clue selector, but make sure they're still connected to this session
        if (!this.clueSelectorID || !this.players[this.clueSelectorID] || !this.players[this.clueSelectorID].connected) {
            // we have no valid clue selectors. just pick a new one at random
            if (connectedPlayerIDs.length > 0) {
                this.clueSelectorID = getRandomChoice(connectedPlayerIDs);
            }
        }
    }

    // clue selections come straight from a client, so don't trust that it's the right player, at the right time, choosing a clue that's still available
    canSelectClue(playerID: SocketID, categoryIndex: number, clueIndex: number) {
        if ((this.state !== SessionState.PromptClueSelection) || (this.currentAnnouncement !== undefined) || this.isPaused()) {
            return false;
        }

        if ((playerID !== this.clueSelectorID) || (this.players[playerID]?.state !== PlayerState.PromptClueSelection)) {
            return false;
        }

        if (!Number.isInteger(categoryIndex) || !Number.isInteger(clueIndex)) {
            return false;
        }

        const clue = this.getCurrentRound()?.categories[categoryIndex]?.clues[clueIndex];
        return !!clue && !clue.completed;
    }

    selectClue(categoryIndex: number, clueIndex: number) {
        this.clearPlayerClueDecisions();
        this.appealResponderID = "";
        this.clueStartSnapshot = this.createClueStartSnapshot();
        this.pendingReaction = undefined;

        this.categoryIndex = categoryIndex;
        this.clueIndex = clueIndex;

        let currentRound = this.getCurrentRound();
        if (!currentRound) {
            return;
        }

        currentRound.setClueCompleted(categoryIndex, clueIndex);
    }

    readClueSelection() {
        this.state = SessionState.ReadingClueSelection;
        this.spotlightResponderID = "";
        this.setPlayersIdle();
    }

    readClue() {
        this.state = SessionState.ReadingClue;
        this.setPlayersIdle();
    }

    displayTossupClue() {
        this.state = SessionState.ClueTossup;
        this.buzzPlayerIDs = [];
        this.buzzReactionTimesMs = {};
        this.spotlightResponderID = "";
        this.buzzWindowOpenTimeMs = Date.now() + Session.MAX_WINDOW_OPEN_DURATION_MS;

        let potentialResponderIDs: SocketID[] = [];

        for (const playerID in this.players) {
            // players may only respond to each clue once
            if (this.previousResponderIDs.includes(playerID)) {
                this.players[playerID].state = PlayerState.Idle;
                continue;
            }

            this.players[playerID].state = PlayerState.PromptBuzz;

            if (this.players[playerID].connected) {
                potentialResponderIDs.push(playerID);
            }
        }

        this.beginWindowAckWait(SessionTimeoutType.BuzzWindow, potentialResponderIDs);
    }

    canBuzz(playerID: SocketID) {
        return !this.isPaused() && (this.state === SessionState.ClueTossup) && (this.players[playerID]?.state === PlayerState.PromptBuzz);
    }

    // phones know exactly when their player buzzed in, but we can't just take their word for it. their connection only explains so much of the delay
    getBuzzReactionTimeMs(playerID: SocketID, claimedReactionTimeMs: unknown) {
        const latestReactionTimeMs = Math.max(Date.now() - this.buzzWindowOpenTimeMs, 0);

        if ((typeof claimedReactionTimeMs !== "number") || !Number.isFinite(claimedReactionTimeMs)) {
            return latestReactionTimeMs;
        }

        const latencyCreditMs = Math.min((this.windowAckRttsMs[playerID] ?? 0) + Session.BUZZ_LATENCY_CREDIT_SLACK_MS, Session.MAX_BUZZ_LATENCY_CREDIT_MS);
        const earliestReactionTimeMs = Math.max(latestReactionTimeMs - latencyCreditMs, 0);

        return Math.min(Math.max(claimedReactionTimeMs, earliestReactionTimeMs), latestReactionTimeMs);
    }

    buzz(playerID: SocketID, claimedReactionTimeMs?: unknown) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        if (!this.buzzPlayerIDs.includes(playerID)) {
            this.buzzPlayerIDs.push(playerID);
            this.buzzReactionTimesMs[playerID] = this.getBuzzReactionTimeMs(playerID, claimedReactionTimeMs);
            debugLog(LogCategory.Buzz, `${player.name} buzzed in after ${Math.round(this.buzzReactionTimesMs[playerID])}ms!`, LogVerbosity.Verbose);
        }

        player.setIdle();
    }

    // the fastest player wins. if it was too close to call, it's a weighted draw between everyone who was that close
    getFinalBuzzPlayerID() {
        this.buzzPlayerIDs = this.buzzPlayerIDs.filter(playerID => this.players[playerID]?.connected);

        // everyone who buzzed in has disconnected since then
        if (!this.buzzPlayerIDs.length) {
            return;
        }

        const fastestReactionTimeMs = Math.min(...this.buzzPlayerIDs.map(playerID => this.buzzReactionTimesMs[playerID]));
        const tiedPlayerIDs = this.buzzPlayerIDs.filter(playerID => (this.buzzReactionTimesMs[playerID] - fastestReactionTimeMs) <= Session.BUZZ_TIE_MARGIN_MS);

        let buzzPlayerTossupWeights: Record<SocketID, number> = {};
        for (const buzzPlayerID of tiedPlayerIDs) {
            buzzPlayerTossupWeights[buzzPlayerID] = this.players[buzzPlayerID].tossupWeight;
        }

        const finalBuzzPlayerID = getWeightedRandomKey(buzzPlayerTossupWeights);
        const finalBuzzPlayer = this.players[finalBuzzPlayerID];

        debugLog(LogCategory.Buzz, `${finalBuzzPlayer.name} was chosen to respond!`, LogVerbosity.Verbose);

        // this wasn't a tossup if one player was clearly the fastest
        if (tiedPlayerIDs.length > 1) {
            for (const buzzPlayerID of tiedPlayerIDs) {
                const buzzPlayer = this.players[buzzPlayerID];
                if (!buzzPlayer) {
                    continue;
                }

                // the chosen player will be half as likely to win the next tossup they're part of
                // all of the non-chosen players are twice as likely to win the next tossup they're each a part of

                const weightModifier = (buzzPlayerID === finalBuzzPlayerID) ? 0.5 : 2;
                buzzPlayer.tossupWeight *= weightModifier;

                debugLog(LogCategory.Buzz, `${buzzPlayer.name} now has a tossup weight of: ${buzzPlayer.tossupWeight}`, LogVerbosity.VeryVerbose);
            }
        }

        return finalBuzzPlayerID;
    }

    // ==========================
    // player response logistics
    // ==========================
    finishBuzzWindow() {
        this.state = SessionState.ReadingClueDecision;
        this.setPlayersIdle();
        this.spotlightResponderID = "";
        this.displayingCorrectAnswer = true;
    }

    finishClueResponseWindow() {
        this.state = SessionState.WaitingForClueDecision;
        this.setPlayersIdle();

        if (this.getCurrentClue()?.isAllPlayClue()) {
            this.spotlightResponderID = "";
        }
    }

    // player response is a generic system. it can prompt any number of players for any of the different response types (i.e. clue, wager)
    // note that we pass in all responders who need to be prompted in one function call instead of individually for each responder
    promptResponse(responseType: PlayerResponseType, ...responderIDs: SocketID[]) {
        this.responseWindowOpenTimeMs = Date.now() + Session.MAX_WINDOW_OPEN_DURATION_MS;

        switch (responseType) {
            case PlayerResponseType.Clue:
                {
                    this.state = SessionState.ClueResponse;
                }
                break;
            case PlayerResponseType.Wager:
                {
                    this.state = SessionState.WagerResponse;
                }
                break;
        }

        this.setPlayersIdle();
        this.currentResponderIDs = [];

        for (let responderID of responderIDs) {
            let responder = this.players[responderID];
            if (!responder) {
                continue;
            }

            switch (responseType) {
                case PlayerResponseType.Clue:
                    {
                        responder.state = PlayerState.PromptClueResponse;
                    }
                    break;
                case PlayerResponseType.Wager:
                    {
                        responder.state = PlayerState.PromptWager;
                        this.updateWagerLimits(responderID);
                    }
                    break;
            }

            if (!this.currentResponderIDs.includes(responderID)) {
                this.currentResponderIDs.push(responderID);
            }

            if (!this.previousResponderIDs.includes(responderID)) {
                this.previousResponderIDs.push(responderID);
            }
        }

        // anyone with nothing to wager can still answer the final clue for fun. they aren't responders, so none of this can affect the score
        if ((responseType === PlayerResponseType.Clue) && (this.getCurrentClue()?.bonus === TriviaClueBonus.AllWager)) {
            for (const playerID of this.getConnectedPlayerIDs()) {
                if (!this.currentResponderIDs.includes(playerID)) {
                    this.players[playerID].playingAlong = true;
                    this.players[playerID].state = PlayerState.PromptClueResponse;
                }
            }
        }

        this.beginWindowAckWait(SessionTimeoutType.ResponseWindow, this.getPromptedPlayerIDs().filter(playerID => this.players[playerID]?.connected));

        if (!this.getCurrentClue()?.isAllPlayClue() && (responderIDs.length === 1)) {
            this.spotlightResponderID = responderIDs[0];
        }
        else {
            this.spotlightResponderID = "";
        }
    }

    updateResponse(responderID: SocketID, response: string) {
        let responder = this.players[responderID];
        if (!responder) {
            return;
        }

        switch (responder.state) {
            case PlayerState.PromptClueResponse:
                {
                    responder.responses[PlayerResponseType.Clue] = formatClueResponse(response);
                }
                break;
            case PlayerState.PromptWager:
                {
                    let wager = parseInt(response);

                    if (isNaN(wager)) {
                        wager = 0;
                    }

                    // clamp the responder's wager between their wager limits
                    wager = Math.min(Math.max(wager, responder.minWager), responder.maxWager);
                    responder.responses[PlayerResponseType.Wager] = wager;
                }
                break;
        }
    }

    canRespond(responderID: SocketID) {
        const playerState = this.players[responderID]?.state;

        return ((this.state === SessionState.ClueResponse) && (playerState === PlayerState.PromptClueResponse)) ||
            ((this.state === SessionState.WagerResponse) && (playerState === PlayerState.PromptWager));
    }

    submitResponse(responderID: SocketID) {
        let responder = this.players[responderID];
        if (!responder) {
            return;
        }

        responder.state = PlayerState.Idle;
        responder.submitted = true;
    }

    getNumEligibleResponders() {
        let numEligibleResponders = 0;

        const possibleResponderIDs = this.getCurrentClue()?.isPersonalClue() ? [this.spotlightResponderID] : Object.keys(this.players);

        for (const possibleResponderID of possibleResponderIDs) {
            // don't leave everyone else waiting on a player who isn't here
            if (!this.previousResponderIDs.includes(possibleResponderID) && this.players[possibleResponderID]?.connected) {
                numEligibleResponders++;
            }
        }

        return numEligibleResponders;
    }

    // everyone who was asked for a response, including anyone who's only playing along
    getPromptedPlayerIDs() {
        const playAlongPlayerIDs = (this.state === SessionState.ClueResponse) ? Object.keys(this.players).filter(playerID => this.players[playerID].playingAlong) : [];
        return [...this.currentResponderIDs, ...playAlongPlayerIDs];
    }

    // how many responders we're waiting on in total. ignores anyone who disconnected without submitting a response
    getNumActiveResponders() {
        return this.getPromptedPlayerIDs().filter(responderID => {
            const responder = this.players[responderID];
            return responder && (responder.connected || responder.submitted);
        }).length;
    }

    getNumSubmittedResponders() {
        let submittedResponders = 0;

        for (const responderID of this.getPromptedPlayerIDs()) {
            const responder = this.players[responderID];
            if (!responder) {
                continue;
            }

            if (responder.submitted) {
                submittedResponders++;
            }
        }

        return submittedResponders;
    }

    // ==========================
    // clue decision logistics
    // ==========================

    // the final clue is revealed from the lowest score to the highest. this has to be decided before any of the scores change
    sortRespondersForFinalReveal() {
        this.currentResponderIDs = getSortedSessionPlayerIDs(this.players).reverse().filter(playerID => this.currentResponderIDs.includes(playerID));
    }

    // request every decision at once, so that nobody has to wait for them later
    requestFinalDecisions() {
        const clue = this.getCurrentClue();

        const requestDecision = (responderID: SocketID) => {
            const response = this.players[responderID]?.responses[PlayerResponseType.Clue];
            const decision = clue ? getClueDecision(clue, response) : Promise.resolve(TriviaClueDecision.Incorrect);

            // one bad request shouldn't keep everyone from finding out who won
            return decision.catch(e => {
                console.error(e);
                return TriviaClueDecision.Incorrect;
            });
        };

        this.playAlongDecisions = Object.keys(this.players)
            .filter(playerID => this.players[playerID].playingAlong)
            .map(playerID => ({ responderID: playerID, decision: requestDecision(playerID) }));

        return this.currentResponderIDs.map(requestDecision);
    }

    // returns the names of everyone who got the final clue without having anything to wager on it
    async revealPlayAlongDecisions() {
        const playAlongDecisions = this.playAlongDecisions;
        this.playAlongDecisions = [];

        const names: string[] = [];

        for (const playAlongDecision of playAlongDecisions) {
            const decision = await playAlongDecision.decision;
            const player = this.players[playAlongDecision.responderID];

            if (player && !player.removed && (decision === TriviaClueDecision.Correct)) {
                player.playedAlongCorrectly = true;
                names.push(player.name);
            }
        }

        return names;
    }

    // return the next player ID who responded to the current clue and still needs a decision for their response (if there are any such players left)
    findUndecidedResponderID() {
        for (const responderID of this.currentResponderIDs) {
            const responder = this.players[responderID];
            if (!responder || responder.decided) {
                continue;
            }

            return responderID;
        }

        return;
    }

    // returns undefined if the game moved on from this clue while we were waiting for a decision
    // optionally specify a decision that was already requested
    async getClueDecision(responderID: SocketID, minRevealTimeMs: number = 0, requestedDecision?: Promise<TriviaClueDecision>): Promise<TriviaClueDecision | undefined> {
        const responderIndex = this.currentResponderIDs.indexOf(responderID);

        let responder = this.players[responderID];
        let decision = TriviaClueDecision.Incorrect;

        if (!responder) {
            return decision;
        }

        const currentCategory = this.getCurrentCategory();
        const currentClue = this.getCurrentClue();
        if (!currentCategory || !currentClue) {
            return decision;
        }

        const clueResponse = responder.responses[PlayerResponseType.Clue];

        decision = await (requestedDecision ?? getClueDecision(currentClue, clueResponse));

        const decisionDelayMs = minRevealTimeMs - Date.now();
        if (decisionDelayMs > 0) {
            await new Promise(resolve => setTimeout(resolve, decisionDelayMs));
        }

        // nobody would see it
        await this.waitUntilResumed();

        if ((this.state !== SessionState.WaitingForClueDecision) || (this.getCurrentClue() !== currentClue)) {
            return;
        }

        // re-resolve the responder in case their socket ID changed while we were waiting on the decision
        if (responderIndex >= 0) {
            responderID = this.currentResponderIDs[responderIndex];
        }

        responder = this.players[responderID];
        if (!responder) {
            return decision;
        }

        const needsMoreDetail = decision === TriviaClueDecision.NeedsMoreDetail;
        const isFollowUpResponse = responder.clueDecisionInfo ? (responder.clueDecisionInfo.decision === TriviaClueDecision.NeedsMoreDetail) : false;

        // don't allow the decision to be "needs more detail" more than once in a row
        if (needsMoreDetail && (isFollowUpResponse || this.getCurrentClue()?.isAllPlayClue())) {
            decision = TriviaClueDecision.Incorrect;
        }

        const clueValue = this.getClueValue(this.getCurrentClue(), responderID, decision);
        const clueDecisionInfo = new TriviaClueDecisionInfo(currentCategory.id, currentCategory.name, currentClue, clueResponse, decision, clueValue);

        responder.clueDecisionInfo = clueDecisionInfo;
        this.getCurrentClue()?.updateClueDecision(responder);

        responder.decided = true;

        if (clueDecisionInfo.decision !== TriviaClueDecision.NeedsMoreDetail) {
            this.updatePlayerScore(responderID, clueDecisionInfo.clueValue, clueDecisionInfo.decision);
        }

        // no spotlight responder on an all play clue. we just show a list of all the correct responder names
        if (currentClue.bonus === TriviaClueBonus.AllPlay) {
            this.spotlightResponderID = "";
        }
        else {
            this.state = SessionState.ReadingClueDecision;
            this.spotlightResponderID = responderID;
        }

        return decision;
    }

    // returns true if the decision was successfully reversed
    voteToReverseDecision(voterID: SocketID, responderID: SocketID): boolean {
        // responder is the player whose decision the voter wants to reverse (note, the voter may also be the responder)
        const responder = this.players[responderID];
        const clueDecisionInfo = responder?.clueDecisionInfo;

        // spectators don't get a vote
        if (!this.players[voterID] || !clueDecisionInfo) {
            return false;
        }

        // a decision may only be reversed once, and final wagers stand
        if (clueDecisionInfo.isReversal || (clueDecisionInfo.clue.bonus === TriviaClueBonus.AllWager)) {
            return false;
        }

        if (!clueDecisionInfo.reversalVoterIDs.includes(voterID)) {
            clueDecisionInfo.reversalVoterIDs.push(voterID);
        }

        this.appealResponderID = responderID;

        // reversing a decision is a majority rule
        if (this.getNumAppealVotes(responder) >= this.getNumAppealVotesNeeded()) {
            return this.reverseDecision(responderID, responder);
        }

        return false;
    }

    getNumAppealVotes(responder: Player) {
        return (responder.clueDecisionInfo?.reversalVoterIDs || []).filter(voterID => this.players[voterID]?.connected).length;
    }

    getNumAppealVotesNeeded() {
        return Math.floor(this.getConnectedPlayerIDs().length / 2) + 1;
    }

    // what the big screen should say about the decision that's being voted on (if there is one)
    getAppeal(): ClueAppeal | undefined {
        const responder = this.players[this.appealResponderID];
        const info = responder?.clueDecisionInfo;
        if (!info) {
            return;
        }

        // other players might still get to answer this clue, in which case the answer is a secret
        const isClueLive = (this.state >= SessionState.ReadingClueSelection) && (this.state <= SessionState.ReadingClueDecision) && !this.displayingCorrectAnswer;

        return {
            playerName: responder.name,
            response: info.response,
            correctAnswer: isClueLive ? undefined : info.clue.answer,
            wasRuledCorrect: (info.decision === TriviaClueDecision.Correct) !== info.isReversal,
            isOverturned: info.isReversal,
            numVotes: this.getNumAppealVotes(responder),
            numVotesNeeded: this.getNumAppealVotesNeeded()
        };
    }

    // ==========================
    // host reaction logistics
    // ==========================
    // the client ID of whoever is ahead, unless nobody is
    getSoleLeaderClientID() {
        const activePlayers = Object.values(this.players).filter(player => !player.removed);
        const topScore = Math.max(...activePlayers.map(player => player.score));
        const leaders = activePlayers.filter(player => player.score === topScore);

        return ((activePlayers.length > 1) && (leaders.length === 1) && (topScore > 0)) ? leaders[0].clientID : undefined;
    }

    createClueStartSnapshot(): ClueStartSnapshot {
        const scores: Record<string, number> = {};
        for (const player of Object.values(this.players)) {
            scores[player.clientID] = player.score;
        }

        return { leaderClientID: this.getSoleLeaderClientID(), scores: scores };
    }

    // call this exactly once after each clue. finds the most interesting thing that happened, if it's worth mentioning
    updatePendingReaction() {
        this.pendingReaction = this.getHostReaction();
    }

    getHostReaction(): HostReactionInfo | undefined {
        const clue = this.getCurrentClue();
        const snapshot = this.clueStartSnapshot;
        this.clueStartSnapshot = undefined;

        if (!clue || !snapshot) {
            return;
        }

        const responders = Object.values(this.players).filter(player => !player.removed && (player.clueDecisionInfo?.clue.id === clue.id));
        const correctResponder = responders.find(player => player.clueDecisionInfo?.decision === TriviaClueDecision.Correct);

        // several players can be right about an all play, so it doesn't say much about a streak either way
        if (!clue.isAllPlayClue()) {
            const isSameResponder = !!correctResponder && (correctResponder.clientID === this.correctStreakClientID);
            this.correctStreakCount = correctResponder ? (isSameResponder ? this.correctStreakCount + 1 : 1) : 0;
            this.correctStreakClientID = correctResponder?.clientID ?? "";
        }

        const reactionInfo = this.findHostReaction(clue, snapshot, responders, correctResponder);

        // the host shouldn't have something to say about every single clue
        const isWorthMentioning = !!reactionInfo && (!this.didReactToPreviousClue || (reactionInfo.reaction === HostReaction.BigWagerMiss));
        this.didReactToPreviousClue = isWorthMentioning;

        return isWorthMentioning ? reactionInfo : undefined;
    }

    findHostReaction(clue: TriviaClue, snapshot: ClueStartSnapshot, responders: Player[], correctResponder: Player | undefined): HostReactionInfo | undefined {
        if (clue.bonus === TriviaClueBonus.Wager) {
            const info = responders[0]?.clueDecisionInfo;
            const bigWager = this.getCurrentRound()?.getMaxClueValue() || 0;

            if (info && (info.decision === TriviaClueDecision.Incorrect) && (info.clueValue > 0) && (info.clueValue >= bigWager)) {
                return { reaction: HostReaction.BigWagerMiss, playerName: responders[0].name, amount: info.clueValue };
            }
        }

        const leaderClientID = this.getSoleLeaderClientID();
        if (leaderClientID && snapshot.leaderClientID && (leaderClientID !== snapshot.leaderClientID)) {
            const leader = Object.values(this.players).find(player => player.clientID === leaderClientID)!;
            return { reaction: HostReaction.LeadChange, playerName: leader.name, amount: leader.score };
        }

        if (!correctResponder || clue.isAllPlayClue()) {
            return;
        }

        if ((snapshot.scores[correctResponder.clientID] < 0) && (correctResponder.score > 0)) {
            return { reaction: HostReaction.BackInTheBlack, playerName: correctResponder.name, amount: correctResponder.score };
        }

        if (this.correctStreakCount === 5) {
            return { reaction: HostReaction.LongStreak, playerName: correctResponder.name, amount: correctResponder.score };
        }

        if (this.correctStreakCount === 3) {
            return { reaction: HostReaction.Streak, playerName: correctResponder.name, amount: correctResponder.score };
        }
    }

    // returns true if the decision was successfully reversed
    reverseDecision(responderID: SocketID, responder: Player) {
        if (!responder.clueDecisionInfo || (responder.clueDecisionInfo.decision === TriviaClueDecision.NeedsMoreDetail)) {
            return false;
        }

        const newDecision = (responder.clueDecisionInfo.decision === TriviaClueDecision.Correct) ? TriviaClueDecision.Incorrect : TriviaClueDecision.Correct;

        responder.clueDecisionInfo = new TriviaClueDecisionInfo(responder.clueDecisionInfo.categoryID,
            responder.clueDecisionInfo.categoryName,
            responder.clueDecisionInfo.clue,
            responder.clueDecisionInfo.response,
            newDecision, responder.clueDecisionInfo.clueValue, true);

        let clueValue = responder.clueDecisionInfo.clueValue;

        // double the previous clue value to account for the value that was wrongfully awarded/deducted by the previous decision
        let clueValueModifier = 2;

        // certain clues with bonuses have a different value depending on the clue decision, in those cases we can't just double the value of the old clue decision
        switch (responder.clueDecisionInfo.clue.bonus) {
            case TriviaClueBonus.AllPlay:
                {
                    clueValue = this.getClueValue(responder.clueDecisionInfo.clue, responderID, newDecision);
                    clueValueModifier = 1;
                    responder.clueDecisionInfo.clueValue = clueValue;
                }
                break;
        }

        this.getCurrentClue()?.updateClueDecision(responder);
        this.updatePlayerScore(responderID, clueValue, newDecision, clueValueModifier);

        return true;
    }
}