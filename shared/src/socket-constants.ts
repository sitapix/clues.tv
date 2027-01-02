// an older tab won't know how to update its board or lock in an answer
export const SOCKET_PROTOCOL_VERSION = "4";
export const RETRY_MESSAGE = "We couldn’t reach the game. Please try again";
export const UPDATE_MESSAGE = "Clues! has been updated. Refresh this page to keep playing";

// events whose names are specifically reserved by socket.io or built-in JS
// (this isn't an enum, because whoever reserved these is expecting the exact strings)
export const ReservedEvent = {
    Connect: "connect",
    ConnectError: "connect_error",
    Connection: "connection",
    Disconnect: "disconnect",
    JoinRoom: "join_room",
    VisibilityChange: "visibilitychange"
} as const;

// each enum below is a list of possible socket messages, labelled by their sender
// see socket-events.ts for what each of them carries

// messages that can be received by any client
export const ServerSocket = {
    EnableDebugMode: "server_enable_debug_mode",
    UpdateSpectatorStatus: "server_update_spectator_status",
    UpdateSoloStatus: "server_update_solo_status",
    UpdateBigScreenStatus: "server_update_big_screen_status",
    Message: "server_message",
    CancelGame: "server_cancel_game",
    UpdateSessionName: "server_update_session_name",
    UpdateSession: "server_update_session",
    UpdatePlayerSignatures: "server_update_player_signatures",
    UpdateTriviaRound: "server_update_trivia_round",
    UpdateTriviaClue: "server_update_trivia_clue",
    SelectClue: "server_select_clue",
    StartTimeout: "server_start_timeout",
    StopTimeout: "server_stop_timeout",
    UpdatePaused: "server_update_paused",
    RemovedFromGame: "server_removed_from_game",
    OpenedElsewhere: "server_opened_elsewhere",
    NudgeClueSelector: "server_nudge_clue_selector",
    UpdateWaitingPicker: "server_update_waiting_picker"
} as const;

export type ServerSocket = (typeof ServerSocket)[keyof typeof ServerSocket];

export const ClientSocket = {
    AttemptReconnect: "client_attempt_reconnect",
    // the same thing, but they just opened the site. they might not be here for that game at all
    AttemptReturn: "client_attempt_return",
    SyncClock: "client_sync_clock"
} as const;

export type ClientSocket = (typeof ClientSocket)[keyof typeof ClientSocket];

export const HostSocket = {
    Connect: "host_connect",
    StartSolo: "host_start_solo",
    CreatePhoneGame: "host_create_phone_game",
    UpdateGameSettingsPreset: "host_update_game_settings_preset",
    UpdateClueYearRange: "host_update_clue_year_range",
    UpdateVoiceType: "host_update_voice_type",
    UpdateVoiceSpeed: "host_update_voice_speed",
    UpdateVoiceDuration: "host_update_voice_duration",
    CheckSessionName: "host_check_session_name",
    AttemptSpectate: "host_attempt_spectate",
    LeaveSession: "host_leave_session",
    GenerateCustomGame: "host_generate_custom_game",
    GenerateGamePreview: "host_generate_game_preview",
    StartGame: "host_start_game",
    PlayAgain: "host_play_again",
    UpdatePaused: "host_update_paused",
    UpdateReviewingAnswer: "host_update_reviewing_answer",
    SkipAhead: "host_skip_ahead",
    AddBot: "host_add_bot",
    RemovePlayer: "host_remove_player",
    OverturnRuling: "host_overturn_ruling",
    AdjustScore: "host_adjust_score"
} as const;

export type HostSocket = (typeof HostSocket)[keyof typeof HostSocket];

export const HostServerSocket = {
    UpdateGameSettingsPreset: "host_server_update_game_settings_preset",
    UpdateCustomGameSettings: "host_server_update_custom_game_settings",
    UpdateClueYearRange: "host_server_update_clue_year_range",
    UpdateGamePreview: "host_server_update_game_preview",
    UpdateTestCluesStatus: "host_server_update_test_clues_status",
    UpdateReadingCategoryIndex: "host_server_update_reading_category_index",
    UpdateVoiceType: "host_server_update_voice_type",
    UpdateVoiceSpeed: "host_server_update_voice_speed",
    PlayAudio: "host_server_play_audio",
    PlayVoice: "host_server_play_voice",
    ShowAnnouncement: "host_server_show_announcement",
    HideAnnouncement: "host_server_hide_announcement",
    UpdateNumSubmittedResponders: "host_server_update_num_submitted_responders",
    UpdatePlayerResponses: "host_server_update_player_responses",
    RevealClueDecision: "host_server_reveal_clue_decision",
    PracticeBuzz: "host_server_practice_buzz",
    UpdateAppeal: "host_server_update_appeal"
} as const;

export type HostServerSocket = (typeof HostServerSocket)[keyof typeof HostServerSocket];

export const PlayerSocket = {
    Connect: "player_connect",
    LeaveSession: "player_leave_session",
    UpdateSignature: "player_update_signature",
    StartGame: "player_start_game",
    PlayAgain: "player_play_again",
    SelectClue: "player_select_clue",
    PracticeBuzz: "player_practice_buzz",
    Buzz: "player_buzz",
    UpdateResponse: "player_update_response",
    SubmitResponse: "player_submit_response",
    VoteToReverseDecision: "player_vote_to_reverse_decision",
    ResponseWindowArrived: "player_response_window_arrived"
} as const;

export type PlayerSocket = (typeof PlayerSocket)[keyof typeof PlayerSocket];

export class ServerSocketMessage {
    message: string;
    isError: boolean;

    constructor(message: string, isError: boolean = false) {
        this.message = message;
        this.isError = isError;
    }
}

export const CheatSocket = {
    AddMoney: "cheat_add_money",
    SubtractMoney: "cheat_subtract_money",
    SkipToEndOfRound1: "cheat_skip_to_end_of_round_1",
    SkipToRound2: "cheat_skip_to_round_2",
    SkipToEndOfRound2: "cheat_skip_to_end_of_round_2",
    SkipToRound3: "cheat_skip_to_round_3",
    SkipCategoryNames: "cheat_skip_category_names",
    SkipTimeout: "cheat_skip_timeout"
} as const;

export type CheatSocket = (typeof CheatSocket)[keyof typeof CheatSocket];
