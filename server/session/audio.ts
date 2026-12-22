
import {
    ALL_PLAY_REVEAL_CLUE_DECISION_VOICE_LINES, AudioType, CHECKING_RESPONSE_VOICE_LINES, CLEARED_CATEGORY_PROMPT_CLUE_SELECTION_VOICE_LINES,
    CLOSE_FINAL_VOICE_LINES, CLUE_SELECTION_NUDGE_VOICE_LINES, DISPLAY_CORRECT_ANSWER_AFTER_MISS_VOICE_LINES, DISPLAY_CORRECT_ANSWER_VOICE_LINES, FIRST_PROMPT_CLUE_SELECTION_VOICE_LINES, FIRST_WAGER_BONUS_VOICE_LINES, getOrdinalString,
    getRandomChoiceNoRepeat, HOST_REACTION_VOICE_LINES, HostServerSocket,
    INTRODUCE_ALL_WAGER_CLUE_VOICE_LINES, LAST_WAGER_BONUS_VOICE_LINES, LEADERBOARD_GAME_OVER_VOICE_LINES, LEADERBOARD_TYPE_DISPLAY_NAMES,
    NOBODY_BUZZED_VOICE_LINES, PLAYED_ALONG_CORRECTLY_VOICE_LINES, RULING_REVERSED_VOICE_LINES, RUNAWAY_FINAL_VOICE_LINES, TIED_FINAL_VOICE_LINES,
    PROMPT_CLUE_SELECTION_VOICE_LINES, QUOTED_LETTER_CATEGORY_VOICE_LINES, QUOTED_MULTIPLE_CATEGORY_VOICE_LINES, QUOTED_OTHER_CATEGORY_VOICE_LINES,
    QUOTED_WORD_CATEGORY_VOICE_LINES, READ_CLUE_SELECTION_VOICE_LINE, READ_FIRST_CATEGORY_NAME_VOICE_LINES, READ_LAST_CATEGORY_NAME_VOICE_LINES,
    READ_MIDDLE_CATEGORY_NAME_VOICE_LINES, REVEAL_ALL_WAGER_CATEGORY_VOICE_LINE, REVEAL_FINAL_WAGER_VOICE_LINES, REVEAL_FIRST_FINAL_WAGER_VOICE_LINES, SECOND_WAGER_BONUS_VOICE_LINES, SESSION_ANNOUNCEMENT_VOICE_LINES,
    SessionAnnouncement, TriviaClueDecision, TOSSUP_REVEAL_CLUE_DECISION_VOICE_LINES, TriviaClueBonus, VoiceLineType, VoiceLineVariable, WELCOME_VOICE_LINES,
} from "jparty-shared";

import { Session } from "./session.js";
import { emitToHosts, getSession } from "./session-utils.js";
import { shouldStreamVoiceAudio } from "../api-requests/tts.js";
import { chooseFreshVoiceLine } from "../misc/fresh-voice-lines.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatSpokenVoiceLine, getQuotedCategoryTexts } from "../misc/text-utils.js";

export function playAudio(sessionName: string, audioType: AudioType) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    emitToHosts(sessionName, HostServerSocket.PlayAudio, audioType);
}

function joinQuotedCategoryTexts(quotedTexts: string[]) {
    if (quotedTexts.length <= 1) {
        return quotedTexts[0] || "";
    }

    return `${quotedTexts.slice(0, -1).join(", ")} and ${quotedTexts[quotedTexts.length - 1]}`;
}

// set the stage before the final wagers. how close is it?
function getFinalStandingsVoiceLine(session: Session, hostClientID: string) {
    const players = Object.values(session.players).filter(player => !player.removed && (player.score > 0)).sort((a, b) => b.score - a.score);
    if (players.length < 2) {
        return "";
    }

    const [first, second] = players;

    session.reactionName = first.name;
    session.reactionAmount = first.score - second.score;

    if (first.score === second.score) {
        return chooseFreshVoiceLine(hostClientID, TIED_FINAL_VOICE_LINES);
    }

    return chooseFreshVoiceLine(hostClientID, ((second.score * 2) >= first.score) ? CLOSE_FINAL_VOICE_LINES : RUNAWAY_FINAL_VOICE_LINES);
}

