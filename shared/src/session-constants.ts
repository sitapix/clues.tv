
import { type ClaimedLeaderboardSpot, MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD } from "./leaderboard-constants";
import { TriviaClueDecisionInfo } from "./trivia-game";
import type { Serialized } from "./utils";

export enum SessionState {
    Lobby,
    ReadingCategoryNames,
    PromptClueSelection,
    ReadingClueSelection,
    ReadingClue,
    ClueTossup,
    ClueResponse,
    WagerResponse,
    WaitingForClueDecision,
    ReadingClueDecision,
    GameOver
}

export enum SessionTimeoutType {
    ReadingCategoryName,
    Announcement,
    ReadingClueSelection,
    ReadingClue,
    BuzzWindow,
    TossupWindow,
    ResponseWindow,
    ReadingClueDecision,
    ClueSelectionNudge
}

export enum SessionAnnouncement {
    StartGame,
    ClueBonusWager,
    ClueBonusAllWager,
    ClueBonusAllPlay,
    FinalClue,
    StartRound,
    StartFinalRound,
    GameOver
}

// a game can be paused for more than one reason at a time, and it only resumes once none of them are left
export enum PauseReason {
    HostDisconnected = "host_disconnected",
    Manual = "manual"
}

// a decision that players are voting to overturn, as it's shown on the big screen
export interface ClueAppeal {
    playerName: string;
    response: string;
    correctAnswer?: string | undefined; // left out if someone else might still get to answer
    wasRuledCorrect: boolean;
    isOverturned: boolean;
    numVotes: number;
    numVotesNeeded: number;
}

export enum AttemptReconnectResult {
    StaleSession, // cached session no longer exists
    InvalidClientID, // cached session exists but there's no data for this client ID
    AlreadyConnected,
    HostSuccess,
    PlayerSuccess
}

export enum PlayerState {
    Idle,
    PromptStartGame,
    PromptClueSelection,
    PromptBuzz,
    PromptClueResponse,
    PromptWager
}

export enum PlayerResponseType {
    Clue,
    Wager
}

// how much of a player's final response everyone else has seen so far. their decision comes after all of this
export enum FinalRevealStage {
    Hidden,
    Wager,
    Response
}

export interface PlayerResponses {
    [PlayerResponseType.Clue]: string,
    [PlayerResponseType.Wager]: number
}

// one stroke of a signature, in the same format as react-sketch-canvas
export interface SignaturePath {
    readonly paths: { readonly x: number, readonly y: number }[];
    readonly strokeWidth: number;
    readonly strokeColor: string;
    readonly drawMode: boolean;
    readonly startTimestamp?: number;
    readonly endTimestamp?: number;
}

function createEmptyResponses(): PlayerResponses {
    return {
        [PlayerResponseType.Clue]: "",
        [PlayerResponseType.Wager]: 0
    };
}

export class Player {
    signatureImageBase64 = "";
    signatureCanvasPath: SignaturePath[] = [];
    connected = true;
    state = PlayerState.Idle;
    score = 0;
    earnedReversalScore = 0;
    isLeaderboardGame?: boolean; // only filled in for clients
    tossupWeight = 1;
    positionChange = 0;
    minWager = 0;
    maxWager = 0;
    responses = createEmptyResponses();
    submitted = false;
    decided = false;
    finalRevealStage = FinalRevealStage.Hidden;
    clueDecisionInfo: TriviaClueDecisionInfo | undefined;
    queuedForDeletion = false;
    // the host removed this player. their score stays on the board until the game is over
    removed = false;
    // this player has nothing to wager on the final clue, but they get to answer it for fun
    playingAlong = false;
    playedAlongCorrectly = false;
    claimedLeaderboardSpot: ClaimedLeaderboardSpot | undefined;

    constructor(public clientID: string, public name: string) { }

    static clone(source: Serialized<Player>): Player {
        return Object.assign(new Player(source.clientID, source.name), source, {
            signatureCanvasPath: structuredClone(source.signatureCanvasPath),
            clueDecisionInfo: source.clueDecisionInfo && TriviaClueDecisionInfo.clone(source.clueDecisionInfo)
        });
    }

    reset() {
        this.setIdle();
        this.score = 0;
        this.earnedReversalScore = 0;
        this.tossupWeight = 1;
        this.positionChange = 0;
        this.minWager = 0;
        this.maxWager = 0;
        this.clearResponses();
        this.clearClueDecision();
        this.queuedForDeletion = false;
        this.removed = false;
        this.claimedLeaderboardSpot = undefined;
    }

    setIdle() {
        this.state = PlayerState.Idle;
    }

    // don't clear responses yet, because we want to persist them across multiple attempts of the same clue
    // instead, keep our responses but reset our data related to response submission
    resetSubmission() {
        this.submitted = false;
        this.decided = false;
    }

    clearResponses() {
        this.responses = createEmptyResponses();
        this.finalRevealStage = FinalRevealStage.Hidden;
        this.playingAlong = false;
        this.playedAlongCorrectly = false;
        this.resetSubmission();
    }

    clearClueDecision() {
        this.clueDecisionInfo = undefined;
    }

    qualifiesForLeaderboard() {
        return !this.removed && (this.score > 0) && (this.earnedReversalScore <= MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD);
    }
}

export class Host {
    clientID: string;
    connected: boolean;

    constructor(clientID: string) {
        this.clientID = clientID;
        this.connected = true;
    }
}

export type SocketID = string;

// signatures are by far the heaviest part of a player, and they almost never change. so they're sent seperately from the rest of the player's state
export interface PlayerSignature {
    imageBase64: string;
    canvasPath?: SignaturePath[]; // only sent to the player who drew it
}

export type PlayerSignatures = Record<SocketID, PlayerSignature>;
export type SessionHosts = Record<SocketID, Host>;
export type SessionPlayers = Record<SocketID, Player>;

export function getSortedSessionPlayers(sessionPlayers: SessionPlayers): [SocketID, Player][] {
    // sort players by score; break ties with alphabetical order
    return Object.entries(sessionPlayers).sort(([_a, a], [_b, b]) => (b.score - a.score) || a.name.localeCompare(b.name));
}

export function getSortedSessionPlayerIDs(sessionPlayers: SessionPlayers): SocketID[] {
    return getSortedSessionPlayers(sessionPlayers).map(([playerID]) => playerID);
}

export function cloneSessionPlayers(source: Record<SocketID, Serialized<Player>>): SessionPlayers {
    return Object.fromEntries(Object.entries(source).map(([playerID, player]) => [playerID, Player.clone(player)]));
}
