import type { PlayerResponseType, TriviaClue } from "clues-shared";

// what they've typed so far, and whether they already locked it in. the server doesn't hear about any of it while our connection is down, and the box that
// they typed it in goes away for a moment once we're back. so it can't be the only one who knows
interface ResponseDraft {
    key: string;
    response: string;
    isLockedIn: boolean;
}

let draft: ResponseDraft | undefined;

// a clue can have both a wager and an answer
export function getDraftKey(clue: Pick<TriviaClue, "id"> | undefined, responseType: PlayerResponseType) {
    return `${clue?.id}-${responseType}`;
}

export function getResponseDraft(key: string) {
    return draft?.key === key ? draft : undefined;
}

export function setResponseDraft(newDraft: ResponseDraft) {
    draft = newDraft;
}

// call this once nobody's answering anymore. the same clue might start over, and then they get to change their mind
export function clearResponseDraft() {
    draft = undefined;
}
