import type { TriviaClueDifficulty } from "clues-shared";

// what we're looking for in a clue database, no matter which kind it is

export function getMinRequiredCluesPerDifficulty(clueDifficultyOrder: TriviaClueDifficulty[]) {
    let minRequiredCluesPerDifficulty = 1;

    const clueCountPerDifficulty = new Map<TriviaClueDifficulty, number>();

    for (const difficulty of clueDifficultyOrder) {
        const clueCount = (clueCountPerDifficulty.get(difficulty) ?? 0) + 1;
        clueCountPerDifficulty.set(difficulty, clueCount);

        // the minimum number of clues we'll need of each difficulty, is the count of the difficulty that will appear the most in this category
        // i.e. if our difficulties are [2, 2, 2, 3, 5] then minPossibleCluesPerDifficulty should be 3 because we need at least 3 clues where difficulty=2
        minRequiredCluesPerDifficulty = Math.max(minRequiredCluesPerDifficulty, clueCount);
    }

    return minRequiredCluesPerDifficulty;
}

// i.e. "this gas", "these small birds", or "this type of fish"
const CLUE_SUBJECT_REGEX = /\b(this|these)\s+(?:(?:type|kind|sort)s?\s+of\s+)?([a-z'-]{3,})(?:\s+([a-z'-]{3,}))?/gi;

// these don't say what a clue is asking for. "this one" could be anything at all
const VAGUE_SUBJECTS = new Set(
    (
        "one ones type types kind kinds sort sorts thing things part other many way was were are has had have can could will would may did does " +
        "and but for from with that which who whose when where while into like about also because made called known used year day time"
    ).split(" ")
);

// these need whatever comes after them, i.e. "this famous author"
const DESCRIPTIONS = new Set(
    "new old first last famous popular big large largest small great classic former future late major single long two three".split(" ")
);

const MAX_KEYWORDS = 3;

// the words that say the most about what a clue is about. names come first (but any word could be at the start of a sentence), and then long words
function getKeywords(question: string) {
    const words = [...new Set(question.match(/[a-z]{5,}/gi) ?? [])];
    const isName = (word: string) => /^[A-Z]/.test(word) && !question.startsWith(word);

    return words.sort((a, b) => Number(isName(b)) - Number(isName(a)) || b.length - a.length).slice(0, MAX_KEYWORDS);
}

// both of these go from the most similar to the least
export function getSimilarCluePatterns(question: string) {
    const isVague = (word: string | undefined) => !word || VAGUE_SUBJECTS.has(word.toLowerCase());

    const [, determiner, firstWord, secondWord] = [...question.matchAll(CLUE_SUBJECT_REGEX)].find(([, , word]) => !isVague(word)) ?? [];
    const subjects = [isVague(secondWord) ? undefined : `${firstWord} ${secondWord}`, secondWord, firstWord].filter(
        subject => !isVague(subject) && !DESCRIPTIONS.has(subject?.toLowerCase() ?? "")
    );

    return { subjects: subjects.map(subject => `${determiner} ${subject}`), keywords: getKeywords(question) };
}

// nobody would guess something that the clue already says
export function isInQuestion(question: string, answer: string) {
    return question.toLowerCase().includes(answer.toLowerCase());
}
