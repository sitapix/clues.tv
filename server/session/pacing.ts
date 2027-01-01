import { getVoiceDurationMs, SessionAnnouncement, SessionState, SessionTimeoutType, TriviaClueBonus } from "clues-shared";

import type { Session } from "./session.js";

// how long everything takes

// we should never need to fall back on this but just in case...
const DEFAULT_DURATION_MS = 3000;

// announcements animate in and out of frame. never let one end before it's had real time on screen, even if its voice line finished quickly
const MIN_ANNOUNCEMENT_DURATION_MS = 2500;

const MIN_ANNOUNCEMENT_DURATION_MS_OVERRIDES: { [key in SessionAnnouncement]?: number } = {
    [SessionAnnouncement.ClueBonusAllWager]: 5000,
    // there are rules to read
    [SessionAnnouncement.ClueBonusAllPlay]: 4000
};

// an all play reveal puts everyone's decisions on screen at once. this warrants extra reading time
const ALL_PLAY_DECISION_READING_PAD_MS = 1000;

// there's an answer from every player to read
const ALL_PLAY_READING_DURATION_MS_PER_PLAYER = 800;
const MAX_ALL_PLAY_READING_DURATION_MS = 6000;

// a phone only has room for one thing at a time, and the answer makes way for the board as soon as this is over
const MIN_PHONE_ANSWER_DURATION_MS = 5000;

// someone else is waiting to buzz in, and all there is to read is that this one was wrong
const MAX_MISS_DURATION_MS = 1500;

const FINAL_REVEAL_STEP_DURATION_MS = 2000;
const FINAL_REVEAL_DECISION_DURATION_MS = 3000;

// the first buzz doesn't always come from the fastest player, it might just be the fastest connection. so give everyone else's a moment to get here
const TOSSUP_WINDOW_DURATION_MS = 300;

const CLUE_SELECTION_NUDGE_DELAY_MS = 12000;

// how long the next clue waits for a vote, starting with the first one. it's enough for everyone to find the button, and most of it usually goes by while
// the answer's still up
const REVERSAL_VOTE_DURATION_MS = 10000;

function getVoiceLineDurationMs(session: Session) {
    return getVoiceDurationMs(session.currentVoiceLine) / session.voiceSpeed;
}

function getMinAnnouncementDurationMs(session: Session) {
    const { currentAnnouncement } = session;
    const overrideDurationMs = currentAnnouncement !== undefined ? MIN_ANNOUNCEMENT_DURATION_MS_OVERRIDES[currentAnnouncement] : undefined;

    return overrideDurationMs ?? MIN_ANNOUNCEMENT_DURATION_MS;
}

function getMinRevealDurationMs(session: Session) {
    // the final reveal has a few steps for every single player, so keep it moving
    if (session.getCurrentClue()?.bonus === TriviaClueBonus.AllWager) {
        if (session.state === SessionState.WaitingForClueDecision) {
            return FINAL_REVEAL_STEP_DURATION_MS;
        }

        if (session.spotlightResponderID) {
            return FINAL_REVEAL_DECISION_DURATION_MS;
        }
    }

    let durationMs = session.triviaGame ? session.triviaGame.settings.revealDecisionDurationSec * 1000 : DEFAULT_DURATION_MS;

    if (session.getCurrentClue()?.bonus === TriviaClueBonus.AllPlay && session.displayingCorrectAnswer) {
        const readingDurationMs = session.currentResponderIDs.length * ALL_PLAY_READING_DURATION_MS_PER_PLAYER;
        durationMs = Math.max(durationMs, Math.min(readingDurationMs, MAX_ALL_PLAY_READING_DURATION_MS));
    }

    // the clue isn't over, so there's no answer to look at yet
    if (session.state === SessionState.ReadingClueDecision && !session.displayingCorrectAnswer) {
        return Math.min(durationMs, MAX_MISS_DURATION_MS);
    }

    return !session.hasBigScreen && session.displayingCorrectAnswer ? Math.max(durationMs, MIN_PHONE_ANSWER_DURATION_MS) : durationMs;
}

// these wait for the host to finish talking
export const VOICE_TIMER_TYPES: SessionTimeoutType[] = [
    SessionTimeoutType.Announcement,
    SessionTimeoutType.ReadingCategoryName,
    SessionTimeoutType.ReadingClueSelection,
    SessionTimeoutType.ReadingClue,
    SessionTimeoutType.ReadingClueDecision
];

// how long a timer should run, assuming that the host's voice takes about as long as we expect it to
export function getTimerDurationMs(session: Session, type: SessionTimeoutType) {
    let durationMs = 0;

    switch (type) {
        case SessionTimeoutType.ReadingCategoryName:
        case SessionTimeoutType.ReadingClueSelection:
        case SessionTimeoutType.ReadingClue:
            {
                durationMs = getVoiceLineDurationMs(session);
            }
            break;
        case SessionTimeoutType.Announcement:
            {
                durationMs = Math.max(getVoiceLineDurationMs(session), getMinAnnouncementDurationMs(session));
            }
            break;
        case SessionTimeoutType.BuzzWindow:
        case SessionTimeoutType.ResponseWindow:
            {
                durationMs = session.actionWindow.remainingMs;
            }
            break;
        case SessionTimeoutType.TossupWindow:
            {
                durationMs = TOSSUP_WINDOW_DURATION_MS;
            }
            break;
        case SessionTimeoutType.ClueSelectionNudge:
            {
                durationMs = CLUE_SELECTION_NUDGE_DELAY_MS;
            }
            break;
        case SessionTimeoutType.ReversalVote:
            {
                durationMs = REVERSAL_VOTE_DURATION_MS;
            }
            break;
        case SessionTimeoutType.ReadingClueDecision:
            {
                durationMs = getMinRevealDurationMs(session);

                if (!session.currentVoiceLineFinished) {
                    durationMs = Math.max(durationMs, getVoiceLineDurationMs(session));
                }
            }
            break;
    }

    return durationMs || DEFAULT_DURATION_MS;
}

// how much longer a timer should run, now that we know exactly how much longer the host's voice is going to take.
// returns undefined if this timer doesn't depend on it
export function getRemainingDurationMs(session: Session, type: SessionTimeoutType, elapsedMs: number, voiceDurationMs: number) {
    switch (type) {
        case SessionTimeoutType.ReadingCategoryName:
        case SessionTimeoutType.ReadingClueSelection:
        case SessionTimeoutType.ReadingClue:
            return voiceDurationMs;
        case SessionTimeoutType.Announcement:
            return Math.max(voiceDurationMs, getMinAnnouncementDurationMs(session) - elapsedMs, 0);
        case SessionTimeoutType.ReadingClueDecision: {
            const revealedAllPlayDecisions = session.getCurrentClue()?.isAllPlayClue() && session.displayingCorrectAnswer && !session.spotlightResponderID;
            const readingPadMs = revealedAllPlayDecisions ? ALL_PLAY_DECISION_READING_PAD_MS : 0;

            return Math.max(voiceDurationMs + readingPadMs, getMinRevealDurationMs(session) - elapsedMs, 0);
        }
        default:
            return undefined;
    }
}
