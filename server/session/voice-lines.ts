import {
    ALL_PLAY_REVEAL_CLUE_DECISION_VOICE_LINES,
    ANOTHER_WAGER_BONUS_VOICE_LINES,
    CHECKING_RESPONSE_VOICE_LINES,
    CLEARED_CATEGORY_PROMPT_CLUE_SELECTION_VOICE_LINES,
    CLOSE_FINAL_VOICE_LINES,
    CLUE_SELECTION_NUDGE_VOICE_LINES,
    DISPLAY_CORRECT_ANSWER_AFTER_MISS_VOICE_LINES,
    DISPLAY_CORRECT_ANSWER_VOICE_LINES,
    FIRST_PROMPT_CLUE_SELECTION_VOICE_LINES,
    FIRST_WAGER_BONUS_VOICE_LINES,
    getEnumName,
    getRandomChoiceNoRepeat,
    HOST_REACTION_VOICE_LINES,
    INTRODUCE_ALL_WAGER_CLUE_VOICE_LINES,
    LAST_WAGER_BONUS_VOICE_LINES,
    NOBODY_BUZZED_VOICE_LINES,
    PLAYED_ALONG_CORRECTLY_VOICE_LINES,
    PROMPT_CLUE_SELECTION_VOICE_LINES,
    QUOTED_LETTER_CATEGORY_VOICE_LINES,
    QUOTED_MULTIPLE_CATEGORY_VOICE_LINES,
    QUOTED_OTHER_CATEGORY_VOICE_LINES,
    QUOTED_WORD_CATEGORY_VOICE_LINES,
    READ_CLUE_SELECTION_VOICE_LINE,
    READ_FIRST_CATEGORY_NAME_VOICE_LINES,
    READ_LAST_CATEGORY_NAME_VOICE_LINES,
    READ_MIDDLE_CATEGORY_NAME_VOICE_LINES,
    REVEAL_ALL_WAGER_CATEGORY_VOICE_LINE,
    REVEAL_FINAL_WAGER_VOICE_LINES,
    REVEAL_FIRST_FINAL_WAGER_VOICE_LINES,
    RULING_REVERSED_VOICE_LINES,
    RUNAWAY_FINAL_VOICE_LINES,
    SECOND_TO_LAST_WAGER_BONUS_VOICE_LINES,
    SECOND_WAGER_BONUS_VOICE_LINES,
    SESSION_ANNOUNCEMENT_VOICE_LINES,
    SessionAnnouncement,
    START_DOUBLE_ROUND_LEADER_VOICE_LINES,
    START_DOUBLE_ROUND_VOICE_LINES,
    START_FINAL_ROUND_LEADER_VOICE_LINES,
    START_ROUND_LEADER_VOICE_LINES,
    TIED_FINAL_VOICE_LINES,
    TIED_GAME_OVER_VOICE_LINES,
    TOSSUP_REVEAL_CLUE_DECISION_VOICE_LINES,
    TriviaClueBonus,
    TriviaClueDecision,
    VoiceLineType,
    VoiceLineVariable,
    WELCOME_VOICE_LINES
} from "clues-shared";

import type { VoiceLineSubject } from "./host-reactions.js";
import type { Session } from "./session.js";
import { chooseFreshVoiceLine } from "../misc/fresh-voice-lines.js";
import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";
import { formatSpokenVoiceLine, getQuotedCategoryTexts, getSpokenAnswer, joinWithAnd } from "../misc/text-utils.js";

// a joke is only funny the first time, so this remembers what the host's already heard
function chooseFresh(session: Session, voiceLines: string[]) {
    return chooseFreshVoiceLine(session.hosts[session.creatorSocketID]?.clientID ?? "", voiceLines);
}

// set the stage before the final wagers. how close is it?
function describeFinalStandings(session: Session) {
    const [first, second] = Object.values(session.players)
        .filter(player => !player.removed && player.score > 0)
        .sort((a, b) => b.score - a.score);
    if (!first || !second) {
        return undefined;
    }

    const isTied = first.score === second.score;
    const canCatchUp = second.score * 2 >= first.score;

    return {
        subject: { name: first.name, amount: first.score - second.score },
        voiceLine: chooseFresh(session, isTied ? TIED_FINAL_VOICE_LINES : canCatchUp ? CLOSE_FINAL_VOICE_LINES : RUNAWAY_FINAL_VOICE_LINES)
    };
}

// did the player who's about to choose a clue get every single clue in this category right?
// a voice might spell out anything in capital letters, and not everyone types their name the same way
function getSpokenName(name: string) {
    return name.toLowerCase();
}

