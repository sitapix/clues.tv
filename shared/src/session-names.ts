// a session's name is also the code that everyone types in to join it. it has to be easy to read from the couch, and easy to say out loud

export const SESSION_NAME_LENGTH = 4;

// without any vowels, a code can't turn into a word. "and enter THEN" would only confuse everyone.
// there's no Q either, because it looks like an O from far away
export const SESSION_NAME_LETTERS = "bcdfghjklmnprstvwxz";

// it doesn't take any vowels to be rude
const RUDE_LETTERS = /bch|btch|cck|cnt|dck|fck|fgt|fkn|jzz|kkk|ngg|ngr|pns|prn|sht|slt|std|twt|vgn|wtf/;

// "VV" looks like a "W", and it's hard to say how many of the same letter there are
const REPEATED_LETTER = /(.)\1/;

export function isSessionNameAllowed(sessionName: string) {
    return !RUDE_LETTERS.test(sessionName) && !REPEATED_LETTER.test(sessionName);
}

// whatever someone typed (or pasted) into the box for a game code, without anything that's never in one
export function parseSessionName(text: string) {
    return Array.from(text.toLowerCase())
        .filter(letter => SESSION_NAME_LETTERS.includes(letter))
        .slice(0, SESSION_NAME_LENGTH)
        .join("")
        .toUpperCase();
}

// there's no point in looking for a game until the whole code is there
export function isSessionNameComplete(text: string) {
    return parseSessionName(text).length === SESSION_NAME_LENGTH;
}