export function playVoiceLine(sessionName: string, type: VoiceLineType, delayMs: number = 0) {
    let session = getSession(sessionName);
    if (!session) {
        return;
    }

    debugLog(LogCategory.Voice, `playing voice line of type: ${VoiceLineType[type]}`, LogVerbosity.Verbose);

    let voiceLine: string = "";

    const hostClientID = session.hosts[session.creatorSocketID]?.clientID ?? "";
    const chooseFresh = (voiceLines: string[]) => chooseFreshVoiceLine(hostClientID, voiceLines);

    switch (type) {
        case VoiceLineType.ReadCategoryName:
            {
                const currentRound = session.getCurrentRound();
                if (!currentRound) {
                    break;
                }

                if (session.readingCategoryIndex === 0) {
                    voiceLine = getRandomChoiceNoRepeat(READ_FIRST_CATEGORY_NAME_VOICE_LINES);

                    if (session.roundIndex === 0) {
                        // if we're reading the first category for the first round, tack on an extra line welcoming players to the game
                        voiceLine = getRandomChoiceNoRepeat(WELCOME_VOICE_LINES) + voiceLine;
                    }
                }
                else if (session.readingCategoryIndex === (currentRound.settings.numCategories - 1)) {
                    voiceLine = getRandomChoiceNoRepeat(READ_LAST_CATEGORY_NAME_VOICE_LINES);
                }
                else {
                    voiceLine = getRandomChoiceNoRepeat(READ_MIDDLE_CATEGORY_NAME_VOICE_LINES);
                }

                const quotedTexts = getQuotedCategoryTexts(session.getReadingCategory()?.name || "");
                if (quotedTexts.length > 1) {
                    voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_MULTIPLE_CATEGORY_VOICE_LINES)}`;
                }
                else if (quotedTexts.length === 1) {
                    const quotedText = quotedTexts[0];

                    if (/^[a-z]$/i.test(quotedText)) {
                        voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_LETTER_CATEGORY_VOICE_LINES)}`;
                    }
                    else if (/^[a-z]+$/i.test(quotedText)) {
                        voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_WORD_CATEGORY_VOICE_LINES)}`;
                    }
                    else {
                        voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_OTHER_CATEGORY_VOICE_LINES)}`;
                    }
                }
            }
            break;
        case VoiceLineType.Announcement:
            {
                if (session.currentAnnouncement === undefined) {
                    debugLog(LogCategory.Voice, "early out. session didn't have a current announcement", LogVerbosity.Verbose);
                    break;
                }

                if (session.currentAnnouncement === SessionAnnouncement.ClueBonusWager) {
                    if (session.wagerBonusCount <= 1) {
                        voiceLine = getRandomChoiceNoRepeat(FIRST_WAGER_BONUS_VOICE_LINES);
                    }
                    else if (session.wagerBonusCount === 2) {
                        voiceLine = getRandomChoiceNoRepeat(SECOND_WAGER_BONUS_VOICE_LINES);
                    }
                    else {
                        voiceLine = getRandomChoiceNoRepeat(LAST_WAGER_BONUS_VOICE_LINES);
                    }
                }
                else if ((session.currentAnnouncement === SessionAnnouncement.GameOver) && session.getCurrentLeader()?.claimedLeaderboardSpot) {
                    voiceLine = getRandomChoiceNoRepeat(LEADERBOARD_GAME_OVER_VOICE_LINES);
                }
                else {
                    voiceLine = getRandomChoiceNoRepeat(SESSION_ANNOUNCEMENT_VOICE_LINES[session.currentAnnouncement]);

                    if (session.currentAnnouncement === SessionAnnouncement.ClueBonusAllWager) {
                        voiceLine = `${getFinalStandingsVoiceLine(session, hostClientID)} ${voiceLine}`.trim();
                    }
                }
            }
            break;
        case VoiceLineType.PromptClueSelection:
            {
                const clueSelector = session.players[session.clueSelectorID];
                if (!clueSelector) {
                    debugLog(LogCategory.Voice, "early out. session didn't have a clue selector", LogVerbosity.Verbose);
                    break;
                }

                const finalCluePosition = session.getCurrentRound()?.getFinalCluePosition();
                if (finalCluePosition) {
                    debugLog(LogCategory.Voice, "early out. trying to prompt clue selection on the final clue", LogVerbosity.Verbose);
                    return;
                }

                const currentCategory = session.getCurrentCategory();
                const currentClue = session.getCurrentClue();

                const keptControlAfterWagerBonus = (currentClue?.bonus === TriviaClueBonus.Wager) &&
                    (clueSelector.clueDecisionInfo?.clue.id === currentClue.id);

                if (currentCategory && currentCategory.didPlayerClear(clueSelector.clientID)) {
                    playAudio(sessionName, AudioType.Applause);
                    voiceLine = getRandomChoiceNoRepeat(CLEARED_CATEGORY_PROMPT_CLUE_SELECTION_VOICE_LINES);
                }
                else if (session.hasNewClueSelector() || keptControlAfterWagerBonus) {
                    voiceLine = getRandomChoiceNoRepeat(session.isFirstClueSelection() ?
                        FIRST_PROMPT_CLUE_SELECTION_VOICE_LINES : PROMPT_CLUE_SELECTION_VOICE_LINES);
                }

                const reactionInfo = session.pendingReaction;
                session.pendingReaction = undefined;

                if (reactionInfo) {
                    session.reactionName = reactionInfo.playerName;
                    session.reactionAmount = reactionInfo.amount;
                    voiceLine = `${chooseFresh(HOST_REACTION_VOICE_LINES[reactionInfo.reaction])} ${voiceLine}`.trim();
                }
            }
            break;
        case VoiceLineType.ReadClueSelection:
            {
                voiceLine = READ_CLUE_SELECTION_VOICE_LINE;
            }
            break;
        case VoiceLineType.ReadClue:
            {
                const clue = session.getCurrentClue();
                if (clue) {
                    voiceLine = clue.question;
                }
            }
            break;
        case VoiceLineType.RevealClueDecision:
            {
                const spotlightResponder = session.players[session.spotlightResponderID];
                if (!spotlightResponder || !spotlightResponder.clueDecisionInfo) {
                    debugLog(LogCategory.Voice, "early out. session didn't have a valid spotlight responder", LogVerbosity.Verbose);
                    break;
                }

                if (session.getCurrentClue()?.isAllPlayClue()) {
                    voiceLine = getRandomChoiceNoRepeat(ALL_PLAY_REVEAL_CLUE_DECISION_VOICE_LINES[spotlightResponder.clueDecisionInfo.decision]);

                    // the correct answer shows up along with the first of the final decisions
                    const isFirstResponder = session.currentResponderIDs[0] === session.spotlightResponderID;
                    if (isFirstResponder && (spotlightResponder.clueDecisionInfo.decision === TriviaClueDecision.Incorrect)) {
                        voiceLine += ` ${getRandomChoiceNoRepeat(DISPLAY_CORRECT_ANSWER_VOICE_LINES)}`;
                    }
                }
                else {
                    voiceLine = getRandomChoiceNoRepeat(TOSSUP_REVEAL_CLUE_DECISION_VOICE_LINES[spotlightResponder.clueDecisionInfo.decision]);
                }
            }
            break;
        case VoiceLineType.ShowCorrectAnswer:
            {
                voiceLine = getRandomChoiceNoRepeat(DISPLAY_CORRECT_ANSWER_VOICE_LINES);
            }
            break;
        case VoiceLineType.ShowCorrectAnswerAfterMiss:
            {
                voiceLine = getRandomChoiceNoRepeat(DISPLAY_CORRECT_ANSWER_AFTER_MISS_VOICE_LINES);
            }
            break;
        case VoiceLineType.NobodyBuzzed:
            {
                voiceLine = chooseFresh(NOBODY_BUZZED_VOICE_LINES);
            }
            break;
        case VoiceLineType.CheckingResponse:
            {
                voiceLine = getRandomChoiceNoRepeat(CHECKING_RESPONSE_VOICE_LINES);
            }
            break;
        case VoiceLineType.ClueSelectionNudge:
            {
                voiceLine = chooseFresh(CLUE_SELECTION_NUDGE_VOICE_LINES);
            }
            break;
        case VoiceLineType.RulingReversed:
            {
                voiceLine = chooseFresh(RULING_REVERSED_VOICE_LINES);
            }
            break;
        case VoiceLineType.PlayedAlongCorrectly:
            {
                voiceLine = getRandomChoiceNoRepeat(PLAYED_ALONG_CORRECTLY_VOICE_LINES);
            }
            break;
        case VoiceLineType.RevealAllWagerCategory:
            {
                voiceLine = REVEAL_ALL_WAGER_CATEGORY_VOICE_LINE;
            }
            break;
        case VoiceLineType.IntroduceAllWagerClue:
            {
                voiceLine = getRandomChoiceNoRepeat(INTRODUCE_ALL_WAGER_CLUE_VOICE_LINES);
            }
            break;
        case VoiceLineType.RevealFinalWager:
            {
                const isFirstResponder = session.currentResponderIDs[0] === session.spotlightResponderID;
                voiceLine = getRandomChoiceNoRepeat(isFirstResponder ? REVEAL_FIRST_FINAL_WAGER_VOICE_LINES : REVEAL_FINAL_WAGER_VOICE_LINES);
            }
            break;
    }

    if (!voiceLine) {
        debugLog(LogCategory.Voice, "early out. no valid voice line", LogVerbosity.Verbose);
        return;
    }

    voiceLine = voiceLine.replaceAll(VoiceLineVariable.RoundNumber, () => `${session.roundIndex + 1}`);

    const readingCategoryName = session.getReadingCategory()?.name;
    if (readingCategoryName) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ReadingCategoryName, () => readingCategoryName);

        const quotedTexts = getQuotedCategoryTexts(readingCategoryName);
        if (quotedTexts.length) {
            voiceLine = voiceLine.replaceAll(VoiceLineVariable.QuotedCategoryText, () => joinQuotedCategoryTexts(quotedTexts));
        }
    }

    const categoryName = session.getCurrentCategory()?.name;
    if (categoryName) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.CategoryName, () => categoryName);
    }

    const clue = session.getCurrentClue();
    if (clue) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClueValue, () => `${clue.value}`);
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClueAnswer, () => clue.answer);
    }

    voiceLine = voiceLine.replaceAll(VoiceLineVariable.ReactionName, () => session.reactionName);
    voiceLine = voiceLine.replaceAll(VoiceLineVariable.ReactionAmount, () => `${session.reactionAmount} dollars`);

    const clueSelector = session.players[session.clueSelectorID];
    if (clueSelector) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClueSelectorName, () => clueSelector.name);
    }

    const spotlightResponder = session.players[session.spotlightResponderID];
    if (spotlightResponder) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.SpotlightResponderName, () => spotlightResponder.name);
    }

    const leader = session.getCurrentLeader();
    if (leader) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.LeaderName, () => leader.name);
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.LeaderScore, () => `${leader.score} dollars`);

        const claimedSpot = leader.claimedLeaderboardSpot;
        if (claimedSpot) {
            voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClaimedLeaderboardSpot, () => `the ${getOrdinalString(claimedSpot.spot)} spot on the ${LEADERBOARD_TYPE_DISPLAY_NAMES[claimedSpot.type]} leaderboard`);
        }
    }

    voiceLine = formatSpokenVoiceLine(voiceLine, type);
    session.setCurrentVoiceLine(voiceLine);

    debugLog(LogCategory.Voice, `final spoken voice line: \"${voiceLine}\"`, LogVerbosity.Verbose);

    // a delay gives whatever sound is currently playing some room to breathe before the host starts talking over it
    const emitPlayVoice = () => {
        let session = getSession(sessionName);
        if (!session || (session.currentVoiceLine !== voiceLine)) {
            return;
        }

        emitCurrentVoiceLine(sessionName);
    }

    if (delayMs > 0) {
        setTimeout(emitPlayVoice, delayMs);
    }
    else {
        emitPlayVoice();
    }
}

export function emitCurrentVoiceLine(sessionName: string) {
    let session = getSession(sessionName);

    if (!session || !session.currentVoiceLine) {
        return;
    }

    // this will have to wait until the game is back
    if (session.isPaused()) {
        session.currentVoiceLineHeld = true;
        return;
    }

    session.currentVoiceLineHeld = false;

    emitToHosts(sessionName, HostServerSocket.PlayVoice, session.voiceType, session.currentVoiceLine, shouldStreamVoiceAudio(session.voiceType), session.voiceSpeed);
}
