import {
    AttemptReconnectResult,
    type BotLevel,
    DEFAULT_VOICE_SPEED,
    getRandomChoice,
    getSortedSessionPlayerIDs,
    getSortedSessionPlayers,
    getWeightedRandomKey,
    Host,
    PauseReason,
    Player,
    PlayerResponseType,
    PlayerState,
    type SessionAnnouncement,
    type SessionHosts,
    type SessionPlayers,
    SessionState,
    SessionTimeoutType,
    type SignaturePath,
    type SocketID,
    TriviaClueBonus,
    TriviaClueDecision,
    type TriviaGame,
    VoiceType
} from "clues-shared";

import { ActionWindow } from "./action-window.js";
import { GamePreparation } from "./game-preparation.js";
import { HostReactions } from "./host-reactions.js";
import { canVoteToReverseRuling, getAppeal, getSameResponderIDs, overturnRuling, recountReversalVotes, rule, voteToReverseRuling } from "./rulings.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { PhaseTimer } from "../misc/phase-timer.js";
import { formatClueResponse } from "../misc/text-utils.js";

// nobody can tell who was first when it's this close, and neither can our clocks
const BUZZ_TIE_MARGIN_MS = 40;

// phones lose their connection for a moment all the time. we keep waiting for anyone who was here this recently
export const COMING_BACK_DURATION_MS = 5000;

// enough time to look at the final scores, and to refresh the page while they're still up
const LONG_OVER_PERIOD_MS = 10 * 60 * 1000;

// everything there is to know about one session. it only reads and writes its own state: GameFlow and ClueFlow decide what happens next, and when
export class Session {
    // keep this in memory so we can clear out sessions that have been idle for too long
    lastUpdatedTimeMs = Date.now();

    // this game can be spectated by any number of hosts simultaneously, but only the creator of the session (see creatorSocketID) has certain privileges
    hosts: SessionHosts = {};

    // in a solo game, the creator is also the only person who's playing. they have the same socket ID and client ID as a host and as a player
    isSolo = false;

    // there's no big screen, so every player is also a host: their phone gets everything that a big screen would. the creator is the only one who
    // can change anything, and it's the only phone that makes any noise. someone else takes over if they leave (see GameFlow.handOver)
    isPhonesOnly = false;

    state: SessionState = SessionState.Lobby;

    // when the last game ended. this only means something until they play again
    gameOverTimeMs = 0;

    // the next game is prepared while we're still in the lobby. there's only a trivia game once it's being played
    preparation = new GamePreparation();
    triviaGame: TriviaGame | undefined;

    players: SessionPlayers = {};

    // when everyone who isn't here lost their connection
    private readonly disconnectTimesMs = new WeakMap<Player, number>();

    // clients that the host doesn't want in this game anymore
    readonly removedClientIDs = new Set<string>();

    // the game only continues once there's no reason left to be paused, see Stage
    pauseReasons = new Set<PauseReason>();

    // store transient data that needs to be restored for clients in the event that they disconnect and reconnect
    readingCategoryIndex = 0;
    currentAnnouncement: SessionAnnouncement | undefined;
    buzzPlayerIDs: SocketID[] = [];
    // how long it took each player to buzz in once the buzzers were open
    buzzReactionTimesMs: Record<SocketID, number> = {};
    actionWindow = new ActionWindow();
    displayingCorrectAnswer = false;
    voiceType: VoiceType = VoiceType.ModernMasculine;
    voiceSpeed = DEFAULT_VOICE_SPEED;
    currentVoiceLine = "";
    currentVoiceLineFinished = true;
    // this voice line started while the game was paused, so nobody has heard any of it yet
    currentVoiceLineHeld = false;

    // clue selection info
    // someone who's playing alone is still looking at the last clue, so bots shouldn't move on without them
    isReviewingAnswer = false;
    gameStarterID: SocketID = "";
    previousClueSelectorClientID = "";
    clueSelectorID: SocketID = "";
    roundIndex = 0;
    categoryIndex = 0;
    clueIndex = 0;
    wagerBonusCount = 0;

    // is there still something to find out about the current clue? until then, a checkpoint pretends that nobody ever picked it
    isClueLive = false;

