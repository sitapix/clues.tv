// a built-in voice never says how long it's going to take. a lot of them do tell us about each word as they say it though, so after a few of those, we can
// tell how much longer the rest will be

const MIN_WORDS = 4;

// there's always about 300ms of silence after the last word, before we hear that it's over. the rest is there because this is only an estimate, and it's
// better to be a little late than to talk over the buzzers
const SILENCE_AFTER_LINE_MS = 400;

// some things take a lot longer to say than to write
const DIGIT_LENGTH = 3;
const COMMA_LENGTH = 5;
const SENTENCE_END_LENGTH = 8;

export interface SpokenWord {
    charIndex: number;
    timeMs: number;
}

function getSpokenLength(text: string) {
    let length = 0;

    for (const character of text.trimEnd()) {
        if (/\d/.test(character)) {
            length += DIGIT_LENGTH;
        } else if (/[,;:]/.test(character)) {
            length += COMMA_LENGTH;
        } else if (/[.!?]/.test(character)) {
            length += SENTENCE_END_LENGTH;
        } else {
            length++;
        }
    }

    return length;
}

// how much longer this line is going to take, from the moment that its latest word started. undefined if it's too early to tell
export function estimateRemainingVoiceMs(text: string, words: SpokenWord[]) {
    const first = words[0];
    const latest = words.at(-1);

    if (!first || !latest || words.length < MIN_WORDS) {
        return undefined;
    }

    const spokenLength = getSpokenLength(text.slice(first.charIndex, latest.charIndex));
    if (!spokenLength || latest.timeMs <= first.timeMs) {
        return undefined;
    }

    // nobody waits for the period at the very end
    const remainingLength = getSpokenLength(text.slice(latest.charIndex).replace(/[\s.!?,;:]+$/, ""));
    return (remainingLength * (latest.timeMs - first.timeMs)) / spokenLength + SILENCE_AFTER_LINE_MS;
}