export function didClueSelectorClearCategory(session: Session) {
    const clueSelector = session.players[session.clueSelectorID];
    return !!clueSelector && !!session.getCurrentCategory()?.didPlayerClear(clueSelector.clientID);
}

// custom games can have any number of these, so count what's really left
function getWagerBonusVoiceLines({ triviaGame, roundIndex, wagerBonusCount }: Session) {
    const [numLeftInRound = 0, ...numLeftInOtherRounds] = (triviaGame?.rounds ?? [])
        .slice(roundIndex)
        .map(round => round.categories.flatMap(category => category.clues).filter(clue => clue.bonus === TriviaClueBonus.Wager && !clue.completed).length);
    const isAnyLeftLater = numLeftInOtherRounds.some(numLeft => numLeft > 0);

    if (!numLeftInRound && !isAnyLeftLater) {
        return LAST_WAGER_BONUS_VOICE_LINES;
    }

    if (wagerBonusCount <= 1) {
        return FIRST_WAGER_BONUS_VOICE_LINES;
    }

    if (numLeftInRound === 1) {
        return SECOND_TO_LAST_WAGER_BONUS_VOICE_LINES;
    }

    return wagerBonusCount === 2 ? SECOND_WAGER_BONUS_VOICE_LINES : ANOTHER_WAGER_BONUS_VOICE_LINES;
}

// the whole room can see the scoreboard, so the host only gets to say what's true
function getAnnouncementVoiceLines(session: Session, announcement: SessionAnnouncement) {
    // someone who's broke isn't much of a leader, but they can still win
    const leader = session.getCurrentLeader();
    const hasLeader = !!leader && leader.score > 0;

    switch (announcement) {
        case SessionAnnouncement.ClueBonusWager:
            return getWagerBonusVoiceLines(session);
        case SessionAnnouncement.StartRound: {
            const { triviaGame, roundIndex } = session;
            const clueValueStep = triviaGame?.rounds[roundIndex]?.settings.clueValueStep;
            const prevClueValueStep = triviaGame?.rounds[roundIndex - 1]?.settings.clueValueStep;

            if (roundIndex === 1 && clueValueStep && prevClueValueStep && clueValueStep === prevClueValueStep * 2) {
                return hasLeader ? START_DOUBLE_ROUND_LEADER_VOICE_LINES : START_DOUBLE_ROUND_VOICE_LINES;
            }

            return hasLeader ? START_ROUND_LEADER_VOICE_LINES : SESSION_ANNOUNCEMENT_VOICE_LINES[announcement];
        }
        case SessionAnnouncement.StartFinalRound:
            return hasLeader ? START_FINAL_ROUND_LEADER_VOICE_LINES : SESSION_ANNOUNCEMENT_VOICE_LINES[announcement];
        case SessionAnnouncement.GameOver:
            return leader ? SESSION_ANNOUNCEMENT_VOICE_LINES[announcement] : TIED_GAME_OVER_VOICE_LINES;
        default:
            return SESSION_ANNOUNCEMENT_VOICE_LINES[announcement];
    }
}

// a voice can skip a symbol or miss the joke when there's only a category name to go by
const SPOKEN_CATEGORY_NAMES = new Map([
    ["#", "hashtag"],
    ["*", "asterisk"],
    [">", "greater than"],
    ['"!"', "exclamation point"],
    ["@$&!", "at sign, dollar sign, ampersand, exclamation point"],
    ["$ in the news", "money in the news"],
    ["make $$$ in your spare time!", "make money in your spare time!"],
    ["ga$", "gas"],
    ["01/01/01", "January first, 2001"],
    ["11/30", "November thirtieth"],
    ["the fabulous (18)50s", "the fabulous 1850s"],
    ["the 4-ts", "the four T's"],
    ["d(5 letters)d", "D, five letters, D"],
    ["it's pg-13", "it's P.G. thirteen"],
    ["ps2", "P.S. two"],
    ["int. org.", "international organization"],
    ["misc.", "miscellaneous"],
    ["jan.", "January"],
    ["penn. names", "Pennsylvania names"],
    ["five about tenn.", "five about Tennessee"],
    ["so. cal.", "Southern California"],
    ["geo. abbrev.", "geographic abbreviations"],
    ["dict. abbrev.", "dictionary abbreviations"],
    ["an abbrev. categ.", "an abbreviated category"],
    ["jr.'s & sr.'s", "juniors & seniors"],
    ['phony."com"s', "phony dot coms"],
    ['"ii", sir!', "aye aye, sir!"],
    // some boards are about people called "the third", others about words with three i's
    ["iii", "I.I.I"],
    ["profiles in carvage ii", "profiles in carvage two"],
    ["the ii", "the second"],
    ["the iii", "the third"],
    ["celebrating the iv", "celebrating the fourth"],
    ["vi pack", "six pack"],
    ["bush i & ii cabinet members", "Bush one & two cabinet members"],
    ["initials to roman numerals to numbers ii", "initials to Roman numerals to numbers two"],
    ["initials to roman numerals to numbers iii", "initials to Roman numerals to numbers three"],
    ['back in the 6-"t"s', "back in the six T's"],
    ['2-"to"-2', "two, to, two"],
    ["you got 2 as & 1b", "you got two A's & one B"],
    ["m*a*s*h", "Mash"],
    ["mssng vwls", "missing vowels"],
    ["vwllss", "vowelless"],
    ["vwllss flwrs", "vowelless flowers"],
    ["vwllss frt", "vowelless fruit"],
    ["vwllss cntrs", "vowelless countries"],
    ["vwllss vgtbls", "vowelless vegetables"]
]);

