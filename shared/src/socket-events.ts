import type { AudioType, VoiceType } from "./audio-constants";
import type { BotLevel, SoloSetup } from "./bots";
import type { PlayersUpdate } from "./player-updates";
import type {
    AttemptReconnectResult,
    ClueAppeal,
    PauseReason,
    PlayerResponses,
    PlayerSignatures,
    SessionAnnouncement,
    SessionState,
    SessionTimeoutType,
    SignaturePath,
    SocketID
} from "./session-constants";
import type { CheatSocket, ClientSocket, HostServerSocket, HostSocket, PlayerSocket, ServerSocket, ServerSocketMessage } from "./socket-constants";
import type { TriviaClue, TriviaRound } from "./trivia-game";
import type { TriviaGameSettings, TriviaGameSettingsPreset } from "./trivia-game-settings";
import type { Serialized } from "./utils";

// what every socket message carries. both sides are checked against these, so neither of them can change a message without the other one noticing

// undefined turns into null on its way through a socket
type Nullable<T> = T | null | undefined;

export interface ServerToClientEvents {
    [ServerSocket.EnableDebugMode]: () => void;
    [ServerSocket.UpdateSpectatorStatus]: (isSpectator: boolean) => void;
    [ServerSocket.UpdateSoloStatus]: (isSolo: boolean) => void;
    [ServerSocket.UpdateBigScreenStatus]: (hasBigScreen: boolean) => void;
    [ServerSocket.Message]: (message: ServerSocketMessage) => void;
    [ServerSocket.CancelGame]: (serverCrashed?: boolean) => void;
    [ServerSocket.UpdateSessionName]: (sessionName: string) => void;
    [ServerSocket.UpdateSession]: (players: PlayersUpdate, state: SessionState, spotlightResponderID: SocketID, responseWindowID: string) => void;
    [ServerSocket.UpdatePlayerSignatures]: (signatures: PlayerSignatures) => void;
    [ServerSocket.UpdateTriviaRound]: (triviaRound: Nullable<Serialized<TriviaRound>>) => void;
    [ServerSocket.UpdateTriviaClue]: (categoryIndex: number, clueIndex: number, clue: Serialized<TriviaClue>) => void;
    [ServerSocket.SelectClue]: (categoryIndex: number, clueIndex: number) => void;
    [ServerSocket.StartTimeout]: (type: SessionTimeoutType, openTimeMs: number, closeTimeMs: number, windowID: string) => void;
    [ServerSocket.StopTimeout]: () => void;
    [ServerSocket.UpdatePaused]: (pauseReason: Nullable<PauseReason>) => void;
    [ServerSocket.RemovedFromGame]: () => void;
    // the same browser has this game open in another tab, and that one's playing now
    [ServerSocket.OpenedElsewhere]: () => void;
    [ServerSocket.NudgeClueSelector]: () => void;
    // whoever already picked the next clue, while it waits for a vote
    [ServerSocket.UpdateWaitingPicker]: (playerID: Nullable<SocketID>) => void;

    [HostServerSocket.UpdateGameSettingsPreset]: (preset: TriviaGameSettingsPreset) => void;
    // only if the preset is custom. every client already knows what the other ones are
    [HostServerSocket.UpdateCustomGameSettings]: (gameSettings: Nullable<Serialized<TriviaGameSettings>>) => void;
    [HostServerSocket.UpdateClueYearRange]: (minClueYear: number, maxClueYear: number) => void;
    [HostServerSocket.UpdateGamePreview]: (categoryNames: Nullable<string[]>) => void;
    [HostServerSocket.UpdateTestCluesStatus]: (isUsingTestClues: boolean) => void;
    [HostServerSocket.UpdateReadingCategoryIndex]: (categoryIndex: number) => void;
    [HostServerSocket.UpdateVoiceType]: (voiceType: VoiceType, modernVoicesDisabled: boolean) => void;
    [HostServerSocket.UpdateVoiceSpeed]: (voiceSpeed: number) => void;
    [HostServerSocket.PlayAudio]: (audioType: AudioType) => void;
    [HostServerSocket.PlayVoice]: (voiceType: VoiceType, voiceLine: string, streamAudio?: boolean, voiceSpeed?: number) => void;
    [HostServerSocket.ShowAnnouncement]: (announcement: SessionAnnouncement, voiceLine?: string) => void;
    [HostServerSocket.HideAnnouncement]: (forceHide: boolean) => void;
    [HostServerSocket.UpdateNumSubmittedResponders]: (numSubmittedResponders: number, numResponders: number) => void;
    [HostServerSocket.UpdatePlayerResponses]: (playerID: SocketID, responses: PlayerResponses) => void;
    [HostServerSocket.RevealClueDecision]: (showCorrectAnswer: boolean) => void;
    [HostServerSocket.PracticeBuzz]: (playerID: SocketID) => void;
    [HostServerSocket.UpdateAppeal]: (appeal: Nullable<ClueAppeal>) => void;
}

// the same browser can have a player tab and a big screen in the same session
export type ReturningClient = { clientID: string; role: "host" | "player" };

