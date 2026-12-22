
import {
    AttemptReconnectResult, AudioType, FinalRevealStage, HostServerSocket, PlayerResponseType, PlayerSocket, PlayerSocketCallback, ServerSocket, ServerSocketMessage,
    SessionAnnouncement, SessionState, SessionTimeoutType, SocketID, TriviaClueBonus, TriviaClueDecision, VoiceLineType
} from "jparty-shared";
import { Socket } from "socket.io";

import { playAudio, playVoiceLine } from "./audio.js";
import { TelemetryEvent, sendTelemetryEvent } from "../misc/telemetry.js";
import {
    attemptAccelerateWindowOpen, emitPlayerSignatures, emitServerError, emitStateUpdate, emitToHosts, emitTriviaRoundUpdate, getSession,
    handleDisconnect, joinSessionAsPlayer, restartTimeout, runSafely, showAnnouncement, startClueSelectionNudge, startPositionChangeAnimation, startTimeout, stopTimeout,
    updateHostDisconnectedPause, updateLeaderboard
} from "./session-utils.js";
import { Session } from "./session.js";
import { io } from "../controller.js";
import { debugLog, formatDebugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatText, validatePlayerName } from "../misc/text-utils.js";

// used any time we want to make sure a voice line waits for the end of a sound effect before starting
const VOICE_DELAY_MS = 1000;
const WAGER_BONUS_VOICE_DELAY_MS = 1250;
const ALL_WAGER_VOICE_DELAY_MS = 1000;
// gives the board time to fill up before the first category is read. the first round doesn't need this, because we welcome everyone to the game first
const BOARD_FILL_VOICE_DELAY_MS = 1500;

// how long to linger on a response window that nobody can actually respond to (i.e. nobody has any money to wager)
const EMPTY_RESPONSE_WINDOW_DURATION_MS = 4000;

// the sound of a miss is short, so the host only has to wait for a moment
const MISS_VOICE_DELAY_MS = 350;

// most decisions are made before anyone notices. if not, the host should say something
const CHECKING_RESPONSE_VOICE_DELAY_MS = 2000;

const MAX_SIGNATURE_IMAGE_LENGTH = 300 * 1000;
const MAX_SIGNATURE_PATHS = 1000;

