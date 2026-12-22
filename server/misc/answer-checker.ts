import { TriviaClueDecision } from "jparty-shared";

import {
    ANSWER_ABBREVIATIONS,
    FILLER_WORDS,
    FIRST_NAMES,
    GENERIC_NOUNS,
    MONONYMS,
    NICKNAMES,
    NUMBER_WORDS,
    PERSON_CLUE,
    ROMAN_NUMERALS,
    SHARED_FULL_NAMES,
    SHARED_SURNAMES,
    SINGLE_LETTER_ROMAN_NUMERALS,
    SURNAME_PARTICLES,
    WORD_ABBREVIATIONS
} from "./answer-words.js";
import { foldLetters } from "./text-utils.js";

// a simple judge that doesn't need to ask anyone for help. it runs before the AI to rule on anything obvious right away,
// and it takes over completely whenever the AI isn't available.
//
// it's meant to be forgiving: this is a trivia game, not a spelling bee. if we can't tell what someone meant, we'd rather ask them again

// "what is", "who are", "where's", "it's", "i think it's", etc.
const LEAD_IN =
    /^(?:(?:um+|uh+|maybe|probably|i think|i guess|i believe) )*(?:(?:what|who|where|when)(?: ?s| is| are| was| were|re)? |(?:its|it is|is it|thats|that is|this is|these are|they are|theyre|he is|hes|she is|shes|the answer is) )?/;

// "to", "your", etc. aren't what makes an answer right, i.e. "(your) esophagus" or "(to) sterilize"
const OPTIONAL_START = /^(?:to|my|your|his|her|its|their|our|ones) (?=.)/;

// how sure are we that two words (or answers) are supposed to be the same?
const Match = { No: 0, Unclear: 1, Yes: 2 } as const;
type Match = (typeof Match)[keyof typeof Match];

type IsKnownAnswer = (key: string) => boolean;

export interface CheckAnswerOptions {
    // is this the answer to some other clue? if so it's not a typo, they really meant it (i.e. "Manet" isn't a typo for "Monet")
    isKnownAnswer?: IsKnownAnswer | undefined;
    // some clues don't give anyone a second try. if we would've asked them to spell it out, give them the benefit of the doubt
    canAskAgain?: boolean;
}

// ==================
// turning text into words
// ==================