export interface ClientToServerEvents extends Record<CheatSocket, () => void> {
    [ClientSocket.AttemptReconnect]: (sessionName: string, identity: ReturningClient, callback: (result: AttemptReconnectResult) => void) => void;
    [ClientSocket.AttemptReturn]: (sessionName: string, identity: ReturningClient, callback: (result: AttemptReconnectResult) => void) => void;
    [ClientSocket.SyncClock]: (callback: (serverTimeMs: number) => void) => void;

    [HostSocket.Connect]: (clientID: string) => void;
    // one device is both the big screen and the player, so this does everything from creating a session to starting its game
    [HostSocket.StartSolo]: (clientID: string, playerName: string, setup: SoloSetup, callback: (success: boolean) => void) => void;
    // a game that's only played on phones. whoever creates it is its first player
    [HostSocket.CreatePhoneGame]: (
        clientID: string,
        playerName: string,
        voiceSpeed: number,
        callback: (success: boolean, errorMessage?: string) => void
    ) => void;
    [HostSocket.UpdateGameSettingsPreset]: (preset: TriviaGameSettingsPreset) => void;
    [HostSocket.UpdateClueYearRange]: (minClueYear: number, maxClueYear: number) => void;
    [HostSocket.UpdateVoiceType]: (voiceType: VoiceType) => void;
    [HostSocket.UpdateVoiceSpeed]: (voiceSpeed: number) => void;
    [HostSocket.UpdateVoiceDuration]: (voiceLine: string, durationSec: number) => void;
    [HostSocket.CheckSessionName]: (sessionName: string, callback: (exists: boolean) => void) => void;
    [HostSocket.AttemptSpectate]: (sessionName: string, clientID: string, callback: (success: boolean, errorMessage?: string) => void) => void;
    [HostSocket.LeaveSession]: (callback: () => void) => void;
    [HostSocket.GenerateCustomGame]: (gameSettings: Serialized<TriviaGameSettings>, callback: (success: boolean) => void) => void;
    [HostSocket.GenerateGamePreview]: () => void;
    [HostSocket.StartGame]: (callback: (success: boolean) => void) => void;
    [HostSocket.PlayAgain]: () => void;
    [HostSocket.UpdatePaused]: (isPaused: boolean) => void;
    [HostSocket.UpdateReviewingAnswer]: (isReviewingAnswer: boolean) => void;
    // what was on screen when they tapped it, in case the game has moved on since then
    [HostSocket.SkipAhead]: (sessionState: SessionState, announcement: Nullable<SessionAnnouncement>) => void;
    [HostSocket.AddBot]: (level: BotLevel) => void;
    [HostSocket.RemovePlayer]: (playerID: SocketID) => void;
    // clueID is whichever clue the host was looking at, in case the game has moved on since then
    [HostSocket.OverturnRuling]: (playerID: SocketID, clueID: number) => void;
    [HostSocket.AdjustScore]: (playerID: SocketID, amount: number) => void;

    [PlayerSocket.Connect]: (
        sessionName: string,
        clientID: string,
        playerName: string,
        callback: (resetSessionName: boolean, resetPlayerName: boolean, errorMessage?: string) => void
    ) => void;
    [PlayerSocket.LeaveSession]: (callback: () => void) => void;
    [PlayerSocket.UpdateSignature]: (imageBase64: string, canvasPath: SignaturePath[]) => void;
    [PlayerSocket.StartGame]: (callback: (success: boolean) => void) => void;
    [PlayerSocket.PlayAgain]: () => void;
    [PlayerSocket.SelectClue]: (categoryIndex: number, clueIndex: number) => void;
    [PlayerSocket.PracticeBuzz]: () => void;
    // how long it took them to buzz in once the buzzers were open, as far as they could tell
    [PlayerSocket.Buzz]: (reactionTimeMs: number | undefined, callback: (wasReceived: boolean) => void) => void;
    [PlayerSocket.UpdateResponse]: (response: string, windowID: string) => void;
    [PlayerSocket.SubmitResponse]: (response: string, windowID: string) => void;
    [PlayerSocket.VoteToReverseDecision]: (responderID: SocketID) => void;
    [PlayerSocket.ResponseWindowArrived]: (type: SessionTimeoutType, windowID: string, slackMs: number) => void;
}

export type ServerEvent = keyof ServerToClientEvents;
export type ServerEventArgs<E extends ServerEvent> = Parameters<ServerToClientEvents[E]>;
export type ServerEventHandler<E extends ServerEvent> = (...args: ServerEventArgs<E>) => void;
export type ServerEventHandlers = { [E in ServerEvent]?: ServerEventHandler<E> };

type AnyFunction = (...args: never[]) => unknown;

// anyone can send us anything, no matter what our own clients would've sent. the server has to look at an argument before it gets to know what it is.
// callbacks keep their type because there's no way to check what one accepts. make sure that it's a function before calling it
type UntrustedArgs<Args extends unknown[]> = { [I in keyof Args]?: Args[I] extends AnyFunction ? Args[I] : unknown };

export type UntrustedEventArgs<E extends keyof ClientToServerEvents> = UntrustedArgs<Parameters<ClientToServerEvents[E]>>;

// the same messages, as they're seen by whoever is on the receiving end of them
export type UntrustedClientToServerEvents = { [E in keyof ClientToServerEvents]: (...args: UntrustedEventArgs<E>) => void };
