import { TriviaClueDecision } from "jparty-shared";

// a simple judge that doesn't need to ask anyone for help. it runs before the AI to rule on anything obvious right away,
// and it takes over completely whenever the AI isn't available

const FILLER_WORDS = new Set(["a", "an", "the", "of", "and"]);

// "what is", "who are", "where's", etc.
const QUESTION_PREFIX = /^(what|who|where|when)( ?s| is| are| was| were|re)? /;

const NUMBER_WORDS: Record<string, number> = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    fifth: 5,
    sixth: 6,
    seventh: 7,
    eighth: 8,
    ninth: 9,
    tenth: 10,
    eleventh: 11,
    twelfth: 12,
    thirteenth: 13,
    fourteenth: 14,
    fifteenth: 15,
    sixteenth: 16,
    seventeenth: 17,
    eighteenth: 18,
    nineteenth: 19,
    twentieth: 20
};

// "i", "v" and "x" are left out because they're usually just letters
const ROMAN_NUMERALS: Record<string, number> = {
    ii: 2,
    iii: 3,
    iv: 4,
    vi: 6,
    vii: 7,
    viii: 8,
    ix: 9,
    xi: 11,
    xii: 12,
    xiii: 13,
    xiv: 14,
    xv: 15,
    xvi: 16,
    xvii: 17,
    xviii: 18,
    xix: 19,
    xx: 20
};

const PERSON_CLUE =
    /\b(he|she|his|her|hers|him|himself|herself|man|woman|actor|actress|author|president|singer|poet|composer|king|queen|playwright|novelist|scientist|inventor|explorer|general|senator|painter|artist|director|philosopher)\b/;

function getWords(text: string) {
    const words = text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/&/g, " and ")
        .replace(/['’`.]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .replace(QUESTION_PREFIX, "")
        .split(" ")
        .filter(word => word);

    const significantWords = words.filter(word => !FILLER_WORDS.has(word));

    // some answers are nothing but filler (i.e. "The The")
    return (significantWords.length ? significantWords : words).map((word, index) => {
        if (Object.hasOwn(NUMBER_WORDS, word)) {
            return `${NUMBER_WORDS[word]}`;
        }

        if (index > 0 && Object.hasOwn(ROMAN_NUMERALS, word)) {
            return `${ROMAN_NUMERALS[word]}`;
        }

        return word.replace(/^(\d+)(st|nd|rd|th)$/, "$1");
    });
}

// clue answers use parentheses for anything that's optional, or for something else that would've been accepted.
// i.e. "(Abraham) Lincoln" or "the U.K. (or Great Britain)"
function getAcceptedAnswers(answer: string) {
    const accepted = [answer.replace(/\([^)]*\)/g, " "), answer.replace(/[()]/g, " ")];

    for (const [_, aside = ""] of answer.matchAll(/\(([^)]*)\)/g)) {
        const alternative = aside.match(/^\s*or\s+(.+)$/i)?.[1] ?? aside.match(/^(.+?)\s+(?:is\s+|was\s+)?(?:also\s+)?accepted\s*$/i)?.[1];
        if (alternative) {
            accepted.push(alternative);
        }
    }

    return accepted.map(getWords).filter(words => words.length);
}

// how many letters have to be added, removed, replaced or swapped to turn one word into another
export function getEditDistance(a: string, b: string) {
    // distances[i][j] is how far apart the first i letters of a are from the first j letters of b
    const distances: number[][] = [];
    const getDistance = (i: number, j: number) => distances[i]?.[j] ?? Infinity;

    for (let i = 0; i <= a.length; i++) {
        const row: number[] = [];
        distances.push(row);

        for (let j = 0; j <= b.length; j++) {
            if (!i || !j) {
                row.push(i + j);
                continue;
            }

            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            const isSwapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];

            row.push(
                Math.min(
                    getDistance(i - 1, j) + 1,
                    getDistance(i, j - 1) + 1,
                    getDistance(i - 1, j - 1) + cost,
                    isSwapped ? getDistance(i - 2, j - 2) + 1 : Infinity
                )
            );
        }
    }

    return getDistance(a.length, b.length);
}

function isSameWord(answerWord: string, responseWord: string, allowTypos: boolean) {
    if (answerWord === responseWord) {
        return true;
    }

    // being off by one is a different number, not a typo. and "Gambia" isn't a typo for "Zambia"
    if (!allowTypos || /\d/.test(answerWord + responseWord) || answerWord[0] !== responseWord[0]) {
        return false;
    }

    // short words are too easy to confuse with each other (i.e. "Iran" and "Iraq")
    const length = Math.min(answerWord.length, responseWord.length);
    const maxDistance = length >= 12 ? 3 : length >= 9 ? 2 : length >= 5 ? 1 : 0;

    return getEditDistance(answerWord, responseWord) <= maxDistance;
}

function isSameAnswer(answerWords: string[], responseWords: string[], allowTypos: boolean) {
    if (answerWords.length === responseWords.length && answerWords.every((word, index) => isSameWord(word, responseWords[index] ?? "", allowTypos))) {
        return true;
    }

    // spaces don't matter, i.e. "basket ball"
    return isSameWord(answerWords.join(""), responseWords.join(""), allowTypos);
}

// only rules on a response if there's no doubt about it, otherwise it's worth asking for a second opinion
export function isObviouslyCorrect(answer: string, response: string) {
    const responseWords = getWords(response);
    return !!responseWords.length && getAcceptedAnswers(answer).some(answerWords => isSameAnswer(answerWords, responseWords, false));
}

export function checkAnswer(question: string, answer: string, response: string): TriviaClueDecision {
    const responseWords = getWords(response);
    if (!responseWords.length) {
        return TriviaClueDecision.Incorrect;
    }

    const acceptedAnswers = getAcceptedAnswers(answer);
    if (acceptedAnswers.some(answerWords => isSameAnswer(answerWords, responseWords, true))) {
        return TriviaClueDecision.Correct;
    }

    const questionWords = new Set(getWords(question));
    const hasWord = (words: string[], word: string) => words.some(otherWord => isSameWord(otherWord, word, true));

    for (const answerWords of acceptedAnswers) {
        // they said everything they needed to, but also something else. they might be hedging (i.e. "red or white")
        if (answerWords.every(word => hasWord(responseWords, word))) {
            const extraWords = responseWords.filter(word => !hasWord(answerWords, word));
            return extraWords.every(word => questionWords.has(word)) ? TriviaClueDecision.Correct : TriviaClueDecision.NeedsMoreDetail;
        }

        // they only gave part of the answer. repeating part of the clue doesn't count
        const isPartial =
            answerWords.length > 1 &&
            responseWords.every(word => hasWord(answerWords, word)) &&
            responseWords.some(word => word.length > 2 && !questionWords.has(word));

        if (isPartial) {
            const isSurname = answerWords.length <= 3 && responseWords.length === 1 && isSameWord(answerWords.at(-1) ?? "", responseWords[0] ?? "", true);
            return isSurname && PERSON_CLUE.test(question.toLowerCase()) ? TriviaClueDecision.Correct : TriviaClueDecision.NeedsMoreDetail;
        }
    }

    return TriviaClueDecision.Incorrect;
}