function cleanText(text: string) {
    return (
        foldLetters(text)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/&/g, " and ")
            // i.e. "M-E-R-I-N-G-U-E"
            .replace(/\b(?:[a-z]-){2,}[a-z]\b/g, letters => letters.replaceAll("-", ""))
            .replace(/['’‘`.]/g, "")
            .replace(/[^a-z0-9]+/g, " ")
            .trim()
    );
}

function expandWord(word: string, index: number, words: string[]) {
    const isLast = index === words.length - 1;

    if (Object.hasOwn(NUMBER_WORDS, word)) {
        return `${NUMBER_WORDS[word]}`;
    }

    if (index > 0 && Object.hasOwn(ROMAN_NUMERALS, word)) {
        return `${ROMAN_NUMERALS[word]}`;
    }

    if (index > 0 && isLast && Object.hasOwn(SINGLE_LETTER_ROMAN_NUMERALS, word)) {
        return `${SINGLE_LETTER_ROMAN_NUMERALS[word]}`;
    }

    if (word === "st" && words.length > 1) {
        return isLast ? "street" : "saint";
    }

    if (words.length > 1 && Object.hasOwn(WORD_ABBREVIATIONS, word)) {
        return WORD_ABBREVIATIONS[word] ?? word;
    }

    return word.replace(/^(\d+)(st|nd|rd|th)$/, "$1");
}

// "twenty five" is 25, and "nineteen eighty four" is 1984
function joinNumbers(words: string[]) {
    const joined: string[] = [];

    for (const word of words) {
        const previous = joined.at(-1) ?? "";

        if (/^[2-9]0$/.test(previous) && /^[1-9]$/.test(word)) {
            joined[joined.length - 1] = `${parseInt(previous, 10) + parseInt(word, 10)}`;
        } else if (/^\d+$/.test(previous) && (word === "hundred" || word === "thousand")) {
            joined[joined.length - 1] = `${parseInt(previous, 10) * (word === "hundred" ? 100 : 1000)}`;
        } else {
            joined.push(word);
        }
    }

    const [century = "", year = ""] = joined;
    return joined.length === 2 && /^(1\d|20)$/.test(century) && /^[1-9]\d$/.test(year) ? [century + year] : joined;
}

function getWords(cleanedText: string) {
    const words = cleanedText.split(" ").filter(word => word);
    const significantWords = words.filter(word => !FILLER_WORDS.has(word));

    // some answers are nothing but filler (i.e. "The The")
    const expandedWords = joinNumbers((significantWords.length ? significantWords : words).map(expandWord));

    const text = expandedWords.join(" ");
    return Object.hasOwn(ANSWER_ABBREVIATIONS, text) ? (ANSWER_ABBREVIATIONS[text] ?? text).split(" ") : expandedWords;
}

// they might've started with "it's the...", but that's also how "It's a Wonderful Life" starts. so try it both ways
function getResponseVariants(response: string) {
    const text = cleanText(response);
    const withoutLeadIn = text.replace(LEAD_IN, "");

    return getUniqueWords([text, withoutLeadIn, withoutLeadIn.replace(OPTIONAL_START, "")]);
}

function getUniqueWords(cleanedTexts: string[]) {
    const uniqueWords = new Map(cleanedTexts.map(getWords).map(words => [words.join(" "), words]));
    return [...uniqueWords.values()].filter(words => words.length);
}

// splits up "Bert, Ernie & (Big) Bird", but leaves anything in parentheses alone
function getListItems(text: string) {
    return text
        .split(/(?:,|&|\band\b|\bor\b)(?![^(]*\))/i)
        .map(item => item.trim())
        .filter(item => /[a-z0-9]/i.test(item));
}

// every way to choose this many items
function getCombinations(items: string[], size: number): string[][] {
    if (!size) {
        return [[]];
    }

    return items.flatMap((item, index) => getCombinations(items.slice(index + 1), size - 1).map(others => [item, ...others]));
}

const MAX_LIST_ITEMS = 8;

// what's inside of these parentheses, if it would've been accepted instead of everything outside of them
function getAlternative(main: string, aside: string) {
    const alternative = aside.match(/^\s*or\s+(.+)$/i)?.[1] ?? aside.match(/^(.+?)\s+(?:is\s+|was\s+)?(?:also\s+)?accepted\s*$/i)?.[1];
    if (alternative) {
        return alternative;
    }

    // i.e. "DNA (deoxyribonucleic acid)"
    const isAbbreviation = /^\s*(?:the |an? )?[A-Z][A-Z.]{1,6}\s*$/.test(main);
    const isExpanded = /^\S+ \S/.test(aside) && !/^(?:in|on|of|for|from|by|with|formerly|\d)\b/i.test(aside);

    // i.e. "the American bison (a buffalo)"
    return (isAbbreviation && isExpanded) || (main.trim() && /^an? \w/.test(aside)) ? aside : undefined;
}

// clue answers use parentheses for anything that's optional, or for something else that would've been accepted.
// i.e. "(Abraham) Lincoln" or "the U.K. (or Great Britain)"
function getAcceptedAnswers(answer: string): string[][] {
    // i.e. "(2 of) Athos, Porthos & Aramis"
    const [_, count = "", list = ""] = answer.match(/^\s*\((\d) of\b[^)]*\)\s*(.+)$/i) ?? [];
    const items = getListItems(list);
    const numRequired = parseInt(count, 10);

    if (numRequired && items.length > numRequired && items.length <= MAX_LIST_ITEMS) {
        const itemAnswers = new Map(items.map(item => [item, getAcceptedAnswers(item)]));
        const combinations = [...new Set([numRequired, numRequired + 1, items.length])].flatMap(size => getCombinations(items, size));

        return combinations.flatMap(combination =>
            combination.reduce<string[][]>((starts, item) => starts.flatMap(start => (itemAnswers.get(item) ?? []).map(words => [...start, ...words])), [[]])
        );
    }

    // it's just a note for the host if there's only one possible answer left
    const text = answer.replace(/^\s*\(\d of\b[^)]*\)/i, " ");

    const main = text.replace(/\([^)]*\)/g, " ");
    const accepted = [main, text.replace(/[()]/g, " ")];

    for (const [_, aside = ""] of text.matchAll(/\(([^)]*)\)/g)) {
        const alternative = getAlternative(main, aside);
        if (alternative) {
            accepted.push(alternative);
        }
    }

    // i.e. "Soviet Union/Russia", but not "AC/DC"
    const sides = main.split("/").map(side => side.trim());
    if (sides.length > 1 && sides.every(side => /^[a-z][a-z' -]{3,}$/i.test(side))) {
        accepted.push(...sides);
    }

    const texts = accepted.map(cleanText);

    // "a wonderful life" is close enough to "It's a Wonderful Life", but "us" isn't close enough to "This Is Us"
    const shortened = texts.map(text => text.replace(LEAD_IN, "")).filter(text => text.split(" ").length > 1);

    return getUniqueWords([...texts, ...shortened, ...texts.map(text => text.replace(OPTIONAL_START, ""))]);
}

// everything that someone could type if this was the answer they meant. see CheckAnswerOptions.isKnownAnswer
export function getKnownAnswerKeys(answer: string) {
    return getAcceptedAnswers(answer).flatMap(words => {
        const isPerson = words.length > 1 && FIRST_NAMES.has(words[0] ?? "");
        return isPerson ? [words.join(""), words.at(-1) ?? ""] : [words.join("")];
    });
}

// ==================
// comparing words
// ==================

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

// there's no telling what a word was before it was plural without a dictionary, so these are all of the possibilities
function getSingulars(word: string) {
    if (word.length < 4 || !/[^s]s$/.test(word)) {
        return [word];
    }

    return [
        word,
        word.slice(0, -1),
        word.replace(/ies$/, "y"),
        word.replace(/(ar|al|el|ol|ea|oa|oo)ves$/, "$1f"),
        word.replace(/ives$/, "ife"),
        word.replace(/(o|x|z|s|ch|sh)es$/, "$1")
    ];
}

// roughly how a word sounds. capital letters are sounds that don't have a letter of their own.
// if we're being strict, "hop" doesn't sound like "hope"
function getSound(word: string, isStrict: boolean = false) {
    const sound = word
        .replace(/eau/g, "o")
        .replace(/gu(?=[eiy])/g, "g")
        .replace(/cc(?=[eiy])/g, "C")
        .replace(/oo/g, "U")
        .replace(/^(kn|gn|pn)/, "n")
        .replace(/^wr/, "r")
        .replace(/^ps/, "s")
        .replace(/rh/g, "r")
        .replace(/igh/g, "Y")
        .replace(/sch|sh/g, "S")
        .replace(/tch|ch/g, "C")
        .replace(/ph/g, "f")
        .replace(/ck|qu|q/g, "k")
        .replace(/c(?=[eiy])/g, "s")
        .replace(/c/g, "k")
        .replace(/x/g, "ks")
        .replace(/z/g, "s");

    if (isStrict) {
        return sound.replace(/y/g, "i").replace(/([^aeiou])\1+/g, "$1");
    }

    return sound
        .replace(/ee|ea|ie|ei|[iy]$/g, "I")
        .replace(/y/g, "i")
        .replace(/(.)\1+/g, "$1")
        .replace(/(?<=..)e$/, "");
}

// for anyone who's never seen this word written down (i.e. "keesh" for "quiche")
function getLooseSound(word: string) {
    return getSound(word).replace(/C/g, "S").replace(/I/g, "i");
}

function matchTypo(answerWord: string, responseWord: string): Match {
    const answerSound = getLooseSound(answerWord);
    const responseSound = getLooseSound(responseWord);

    // "Gambia" isn't a typo for "Zambia"
    if (answerWord[0] !== responseWord[0] && answerSound[0] !== responseSound[0]) {
        return Match.No;
    }

    const length = Math.min(answerWord.length, responseWord.length);
    const distance = getEditDistance(answerWord, responseWord);

    if (length >= 5 && answerSound === responseSound) {
        return Match.Yes;
    }

    if (length >= 9 && getEditDistance(answerSound, responseSound) <= 1) {
        return Match.Yes;
    }

    if (length >= 7) {
        return distance <= (length >= 12 ? 3 : length >= 9 ? 2 : 1) ? Match.Yes : Match.No;
    }

    // short words are too easy to confuse with each other (i.e. "horse" and "house")
    if (length >= 5) {
        return distance <= 1 ? Match.Unclear : Match.No;
    }

    // it's even worse for tiny words. "Iran" and "Iraq" are only one letter apart, so don't let any letters be replaced
    if (length < 4 || distance !== 1) {
        return Match.No;
    }

    const hasSameLetters = [...answerWord].sort().join("") === [...responseWord].sort().join("");
    return hasSameLetters || answerWord.length !== responseWord.length ? Match.Unclear : Match.No;
}

// these might not be spelled the same, but there's no question about it
function isSameWord(answerWord: string, responseWord: string, isKnownAnswer: IsKnownAnswer | undefined) {
    if (answerWord === responseWord) {
        return true;
    }

    // being off by one is a different number, not a typo
    if (/\d/.test(answerWord + responseWord)) {
        return false;
    }

    const responseSingulars = getSingulars(responseWord);
    if (getSingulars(answerWord).some(word => responseSingulars.includes(word))) {
        return true;
    }

    const isStrict = !!isKnownAnswer?.(responseWord);
    return answerWord.length > 2 && getSound(answerWord, isStrict) === getSound(responseWord, isStrict);
}

function matchWord(answerWord: string, responseWord: string, isKnownAnswer: IsKnownAnswer | undefined): Match {
    if (isSameWord(answerWord, responseWord, isKnownAnswer)) {
        return Match.Yes;
    }

    if (/\d/.test(answerWord + responseWord) || isKnownAnswer?.(responseWord)) {
        return Match.No;
    }

    const match = matchTypo(answerWord, responseWord);

    // we already know that it isn't something else, so what else could they have meant?
    return match === Match.Unclear && isKnownAnswer && Math.min(answerWord.length, responseWord.length) >= 5 ? Match.Yes : match;
}

// a tiny word like this could be anything on its own, i.e. "Nwe" in "Nwe Zealand"
function isTinyTypo(answerWord: string, responseWord: string) {
    const length = Math.min(answerWord.length, responseWord.length);
    const isTiny = length >= 2 && Math.max(answerWord.length, responseWord.length) >= 3 && !/\d/.test(answerWord + responseWord);

    return isTiny && answerWord[0] === responseWord[0] && getEditDistance(answerWord, responseWord) === 1;
}

// i.e. "abe" for "Abraham", or "q" for "Quincy". these only make sense next to the rest of someone's name
function isShortName(answerWord: string, responseWord: string) {
    return (
        NICKNAMES.some(names => names.has(answerWord) && names.has(responseWord)) ||
        ((answerWord.length === 1 || responseWord.length === 1) && !/\d/.test(answerWord + responseWord) && answerWord[0] === responseWord[0])
    );
}

function isInitial(word: string) {
    return /^[a-z]$/.test(word);
}

// ==================
// comparing answers
// ==================

// is every word the same, and in the same order?
function matchInOrder(answerWords: string[], responseWords: string[], isKnownAnswer: IsKnownAnswer | undefined): Match {
    if (answerWords.length !== responseWords.length) {
        return Match.No;
    }

    const pairs = answerWords.map((answerWord, index) => ({ answerWord, responseWord: responseWords[index] ?? "", isLast: index === answerWords.length - 1 }));
    const typos = pairs.filter(
        ({ answerWord, responseWord, isLast }) => !isSameWord(answerWord, responseWord, isKnownAnswer) && (isLast || !isShortName(answerWord, responseWord))
    );

    if (!typos.length) {
        return Match.Yes;
    }

    // every word is close, but altogether it's the answer to something else
    if (answerWords.length > 1 && isKnownAnswer?.(responseWords.join(""))) {
        return Match.No;
    }

    const matches = typos.map(({ answerWord, responseWord }) => matchWord(answerWord, responseWord, isKnownAnswer));

    // a small typo isn't confusing anymore when the rest of the answer is right next to it
    const isCertain = pairs.some(pair => pair.answerWord.length >= 4 && (!typos.includes(pair) || matches[typos.indexOf(pair)] === Match.Yes));
    const [typo] = typos;

    if (isCertain && typo && typos.length === 1 && !isKnownAnswer?.(typo.responseWord) && isTinyTypo(typo.answerWord, typo.responseWord)) {
        return Match.Yes;
    }

    if (matches.includes(Match.No)) {
        return Match.No;
    }

    return isCertain || !matches.includes(Match.Unclear) ? Match.Yes : Match.Unclear;
}

function matchAnswer(answerWords: string[], responseWords: string[], isKnownAnswer: IsKnownAnswer | undefined): Match {
    const inOrder = matchInOrder(answerWords, responseWords, isKnownAnswer);
    if (inOrder !== Match.No) {
        return inOrder;
    }

    const answerText = answerWords.join("");
    const responseText = responseWords.join("");

    if (answerText === responseText) {
        return Match.Yes;
    }

    // i.e. "jfk"
    const getInitials = (words: string[]) => words.map(word => word[0]).join("");
    if ((answerWords.length >= 3 && responseText === getInitials(answerWords)) || (responseWords.length >= 3 && answerText === getInitials(responseWords))) {
        return Match.Yes;
    }

    // spaces don't matter (i.e. "basket ball"), but a middle initial might
    if (answerWords.length !== responseWords.length && ![...answerWords, ...responseWords].some(isInitial)) {
        return matchWord(answerText, responseText, isKnownAnswer);
    }

    return Match.No;
}

// if they left out part of someone's name, was it a part that matters?
function checkPartialName(question: string, isThing: boolean, answerWords: string[], responseWords: string[], canAskAgain: boolean): TriviaClueDecision {
    const { Correct, NeedsMoreDetail } = TriviaClueDecision;

    const firstName = answerWords[0] ?? "";
    const surname = answerWords.at(-1) ?? "";

    if (responseWords.length === 1 && MONONYMS.has(firstName) && matchWord(firstName, responseWords[0] ?? "", undefined) === Match.Yes) {
        return Correct;
    }

    const isPerson =
        !isThing &&
        answerWords.length <= 5 &&
        !GENERIC_NOUNS.has(surname) &&
        (FIRST_NAMES.has(firstName) || answerWords.slice(1, -1).some(word => SURNAME_PARTICLES.has(word)) || PERSON_CLUE.test(question.toLowerCase()));

    const hasSurname = matchWord(surname, responseWords.at(-1) ?? "", undefined) !== Match.No;

    if (!isPerson || !hasSurname) {
        return NeedsMoreDetail;
    }

    const isShared = SHARED_SURNAMES.has(surname) && (responseWords.length === 1 || SHARED_FULL_NAMES.has(surname));
    return isShared && canAskAgain ? NeedsMoreDetail : Correct;
}

function checkResponse(
    question: string,
    answerWords: string[],
    responseWords: string[],
    options: { isThing: boolean; isKnownAnswer: IsKnownAnswer | undefined; canAskAgain: boolean }
): TriviaClueDecision {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;
    const { isThing, isKnownAnswer, canAskAgain } = options;

    const decide = (match: Match) => (match === Match.Yes || !canAskAgain ? Correct : NeedsMoreDetail);

    const match = matchAnswer(answerWords, responseWords, isKnownAnswer);
    if (match !== Match.No) {
        return decide(match);
    }

    const answerInitials = answerWords.filter(isInitial);
    const responseInitials = responseWords.filter(isInitial);

    // George H. W. Bush isn't George W. Bush
    if (answerInitials.length && responseInitials.length && answerInitials.join("") !== responseInitials.join("")) {
        return Incorrect;
    }

    const questionWords = new Set(getWords(cleanText(question)));

    // the best match for this word out of any of the others
    const findWord = (words: string[], word: string, isAnswerWord: boolean): Match => {
        const matches = words.map(otherWord => (isAnswerWord ? matchWord(word, otherWord, isKnownAnswer) : matchWord(otherWord, word, isKnownAnswer)));
        return [Match.Yes, Match.Unclear].find(match => matches.includes(match)) ?? Match.No;
    };

    // they said everything they needed to, but also something else. they might be hedging (i.e. "red or white")
    const answerMatches = answerWords.map(word => findWord(responseWords, word, true));
    if (!answerMatches.includes(Match.No)) {
        const extraWords = responseWords.filter(word => findWord(answerWords, word, false) === Match.No);
        const isHedging = extraWords.some(word => !questionWords.has(word) && !isInitial(word));

        return isHedging ? NeedsMoreDetail : decide(answerMatches.includes(Match.Unclear) ? Match.Unclear : Match.Yes);
    }

    // they only gave part of the answer. repeating part of the clue doesn't count
    const responseMatches = responseWords.map(word => findWord(answerWords, word, false));
    const isPartial = answerWords.length > 1 && !responseMatches.includes(Match.No) && responseWords.some(word => word.length > 2 && !questionWords.has(word));

    if (!isPartial) {
        return Incorrect;
    }

    return responseMatches.includes(Match.Unclear) && canAskAgain
        ? NeedsMoreDetail
        : checkPartialName(question, isThing, answerWords, responseWords, canAskAgain);
}

// only rules on a response if there's no doubt about it, otherwise it's worth asking for a second opinion
export function isObviouslyCorrect(answer: string, response: string) {
    const responseVariants = getResponseVariants(response).map(words => words.join(""));
    return getAcceptedAnswers(answer).some(answerWords => responseVariants.includes(answerWords.join("")));
}

export function checkAnswer(question: string, answer: string, response: string, options: CheckAnswerOptions = {}): TriviaClueDecision {
    const { isKnownAnswer, canAskAgain = true } = options;

    // "the Hoover Dam" isn't a person, no matter who the clue is about
    const isThing = /^\W*(the|an?)\b/i.test(answer);

    // go with whichever interpretation is best for the player
    const decisions = getAcceptedAnswers(answer).flatMap(answerWords =>
        getResponseVariants(response).map(responseWords => checkResponse(question, answerWords, responseWords, { isThing, isKnownAnswer, canAskAgain }))
    );

    return [TriviaClueDecision.Correct, TriviaClueDecision.NeedsMoreDetail].find(decision => decisions.includes(decision)) ?? TriviaClueDecision.Incorrect;
}