function getSpokenCategoryName(name: string) {
    // course numbers like "psych 101" are read differently from highway numbers
    if (!name.endsWith("highway 101")) {
        name = name.replace(/ 10([12])$/, " one oh $1");
    }
    return SPOKEN_CATEGORY_NAMES.get(name) ?? name.replace(/\bsgt\. (?=pepper)/g, "Sergeant ");
}

// the title can be a pun, but when we explain the quotation marks players need to hear the actual letters
const QUOTED_SYMBOLS = new Map([
    ["!", "exclamation point"],
    ["ii", "I.I"],
    ["iv", "I.V"],
    ["ix", "I.X"]
]);

// decide what the host should say. returns undefined if there's nothing worth saying
export function chooseVoiceLine(session: Session, type: VoiceLineType, subject?: VoiceLineSubject) {
    debugLog(LogCategory.Voice, `choosing a voice line of type: ${getEnumName(VoiceLineType, type)}`, LogVerbosity.Verbose);

    let voiceLine: string = "";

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
                } else if (session.readingCategoryIndex === currentRound.settings.numCategories - 1) {
                    voiceLine = getRandomChoiceNoRepeat(READ_LAST_CATEGORY_NAME_VOICE_LINES);
                } else {
                    voiceLine = getRandomChoiceNoRepeat(READ_MIDDLE_CATEGORY_NAME_VOICE_LINES);
                }

                const [quotedText, ...otherQuotedTexts] = getQuotedCategoryTexts(session.getReadingCategory()?.name || "");
                if (otherQuotedTexts.length) {
                    voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_MULTIPLE_CATEGORY_VOICE_LINES)}`;
                } else if (quotedText !== undefined) {
                    if (/^[a-z]$/i.test(quotedText)) {
                        voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_LETTER_CATEGORY_VOICE_LINES)}`;
                    } else if (/^[a-z]+$/i.test(quotedText) && !QUOTED_SYMBOLS.has(quotedText)) {
                        voiceLine += `. ${getRandomChoiceNoRepeat(QUOTED_WORD_CATEGORY_VOICE_LINES)}`;
                    } else {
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

                voiceLine = getRandomChoiceNoRepeat(getAnnouncementVoiceLines(session, session.currentAnnouncement));

                const standings = session.currentAnnouncement === SessionAnnouncement.ClueBonusAllWager ? describeFinalStandings(session) : undefined;
                if (standings) {
                    subject = standings.subject;
                    voiceLine = `${standings.voiceLine} ${voiceLine}`;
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
                    return undefined;
                }

                const currentClue = session.getCurrentClue();

                const keptControlAfterWagerBonus = currentClue?.bonus === TriviaClueBonus.Wager && clueSelector.clueDecisionInfo?.clue.id === currentClue.id;

                if (didClueSelectorClearCategory(session)) {
                    voiceLine = getRandomChoiceNoRepeat(CLEARED_CATEGORY_PROMPT_CLUE_SELECTION_VOICE_LINES);
                } else if (session.hasNewClueSelector() || keptControlAfterWagerBonus) {
                    voiceLine = getRandomChoiceNoRepeat(
                        session.isFirstClueSelection() ? FIRST_PROMPT_CLUE_SELECTION_VOICE_LINES : PROMPT_CLUE_SELECTION_VOICE_LINES
                    );
                }

                const reaction = session.reactions.take();
                if (reaction) {
                    subject = reaction;
                    voiceLine = `${chooseFresh(session, HOST_REACTION_VOICE_LINES[reaction.reaction])} ${voiceLine}`.trim();
                }
            }
            break;
        case VoiceLineType.ClueSelectionNudge:
            {
                voiceLine = chooseFresh(session, CLUE_SELECTION_NUDGE_VOICE_LINES);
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
                if (!spotlightResponder?.clueDecisionInfo) {
                    debugLog(LogCategory.Voice, "early out. session didn't have a valid spotlight responder", LogVerbosity.Verbose);
                    break;
                }

                if (session.getCurrentClue()?.isAllPlayClue()) {
                    voiceLine = getRandomChoiceNoRepeat(ALL_PLAY_REVEAL_CLUE_DECISION_VOICE_LINES[spotlightResponder.clueDecisionInfo.decision]);

                    // the correct answer shows up along with the first of the final decisions
                    const isFirstResponder = session.currentResponderIDs[0] === session.spotlightResponderID;
                    if (isFirstResponder && spotlightResponder.clueDecisionInfo.decision === TriviaClueDecision.Incorrect) {
                        voiceLine += ` ${getRandomChoiceNoRepeat(DISPLAY_CORRECT_ANSWER_VOICE_LINES)}`;
                    }
                } else {
                    voiceLine = getRandomChoiceNoRepeat(TOSSUP_REVEAL_CLUE_DECISION_VOICE_LINES[spotlightResponder.clueDecisionInfo.decision]);
                }
            }
            break;
        case VoiceLineType.CheckingResponse:
            {
                voiceLine = getRandomChoiceNoRepeat(CHECKING_RESPONSE_VOICE_LINES);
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
                voiceLine = chooseFresh(session, NOBODY_BUZZED_VOICE_LINES);
            }
            break;
        case VoiceLineType.RulingReversed:
            {
                voiceLine = chooseFresh(session, RULING_REVERSED_VOICE_LINES);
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
        case VoiceLineType.PlayedAlongCorrectly:
            {
                voiceLine = getRandomChoiceNoRepeat(PLAYED_ALONG_CORRECTLY_VOICE_LINES);
            }
            break;
    }

    if (!voiceLine) {
        debugLog(LogCategory.Voice, "early out. no valid voice line", LogVerbosity.Verbose);
        return undefined;
    }

    voiceLine = voiceLine.replaceAll(VoiceLineVariable.RoundNumber, () => `${session.roundIndex + 1}`);

    const readingCategoryName = session.getReadingCategory()?.name;
    if (readingCategoryName) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ReadingCategoryName, () => getSpokenCategoryName(readingCategoryName));

        const quotedTexts = getQuotedCategoryTexts(readingCategoryName);
        if (quotedTexts.length) {
            voiceLine = voiceLine.replaceAll(VoiceLineVariable.QuotedCategoryText, () =>
                joinWithAnd(quotedTexts.map(text => QUOTED_SYMBOLS.get(text) ?? text))
            );
        }
    }

    const categoryName = session.getCurrentCategory()?.name;
    if (categoryName) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.CategoryName, () => getSpokenCategoryName(categoryName));
    }

    const clue = session.getCurrentClue();
    if (clue) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClueValue, () => `${clue.value}`);
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClueAnswer, () => getSpokenAnswer(clue.answer, categoryName, clue.question));
    }

    if (subject) {
        const { name, amount } = subject;
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ReactionName, () => getSpokenName(name));
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ReactionAmount, () => `${amount} dollars`);
    }

    const clueSelector = session.players[session.clueSelectorID];
    if (clueSelector) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.ClueSelectorName, () => getSpokenName(clueSelector.name));
    }

    const spotlightResponder = session.players[session.spotlightResponderID];
    if (spotlightResponder) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.SpotlightResponderName, () => getSpokenName(spotlightResponder.name));
    }

    const leader = session.getCurrentLeader();
    if (leader) {
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.LeaderName, () => getSpokenName(leader.name));
        voiceLine = voiceLine.replaceAll(VoiceLineVariable.LeaderScore, () => `${leader.score} dollars`);
    }

    voiceLine = formatSpokenVoiceLine(voiceLine, type, categoryName);

    debugLog(LogCategory.Voice, `final spoken voice line: "${voiceLine}"`, LogVerbosity.Verbose);

    return voiceLine;
}
