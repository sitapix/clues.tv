import {
    type ClueAppeal,
    cloneSessionPlayers,
    DEFAULT_VOICE_SPEED,
    HostServerSocket,
    DEFAULT_GAME_SETTINGS_PRESET,
    getPresetGameSettings,
    type PauseReason,
    Player,
    type PlayerSignatures,
    type ServerEventHandlers,
    ServerSocket,
    type SessionAnnouncement,
    type SessionPlayers,
    SessionState,
    type SocketID,
    TriviaClue,
    TriviaGameSettings,
    type TriviaGameSettingsPreset,
    TriviaRound,
    unpackPlayers,
    VoiceType
} from "clues-shared";

// everything this client knows about its session. every screen is drawn from one of these
export interface SessionSnapshot {
    sessionName: string;
    sessionState: SessionState;
    responseWindowID: string;
    sessionPlayers: SessionPlayers;
    spotlightResponderID: SocketID;
    triviaRound: TriviaRound | undefined;
    categoryIndex: number;
    clueIndex: number;
    announcement: SessionAnnouncement | undefined;
    // whoever already picked the next clue, while it waits for a vote
    waitingPickerID: SocketID | undefined;
    // the game isn't paused when there isn't one
    pauseReason: PauseReason | undefined;
    // this client is the big screen and the only person playing, all at once. it gets everything that a host does
    isSolo: boolean;
    // if there isn't one, phones show everything that would've been on it
    hasBigScreen: boolean;

    // these are only ever sent to hosts. without a big screen, that's everyone
    isSpectator: boolean;
    showCorrectAnswer: boolean;
    // the decision that players are currently voting on
    appeal: ClueAppeal | undefined;
    readingCategoryIndex: number;
    numSubmittedResponders: number;
    numResponders: number;
    gameSettingsPreset: TriviaGameSettingsPreset;
    // only if the preset is custom
    customGameSettings: TriviaGameSettings | undefined;
    minClueYear: number;
    maxClueYear: number;
    // undefined while the server is still deciding, and empty if it couldn't find any
    gamePreviewCategoryNames: string[] | undefined;
    // the server doesn't have a clue database, so none of its clues are real
    isUsingTestClues: boolean;
    voiceType: VoiceType;
    voiceSpeed: number;
    modernVoicesDisabled: boolean;
}

const DEFAULT_GAME_SETTINGS = getPresetGameSettings(DEFAULT_GAME_SETTINGS_PRESET);

export const INITIAL_SESSION_SNAPSHOT: SessionSnapshot = {
    sessionName: "",
    sessionState: SessionState.Lobby,
    responseWindowID: "",
    sessionPlayers: {},
    spotlightResponderID: "",
    triviaRound: undefined,
    categoryIndex: -1,
    clueIndex: -1,
    announcement: undefined,
    waitingPickerID: undefined,
    pauseReason: undefined,
    isSolo: false,
    hasBigScreen: true,
    isSpectator: false,
    showCorrectAnswer: false,
    appeal: undefined,
    readingCategoryIndex: -1,
    numSubmittedResponders: 0,
    numResponders: 0,
    gameSettingsPreset: DEFAULT_GAME_SETTINGS_PRESET,
    customGameSettings: undefined,
    minClueYear: DEFAULT_GAME_SETTINGS.minClueYear,
    maxClueYear: DEFAULT_GAME_SETTINGS.maxClueYear,
    gamePreviewCategoryNames: undefined,
    isUsingTestClues: false,
    voiceType: VoiceType.ModernMasculine,
    voiceSpeed: DEFAULT_VOICE_SPEED,
    modernVoicesDisabled: true
};

// turns the server's updates into snapshots, one at a time. it doesn't know (or care) where those updates come from
export class SessionSnapshotBuilder {
    snapshot = INITIAL_SESSION_SNAPSHOT;

    private hideAnnouncementOnUpdate = false;

    // signatures are sent separately from everything else, but there's no reason for our components to worry about that
    private signatures: PlayerSignatures = {};

    update(changes: Partial<SessionSnapshot>) {
        this.snapshot = { ...this.snapshot, ...changes };
    }

    private addSignatures(players: Parameters<typeof cloneSessionPlayers>[0]) {
        const sessionPlayers = cloneSessionPlayers(players);

        for (const [playerID, player] of Object.entries(sessionPlayers)) {
            const signature = this.signatures[playerID];
            if (signature) {
                player.signatureImageBase64 = signature.imageBase64;
                player.signatureCanvasPath = signature.canvasPath || [];
            }
        }

        return sessionPlayers;
    }

