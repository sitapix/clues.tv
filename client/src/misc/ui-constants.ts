import { SessionAnnouncement, TriviaClueBonus, TriviaRoundType } from "clues-shared";

export const LocalStorageKey = {
    ClientID: "clientID",
    IsPlayer: "isPlayer",
    SessionName: "sessionName",
    LastPlayedTime: "lastPlayedTime",
    BackgroundTheme: "backgroundTheme",
    BackgroundParticles: "backgroundParticles",
    UIScale: "textSize",
    BigScreenUIScale: "bigScreenTextSize",
    // from when 100% was smaller (see saved-ui-scale.ts)
    OldUIScale: "uiScale",
    OldBigScreenUIScale: "bigScreenUIScale",
    ClassicVoiceURI: "classicVoiceURI",
    PlayerName: "playerName",
    KeyboardHeight: "keyboardHeight",
    Signature: "signature",
    SoloSetup: "soloSetup",
    SoloVoiceSpeed: "soloVoiceSpeed"
} as const;

export type LocalStorageKey = (typeof LocalStorageKey)[keyof typeof LocalStorageKey];

// what's in front of what. tokens.css says what each of these is for
export const Layer = {
    Bottom: "var(--layer-bottom)",
    Middle: "var(--layer-middle)",
    Top: "var(--layer-top)",
    Debug: "var(--layer-debug)",
    Message: "var(--layer-message)"
} as const;

export type Layer = (typeof Layer)[keyof typeof Layer];

export const SOURCE_CODE_LINK = "https://github.com/sitapix/clues.tv";
export const PATCH_NOTES_LINK = "https://github.com/sitapix/clues.tv/blob/main/documentation/patch-notes.md";

// one-off: how long the lights on the buzzer take. slow enough to follow along with and get ready, but everyone usually only hears about the buzzers a bit more than
// a second ahead of time, and a slow connection needs some of that (see ActionWindow.KNOWN_OPEN_LEAD_MS).
// the first ones come on while the host is still finishing the clue
export const BUZZER_COUNTDOWN_MS = 900;

// how long after the host's last word the buzzers open, when we know exactly when that is
export const BUZZER_OPEN_DELAY_MS = 200;

export const TRIVIA_ROUND_TYPE_DISPLAY_NAMES: Record<TriviaRoundType, string> = {
    [TriviaRoundType.Standard]: "Standard"
};

export const TRIVIA_CLUE_BONUS_DISPLAY_NAMES: Record<TriviaClueBonus, string> = {
    [TriviaClueBonus.None]: "None",
    [TriviaClueBonus.Wager]: "Wild Wager",
    [TriviaClueBonus.AllWager]: "Final wager",
    [TriviaClueBonus.AllPlay]: "All play"
};

export const TRIVIA_CLUE_BONUS_DESCRIPTIONS: Record<TriviaClueBonus, string> = {
    [TriviaClueBonus.None]: "A normal clue without any bonuses",
    [TriviaClueBonus.Wager]: "Whoever picks it wagers first",
    [TriviaClueBonus.AllWager]: "Everyone above $0 wagers first",
    [TriviaClueBonus.AllPlay]: "Everyone answers, and nobody loses money"
};

export const SESSION_ANNOUNCEMENT_MESSAGES: Record<SessionAnnouncement, string> = {
    [SessionAnnouncement.StartGame]: "Get ready!",
    [SessionAnnouncement.ClueBonusWager]: "Wild Wager!",
    [SessionAnnouncement.ClueBonusAllWager]: "Final Clue!",
    [SessionAnnouncement.ClueBonusAllPlay]: "All Play!",
    [SessionAnnouncement.FinalClue]: "Final clue of the round!",
    [SessionAnnouncement.StartRound]: "Double Trouble!",
    [SessionAnnouncement.StartFinalRound]: "Final round!",
    [SessionAnnouncement.GameOver]: "Game over!"
};

// what's different about whatever comes next. nobody should have to already know the rules, or to be listening
export const SESSION_ANNOUNCEMENT_DETAILS: Partial<Record<SessionAnnouncement, string>> = {
    [SessionAnnouncement.ClueBonusAllPlay]: "No buzzing. Everyone answers, and wrong guesses are free"
};

// todo: make the game settings presets use a list like this