    // response info
    currentResponderIDs: SocketID[] = [];
    previousResponderIDs: SocketID[] = [];
    spotlightResponderID: SocketID = "";

    // whoever got the decision that players are currently voting on
    private appealingResponder: Player | undefined;

    // they already picked the next clue, but it's waiting for a vote
    waitingPicker: Player | undefined;

    reactions = new HostReactions();
    phaseTimer = new PhaseTimer();

    constructor(
        readonly name: string,
        public creatorSocketID: SocketID,
        creatorClientID: string
    ) {
        this.connectHost(creatorSocketID, creatorClientID);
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

        this.previousClueSelectorClientID = "";
        this.clueSelectorID = "";
        this.roundIndex = 0;
        this.categoryIndex = 0;
        this.clueIndex = 0;
        this.wagerBonusCount = 0;
        this.isClueLive = false;

        this.currentResponderIDs = [];
        this.previousResponderIDs = [];
        this.spotlightResponderID = "";

        this.appealingResponder = undefined;
        this.waitingPicker = undefined;
        this.reactions = new HostReactions();

        this.promptGameStarter();
    }

    // the game itself, as opposed to waiting for one in the lobby
    get isGameInProgress() {
        return this.state !== SessionState.Lobby && this.state !== SessionState.GameOver;
    }

    get isLongOver() {
        return this.state === SessionState.GameOver && Date.now() - this.gameOverTimeMs > LONG_OVER_PERIOD_MS;
    }

    get isPaused() {
        return this.pauseReasons.size > 0;
    }

    // there could be more than one, but this is the one that everyone should know about
    get pauseReason(): PauseReason | undefined {
        return this.pauseReasons.has(PauseReason.HostDisconnected) ? PauseReason.HostDisconnected : [...this.pauseReasons][0];
    }

    resetPlayers() {
        for (const [playerID, player] of Object.entries(this.players)) {
            if (player.queuedForDeletion || player.removed) {
                delete this.players[playerID];
                continue;
            }

            player.reset();
        }
    }

    // =================
    // host logistics
    // =================
    connectHost(hostID: SocketID, clientID: string) {
        this.hosts[hostID] = new Host(clientID);
    }

    disconnectHost(hostID: SocketID) {
        const host = this.hosts[hostID];
        if (host) {
            host.connected = false;
        }
    }

    // someone who used to watch is a player now. otherwise, they'd be back to watching as soon as they reconnect
    forgetViewer(clientID: string) {
        for (const [hostID, host] of Object.entries(this.hosts)) {
            if (host.clientID === clientID && !host.connected && hostID !== this.creatorSocketID) {
                delete this.hosts[hostID];
            }
        }
    }

    attemptReconnectHost(newHostID: SocketID, clientID: string) {
        const oldHostEntry = Object.entries(this.hosts).find(([_, host]) => host.clientID === clientID);
        if (!oldHostEntry) {
            return AttemptReconnectResult.InvalidClientID;
        }

        const [oldHostID, disconnectedHost] = oldHostEntry;
        if (oldHostID === newHostID) {
            return AttemptReconnectResult.AlreadyConnected;
        }

        const wasStillConnected = disconnectedHost.connected;

        this.hosts[newHostID] = disconnectedHost;
        delete this.hosts[oldHostID];
        disconnectedHost.connected = true;
        this.updateHostSocketID(oldHostID, newHostID);

        return wasStillConnected ? AttemptReconnectResult.AlreadyConnected : AttemptReconnectResult.HostSuccess;
    }

    updateHostSocketID(oldHostID: SocketID, newHostID: SocketID) {
        this.creatorSocketID = this.creatorSocketID === oldHostID ? newHostID : this.creatorSocketID;
    }

    get isCreatorConnected() {
        return !!this.hosts[this.creatorSocketID]?.connected;
    }

    get hasBigScreen() {
        return !this.isSolo && !this.isPhonesOnly;
    }

    // everyone who's watching without playing
    getSpectatingHostIDs(): SocketID[] {
        return Object.keys(this.hosts).filter(hostID => !this.players[hostID]);
    }