    readonly handlers = {
        [ServerSocket.UpdateSessionName]: sessionName => this.update({ sessionName }),
        [ServerSocket.UpdateSpectatorStatus]: isSpectator => this.update({ isSpectator }),
        [ServerSocket.UpdateSoloStatus]: isSolo => this.update({ isSolo }),
        [ServerSocket.UpdateBigScreenStatus]: hasBigScreen => this.update({ hasBigScreen }),
        [ServerSocket.UpdateWaitingPicker]: waitingPickerID => this.update({ waitingPickerID: waitingPickerID ?? undefined }),
        [ServerSocket.UpdatePaused]: pauseReason => this.update({ pauseReason: pauseReason ?? undefined }),

        [ServerSocket.UpdateSession]: (players, sessionState, spotlightResponderID, responseWindowID) => {
            const announcement = this.hideAnnouncementOnUpdate ? undefined : this.snapshot.announcement;
            this.hideAnnouncementOnUpdate = false;

            // nobody's waiting once there's a clue
            const waitingPickerID = sessionState === SessionState.PromptClueSelection ? this.snapshot.waitingPickerID : undefined;
            this.update({
                sessionPlayers: this.addSignatures(unpackPlayers(players)),
                sessionState,
                spotlightResponderID,
                responseWindowID,
                announcement,
                waitingPickerID
            });
        },
        [HostServerSocket.UpdatePlayerResponses]: (playerID, responses) => {
            const { sessionPlayers } = this.snapshot;
            const player = sessionPlayers[playerID];
            if (player) {
                this.update({ sessionPlayers: { ...sessionPlayers, [playerID]: Player.clone({ ...player, responses }) } });
            }
        },

        [ServerSocket.UpdatePlayerSignatures]: signatures => {
            this.signatures = { ...this.signatures };

            for (const [playerID, signature] of Object.entries(signatures)) {
                this.signatures[playerID] = { ...this.signatures[playerID], ...signature };
            }

            this.update({ sessionPlayers: this.addSignatures(this.snapshot.sessionPlayers) });
        },

        [ServerSocket.UpdateTriviaRound]: triviaRound => this.update({ triviaRound: triviaRound ? TriviaRound.clone(triviaRound) : undefined }),
        [ServerSocket.UpdateTriviaClue]: (categoryIndex, clueIndex, clue) => {
            const { triviaRound } = this.snapshot;
            if (!triviaRound) {
                return;
            }

            const round = TriviaRound.clone(triviaRound);
            const category = round.categories[categoryIndex];
            if (!category?.clues[clueIndex]) {
                return;
            }

            // like a fresh copy of the board, only the current clue has any text
            const previous = round.categories[this.snapshot.categoryIndex]?.clues[this.snapshot.clueIndex];
            if (previous) {
                previous.question = "";
                previous.answer = "";
            }
            category.clues[clueIndex] = TriviaClue.clone(clue);
            round.setClueCompleted(categoryIndex, clueIndex);
            this.update({ triviaRound: round });
        },
        [ServerSocket.SelectClue]: (categoryIndex, clueIndex) => {
            const isNewClue = categoryIndex !== this.snapshot.categoryIndex || clueIndex !== this.snapshot.clueIndex;

            // the last clue's answer was revealed, but this one's wasn't
            this.update({ categoryIndex, clueIndex, showCorrectAnswer: this.snapshot.showCorrectAnswer && !isNewClue });
        },

        [HostServerSocket.ShowAnnouncement]: announcement => {
            this.hideAnnouncementOnUpdate = false;
            this.update({ announcement });
        },
        // hold on to it until the next update, otherwise we'd go back to whatever was here before the announcement for a moment
        [HostServerSocket.HideAnnouncement]: forceHide => {
            this.hideAnnouncementOnUpdate = !forceHide;
            if (forceHide) {
                this.update({ announcement: undefined });
            }
        },

        [HostServerSocket.RevealClueDecision]: showCorrectAnswer => this.update({ showCorrectAnswer }),
        [HostServerSocket.UpdateAppeal]: appeal => this.update({ appeal: appeal ?? undefined }),
        [HostServerSocket.UpdateReadingCategoryIndex]: readingCategoryIndex => this.update({ readingCategoryIndex }),
        [HostServerSocket.UpdateNumSubmittedResponders]: (numSubmittedResponders, numResponders) => this.update({ numSubmittedResponders, numResponders }),

        [HostServerSocket.UpdateCustomGameSettings]: gameSettings =>
            this.update({ customGameSettings: gameSettings ? TriviaGameSettings.clone(gameSettings) : undefined }),
        [HostServerSocket.UpdateGameSettingsPreset]: gameSettingsPreset => this.update({ gameSettingsPreset, gamePreviewCategoryNames: undefined }),
        [HostServerSocket.UpdateClueYearRange]: (minClueYear, maxClueYear) => this.update({ minClueYear, maxClueYear }),
        [HostServerSocket.UpdateTestCluesStatus]: isUsingTestClues => this.update({ isUsingTestClues }),
        [HostServerSocket.UpdateGamePreview]: categoryNames => this.update({ gamePreviewCategoryNames: categoryNames ?? undefined }),

        [HostServerSocket.UpdateVoiceType]: (voiceType, modernVoicesDisabled) => this.update({ voiceType, modernVoicesDisabled }),
        [HostServerSocket.UpdateVoiceSpeed]: voiceSpeed => this.update({ voiceSpeed })
    } satisfies ServerEventHandlers;
}
