import type { BotLevel } from "./bots";
import { TriviaClueDecisionInfo } from "./trivia-game";
import type { Serialized } from "./utils";

export const SessionState = {
    Lobby: 0,
    ReadingCategoryNames: 1,
    PromptClueSelection: 2,
    ReadingClueSelection: 3,
    ReadingClue: 4,
    ClueTossup: 5,
    ClueResponse: 6,
    WagerResponse: 7,
    WaitingForClueDecision: 8,
    ReadingClueDecision: 9,
    GameOver: 10
} as const;

export type SessionState = (typeof SessionState)[keyof typeof SessionState];

export const SessionTimeoutType = {
    ReadingCategoryName: 0,
    Announcement: 1,
    ReadingClueSelection: 2,
    ReadingClue: 3,
    BuzzWindow: 4,
    TossupWindow: 5,
    ResponseWindow: 6,
    ReadingClueDecision: 7,
    ClueSelectionNudge: 8,
    ReversalVote: 9
} as const;

export type SessionTimeoutType = (typeof SessionTimeoutType)[keyof typeof SessionTimeoutType];

// a busy phone can take a few frames to show red. this is part of the server's allowance for a late buzz
export const BUZZ_TIMING_SLACK_MS = 100;

export const SessionAnnouncement = {
    StartGame: 0,
    ClueBonusWager: 1,
    ClueBonusAllWager: 2,
    ClueBonusAllPlay: 3,
    FinalClue: 4,
    StartRound: 5,
    StartFinalRound: 6,
    GameOver: 7
} as const;

export type SessionAnnouncement = (typeof SessionAnnouncement)[keyof typeof SessionAnnouncement];

// a game can be paused for more than one reason at a time, and it only resumes once none of them are left
export const PauseReason = {
    HostDisconnected: "host_disconnected",
    // the server had to start over from its last checkpoint, and it's waiting for everyone to come back
    Restarting: "restarting",
    Manual: "manual"
} as const;

export type PauseReason = (typeof PauseReason)[keyof typeof PauseReason];

// a decision that players are voting to overturn, as it's shown on the big screen
export interface ClueAppeal {
    playerName: string;
    numOthers: number; // everyone else who said the same thing, and is part of the same vote
    response: string;
    correctAnswer?: string | undefined; // left out if someone else might still get to answer
    wasRuledCorrect: boolean;
    isOverturned: boolean;
    numVotes: number;
    numVotesNeeded: number;
}

export const AttemptReconnectResult = {
    StaleSession: 0, // cached session no longer exists
    InvalidClientID: 1, // cached session exists but there's no data for this client ID
    AlreadyConnected: 2,
    HostSuccess: 3,
    PlayerSuccess: 4
} as const;

export type AttemptReconnectResult = (typeof AttemptReconnectResult)[keyof typeof AttemptReconnectResult];

export const PlayerState = {
    Idle: 0,
    PromptStartGame: 1,
    PromptClueSelection: 2,
    PromptBuzz: 3,
    PromptClueResponse: 4,
    PromptWager: 5
} as const;

export type PlayerState = (typeof PlayerState)[keyof typeof PlayerState];

export const PlayerResponseType = {
    Clue: 0,
    Wager: 1
} as const;

export type PlayerResponseType = (typeof PlayerResponseType)[keyof typeof PlayerResponseType];

// how much of a player's final response everyone else has seen so far. their decision comes after all of this
export const FinalRevealStage = {
    Hidden: 0,
    Wager: 1,
    Response: 2
} as const;

export type FinalRevealStage = (typeof FinalRevealStage)[keyof typeof FinalRevealStage];

// any longer than this and it wouldn't fit on the big screen
export const MAX_CLUE_RESPONSE_LENGTH = 50;

export interface PlayerResponses {
    [PlayerResponseType.Clue]: string;
    [PlayerResponseType.Wager]: number;
}

// an image is encoded as text, so this is around 220 KB
export const MAX_SIGNATURE_IMAGE_LENGTH = 300 * 1000;
export const MAX_SIGNATURE_PATHS = 1000;

// one stroke of a signature, in the same format as react-sketch-canvas
export interface SignaturePath {
    readonly paths: { readonly x: number; readonly y: number }[];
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
    state: PlayerState = PlayerState.Idle;
    score = 0;
    tossupWeight = 1;
    positionChange = 0;
    minWager = 0;
    maxWager = 0;
    responses = createEmptyResponses();
    submitted = false;
    decided = false;
    finalRevealStage: FinalRevealStage = FinalRevealStage.Hidden;
    clueDecisionInfo: TriviaClueDecisionInfo | undefined;
    // their latest ruling from before the current clue. the host can still change their mind about it
    previousClueDecisionInfo: TriviaClueDecisionInfo | undefined;
    queuedForDeletion = false;
    // the host removed this player. their score stays on the board until the game is over
    removed = false;
    // this player has nothing to wager on the final clue, but they get to answer it for fun
    playingAlong = false;
    playedAlongCorrectly = false;

    constructor(
        public clientID: string,
        public name: string,
        // only computer players have one of these
        public botLevel?: BotLevel | undefined
    ) {}

    static clone(source: Serialized<Player>): Player {
        return Object.assign(new Player(source.clientID, source.name, source.botLevel), source, {
            signatureCanvasPath: structuredClone(source.signatureCanvasPath),
            clueDecisionInfo: source.clueDecisionInfo && TriviaClueDecisionInfo.clone(source.clueDecisionInfo),
            previousClueDecisionInfo: source.previousClueDecisionInfo && TriviaClueDecisionInfo.clone(source.previousClueDecisionInfo)
        });
    }

    reset() {
        this.setIdle();
        this.score = 0;
        this.tossupWeight = 1;
        this.positionChange = 0;
        this.minWager = 0;
        this.maxWager = 0;
        this.clearResponses();
        this.clueDecisionInfo = undefined;
        this.previousClueDecisionInfo = undefined;
        this.queuedForDeletion = false;
        this.removed = false;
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
        this.previousClueDecisionInfo = this.clueDecisionInfo ?? this.previousClueDecisionInfo;
        this.clueDecisionInfo = undefined;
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
    return Object.entries(sessionPlayers).sort(([_a, a], [_b, b]) => b.score - a.score || a.name.localeCompare(b.name));
}

export function getSortedSessionPlayerIDs(sessionPlayers: SessionPlayers): SocketID[] {
    return getSortedSessionPlayers(sessionPlayers).map(([playerID]) => playerID);
}

export function cloneSessionPlayers(source: Record<SocketID, Serialized<Player>>): SessionPlayers {
    return Object.fromEntries(Object.entries(source).map(([playerID, player]) => [playerID, Player.clone(player)]));
}
