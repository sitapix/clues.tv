
import {
    AttemptReconnectResult, DEFAULT_VOICE_SPEED, getRandomChoice, getSortedSessionPlayerIDs, getWeightedRandomKey, Host, PauseReason, Player,
    PlayerResponseType, PlayerState, SessionAnnouncement, SessionHosts, SessionPlayers, SessionState, SessionTimeoutType, SocketID, TriviaClueBonus, TriviaClueDecision,
    TriviaGame, VoiceType
} from "jparty-shared";

import { ActionWindow } from "./action-window.js";
import { GamePreparation } from "./game-preparation.js";
import { HostReactions } from "./host-reactions.js";
import { canVoteToReverseRuling, getAppeal, rule, voteToReverseRuling } from "./rulings.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { PhaseTimer } from "../misc/phase-timer.js";
import { formatClueResponse } from "../misc/text-utils.js";

// nobody can tell who was first when it's this close, and neither can our clocks
const BUZZ_TIE_MARGIN_MS = 40;

// everything there is to know about one session. it only reads and writes its own state: GameFlow and ClueFlow decide what happens next, and when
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

    // the next game is prepared while we're still in the lobby. there's only a trivia game once it's being played
    preparation = new GamePreparation();
    triviaGame: TriviaGame | undefined;

    players: SessionPlayers;

    // clients that the host doesn't want in this game anymore
    private removedClientIDs = new Set<string>();

    // the game only continues once there's no reason left to be paused, see Stage
    pauseReasons = new Set<PauseReason>();

    // store transient data that needs to be restored for clients in the event that they disconnect and reconnect
    readingCategoryIndex: number;
    currentAnnouncement: SessionAnnouncement | undefined;
    buzzPlayerIDs: SocketID[];
    // how long it took each player to buzz in once the buzzers were open
    buzzReactionTimesMs: Record<SocketID, number>;
    actionWindow: ActionWindow;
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

    // whoever got the decision that players are currently voting on
    private appealingResponder: Player | undefined;

    reactions: HostReactions;
    phaseTimer = new PhaseTimer();

    constructor(name: string, creatorSocketID: SocketID, creatorClientID: SocketID) {
        this.creatorSocketID = creatorSocketID;
        this.connectHost(creatorSocketID, creatorClientID);
        this.name = name;
        this.creationTimeMs = Date.now();
        this.gameStartTimeMs = 0;
        this.gameCount = 0;
        this.resetGame();
        this.voiceType = VoiceType.ModernMasculine;
        this.voiceSpeed = DEFAULT_VOICE_SPEED;
    }

    // note that game settings are intentionally left alone, so playing again uses whatever settings this group already chose
    resetGame() {
        this.lastUpdatedTimeMs = Date.now();
        this.phaseTimer.reset();

        this.state = SessionState.Lobby;
        this.triviaGame = undefined;
        this.preparation.discardGame();
        this.resetPlayers();
        this.readingCategoryIndex = 0;
        this.currentAnnouncement = undefined;
        this.buzzPlayerIDs = [];
        this.buzzReactionTimesMs = {};
        this.actionWindow = new ActionWindow();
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

        this.appealingResponder = undefined;
        this.reactions = new HostReactions();

        this.promptGameStarter();
    }

    // the game itself, as opposed to waiting for one in the lobby
    get isGameInProgress() {
        return (this.state !== SessionState.Lobby) && (this.state !== SessionState.GameOver);
    }

    get isPaused() {
        return this.pauseReasons.size > 0;
    }

    // there could be more than one, but this is the one that everyone should know about
    get pauseReason(): PauseReason | undefined {
        return this.pauseReasons.has(PauseReason.HostDisconnected) ? PauseReason.HostDisconnected : [...this.pauseReasons][0];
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

    get isCreatorConnected() {
        return !!this.hosts[this.creatorSocketID]?.connected;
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
        if (this.isWaitingForClueSelection && (playerID === this.clueSelectorID)) {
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

        if (oldPlayerID in this.buzzReactionTimesMs) {
            this.buzzReactionTimesMs[newPlayerID] = this.buzzReactionTimesMs[oldPlayerID];
            delete this.buzzReactionTimesMs[oldPlayerID];
        }

        this.gameStarterID = (this.gameStarterID === oldPlayerID) ? newPlayerID : this.gameStarterID;
        this.clueSelectorID = (this.clueSelectorID === oldPlayerID) ? newPlayerID : this.clueSelectorID;
        this.spotlightResponderID = (this.spotlightResponderID === oldPlayerID) ? newPlayerID : this.spotlightResponderID;

        this.currentResponderIDs = this.currentResponderIDs.map(playerID => (playerID === oldPlayerID) ? newPlayerID : playerID);
        this.previousResponderIDs = this.previousResponderIDs.map(playerID => (playerID === oldPlayerID) ? newPlayerID : playerID);
        this.actionWindow.updatePlayerSocketID(oldPlayerID, newPlayerID);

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

    // the host doesn't want this player here anymore. unlike a player who left, they can't come back, and their score stays on the board until the
    // end of the game
    removePlayer(playerID: SocketID) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        this.removedClientIDs.add(player.clientID);

        // don't make everyone wait on a response that isn't coming
        if (this.isPromptedToRespond(playerID)) {
            this.submitResponse(playerID);
        }

        this.disconnectPlayer(playerID);

        if (this.isGameInProgress) {
            player.removed = true;
            player.setIdle();
        }
        else {
            delete this.players[playerID];
        }
    }

    wasRemoved(clientID: string) {
        return this.removedClientIDs.has(clientID);
    }

    // everyone who left while we were in the middle of something can finally go
    private deleteQueuedPlayers() {
        for (const playerID in this.players) {
            if (this.players[playerID].queuedForDeletion) {
                delete this.players[playerID];
            }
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

    // anything that changes a score needs to go through here, so that everything that depends on it changes too
    private updateScores(playerID: SocketID, update: () => void) {
        const player = this.players[playerID];
        const prevScore = player?.score;
        const prevSortedPlayerIDs = getSortedSessionPlayerIDs(this.players);

        update();

        if (!player || (player.score === prevScore)) {
            return;
        }

        this.updatePlayerPositionChanges(prevSortedPlayerIDs);

        // if this player happens to be wagering right now, their current wager limits and wager response should be updated with their updated score
        if (player.state === PlayerState.PromptWager) {
            this.updateWagerLimits(playerID);
            this.updateResponse(playerID, player.responses[PlayerResponseType.Wager] + "");
        }
    }

    adjustScore(playerID: SocketID, amount: number) {
        const player = this.players[playerID];
        if (player) {
            this.updateScores(playerID, () => player.score += amount);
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

    setCurrentVoiceLine(voiceLine: string) {
        this.currentVoiceLine = voiceLine;
        this.currentVoiceLineFinished = false;
        this.currentVoiceLineHeld = false;
    }

    // ======================
    // trivia game logistics
    // ======================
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

        // whatever the host was going to say about the last clue is old news now
        this.reactions.take();

        if (this.isFinalRound()) {
            this.endGame();
        }
        else {
            this.deleteQueuedPlayers();
            this.roundIndex++;
        }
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

        this.deleteQueuedPlayers();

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

    get isWaitingForClueSelection() {
        return (this.state === SessionState.PromptClueSelection) && (this.currentAnnouncement === undefined);
    }

    // clue selections come straight from a client, so don't trust that it's the right player, at the right time, choosing a clue that's still available
    canSelectClue(playerID: SocketID, categoryIndex: number, clueIndex: number) {
        if (!this.isWaitingForClueSelection || this.isPaused) {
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
        this.appealingResponder = undefined;
        this.reactions.startClue(this.players);

        this.categoryIndex = categoryIndex;
        this.clueIndex = clueIndex;

        let currentRound = this.getCurrentRound();
        if (!currentRound) {
            return;
        }

        currentRound.setClueCompleted(categoryIndex, clueIndex);
    }

    // everyone's seen the answer, so there's nothing left to do except talk about it
    finishClue() {
        const clue = this.getCurrentClue();
        if (clue) {
            this.reactions.finishClue(this.players, clue, this.getCurrentRound()?.getMaxClueValue() || 0);
        }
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

        this.actionWindow.schedule(SessionTimeoutType.BuzzWindow, (this.triviaGame?.settings.buzzWindowDurationSec || 0) * 1000, potentialResponderIDs);
    }

    canBuzz(playerID: SocketID) {
        return !this.isPaused && (this.state === SessionState.ClueTossup) && this.actionWindow.isOpenForBuzzing &&
            (this.players[playerID]?.state === PlayerState.PromptBuzz);
    }

    hasBuzzed(playerID: SocketID) {
        return (this.state === SessionState.ClueTossup) && this.buzzPlayerIDs.includes(playerID);
    }

    buzz(playerID: SocketID, claimedReactionTimeMs?: unknown) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        if (!this.buzzPlayerIDs.includes(playerID)) {
            this.buzzPlayerIDs.push(playerID);
            this.buzzReactionTimesMs[playerID] = this.actionWindow.getReactionTimeMs(playerID, claimedReactionTimeMs);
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
        const tiedPlayerIDs = this.buzzPlayerIDs.filter(playerID => (this.buzzReactionTimesMs[playerID] - fastestReactionTimeMs) <= BUZZ_TIE_MARGIN_MS);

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
            for (const playerID of this.getConnectedPlayerIDs().filter(playerID => !this.currentResponderIDs.includes(playerID))) {
                this.players[playerID].playingAlong = true;
                this.players[playerID].state = PlayerState.PromptClueResponse;
            }
        }

        const connectedResponderIDs = this.getPromptedPlayerIDs().filter(playerID => this.players[playerID]?.connected);
        this.actionWindow.schedule(SessionTimeoutType.ResponseWindow, this.getResponseWindowDurationMs(), connectedResponderIDs);

        if (!this.getCurrentClue()?.isAllPlayClue() && (this.currentResponderIDs.length === 1)) {
            this.spotlightResponderID = this.currentResponderIDs[0];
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
        return !this.isPaused && this.actionWindow.isOpen && this.isPromptedToRespond(responderID);
    }

    private isPromptedToRespond(responderID: SocketID) {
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

    // a player's socket ID changes if they reconnect
    getPlayerID(player: Player) {
        return Object.keys(this.players).find(playerID => this.players[playerID] === player) || "";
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

    // returns the final decision, because it might not be the one that was asked for
    ruleOnResponse(responderID: SocketID, decision: TriviaClueDecision) {
        const responder = this.players[responderID];
        const category = this.getCurrentCategory();
        const clue = this.getCurrentClue();

        if (responder && category && clue) {
            this.updateScores(responderID, () => decision = rule(responder, category, clue, decision));
        }

        return decision;
    }

    // returns true if the decision was successfully reversed
    voteToReverseDecision(voterID: SocketID, responderID: SocketID) {
        if (canVoteToReverseRuling(this.players, voterID, responderID)) {
            this.appealingResponder = this.players[responderID];
        }

        let didReverse = false;
        this.updateScores(responderID, () => didReverse = voteToReverseRuling(this.players, voterID, responderID));

        return didReverse;
    }

    // the decision that players are voting on, if there is one
    getAppeal() {
        // other players might still get to answer this clue, in which case the answer is a secret
        const isClueLive = (this.state >= SessionState.ReadingClueSelection) && (this.state <= SessionState.ReadingClueDecision) && !this.displayingCorrectAnswer;

        return this.appealingResponder && getAppeal(this.players, this.appealingResponder, isClueLive);
    }
}