function handleConnect(socket: Socket, sessionName: string, clientID: string, playerName: string, callback: PlayerSocketCallback[PlayerSocket.Connect]) {
    if (typeof callback !== "function") {
        callback = () => { };
    }

    if (!clientID || (typeof clientID !== "string")) {
        return;
    }

    sessionName = formatText(`${sessionName}`.toLowerCase());
    playerName = formatText(`${playerName}`.toLowerCase());

    let session = getSession(sessionName);
    if (!session) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Couldn't find a game with the code "${sessionName.toUpperCase()}". Check the host's screen and try again`, true));

        // reset session name, don't reset player name
        callback(true, false);
        return;
    }

    if (session.removedClientIDs.has(clientID)) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("The host removed you from this game", true));
        callback(true, false);
        return;
    }

    const playerNameValidationResults = validatePlayerName(playerName);

    if (!playerNameValidationResults.isValid) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`That name can't be used: ${playerNameValidationResults.invalidReason}`, true));

        // reset player name, don't reset session name
        callback(false, true);
        return;
    }

    const isNameTaken = Object.values(session.players).some(player => player.connected && (player.name === playerName) && (player.clientID !== clientID));
    if (isNameTaken) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Someone in this game is already named "${playerName}". Try a different name`, true));
        callback(false, true);
        return;
    }

    // we're moving to a new session. make sure our current session knows we're leaving
    const previousSessionName = (socket as any).sessionName;
    if (previousSessionName && (previousSessionName !== sessionName)) {
        leaveSession(socket, previousSessionName);
    }

    // if this player was already in this session (i.e. they left and came back) let them pick up where they left off instead of starting over
    const reconnectResult = session.attemptReconnectPlayer(socket.id, clientID);
    if (reconnectResult === AttemptReconnectResult.InvalidClientID) {
        session.connectPlayer(socket.id, clientID, playerName);
    }
    else {
        session.players[socket.id].name = playerName;
    }

    joinSessionAsPlayer(socket, sessionName);

    sendTelemetryEvent(TelemetryEvent.PlayerJoined, sessionName, { player_name: playerName });

    // reset both session and player name
    callback(true, true);
}

function handleLeaveSession(socket: Socket, sessionName: string, callback?: PlayerSocketCallback[PlayerSocket.LeaveSession]) {
    leaveSession(socket, sessionName);

    if (typeof callback === "function") {
        callback();
    }
}

function leaveSession(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const player = session.players[socket.id];
    if (player) {
        sendTelemetryEvent(TelemetryEvent.PlayerLeft, sessionName, { player_name: player.name });
    }

    handleDisconnect(socket);
    session.deletePlayer(socket.id);

    socket.leave(sessionName);
    (socket as any).sessionName = undefined;

    emitStateUpdate(sessionName);
}

function handleUpdateSignature(socket: Socket, sessionName: string, imageBase64: string, canvasPath: any[]) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    // an empty image means that this player erased their signature
    if ((typeof imageBase64 !== "string") || (imageBase64 && !imageBase64.startsWith("data:image/")) || (imageBase64.length > MAX_SIGNATURE_IMAGE_LENGTH) ||
        !Array.isArray(canvasPath) || (canvasPath.length > MAX_SIGNATURE_PATHS)) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("That drawing is too detailed to save. Try something simpler", true));
        return;
    }

    session.updatePlayerSignature(socket.id, imageBase64, canvasPath);
    emitPlayerSignatures(sessionName, [socket.id]);

    // only the player who drew this gets the strokes it's made of, so that they can edit it later
    emitPlayerSignatures(sessionName, [socket.id], socket);
}

async function handleStartGame(socket: Socket, sessionName: string, callback: PlayerSocketCallback[PlayerSocket.StartGame]) {
    const canStartGame = getSession(sessionName)?.gameStarterID === socket.id;
    const success = canStartGame && await startGame(socket, sessionName);

    if (typeof callback === "function") {
        callback(success);
    }
}

// returns true if the game was successfully started
export async function startGame(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);

    // generating a game takes a moment, so make sure an impatient second tap doesn't start another one
    if (!session || (session.state !== SessionState.Lobby) || session.isStartingGame || !session.getConnectedPlayerIDs().length) {
        return false;
    }

    session.isStartingGame = true;

    try {
        if (!session.triviaGame) {
            await session.generateTriviaGame(session.triviaGameSettings);
        }
    }
    catch (e) {
        emitServerError(e, socket, sessionName, "Couldn't find enough clues for a game with those settings. Try a wider range of years");
        return false;
    }
    finally {
        session.isStartingGame = false;
    }

    // everyone may have left while we were generating the game
    if ((getSession(sessionName) !== session) || (session.state !== SessionState.Lobby)) {
        return false;
    }

    emitTriviaRoundUpdate(sessionName);

    session.gameStartTimeMs = Date.now();
    session.gameCount++;

    sendTelemetryEvent(TelemetryEvent.GameStarted, sessionName, {
        num_players: session.getConnectedPlayerIDs().length,
        session_duration_sec: session.getSessionDurationSec(),
        session_game_count: session.gameCount
    });

    session.readCategoryNames();
    emitStateUpdate(sessionName);

    const didForceSelectFinalClue = attemptForceSelectFinalClue(sessionName);
    if (!didForceSelectFinalClue) {
        recursiveReadCategoryName(sessionName);
    }

    // the player who started this game might not have noticed that the host isn't here
    updateHostDisconnectedPause(sessionName);

    return true;
}

export function recursiveReadCategoryName(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const currentRound = session.getCurrentRound();
    if (!currentRound) {
        return;
    }

    // we're done reading category names
    if (session.readingCategoryIndex >= currentRound.settings.numCategories) {
        session.resetClueSelection();
        session.promptClueSelection(true);
        playVoiceLine(sessionName, VoiceLineType.PromptClueSelection);
        startClueSelectionNudge(sessionName);
        emitStateUpdate(sessionName);
        return;
    }

    emitToHosts(sessionName, HostServerSocket.UpdateReadingCategoryIndex, session.readingCategoryIndex);

    const isFillingBoard = (session.readingCategoryIndex === 0) && (session.roundIndex > 0);
    playVoiceLine(sessionName, VoiceLineType.ReadCategoryName, isFillingBoard ? BOARD_FILL_VOICE_DELAY_MS : 0);

    startTimeout(sessionName, SessionTimeoutType.ReadingCategoryName, () => {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        session.readingCategoryIndex++;

        recursiveReadCategoryName(sessionName);
    });
}

function promptResponse(sessionName: string, responseType: PlayerResponseType, ...responderIDs: SocketID[]) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.promptResponse(responseType, ...responderIDs);
    startTimeout(sessionName, SessionTimeoutType.ResponseWindow, () => finishResponseWindow(sessionName));

    if (!session.getPromptedPlayerIDs().length) {
        session.restartTimeout(SessionTimeoutType.ResponseWindow, EMPTY_RESPONSE_WINDOW_DURATION_MS);
    }

    emitToHosts(sessionName, HostServerSocket.UpdateNumSubmittedResponders, 0, session.getNumActiveResponders());

    emitStateUpdate(sessionName);
}

function readClue(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    // turn off the client timer while we wait for the clue to be read aloud
    io.in(sessionName).emit(ServerSocket.StopTimeout);

    session.readClue();

    // now that everyone's about to see this clue, let them know what it says
    emitTriviaRoundUpdate(sessionName);
    emitStateUpdate(sessionName);

    const readClueAloud = (voiceDelayMs: number = 0) => {
        playVoiceLine(sessionName, VoiceLineType.ReadClue, voiceDelayMs);

        startTimeout(sessionName, SessionTimeoutType.ReadingClue, () => {
            let session = getSession(sessionName);
            if (!session) {
                return;
            }

            session.stopTimeout(SessionTimeoutType.ReadingClue);

            if (session.getCurrentClue()?.bonus === TriviaClueBonus.None) {
                displayTossupClue(sessionName);
            }
            else {
                // this must be a special clue, like an all play or wager. in any case, we expect our current responder IDs to have been updated already
                promptResponse(sessionName, PlayerResponseType.Clue, ...session.currentResponderIDs);
            }
        });
    }

    if (session.getCurrentClue()?.bonus === TriviaClueBonus.AllWager) {
        playVoiceLine(sessionName, VoiceLineType.IntroduceAllWagerClue);

        startTimeout(sessionName, SessionTimeoutType.ReadingClue, () => {
            let session = getSession(sessionName);
            if (!session) {
                return;
            }

            session.stopTimeout(SessionTimeoutType.ReadingClue);

            playAudio(sessionName, AudioType.AllWagerCategoryRevealed);
            readClueAloud(ALL_WAGER_VOICE_DELAY_MS);
        });
    }
    else {
        readClueAloud();
    }
}

function displayTossupClue(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.displayTossupClue();
    startTimeout(sessionName, SessionTimeoutType.BuzzWindow, () => finishBuzzWindow(sessionName));
    emitStateUpdate(sessionName);
}

// if there's only one clue remaining in the current round, save some time by "forcing" the current clue selector to select it automatically
export function attemptForceSelectFinalClue(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return false;
    }

    // only force select a clue if it's the last one remaining in the current round
    const currentRound = session.getCurrentRound();
    if (!currentRound) {
        return false;
    }

    const finalCluePosition = currentRound.getFinalCluePosition();
    if (!finalCluePosition || !finalCluePosition.validate()) {
        return false;
    }

    const forceSelectClue = () => {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        // because this isn't a "real" clue selection, we may not have chosen a clue selector or reset clue selection yet
        session.updateClueSelector();
        session.resetClueSelection();

        // the previous clue's answer might still be on screen. we're done with it, and we don't want to reveal this clue the same way
        session.state = SessionState.PromptClueSelection;

        selectClue(sessionName, session.clueSelectorID, finalCluePosition.categoryIndex, finalCluePosition.clueIndex);
    }

    const finalClueBonus = currentRound.categories[finalCluePosition.categoryIndex].clues[finalCluePosition.clueIndex].bonus;

    // we don't want to force select a clue without giving the players some warning with an announcement
    // however: clue bonuses will always be announced, so we don't have to worry about it in that case
    if (finalClueBonus) {
        forceSelectClue();
    }
    else {
        showAnnouncement(sessionName, SessionAnnouncement.FinalClue, forceSelectClue);
    }

    return true;
}

function handleSelectClue(socket: Socket, sessionName: string, categoryIndex: number, clueIndex: number) {
    if (getSession(sessionName)?.canSelectClue(socket.id, categoryIndex, clueIndex)) {
        selectClue(sessionName, socket.id, categoryIndex, clueIndex);
    }
}

function selectClue(sessionName: string, clueSelectorID: SocketID, categoryIndex: number, clueIndex: number) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.stopTimeout(SessionTimeoutType.ClueSelectionNudge);
    session.setPlayersIdle();
    emitStateUpdate(sessionName);

    session.selectClue(categoryIndex, clueIndex);
    emitToHosts(sessionName, HostServerSocket.UpdateAppeal, undefined);

    // clients don't know which bonus a clue has until it's been selected
    emitTriviaRoundUpdate(sessionName);
    io.in(sessionName).emit(ServerSocket.SelectClue, categoryIndex, clueIndex);

    if (session.getCurrentClue()?.bonus !== TriviaClueBonus.AllWager) {
        playAudio(sessionName, AudioType.ClueSelected);
    }

    const handleSelectClueInternal = () => {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        stopTimeout(sessionName, SessionTimeoutType.ReadingClueSelection);

        switch (session.getCurrentClue()?.bonus) {
            case TriviaClueBonus.Wager:
                {
                    // set the spotlight responder ID in advance, just in case their socket ID happens to change during the announcement
                    session.spotlightResponderID = clueSelectorID;
                    session.wagerBonusCount++;

                    playAudio(sessionName, AudioType.Applause);
                    playAudio(sessionName, AudioType.FoundWagerBonus);

                    showAnnouncement(sessionName, SessionAnnouncement.ClueBonusWager, () => {
                        let session = getSession(sessionName);
                        if (!session) {
                            return;
                        }

                        promptResponse(sessionName, PlayerResponseType.Wager, session.spotlightResponderID);
                    }, WAGER_BONUS_VOICE_DELAY_MS);
                }
                break;
            case TriviaClueBonus.AllWager:
                {
                    showAnnouncement(sessionName, SessionAnnouncement.ClueBonusAllWager, () => {
                        let session = getSession(sessionName);
                        if (!session) {
                            return;
                        }

                        playAudio(sessionName, AudioType.AllWagerCategoryRevealed);
                        playVoiceLine(sessionName, VoiceLineType.RevealAllWagerCategory, ALL_WAGER_VOICE_DELAY_MS);
                        promptResponse(sessionName, PlayerResponseType.Wager, ...session.getSolventPlayerIDs());
                    });
                }
                break;
            case TriviaClueBonus.AllPlay:
                {
                    session.currentResponderIDs = Object.keys(session.players).filter(playerID => !session.players[playerID].removed);
                    showAnnouncement(sessionName, SessionAnnouncement.ClueBonusAllPlay, () => readClue(sessionName));
                }
                break;
            default:
                {
                    readClue(sessionName);
                }
                break;
        }

        emitStateUpdate(sessionName);
    }

    const clue = session.getCurrentClue();

    // the clue selector has the slight advantage of knowing the category and clue value before everyone else... so we read it out to make sure everyone's on the same page
    // bonus clues are an exception to this rule, but the category and clue value info will be presented somehow else in those cases
    if (clue && !clue.bonus) {
        session.readClueSelection();
        playVoiceLine(sessionName, VoiceLineType.ReadClueSelection);

        emitStateUpdate(sessionName);

        startTimeout(sessionName, SessionTimeoutType.ReadingClueSelection, handleSelectClueInternal);
    } else {
        handleSelectClueInternal();
    }
}

function finishBuzzWindow(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    stopTimeout(sessionName, SessionTimeoutType.BuzzWindow);

    // if the tossup window is active, it means that someone buzzed in. the buzz window didn't really end, so bail out
    if (session.timeoutInfo[SessionTimeoutType.TossupWindow]) {
        // restarting a timeout back to 0 is meant to immediatly trigger its callback
        restartTimeout(sessionName, SessionTimeoutType.TossupWindow, 0);
        return;
    }

    if (!session.getCurrentClue()?.isAllPlayClue()) {
        playAudio(sessionName, AudioType.BuzzWindowTimeout);
    }

    // everyone passed, or whoever tried was wrong
    const didAnyoneRespond = session.previousResponderIDs.length > 0;

    session.finishBuzzWindow();
    emitStateUpdate(sessionName);

    // we didn't actually get a response (because nobody buzzed in). we're just hooking into the decision reveal system so we can display the correct answer
    const showCorrectAnswer = true;
    emitToHosts(sessionName, HostServerSocket.RevealClueDecision, showCorrectAnswer);
    playVoiceLine(sessionName, didAnyoneRespond ? VoiceLineType.ShowCorrectAnswer : VoiceLineType.NobodyBuzzed);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => finishRevealClueDecision(sessionName, showCorrectAnswer));
}

// lights up this player's name in the lobby
function handlePracticeBuzz(socket: Socket, sessionName: string) {
    if (getSession(sessionName)?.state === SessionState.Lobby) {
        emitToHosts(sessionName, HostServerSocket.PracticeBuzz, socket.id);
    }
}

// a phone always finds out whether its buzz counted, so that it never has to pretend that it did
function handleBuzz(socket: Socket, sessionName: string, reactionTimeMs?: number, callback?: PlayerSocketCallback[PlayerSocket.Buzz]) {
    const wasReceived = buzz(socket, sessionName, reactionTimeMs);

    if (typeof callback === "function") {
        callback(wasReceived);
    }
}

function buzz(socket: Socket, sessionName: string, reactionTimeMs?: number) {
    let session = getSession(sessionName);
    if (!session) {
        return false;
    }

    // we already heard this player the first time
    if ((session.state === SessionState.ClueTossup) && session.buzzPlayerIDs.includes(socket.id)) {
        return true;
    }

    // the buzzer isn't live on anyone's screen yet — ignore early buzzes from hacked or misbehaving clients
    if (!session.canBuzz(socket.id) || (Date.now() < (session.buzzWindowOpenTimeMs - Session.BUZZ_EARLY_TOLERANCE_MS))) {
        return false;
    }

    // this must be the first buzz attempt!
    if (!session.buzzPlayerIDs.length) {
        playAudio(sessionName, AudioType.Buzz);

        startTimeout(sessionName, SessionTimeoutType.TossupWindow, () => {
            stopTimeout(sessionName, SessionTimeoutType.TossupWindow);

            let session = getSession(sessionName);
            if (!session || (session.state !== SessionState.ClueTossup)) {
                return;
            }

            const responderID = session.getFinalBuzzPlayerID();
            if (responderID) {
                stopTimeout(sessionName, SessionTimeoutType.BuzzWindow);
                promptResponse(sessionName, PlayerResponseType.Clue, responderID);
            }
            else if (!session.timeoutInfo[SessionTimeoutType.BuzzWindow]) {
                // whoever buzzed in is gone, and time ran out for everyone else in the meantime
                finishBuzzWindow(sessionName);
            }
        });
    }

    session.buzz(socket.id, reactionTimeMs);
    emitStateUpdate(sessionName);
    return true;
}

function handleUpdateResponse(socket: Socket, sessionName: string, response: string) {
    let session = getSession(sessionName);
    if (!session || !session.canRespond(socket.id)) {
        return;
    }

    // the response window isn't live on anyone's screen yet
    if (Date.now() < session.responseWindowOpenTimeMs) {
        return;
    }

    session.updateResponse(socket.id, `${response}`.toLowerCase());
    emitStateUpdate(sessionName);
}

function handleSubmitResponse(socket: Socket, sessionName: string) {
    let session = getSession(sessionName);
    if (!session || !session.canRespond(socket.id)) {
        return;
    }

    // the response window isn't live on anyone's screen yet
    if (session.isPaused() || (Date.now() < session.responseWindowOpenTimeMs)) {
        return;
    }

    session.submitResponse(socket.id);
    emitStateUpdate(sessionName);

    attemptFinishResponseWindow(sessionName);
}

// finish the response window early if we aren't waiting for any more submissions
export function attemptFinishResponseWindow(sessionName: string) {
    let session = getSession(sessionName);
    if (!session || !session.timeoutInfo[SessionTimeoutType.ResponseWindow]) {
        return;
    }

    const numSubmittedResponders = session.getNumSubmittedResponders();
    const numActiveResponders = session.getNumActiveResponders();

    if (!session.spotlightResponderID) {
        emitToHosts(sessionName, HostServerSocket.UpdateNumSubmittedResponders, numSubmittedResponders, numActiveResponders);
    }

    // if every responder disconnected, leave the window open. a phone that dropped its connection for a second should get a chance to come back
    if (!numSubmittedResponders) {
        return;
    }

    if (numSubmittedResponders >= numActiveResponders) {
        runSafely(sessionName, () => finishResponseWindow(sessionName));
    }
}

async function finishResponseWindow(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    stopTimeout(sessionName, SessionTimeoutType.ResponseWindow);

    // it's possible the response window ended early (because all of the players finished submitting responses, for example)
    io.in(sessionName).emit(ServerSocket.StopTimeout);

    session.resetPlayerSubmissions();

    const isAllWagerClue = session.getCurrentClue()?.bonus === TriviaClueBonus.AllWager;

    switch (session.state) {
        case SessionState.ClueResponse:
            {
                if (!isAllWagerClue) {
                    playAudio(sessionName, AudioType.ClueResponseSubmitted);
                }
                session.finishClueResponseWindow();
                emitStateUpdate(sessionName);

                if (isAllWagerClue) {
                    session.sortRespondersForFinalReveal();

                    // take a breath before the first one
                    session.currentVoiceLineFinished = true;
                    const decisions = session.requestFinalDecisions();
                    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => revealFinalWager(sessionName, decisions, 0));
                    break;
                }

                // there's only one response window for an all play, so we can safely announce the correct answer to begin with
                // before finding any of the decisions
                if (session.getCurrentClue()?.isAllPlayClue()) {
                    // request every responder's decision at once, in parallel with the correct answer announcement
                    const decisionsPromise = Promise.all(session.currentResponderIDs.map(responderID => session!.getClueDecision(responderID)))
                        .catch((e) => { emitServerError(e, undefined, sessionName); return undefined; });

                    const showCorrectAnswer = true;
                    emitToHosts(sessionName, HostServerSocket.RevealClueDecision, showCorrectAnswer);
                    playVoiceLine(sessionName, VoiceLineType.ShowCorrectAnswer, VOICE_DELAY_MS);

                    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => batchRevealClueDecision(sessionName, decisionsPromise));
                }
                else {
                    await recursiveRevealClueDecision(sessionName, false, Date.now() + VOICE_DELAY_MS);
                }
            }
            break;
        case SessionState.WagerResponse:
            {
                if (!isAllWagerClue) {
                    playAudio(sessionName, AudioType.WagerResponseSubmitted);
                }
                readClue(sessionName);
                emitStateUpdate(sessionName);
            }
            break;
    }
}

// the final clue goes one player at a time, just like on the show: their wager, then their response, and then the decision
function revealFinalWager(sessionName: string, decisions: Promise<TriviaClueDecision>[], responderIndex: number) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    if (responderIndex >= session.currentResponderIDs.length) {
        finishFinalReveal(sessionName);
        return;
    }

    const responderID = session.currentResponderIDs[responderIndex];
    const responder = session.players[responderID];
    if (!responder) {
        revealFinalWager(sessionName, decisions, responderIndex + 1);
        return;
    }

    session.state = SessionState.WaitingForClueDecision;
    session.spotlightResponderID = responderID;
    responder.finalRevealStage = FinalRevealStage.Wager;

    playVoiceLine(sessionName, VoiceLineType.RevealFinalWager);

    // it's only a name, so there's no need to wait for it. the response shows up in silence anyway
    session.currentVoiceLineFinished = true;
    emitStateUpdate(sessionName);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => revealFinalResponse(sessionName, decisions, responderIndex));
}

function revealFinalResponse(sessionName: string, decisions: Promise<TriviaClueDecision>[], responderIndex: number) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const responder = session.players[session.currentResponderIDs[responderIndex]];
    if (responder) {
        responder.finalRevealStage = FinalRevealStage.Response;
    }

    // everyone can read this one for themselves
    session.currentVoiceLineFinished = true;
    emitStateUpdate(sessionName);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => revealFinalDecision(sessionName, decisions, responderIndex));
}

async function revealFinalDecision(sessionName: string, decisions: Promise<TriviaClueDecision>[], responderIndex: number) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const decision = await session.getClueDecision(session.currentResponderIDs[responderIndex], 0, decisions[responderIndex]);

    // the game may have moved on without us while we were waiting
    if (!decision || (getSession(sessionName) !== session)) {
        return;
    }

    const responder = session.players[session.currentResponderIDs[responderIndex]];
    const decisionInfo = responder?.clueDecisionInfo;

    if (!responder || !decisionInfo) {
        revealFinalWager(sessionName, decisions, responderIndex + 1);
        return;
    }

    const isCorrect = decisionInfo.decision === TriviaClueDecision.Correct;

    sendTelemetryEvent(TelemetryEvent.ClueDecision, sessionName, {
        player_name: responder.name,
        player_answer: decisionInfo.response,
        clue: decisionInfo.clue.question,
        answer: decisionInfo.clue.answer,
        clue_value: decisionInfo.clueValue * (isCorrect ? 1 : -1)
    });

    playAudio(sessionName, isCorrect ? AudioType.CorrectDecision : AudioType.IncorrectDecision);

    // everyone's response is locked in, so the correct answer goes up with the first decision and stays there
    if (!session.displayingCorrectAnswer) {
        session.displayingCorrectAnswer = true;
        emitToHosts(sessionName, HostServerSocket.RevealClueDecision, true);
    }

    playVoiceLine(sessionName, VoiceLineType.RevealClueDecision, isCorrect ? 0 : MISS_VOICE_DELAY_MS);
    startPositionChangeAnimation(sessionName);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => revealFinalWager(sessionName, decisions, responderIndex + 1));
}

function finishFinalReveal(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    if (session.displayingCorrectAnswer) {
        runSafely(sessionName, () => revealPlayAlongResponses(sessionName));
        return;
    }

    // nobody could respond, so we have to say it ourselves
    session.finishBuzzWindow();
    emitStateUpdate(sessionName);
    emitToHosts(sessionName, HostServerSocket.RevealClueDecision, true);
    playVoiceLine(sessionName, VoiceLineType.ShowCorrectAnswer);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => revealPlayAlongResponses(sessionName));
}

// if anyone who had nothing to wager got it anyway, they deserve to hear their name
async function revealPlayAlongResponses(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const names = await session.revealPlayAlongDecisions();
    await session.waitUntilResumed();

    // the game may have moved on without us while we were waiting
    if ((getSession(sessionName) !== session) || !session.isGameInProgress() || (session.getCurrentClue()?.bonus !== TriviaClueBonus.AllWager)) {
        return;
    }

    if (!names.length) {
        finishRevealClueDecision(sessionName, true);
        return;
    }

    session.state = SessionState.ReadingClueDecision;
    session.spotlightResponderID = "";
    session.reactionName = (names.length > 1) ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];

    playVoiceLine(sessionName, VoiceLineType.PlayedAlongCorrectly);
    emitStateUpdate(sessionName);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => finishRevealClueDecision(sessionName, true));
}

async function batchRevealClueDecision(sessionName: string, decisionsPromise: Promise<(TriviaClueDecision | undefined)[] | undefined>) {
    stopTimeout(sessionName, SessionTimeoutType.ReadingClueDecision);

    io.in(sessionName).emit(ServerSocket.StopTimeout);

    const decisions = await decisionsPromise;
    if (!decisions) {
        return;
    }

    // the game may have moved on without us while we were waiting
    let session = getSession(sessionName);
    if (!session || (session.state !== SessionState.WaitingForClueDecision)) {
        return;
    }

    for (const responderID of session.currentResponderIDs) {
        const responder = session.players[responderID];
        const decisionInfo = responder?.clueDecisionInfo;

        if (responder && decisionInfo) {
            sendTelemetryEvent(TelemetryEvent.ClueDecision, sessionName, {
                player_name: responder.name,
                player_answer: decisionInfo.response,
                clue: decisionInfo.clue.question,
                answer: decisionInfo.clue.answer,
                clue_value: decisionInfo.clueValue * ((decisionInfo.decision === TriviaClueDecision.Correct) ? 1 : -1)
            });
        }
    }

    session.displayingCorrectAnswer = true;
    session.state = SessionState.ReadingClueDecision;

    // this emits a state update, revealing every decision and score change at once
    startPositionChangeAnimation(sessionName);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => finishRevealClueDecision(sessionName, true));
}

// make a series of recursive calls to get a clue decision for each responder
async function recursiveRevealClueDecision(sessionName: string, showCorrectAnswer: boolean = false, minRevealTimeMs: number = 0) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    stopTimeout(sessionName, SessionTimeoutType.ReadingClueDecision);

    // turn off the client timer while we wait for a decision. it's an async process, so we can't guarantee how long it will take
    io.in(sessionName).emit(ServerSocket.StopTimeout);

    let responderID = session.findUndecidedResponderID();

    debugLog(LogCategory.ClueDecision, `found undecided responder ID: ${responderID}`, LogVerbosity.Verbose);

    if (!responderID) {
        debugLog(LogCategory.ClueDecision, `done revealing clue decisions`, LogVerbosity.Verbose);

        if (session.currentResponderIDs.length || session.getCurrentClue()?.isAllPlayClue()) {
            finishRevealClueDecision(sessionName, showCorrectAnswer);
        }
        else {
            // if we had no responders somehow... still make sure we display the correct answer before moving on
            finishBuzzWindow(sessionName);
        }

        return;
    }

    const responderIndex = session.currentResponderIDs.indexOf(responderID);

    const checkingVoiceTimeout = setTimeout(() => runSafely(sessionName, () => {
        if ((getSession(sessionName) === session) && (session.state === SessionState.WaitingForClueDecision) && !session.isPaused()) {
            playVoiceLine(sessionName, VoiceLineType.CheckingResponse);
        }
    }), Math.max(minRevealTimeMs - Date.now(), 0) + CHECKING_RESPONSE_VOICE_DELAY_MS);

    let decision: TriviaClueDecision | undefined;

    // if this fails: whoever called us will recover from it
    try {
        decision = await session.getClueDecision(responderID, minRevealTimeMs);
    }
    finally {
        clearTimeout(checkingVoiceTimeout);
    }

    // the game may have moved on without us while we were waiting
    if (!decision || (getSession(sessionName) !== session)) {
        return;
    }

    // this responder's socket ID may have changed in the meantime too
    responderID = session.currentResponderIDs[responderIndex];

    const responder = session.players[responderID];
    const decisionInfo = responder?.clueDecisionInfo;

    // "needs more detail" isn't a final decision. this responder is about to respond again and will get a real decision then
    if (responder && decisionInfo && (decision !== TriviaClueDecision.NeedsMoreDetail)) {
        sendTelemetryEvent(TelemetryEvent.ClueDecision, sessionName, {
            player_name: responder.name,
            player_answer: decisionInfo.response,
            clue: decisionInfo.clue.question,
            answer: decisionInfo.clue.answer,
            clue_value: decisionInfo.clueValue * ((decision === TriviaClueDecision.Correct) ? 1 : -1)
        });
    }

    // if the decision was "needs more detail" this responder is technically still eligible (in fact, they're about to be prompted to respond again)
    let noEligibleRespondersRemaining = (decision !== TriviaClueDecision.NeedsMoreDetail) && !session.getNumEligibleResponders();

    // decide if we should display the correct answer when we reveal this decision
    if (session.getCurrentClue()?.isAllPlayClue()) {
        showCorrectAnswer = true;
    }
    else {
        showCorrectAnswer = (decision === TriviaClueDecision.Correct) || noEligibleRespondersRemaining;
    }

    session.displayingCorrectAnswer = showCorrectAnswer;

    if (decision === TriviaClueDecision.Correct) {
        playAudio(sessionName, AudioType.CorrectDecision);
    }
    else if (decision === TriviaClueDecision.Incorrect) {
        playAudio(sessionName, AudioType.IncorrectDecision);
    }

    startPositionChangeAnimation(sessionName);

    emitToHosts(sessionName, HostServerSocket.RevealClueDecision, showCorrectAnswer);

    if (!session.getCurrentClue()?.isAllPlayClue() && noEligibleRespondersRemaining && decision === TriviaClueDecision.Incorrect) {
        playVoiceLine(sessionName, VoiceLineType.ShowCorrectAnswerAfterMiss, MISS_VOICE_DELAY_MS);
    }
    else {
        playVoiceLine(sessionName, VoiceLineType.RevealClueDecision, (decision === TriviaClueDecision.Incorrect) ? MISS_VOICE_DELAY_MS : 0);

        if ((decision === TriviaClueDecision.Correct) && (session.getCurrentClue()?.bonus === TriviaClueBonus.Wager)) {
            playAudio(sessionName, AudioType.Applause);
        }
    }

    debugLog(LogCategory.ClueDecision, `got clue decision: ${decision}. display correct answer?: ${showCorrectAnswer}`, LogVerbosity.Verbose);

    startTimeout(sessionName, SessionTimeoutType.ReadingClueDecision, () => recursiveRevealClueDecision(sessionName, showCorrectAnswer));
}

function finishRevealClueDecision(sessionName: string, showCorrectAnswer: boolean) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    stopTimeout(sessionName, SessionTimeoutType.ReadingClueDecision);

    // if we displayed the correct answer for any reason, we need to move on to a new clue
    if (showCorrectAnswer) {
        session.updatePendingReaction();

        if (session.getCurrentRound()?.completed) {
            runSafely(sessionName, () => finishRound(sessionName));
            return;
        }
        else {
            session.resetClueSelection();
            emitStateUpdate(sessionName);

            const didForceSelectFinalClue = attemptForceSelectFinalClue(sessionName);
            if (!didForceSelectFinalClue) {
                session.promptClueSelection();
                playVoiceLine(sessionName, VoiceLineType.PromptClueSelection);
                startClueSelectionNudge(sessionName);
            }
        }
    }
    else if (!session.getCurrentClue()?.isAllPlayClue()) {
        const spotlightResponder = session.players[session.spotlightResponderID];

        let clueDecision = TriviaClueDecision.Incorrect;
        if (spotlightResponder && spotlightResponder.clueDecisionInfo) {
            clueDecision = spotlightResponder.clueDecisionInfo.decision;
        }

        switch (clueDecision) {
            case TriviaClueDecision.Incorrect:
                {
                    // if we didn't display the correct answer, there's still at least 1 player who hasn't attempted a response yet
                    displayTossupClue(sessionName);
                }
                break;
            case TriviaClueDecision.NeedsMoreDetail:
                {
                    // re-initate the same responder, giving them an opportunity to provide more detail
                    promptResponse(sessionName, PlayerResponseType.Clue, session.spotlightResponderID);
                }
                break;
        }
    }
    else {
        throw new Error(formatDebugLog(`failed to finish revealing clue decision. all play?: ${session.getCurrentClue()?.isAllPlayClue()}, display correct answer?: ${showCorrectAnswer}`));
    }

    emitStateUpdate(sessionName);
}

export async function finishRound(sessionName: string) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    session.advanceRound();
    emitToHosts(sessionName, HostServerSocket.UpdateReadingCategoryIndex, -1);
    emitStateUpdate(sessionName);

    let announcement = session.isFinalRound() ? SessionAnnouncement.StartFinalRound : SessionAnnouncement.StartRound;

    if (session.state === SessionState.GameOver) {
        announcement = SessionAnnouncement.GameOver;
        session.phaseTimer.logSummary(sessionName);
        playAudio(sessionName, AudioType.LongApplause);

        sendTelemetryEvent(TelemetryEvent.GameFinished, sessionName, {
            num_players: session.getConnectedPlayerIDs().length,
            game_duration_sec: session.getGameDurationSec(),
            session_duration_sec: session.getSessionDurationSec()
        });

        await updateLeaderboard(sessionName);

        // someone may have already started a new game while we were waiting on the leaderboard
        if ((getSession(sessionName) !== session) || (session.state !== SessionState.GameOver)) {
            return;
        }
    }
    else if (session.isFinalRound()) {
        const didForceSelectFinalClue = attemptForceSelectFinalClue(sessionName);
        if (didForceSelectFinalClue) {
            return;
        }
    }

    showAnnouncement(sessionName, announcement, () => {
        let session = getSession(sessionName);
        if (!session) {
            return;
        }

        emitTriviaRoundUpdate(sessionName);

        if (session.state === SessionState.GameOver) {
            return;
        }

        const didForceSelectFinalClue = attemptForceSelectFinalClue(sessionName);
        if (didForceSelectFinalClue) {
            return;
        }

        session.readCategoryNames();
        emitStateUpdate(sessionName);
        recursiveReadCategoryName(sessionName);
    });
}

function handleVoteToReverseDecision(socket: Socket, sessionName: string, responderID: SocketID) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const didReverseDecision = session.voteToReverseDecision(socket.id, responderID);
    if (didReverseDecision) {
        startPositionChangeAnimation(sessionName);

        // don't interrupt a clue for this. the big screen already says what happened
        const isBetweenClues = (session.state === SessionState.PromptClueSelection) && (session.currentAnnouncement === undefined);
        if (isBetweenClues && !session.isPaused()) {
            session.reactionName = session.players[responderID].name;
            playVoiceLine(sessionName, VoiceLineType.RulingReversed);
            startClueSelectionNudge(sessionName);
        }
    }

    emitStateUpdate(sessionName);
}

function handleResponseWindowArrived(socket: Socket, sessionName: string, timeoutType: SessionTimeoutType, windowID: number, slackMs: number) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    const player = session.players[socket.id];
    if (!player || !Number.isFinite(slackMs)) {
        return;
    }

    if (!session.receiveWindowAck(socket.id, windowID)) {
        return;
    }

    attemptAccelerateWindowOpen(sessionName);

    slackMs = Math.round(Math.min(Math.max(slackMs, -60000), 60000));

    debugLog(LogCategory.Timeout, `(${player.name}) received ${SessionTimeoutType[timeoutType]} with ${slackMs}ms of slack time remaining`, LogVerbosity.VeryVerbose);
}

const handlers: Record<PlayerSocket, Function> = {
    [PlayerSocket.Connect]: handleConnect,
    [PlayerSocket.LeaveSession]: handleLeaveSession,
    [PlayerSocket.UpdateSignature]: handleUpdateSignature,
    [PlayerSocket.StartGame]: handleStartGame,
    [PlayerSocket.SelectClue]: handleSelectClue,
    [PlayerSocket.PracticeBuzz]: handlePracticeBuzz,
    [PlayerSocket.Buzz]: handleBuzz,
    [PlayerSocket.UpdateResponse]: handleUpdateResponse,
    [PlayerSocket.SubmitResponse]: handleSubmitResponse,
    [PlayerSocket.VoteToReverseDecision]: handleVoteToReverseDecision,
    [PlayerSocket.ResponseWindowArrived]: handleResponseWindowArrived
}

export default function handlePlayerEvent(socket: Socket, event: PlayerSocket, ...args: any[]) {
    // this could occur before this player has joined a session
    // (its handler won't take sessionName as its second param like all the other ones do)
    if (event === PlayerSocket.Connect) {
        runSafely("", () => handlers[event](socket, ...args), socket);
        return;
    }

    const sessionName = (socket as any).sessionName;

    // aside from connecting, these events only mean something if they came from someone who's actually playing
    if (!getSession(sessionName)?.players[socket.id]) {
        return;
    }

    runSafely(sessionName, () => handlers[event](socket, sessionName, ...args), socket);
}