    // a player who joins a game without a big screen needs to be a host too, whether they're new or they were here before
    connectPlayerAsHost(playerID: SocketID, clientID: string) {
        if (this.attemptReconnectHost(playerID, clientID) === AttemptReconnectResult.InvalidClientID) {
            this.connectHost(playerID, clientID);
        }
    }

    // whoever has been here the longest takes over. returns false if there isn't anyone
    passCreator() {
        const nextCreatorID = this.getConnectedPeopleIDs().find(playerID => this.hosts[playerID]?.connected);
        if (!nextCreatorID) {
            return false;
        }

        this.creatorSocketID = nextCreatorID;

        // starting the game is up to them now
        this.players[this.gameStarterID]?.setIdle();
        this.gameStarterID = "";
        this.promptGameStarter();
        return true;
    }

    // can everyone see the correct answer to the current clue? for an all play clue, it goes up before the decisions do
    get isAnswerRevealed() {
        const isWaitingForAllPlayDecisions = this.state === SessionState.WaitingForClueDecision && this.getCurrentClue()?.bonus === TriviaClueBonus.AllPlay;
        return this.displayingCorrectAnswer || isWaitingForAllPlayDecisions;
    }

    // =================
    // player logistics
    // =================
    // they get to start the first game, and to play again after each one. it's the same person every time, for as long as they're here
    promptGameStarter() {
        if (this.isGameInProgress) {
            return;
        }

        if (!this.players[this.gameStarterID]?.connected) {
            this.gameStarterID = "";

            // without a big screen, this is always up to whoever created the game
            const connectedPeopleIDs = this.getConnectedPeopleIDs().filter(playerID => !this.isPhonesOnly || playerID === this.creatorSocketID);
            if (connectedPeopleIDs.length) {
                this.gameStarterID = getRandomChoice(connectedPeopleIDs);
            }
        }

        const gameStarter = this.players[this.gameStarterID];
        if (!gameStarter) {
            return;
        }

        gameStarter.state = PlayerState.PromptStartGame;
    }

    connectPlayer(playerID: SocketID, clientID: string, playerName: string, botLevel?: BotLevel) {
        const player = new Player(clientID, playerName, botLevel);
        this.players[playerID] = player;

        // this player missed the start of the buzz window but should still be allowed to buzz in if they are eligible to do so
        if (this.state === SessionState.ClueTossup && !this.previousResponderIDs.includes(playerID)) {
            player.state = PlayerState.PromptBuzz;
        }

        this.promptGameStarter();
    }

