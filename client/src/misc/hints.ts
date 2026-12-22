import { useState } from "react";

// nobody reads a tutorial, so each of these shows up at the moment it matters instead, and goes away for good once a player has done it themselves
export enum Hint {
    PickClue = "pickClue",
    Buzz = "buzz",
    Wager = "wager"
}

const getHintKey = (hint: Hint) => `learned-${hint}`;

export function markLearned(hint: Hint) {
    localStorage.setItem(getHintKey(hint), "true");
}

// this doesn't change while it's on screen, otherwise the text would disappear in the middle of whatever they're doing
export function useHint(hint: Hint) {
    const [showHint] = useState(() => !localStorage.getItem(getHintKey(hint)));
    return showHint;
}
