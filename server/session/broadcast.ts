import {
    getEnumName,
    HostServerSocket,
    type PlayerSignature,
    type PlayerSignatures,
    type ServerEvent,
    type ServerEventArgs,
    ServerSocket,
    ServerSocketMessage,
    SessionState,
    type SocketID,
    TriviaGameSettingsPreset
} from "clues-shared";

import type { Audience } from "./audience.js";
import { getPublicClue, getPublicPlayers, getPublicRound, shouldHideResponses } from "./public-state.js";
import type { Session } from "./session.js";
import { isUsingTestClues } from "#trivia-db";

// tells clients about the current state of a session. every update knows who's allowed to see it, and which order its parts need to arrive in
export class Broadcast {
    // called whenever there's something new to react to, once everyone else knows about it
    onUpdate: (() => void) | undefined;

    constructor(
        private session: Session,
        private audience: Audience
    ) {}

    toEveryone<E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>) {
        this.audience.toEveryone(event, ...args);
    }

    toHosts<E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>) {
        this.audience.toClients(Object.keys(this.session.hosts), event, ...args);
    }

    toClient<E extends ServerEvent>(clientID: SocketID, event: E, ...args: ServerEventArgs<E>) {
        this.audience.toClients([clientID], event, ...args);
    }

    // clients wait for the players before they show any of this, so the players always need to go last
    state() {
        this.sendState();
        this.onUpdate?.();
    }

    // keep the prompt and its id together, even for someone joining while the timer is paused
    private get responseWindowID() {
        const { state, actionWindow } = this.session;
        return state === SessionState.ClueResponse || state === SessionState.WagerResponse ? actionWindow.id : undefined;
    }

    private sendState() {
        const { currentAnnouncement, state, phaseTimer, name } = this.session;
        phaseTimer.update(name, currentAnnouncement !== undefined ? "Announcement" : getEnumName(SessionState, state));

        // votes come and go along with the players who made them
        if (this.session.getAppeal()) {
            this.appeal();
        }

        this.toEveryone(ServerSocket.UpdateSpotlightResponderID, this.session.spotlightResponderID);
        this.toEveryone(ServerSocket.UpdateSessionState, this.session.state, this.responseWindowID);

        if (!shouldHideResponses(this.session)) {
            this.toEveryone(ServerSocket.UpdateSessionPlayers, getPublicPlayers(this.session));
            return;
        }

        // responses are a secret right now, but each player still needs to see their own
        for (const hostID of this.session.getSpectatingHostIDs()) {
            this.toClient(hostID, ServerSocket.UpdateSessionPlayers, getPublicPlayers(this.session));
        }

        for (const playerID of this.session.getConnectedPeopleIDs()) {
            this.toClient(playerID, ServerSocket.UpdateSessionPlayers, getPublicPlayers(this.session, playerID));
        }
    }

    // the decision that players are voting on. there might not be one anymore
    appeal() {
        this.toHosts(HostServerSocket.UpdateAppeal, this.session.getAppeal());
    }

    // call this whenever the correct answer to the current clue goes up, or comes down
    answer() {
        const { isAnswerRevealed } = this.session;

        // nobody has known what it is until now
        if (isAnswerRevealed) {
            this.clue();
        }

        this.toHosts(HostServerSocket.RevealClueDecision, isAnswerRevealed);
    }

    // which one of the hosts is in charge
    spectatorStatus() {
        for (const hostID of Object.keys(this.session.hosts)) {
            this.toClient(hostID, ServerSocket.UpdateSpectatorStatus, hostID !== this.session.creatorSocketID);
        }
    }

    round() {
        this.toEveryone(ServerSocket.UpdateTriviaRound, getPublicRound(this.session));
    }

    clue() {
        const clue = this.session.getCurrentClue();
        if (clue) {
            this.toEveryone(ServerSocket.UpdateTriviaClue, this.session.categoryIndex, this.session.clueIndex, getPublicClue(this.session, clue));
        }
    }

    // only the screens showing someone else's live response need to hear about each letter
    response(playerID: SocketID) {
        const { session } = this;
        const responder = session.players[playerID];
        if (!responder || session.spotlightResponderID !== playerID || shouldHideResponses(session)) {
            return;
        }

        const viewers = Object.keys(session.hosts).filter(hostID => hostID !== playerID);
        if (viewers.length) {
            this.audience.toClients(viewers, HostServerSocket.UpdatePlayerResponses, playerID, { ...responder.responses });
        }
    }

    // send these players' signatures to one client, or to the entire session if a client isn't specified
    signatures(playerIDs: SocketID[], clientID?: SocketID) {
        const signatures: PlayerSignatures = {};

        for (const playerID of playerIDs) {
            const player = this.session.players[playerID];
            if (!player) {
                continue;
            }

            const signature: PlayerSignature = { imageBase64: player.signatureImageBase64 };

            // only the player who drew this gets the strokes it's made of, so that they can edit it later
            if (playerID === clientID) {
                signature.canvasPath = player.signatureCanvasPath;
            }

            signatures[playerID] = signature;
        }

        if (clientID) {
            this.toClient(clientID, ServerSocket.UpdatePlayerSignatures, signatures);
        } else {
            this.toEveryone(ServerSocket.UpdatePlayerSignatures, signatures);
        }
    }

    // a host who just changed these already knows about it
    gameSettings(exceptHostID?: SocketID) {
        Object.keys(this.session.hosts)
            .filter(hostID => hostID !== exceptHostID)
            .forEach(hostID => this.gameSettingsTo(hostID));
    }

    gamePreview() {
        this.toHosts(HostServerSocket.UpdateGamePreview, this.session.preparation.previewCategoryNames);
    }

    numSubmittedResponders() {
        this.toHosts(HostServerSocket.UpdateNumSubmittedResponders, this.session.getNumSubmittedResponders(), this.session.getNumActiveResponders());
    }

    message(clientID: SocketID, message: string, isError: boolean = false) {
        this.toClient(clientID, ServerSocket.Message, new ServerSocketMessage(message, isError));
    }

    // everything that a client needs in order to pick up where everyone else already is
    snapshotTo(clientID: SocketID) {
        const { session } = this;
        const isHost = !!session.hosts[clientID];

        this.toClient(clientID, ServerSocket.UpdateSessionName, session.name);
        this.toClient(clientID, ServerSocket.UpdateSoloStatus, session.isSolo);
        this.toClient(clientID, ServerSocket.UpdateBigScreenStatus, session.hasBigScreen);
        this.toClient(clientID, ServerSocket.UpdatePaused, session.pauseReason);

        if (session.getCurrentRound() && session.state !== SessionState.Lobby) {
            this.toClient(clientID, ServerSocket.UpdateTriviaRound, getPublicRound(session));
            this.toClient(clientID, ServerSocket.SelectClue, session.categoryIndex, session.clueIndex);
        }

        if (session.currentAnnouncement !== undefined) {
            this.toClient(clientID, HostServerSocket.ShowAnnouncement, session.currentAnnouncement, session.currentVoiceLine);
        } else {
            this.toClient(clientID, HostServerSocket.HideAnnouncement, true);
        }

        this.signatures(Object.keys(session.players), clientID);

        // include this player's own response, so they can pick up where they left off
        this.toClient(clientID, ServerSocket.UpdateSpotlightResponderID, session.spotlightResponderID);
        this.toClient(clientID, ServerSocket.UpdateSessionState, session.state, this.responseWindowID);
        this.toClient(clientID, ServerSocket.UpdateSessionPlayers, getPublicPlayers(session, clientID));

        if (isHost) {
            this.hostSnapshotTo(clientID);
        }
    }

    private hostSnapshotTo(hostID: SocketID) {
        const { session } = this;

        this.toClient(hostID, HostServerSocket.UpdateVoiceType, session.voiceType, !process.env.USE_OPENAI_TTS /* modernVoicesDisabled */);
        this.toClient(hostID, HostServerSocket.UpdateVoiceSpeed, session.voiceSpeed);
        this.toClient(hostID, ServerSocket.UpdateSpectatorStatus, hostID !== session.creatorSocketID);

        this.toClient(hostID, HostServerSocket.UpdateTestCluesStatus, isUsingTestClues());
        this.gameSettingsTo(hostID);
        this.toClient(hostID, HostServerSocket.UpdateReadingCategoryIndex, session.readingCategoryIndex);

        if (session.state === SessionState.Lobby) {
            this.toClient(hostID, HostServerSocket.UpdateGamePreview, session.preparation.previewCategoryNames);
        }

        this.toClient(hostID, HostServerSocket.RevealClueDecision, session.isAnswerRevealed);
        this.toClient(hostID, HostServerSocket.UpdateNumSubmittedResponders, session.getNumSubmittedResponders(), session.getNumActiveResponders());
        this.toClient(hostID, HostServerSocket.UpdateAppeal, session.getAppeal());
    }

    gameSettingsTo(hostID: SocketID) {
        const { preset, settings } = this.session.preparation;

        this.toClient(hostID, HostServerSocket.UpdateCustomGameSettings, preset === TriviaGameSettingsPreset.Custom ? settings : undefined);
        this.toClient(hostID, HostServerSocket.UpdateGameSettingsPreset, preset);
        this.toClient(hostID, HostServerSocket.UpdateClueYearRange, settings.minClueYear, settings.maxClueYear);
    }
}