    updatePlayerSignature(playerID: SocketID, imageBase64: string, canvasPath: SignaturePath[]) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        player.signatureImageBase64 = imageBase64;
        player.signatureCanvasPath = canvasPath;
    }

    disconnectPlayer(playerID: SocketID) {
        const player = this.players[playerID];
        if (player) {
            player.connected = false;
            this.disconnectTimesMs.set(player, Date.now());

            // someone else is about to be given this responsibility
            if (player.state === PlayerState.PromptStartGame) {
                player.setIdle();
            }
        }

        if (playerID === this.gameStarterID) {
            this.gameStarterID = "";
            this.promptGameStarter();
        }
    }

    attemptReconnectPlayer(newPlayerID: SocketID, clientID: string) {
        const oldPlayerEntry = Object.entries(this.players).find(([_, player]) => player.clientID === clientID);
        if (!oldPlayerEntry) {
            return AttemptReconnectResult.InvalidClientID;
        }

        const [oldPlayerID, disconnectedPlayer] = oldPlayerEntry;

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
        disconnectedPlayer.connected = true;
        this.updatePlayerSocketID(oldPlayerID, newPlayerID);

        return AttemptReconnectResult.PlayerSuccess;
    }

    updatePlayerSocketID(oldPlayerID: SocketID, newPlayerID: SocketID) {
        this.buzzPlayerIDs = this.buzzPlayerIDs.map(playerID => (playerID === oldPlayerID ? newPlayerID : playerID));

        const reactionTimeMs = this.buzzReactionTimesMs[oldPlayerID];
        if (reactionTimeMs !== undefined) {
            this.buzzReactionTimesMs[newPlayerID] = reactionTimeMs;
            delete this.buzzReactionTimesMs[oldPlayerID];
        }

        this.gameStarterID = this.gameStarterID === oldPlayerID ? newPlayerID : this.gameStarterID;
        this.clueSelectorID = this.clueSelectorID === oldPlayerID ? newPlayerID : this.clueSelectorID;
        this.spotlightResponderID = this.spotlightResponderID === oldPlayerID ? newPlayerID : this.spotlightResponderID;

        this.currentResponderIDs = this.currentResponderIDs.map(playerID => (playerID === oldPlayerID ? newPlayerID : playerID));
        this.previousResponderIDs = this.previousResponderIDs.map(playerID => (playerID === oldPlayerID ? newPlayerID : playerID));
        this.actionWindow.updatePlayerSocketID(oldPlayerID, newPlayerID);

        // votes follow the player too, otherwise anyone could vote twice by refreshing their page
        for (const { clueDecisionInfo } of Object.values(this.players)) {
            if (clueDecisionInfo) {
                clueDecisionInfo.reversalVoterIDs = clueDecisionInfo.reversalVoterIDs.map(voterID => (voterID === oldPlayerID ? newPlayerID : voterID));
            }
        }
    }

    deletePlayer(playerID: SocketID) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        // only delete a player if the session is in a stable state, as a precaution to avoid mutating data that's actively in-use
        if (this.state === SessionState.Lobby || this.state === SessionState.PromptClueSelection) {
            delete this.players[playerID];
            return;
        }

        // don't make everyone wait on a response that isn't coming
        if (this.isPromptedToRespond(playerID)) {
            this.submitResponse(playerID);
        }

        // alternatively, queue them for deletion so their player object can be safely deleted once the game is back in a stable state.
        // once the game is over they stay for good, otherwise second place would win as soon as the winner leaves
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
        } else {
            delete this.players[playerID];
        }
    }

    wasRemoved(clientID: string) {
        return this.removedClientIDs.has(clientID);
    }

    // this player might not be connected, but they didn't leave and nobody removed them
    isStillPlaying(playerID: SocketID) {
        const player = this.players[playerID];
        return !!player && !player.removed && !player.queuedForDeletion;
    }

    // they've had long enough to come back, or we already know that they won't
    private isGone(player: Player) {
        const disconnectTimeMs = this.disconnectTimesMs.get(player) ?? 0;
        return !player.connected && (player.removed || player.queuedForDeletion || Date.now() - disconnectTimeMs >= COMING_BACK_DURATION_MS);
    }

    get isSomeoneComingBack() {
        return Object.values(this.players).some(player => !player.connected && !this.isGone(player));
    }

    // when everyone loses their connection at once, they don't all get it back at the same time
    expectEveryoneBack() {
        for (const player of Object.values(this.players)) {
            if (!player.connected) {
                this.disconnectTimesMs.set(player, Date.now());
            }
        }
    }

    // everyone who left while we were in the middle of something can finally go
    private deleteQueuedPlayers() {
        for (const [playerID, player] of Object.entries(this.players)) {
            if (player.queuedForDeletion) {
                delete this.players[playerID];
            }
        }
    }

    getConnectedPlayerIDs(): SocketID[] {
        return this.findPlayerIDs(player => player.connected);
    }

    // everyone who's here, except for the bots
    getConnectedPeopleIDs(): SocketID[] {
        return this.findPlayerIDs(player => player.connected && !player.botLevel);
    }

    getSolventPlayerIDs(): SocketID[] {
        return this.findPlayerIDs(player => player.score > 0 && !player.removed);
    }

    // everyone who's still in this game, whether they're connected or not
    getRemainingPlayerIDs(): SocketID[] {
        return this.findPlayerIDs(player => !player.removed);
    }

    private findPlayerIDs(condition: (player: Player) => boolean): SocketID[] {
        return Object.entries(this.players)
            .filter(([_, player]) => condition(player))
            .map(([playerID]) => playerID);
    }

    setPlayersIdle() {
        Object.values(this.players).forEach(player => player.setIdle());
    }

    resetPlayerSubmissions() {
        Object.values(this.players).forEach(player => player.resetSubmission());
    }

    clearPlayerResponses() {
        Object.values(this.players).forEach(player => player.clearResponses());
    }

    clearPlayerClueDecisions() {
        Object.values(this.players).forEach(player => player.clearClueDecision());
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

        if (!player || player.score === prevScore) {
            return;
        }

        this.updatePlayerPositionChanges(prevSortedPlayerIDs);

        // if this player happens to be wagering right now, their current wager limits and wager response should be updated with their updated score
        if (player.state === PlayerState.PromptWager) {
            this.updateWagerLimits(playerID);
            this.updateResponse(playerID, `${player.responses[PlayerResponseType.Wager]}`);
        }
    }

    adjustScore(playerID: SocketID, amount: number) {
        const player = this.players[playerID];
        if (player) {
            this.updateScores(playerID, () => (player.score += amount));
        }
    }

    updatePlayerPositionChanges(prevSortedPlayerIDs: string[]) {
        const newSortedPlayerIDs = getSortedSessionPlayerIDs(this.players);

        for (const playerID of newSortedPlayerIDs) {
            const player = this.players[playerID];
            if (!player) {
                continue;
            }

            const prevPosition = prevSortedPlayerIDs.indexOf(playerID);
            const newPosition = newSortedPlayerIDs.indexOf(playerID);

            if (prevPosition >= 0) {
                player.positionChange = prevPosition - newPosition;
            } else {
                player.positionChange = 0;
            }
        }
    }

    updateWagerLimits(responderID: SocketID) {
        const responder = this.players[responderID];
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
        return this.triviaGame?.rounds[this.roundIndex];
    }

    getReadingCategory() {
        return this.getCurrentRound()?.categories[this.readingCategoryIndex];
    }

    getCurrentCategory() {
        return this.getCurrentRound()?.categories[this.categoryIndex];
    }

    getCurrentClue() {
        return this.getCurrentCategory()?.clues[this.clueIndex];
    }

    isFinalRound() {
        if (!this.triviaGame) {
            return false;
        }

        return this.roundIndex === this.triviaGame.rounds.length - 1;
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
        } else {
            this.deleteQueuedPlayers();
            this.roundIndex++;
        }
    }

    // nobody's in the lead if there's a tie for first
    getCurrentLeader() {
        const [first, second] = getSortedSessionPlayers(this.players)
            .map(([_, player]) => player)
            .filter(player => !player.removed);

        return first?.score === second?.score ? undefined : first;
    }

    getLowestScorePlayerID(): SocketID {
        const connected = Object.entries(this.players).filter(([, player]) => player.connected);
        if (!connected.length) {
            return "";
        }

        // everyone starts at zero. going by scoreboard order would give the last name in the alphabet the first pick every time
        const lowestScore = Math.min(...connected.map(([, player]) => player.score));
        return getRandomChoice(connected.filter(([, player]) => player.score === lowestScore))[0];
    }

    endGame() {
        this.state = SessionState.GameOver;
        this.gameOverTimeMs = Date.now();
        this.setPlayersIdle();

        // someone who was removed can't win
        for (const [playerID, player] of Object.entries(this.players)) {
            if (player.removed) {
                delete this.players[playerID];
            }
        }

        this.promptGameStarter();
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
        this.isClueLive = false;

        this.deleteQueuedPlayers();

        this.currentResponderIDs = [];
        this.previousResponderIDs = [];
    }

    promptClueSelection(promptLowestScorePlayer: boolean = false) {
        this.state = SessionState.PromptClueSelection;
        this.waitingPicker = undefined;
        this.updateClueSelector(promptLowestScorePlayer);

        // make sure we actually have a clue selector. if we don't: that probably means there are no connected players right now
        const clueSelector = this.players[this.clueSelectorID];
        if (clueSelector) {
            clueSelector.state = PlayerState.PromptClueSelection;
        }
    }

    // a phone might be back in a moment. if nobody else is here, even the bots can wait
    replaceMissingClueSelector() {
        const selector = this.players[this.clueSelectorID];
        if (!this.isWaitingForClueSelection || (selector && !this.isGone(selector)) || !this.getConnectedPeopleIDs().length) {
            return false;
        }

        this.resetClueSelection();
        this.promptClueSelection(this.isFirstClueSelection());
        return true;
    }

    // give the next person in line a turn to pick. returns false if there isn't one
    passClueSelection() {
        if (!this.isWaitingForClueSelection || this.isSolo) {
            return false;
        }

        // bots shouldn't play on without anyone
        const peopleIDs = this.getConnectedPeopleIDs();
        const nextPlayerID = peopleIDs[(peopleIDs.indexOf(this.clueSelectorID) + 1) % peopleIDs.length];
        const nextPlayer = nextPlayerID && this.players[nextPlayerID];

        if (!nextPlayer || nextPlayerID === this.clueSelectorID) {
            return false;
        }

        const clueSelector = this.players[this.clueSelectorID];
        clueSelector?.setIdle();

        this.previousClueSelectorClientID = clueSelector?.clientID ?? "";
        this.clueSelectorID = nextPlayerID;
        nextPlayer.state = PlayerState.PromptClueSelection;
        return true;
    }

    updateClueSelector(promptLowestScorePlayer: boolean = false) {
        // the winner's connection might have dropped while everyone was looking at the answer
        const previousCorrectResponderIDs = this.findPlayerIDs(player => {
            if (this.isGone(player) || !player.clueDecisionInfo) {
                return false;
            }

            if (player.clueDecisionInfo.clue.id === this.getCurrentClue()?.id) {
                return player.clueDecisionInfo.decision === TriviaClueDecision.Correct;
            }

            return false;
        });

        this.previousClueSelectorClientID = this.players[this.clueSelectorID]?.clientID ?? "";

        // a new round is starting, we need to set the clue selector to be the player with the lowest value
        if (promptLowestScorePlayer) {
            this.clueSelectorID = this.getLowestScorePlayerID();
        }
        // otherwise, give the pick to someone who got the previous clue right
        // in most cases, there will be exactly one previous correct responder but if there are multiple, choose one of them randomly
        else if (previousCorrectResponderIDs.length > 0) {
            this.clueSelectorID = getRandomChoice(previousCorrectResponderIDs);
        }

        const selector = this.players[this.clueSelectorID];
        if (!selector || this.isGone(selector)) {
            const connected = this.getConnectedPlayerIDs();
            this.clueSelectorID = connected.length ? getRandomChoice(connected) : "";
        }
    }

    get isWaitingForClueSelection() {
        return this.state === SessionState.PromptClueSelection && this.currentAnnouncement === undefined;
    }

    // clue selections come straight from a client, so don't trust that it's the right player, at the right time, choosing a clue that's still available
    canSelectClue(playerID: SocketID, categoryIndex: number, clueIndex: number) {
        if (!this.isWaitingForClueSelection || this.isPaused) {
            return false;
        }

        if (playerID !== this.clueSelectorID || !this.players[playerID]?.connected || this.players[playerID].state !== PlayerState.PromptClueSelection) {
            return false;
        }

        if (!Number.isInteger(categoryIndex) || !Number.isInteger(clueIndex)) {
            return false;
        }

        const clue = this.getCurrentRound()?.categories[categoryIndex]?.clues[clueIndex];
        return !!clue && !clue.completed;
    }

    selectClue(categoryIndex: number, clueIndex: number) {
        this.isReviewingAnswer = false;
        this.clearPlayerClueDecisions();
        this.appealingResponder = undefined;
        this.reactions.startClue(this.players);

        this.categoryIndex = categoryIndex;
        this.clueIndex = clueIndex;

        const currentRound = this.getCurrentRound();
        if (!currentRound) {
            return;
        }

        currentRound.setClueCompleted(categoryIndex, clueIndex);
        this.isClueLive = true;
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

    displayTossupClue(openTimeMs?: number, isScheduled?: boolean) {
        this.state = SessionState.ClueTossup;
        this.buzzPlayerIDs = [];
        this.buzzReactionTimesMs = {};
        this.spotlightResponderID = "";

        for (const [playerID, player] of Object.entries(this.players)) {
            // players may only respond to each clue once
            if (this.previousResponderIDs.includes(playerID)) {
                player.setIdle();
            } else {
                player.state = PlayerState.PromptBuzz;
            }
        }

        if (!isScheduled) {
            this.scheduleBuzzWindow(openTimeMs);
        }
    }

    scheduleBuzzWindow(openTimeMs?: number) {
        const potentialResponderIDs = Object.keys(this.players).filter(
            playerID => this.players[playerID]?.connected && !this.previousResponderIDs.includes(playerID)
        );

        const durationMs = (this.triviaGame?.settings.buzzWindowDurationSec || 0) * 1000;
        this.actionWindow.schedule(SessionTimeoutType.BuzzWindow, durationMs, potentialResponderIDs, openTimeMs);
    }

    canBuzz(playerID: SocketID) {
        return (
            !this.isPaused &&
            this.state === SessionState.ClueTossup &&
            this.actionWindow.isOpenForBuzzing &&
            this.players[playerID]?.state === PlayerState.PromptBuzz
        );
    }

    hasBuzzed(playerID: SocketID) {
        return this.state === SessionState.ClueTossup && this.buzzPlayerIDs.includes(playerID);
    }

    buzz(playerID: SocketID, claimedReactionTimeMs?: unknown) {
        const player = this.players[playerID];
        if (!player) {
            return;
        }

        if (!this.buzzPlayerIDs.includes(playerID)) {
            this.buzzPlayerIDs.push(playerID);

            const reactionTimeMs = this.actionWindow.getReactionTimeMs(playerID, claimedReactionTimeMs);
            this.buzzReactionTimesMs[playerID] = reactionTimeMs;
            debugLog(LogCategory.Buzz, `${player.name} buzzed in after ${Math.round(reactionTimeMs)}ms!`, LogVerbosity.Verbose);
        }

        player.setIdle();
    }

    // the fastest player wins. if it was too close to call, it's a weighted draw between everyone who was that close
    getFinalBuzzPlayerID(): SocketID | undefined {
        this.buzzPlayerIDs = this.buzzPlayerIDs.filter(playerID => this.players[playerID]?.connected);

        // everyone who buzzed in has disconnected since then
        if (!this.buzzPlayerIDs.length) {
            return undefined;
        }

        const getReactionTimeMs = (playerID: SocketID) => this.buzzReactionTimesMs[playerID] ?? Infinity;
        const fastestReactionTimeMs = Math.min(...this.buzzPlayerIDs.map(getReactionTimeMs));
        const tiedPlayerIDs = this.buzzPlayerIDs.filter(playerID => getReactionTimeMs(playerID) - fastestReactionTimeMs <= BUZZ_TIE_MARGIN_MS);

        const finalBuzzPlayerID = getWeightedRandomKey(
            Object.fromEntries(tiedPlayerIDs.map(playerID => [playerID, this.players[playerID]?.tossupWeight ?? 0]))
        );

        debugLog(LogCategory.Buzz, `${this.players[finalBuzzPlayerID]?.name} was chosen to respond!`, LogVerbosity.Verbose);

        // this wasn't a tossup if one player was clearly the fastest
        if (tiedPlayerIDs.length > 1) {
            for (const buzzPlayerID of tiedPlayerIDs) {
                const buzzPlayer = this.players[buzzPlayerID];
                if (!buzzPlayer) {
                    continue;
                }

                // the chosen player will be half as likely to win the next tossup they're part of
                // all of the non-chosen players are twice as likely to win the next tossup they're each a part of

                const weightModifier = buzzPlayerID === finalBuzzPlayerID ? 0.5 : 2;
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

        for (const responderID of responderIDs) {
            const responder = this.players[responderID];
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
        if (responseType === PlayerResponseType.Clue && this.getCurrentClue()?.bonus === TriviaClueBonus.AllWager) {
            for (const [playerID, player] of Object.entries(this.players)) {
                if (player.connected && !this.currentResponderIDs.includes(playerID)) {
                    player.playingAlong = true;
                    player.state = PlayerState.PromptClueResponse;
                }
            }
        }

        const connectedResponderIDs = this.getPromptedPlayerIDs().filter(playerID => this.players[playerID]?.connected);
        this.actionWindow.schedule(SessionTimeoutType.ResponseWindow, this.getResponseWindowDurationMs(), connectedResponderIDs);

        const [firstResponderID, ...otherResponderIDs] = this.currentResponderIDs;
        const isOnlyResponder = !this.getCurrentClue()?.isAllPlayClue() && !otherResponderIDs.length;
        this.spotlightResponderID = (isOnlyResponder && firstResponderID) || "";
    }

    updateResponse(responderID: SocketID, response: string) {
        const responder = this.players[responderID];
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
                    let wager = parseInt(response, 10);

                    if (Number.isNaN(wager)) {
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

        return (
            (this.state === SessionState.ClueResponse && playerState === PlayerState.PromptClueResponse) ||
            (this.state === SessionState.WagerResponse && playerState === PlayerState.PromptWager)
        );
    }

    submitResponse(responderID: SocketID) {
        const responder = this.players[responderID];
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
        const playAlongPlayerIDs = this.state === SessionState.ClueResponse ? this.findPlayerIDs(player => player.playingAlong) : [];
        return [...this.currentResponderIDs, ...playAlongPlayerIDs];
    }

    // is there anyone who could still respond? they might've left, or maybe nobody was asked to begin with
    get isAnyoneResponding() {
        return this.getPromptedPlayerIDs().some(playerID => this.isStillPlaying(playerID));
    }

    // how many responders we're waiting on in total. ignores anyone who's gone without submitting a response
    getNumActiveResponders() {
        return this.getPromptedPlayerIDs().filter(responderID => {
            const responder = this.players[responderID];
            return responder && (responder.submitted || !this.isGone(responder));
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
        this.currentResponderIDs = getSortedSessionPlayerIDs(this.players)
            .reverse()
            .filter(playerID => this.currentResponderIDs.includes(playerID));
    }

    // returns the final decision, because it might not be the one that was asked for
    ruleOnResponse(responderID: SocketID, decision: TriviaClueDecision) {
        const responder = this.players[responderID];
        const category = this.getCurrentCategory();
        const clue = this.getCurrentClue();

        if (responder && category && clue) {
            this.updateScores(responderID, () => (decision = rule(responder, category, clue, decision)));
        }

        return decision;
    }

    // returns true if the decision was successfully reversed
    voteToReverseDecision(voterID: SocketID, responderID: SocketID) {
        if (canVoteToReverseRuling(this.players, voterID, responderID)) {
            this.appealingResponder = this.players[responderID];
        }

        let didReverse = false;
        this.updateScores(responderID, () => (didReverse = voteToReverseRuling(this.players, voterID, responderID)));

        return didReverse;
    }

    // someone who hadn't voted is gone, so the votes that we already have might be enough now. returns whoever's ruling was reversed
    recountReversalVotes(): SocketID | undefined {
        const responderID = this.appealingResponder && this.getPlayerID(this.appealingResponder);
        if (!responderID) {
            return undefined;
        }

        let didReverse = false;
        this.updateScores(responderID, () => (didReverse = recountReversalVotes(this.players, responderID)));

        return didReverse ? responderID : undefined;
    }

    // the host overturned this player's ruling, or changed their mind about it. returns true if anything changed
    overturnRuling(responderID: SocketID, clueID: number) {
        const responder = this.players[responderID];
        if (!responder) {
            return false;
        }

        let didOverturn = false;
        this.updateScores(responderID, () => (didOverturn = overturnRuling(responder, clueID)));

        // an earlier ruling doesn't have anything to do with what's on screen now
        if (didOverturn && responder.clueDecisionInfo?.clue.id === clueID) {
            // everyone should hear about this, unless it's back to how it was
            this.appealingResponder = responder.clueDecisionInfo.isReversal ? responder : undefined;
        }

        return didOverturn;
    }

    // the decision that players are voting on, if there is one
    getAppeal() {
        // other players might still get to answer this clue, in which case the answer is a secret
        const isClueLive = this.state >= SessionState.ReadingClueSelection && this.state <= SessionState.ReadingClueDecision && !this.displayingCorrectAnswer;

        const responderID = this.appealingResponder && this.getPlayerID(this.appealingResponder);

        return (
            this.appealingResponder && getAppeal(this.players, this.appealingResponder, getSameResponderIDs(this.players, responderID ?? "").length, isClueLive)
        );
    }
}
