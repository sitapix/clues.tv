import { TriviaClueDecision } from "clues-shared";

import { ALIASES, FULL_NAMES, RELATED, SHORTCUTS, TEAM_CITIES, TEAM_NICKNAMES } from "./answer-aliases.js";
import {
    ANSWER_ABBREVIATIONS,
    IRREGULAR_PLURALS,
    AWARDS,
    DECADES,
    EITHER_ANSWERS,
    EXPRESSION_WORDS,
    FILLER_WORDS,
    FIRST_NAMES,
    FRACTIONS,
    GENERIC_NOUNS,
    MONONYMS,
    MONTH_ABBREVIATIONS,
    NICKNAMES,
    NUMBER_SCALES,
    NUMBER_WORDS,
    PERSON_CLUE,
    PLACE_NOUNS,
    ROMAN_NUMERALS,
    SHARED_CITIES,
    SHARED_FULL_NAMES,
    SHARED_SURNAMES,
    SINGLE_LETTER_ROMAN_NUMERALS,
    STATES_AND_COUNTRIES,
    SURNAME_PARTICLES,
    UNITS,
    WORD_ABBREVIATIONS,
    WORD_SPELLINGS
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
            // i.e. "M*A*S*H"
            .replace(/\b(?:[a-z]\*){2,}[a-z]\b/g, letters => letters.replaceAll("*", ""))
            // "1.5" isn't "15"
            .replace(/(\d)\.(?=\d)/g, "$1point")
            .replace(/['’‘`.]/g, "")
            .replace(/[^a-z0-9]+/g, " ")
            .trim()
    );
}

// "colour" and "theatre" are spelled just fine, depending on where you're from
function getAmericanSpelling(word: string) {
    if (Object.hasOwn(WORD_SPELLINGS, word)) {
        return WORD_SPELLINGS[word] ?? word;
    }

    return word
        .replace(/^((?:behavi|col|disc?hon|endeav|fav|flav|harb|hon|hum|lab|neighb|od|rum|sav|vap|arm|unfav)o)ur/, "$1r")
        .replace(/^(calib|cent|fib|lit|lust|met|sab|somb|spect|theat)re(s?)$/, "$1er$2")
        .replace(/^grey/, "gray");
}

function expandWord(word: string, index: number, words: string[]) {
    const isLast = index === words.length - 1;

    if (Object.hasOwn(NUMBER_WORDS, word)) {
        return `${NUMBER_WORDS[word]}`;
    }

    if (Object.hasOwn(DECADES, word)) {
        return DECADES[word] ?? word;
    }

    const isNextToNumber = [words[index - 1], words[index + 1]].some(otherWord => /^\d+(st|nd|rd|th)?$/.test(otherWord ?? ""));
    if (isNextToNumber && Object.hasOwn(MONTH_ABBREVIATIONS, word)) {
        return MONTH_ABBREVIATIONS[word] ?? word;
    }

    // i.e. "Roe v. Wade"
    if (word === "v" && index > 0 && !isLast) {
        return "versus";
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

    return getAmericanSpelling(word).replace(/^(\d+)(st|nd|rd|th)$/, "$1");
}

// "twenty five" is 25, "one hundred eighty" is 180, and "nineteen eighty four" is 1984
function joinNumbers(words: string[]) {
    const joined: string[] = [];

    // the number that we're in the middle of, i.e. "two thousand five hundred" is 2000 + 500
    let total = 0;
    let current = 0;
    let hasScale = false;
    let isInNumber = false;

    for (const [index, word] of words.entries()) {
        const scale = Object.hasOwn(NUMBER_SCALES, word) ? NUMBER_SCALES[word] : undefined;
        const value = /^\d+$/.test(word) ? parseInt(word, 10) : undefined;

        if (isInNumber) {
            const isOnes = value && value < 10 && current % 100 >= 20 && current % 10 === 0;
            const isRemainder = value && value < 100 && hasScale && current % 100 === 0;

            if (isOnes || isRemainder) {
                current += value;
                joined[joined.length - 1] = `${total + current}`;
                continue;
            }

            if (scale && current) {
                if (scale === 100) {
                    current *= scale;
                } else {
                    total += current * scale;
                    current = 0;
                }

                hasScale = true;
                joined[joined.length - 1] = `${total + current}`;
                continue;
            }
        }

        // i.e. "a hundred", but not "The Hundred Years' War"
        const isEntireNumber = scale && (words.length === 1 || (index === 0 && /^\d+$/.test(words[1] ?? "")));

        joined.push(isEntireNumber ? `${scale}` : word);

        isInNumber = value !== undefined || !!isEntireNumber;
        hasScale = !!isEntireNumber;
        total = isEntireNumber && scale > 100 ? scale : 0;
        current = isEntireNumber ? (scale > 100 ? 0 : scale) : (value ?? 0);
    }

    const [century = "", year = ""] = joined;
    return joined.length === 2 && /^(1\d|20)$/.test(century) && /^[1-9]\d$/.test(year) ? [century + year] : joined;
}

// i.e. "g e", or "j and j"
function joinInitials(words: string[]) {
    const letters = words.filter(word => word !== "and");
    const initials = letters.join("");

    return letters.length > 1 && letters.every(isInitial) && Object.hasOwn(ANSWER_ABBREVIATIONS, initials) ? [initials] : words;
}

function getWords(cleanedText: string) {
    const words = joinInitials(cleanedText.split(" ").filter(word => word));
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

// "medicine or a doctor" is two different answers, and so are both sides of "John Adams, John Jay, or Henry Laurens"
function splitAlternatives(text: string) {
    const alternatives = text
        .split(/,?\s+or\s+/i)
        .flatMap((part, index, parts) => (index === 0 && /,\s+or\s/i.test(text) && parts.length > 1 ? part.split(/,\s+/) : [part]));
    return [...new Set([text, ...alternatives])];
}

// what's inside of these parentheses, if it would've been accepted instead of everything outside of them
function getAlternatives(main: string, aside: string) {
    const alternative =
        aside.match(/^\s*or\s+(.+)$/i)?.[1] ??
        aside.match(/^(.+?)\s+(?:(?:is|was|are|were|also)\s+)*(?:accepted|acceptable)\s*$/i)?.[1] ??
        aside.match(/^\s*(?:(?:also )?(?:known as|called)|a\.?k\.?a\.?)\s+(.+)$/i)?.[1];

    if (alternative) {
        return splitAlternatives(alternative.replace(/^or\s+/i, ""));
    }

    // i.e. "DNA (deoxyribonucleic acid)"
    const isAbbreviation = /^\s*(?:the |an? )?[A-Z][A-Z.]{1,6}\s*$/.test(main);
    const isExpanded = /^\S+ \S/.test(aside) && !/^(?:in|on|of|for|from|by|with|formerly|\d)\b/i.test(aside);

    // i.e. "the American bison (a buffalo)"
    return (isAbbreviation && isExpanded) || (main.trim() && /^an? \w/.test(aside)) ? [aside] : [];
}

// i.e. "Kenya or Tanzania", "a gun or a pistol", and "a quill or pen"
function getSides(main: string) {
    const sides = main.split(/,? or /).map(side => side.trim());
    const [first = "", second = ""] = sides;

    if (EITHER_ANSWERS.has(main.trim().toLowerCase())) {
        return sides;
    }

    if (sides.length !== 2 || EXPRESSION_WORDS.test(main) || /["?!]/.test(main) || sides.some(side => side.split(" ").length > 4)) {
        return [];
    }

    const areNames = sides.every(side => /^(?:the )?[A-Z]/.test(side));
    const isEitherThing = /^(?:an?|the) /.test(first) && /^[a-z]/.test(second);
    return areNames || isEitherThing ? sides : [];
}

function getRomanNumeral(text: string) {
    if (!/^(?=[MDCLXVI]{2,}$)M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/.test(text)) {
        return undefined;
    }

    const digits: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    const values = Array.from(text, digit => digits[digit] ?? 0);
    return values.reduce((total, value, i) => total + (value < (values[i + 1] ?? 0) ? -value : value), 0);
}

// clue answers use parentheses for anything that's optional, or for something else that would've been accepted.
// i.e. "(Abraham) Lincoln" or "the U.K. (or Great Britain)"
function getAcceptedAnswers(answer: string): string[][] {
    // i.e. "2 of (Daisies, Brownies & Juniors)"
    answer = answer.replace(/^\s*(\d) of \((.+)\)\s*$/, "($1 of) $2");

    // i.e. "(2 of) Athos, Porthos & Aramis"
    const [_, count = "", list = ""] = answer.match(/^\s*\((\d) of\b[^)]*\)\s*(.+)$/i) ?? [];
    const items = getListItems(list);
    const numRequired = parseInt(count, 10);

    if (numRequired && items.length > numRequired && items.length <= MAX_LIST_ITEMS) {
        // "the UK" is only two words when it's on its own
        const itemAnswers = new Map(
            items.map(item => [
                item,
                [
                    ...getAcceptedAnswers(item),
                    cleanText(item)
                        .split(" ")
                        .filter(word => !FILLER_WORDS.has(word))
                ]
            ])
        );
        const combinations = [...new Set([numRequired, numRequired + 1, items.length])].flatMap(size => getCombinations(items, size));

        return combinations.flatMap(combination =>
            combination.reduce<string[][]>((starts, item) => starts.flatMap(start => (itemAnswers.get(item) ?? []).map(words => [...start, ...words])), [[]])
        );
    }

    // it's just a note for the host if there's only one possible answer left
    const text = answer
        .replace(/^\s*\(\d of\b[^)]*\)/i, " ")
        .replaceAll("[", "(")
        .replaceAll("]", ")");

    const main = text.replace(/\([^)]*\)/g, " ");
    // i.e. "Maya(n)", which could be one word
    const accepted = [main, text.replace(/[()]/g, " "), text.replace(/[()]/g, ""), ...getSides(main)];

    for (const [_, aside = ""] of text.matchAll(/\(([^)]*)\)/g)) {
        accepted.push(...getAlternatives(main, aside));
    }

    // i.e. "MMI"
    const value = getRomanNumeral(main.trim());
    if (value) {
        accepted.push(`${value}`);
    }

    // odds and scores, i.e. "5:1"
    if (/^\s*\d+:(?:\d|\d{3,})\s*$/.test(main)) {
        accepted.push(main.replace(":", " to "));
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
    const irregular = Object.hasOwn(IRREGULAR_PLURALS, word) ? IRREGULAR_PLURALS[word] : undefined;
    if (irregular) {
        return [word, irregular];
    }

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

    // i.e. "the 100 Years' War"
    const getDigits = (word: string) => (Object.hasOwn(NUMBER_SCALES, word) ? `${NUMBER_SCALES[word]}` : word);
    if (getDigits(answerWord) === getDigits(responseWord)) {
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

// "contradict", "contradiction", "contradictory" and "contradictive" all become "contradict". people are left out, because an inventor isn't an invention
function getWordFamily(word: string) {
    return word.replace(/(?:ions?|ives?|ively|ory|ing|ed|s)$/, "");
}

const MIN_WORD_FAMILY_LENGTH = 6;

// the right word, but not the right form of it
function isSameFamily(answerWord: string, responseWord: string) {
    const family = getWordFamily(answerWord);
    return family.length >= MIN_WORD_FAMILY_LENGTH && family === getWordFamily(responseWord);
}

// so close to a long word that they had to be thinking of it, even if they ended up with a different one (i.e. "contraption" for "contraception")
function isNearMiss(answerWord: string, responseWord: string) {
    return Math.min(answerWord.length, responseWord.length) >= 9 && answerWord[0] === responseWord[0] && getEditDistance(answerWord, responseWord) <= 2;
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

// i.e. "Ava Braun" for "Eva Braun". unlike any other word, it's fine for the first letter to be the one that's wrong
function isSimilarFirstName(answerWord: string, responseWord: string) {
    return FIRST_NAMES.has(answerWord) && Math.min(answerWord.length, responseWord.length) >= 3 && getEditDistance(answerWord, responseWord) === 1;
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

    const surname = answerWords.at(-1) ?? "";
    const [firstTypo] = typos;

    // everything else about this name is right, so they knew who it was. unless that's the name of someone else, i.e. "Joan Adams" for "John Adams"
    if (
        typos.length === 1 &&
        firstTypo &&
        firstTypo === pairs[0] &&
        !firstTypo.isLast &&
        surname.length >= 4 &&
        !GENERIC_NOUNS.has(surname) &&
        isSimilarFirstName(firstTypo.answerWord, firstTypo.responseWord)
    ) {
        const isSomeoneElse = isKnownAnswer?.(responseWords.join("")) || (SHARED_SURNAMES.has(surname) && FIRST_NAMES.has(firstTypo.responseWord));
        return isSomeoneElse ? Match.Unclear : Match.Yes;
    }

    // every word is close, but altogether it's the answer to something else
    if (answerWords.length > 1 && isKnownAnswer?.(responseWords.join(""))) {
        return Match.No;
    }

    // once there's more than one word, they add up to the right idea even if none of them are perfect
    const isRightIdea = ({ answerWord, responseWord }: (typeof pairs)[number]) => answerWords.length > 1 && isSameFamily(answerWord, responseWord);
    const hasOtherRightWord = (typo: (typeof pairs)[number]) =>
        pairs.some(pair => pair !== typo && pair.answerWord.length >= MIN_WORD_FAMILY_LENGTH && (!typos.includes(pair) || isRightIdea(pair)));

    const matches = typos.map(typo => {
        const { answerWord, responseWord } = typo;
        const isCloseEnough = isRightIdea(typo) || (isNearMiss(answerWord, responseWord) && hasOtherRightWord(typo));
        return isCloseEnough ? Match.Yes : matchWord(answerWord, responseWord, isKnownAnswer);
    });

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

// a lot of answers are only a last name, i.e. "Plath". anyone who types "sylvia plath" isn't hedging, they're just being thorough
function matchFullName(question: string, answer: string, answerWords: string[], responseWords: string[], isKnownAnswer: IsKnownAnswer | undefined): Match {
    const [surname = ""] = answerWords;
    const [firstName = ""] = responseWords;
    const cleanQuestion = cleanText(question);

    // "Freddie Mercury" isn't the closest planet to the sun, and "Abraham Lincoln" isn't the capital of Nebraska
    const isPerson = /^[A-Z]/.test(answer) && PERSON_CLUE.test(cleanQuestion) && !PLACE_CLUE.test(cleanQuestion) && !GENERIC_NOUNS.has(surname);

    if (
        !isPerson ||
        answerWords.length !== 1 ||
        responseWords.length < 2 ||
        responseWords.length > 4 ||
        !isSameWord(surname, responseWords.at(-1) ?? "", undefined)
    ) {
        return Match.No;
    }

    const isKnownName = isKnownAnswer?.(responseWords.join(""));
    const isFirstName = FIRST_NAMES.has(firstName);

    // i.e. "silvia"
    const isMisspelled = !isFirstName && firstName.length >= 4 && [...FIRST_NAMES].some(name => isSimilarFirstName(name, firstName));
    if (!isKnownName && !isFirstName && !isMisspelled) {
        return Match.No;
    }

    // it could still be someone else with the same last name, and the answer doesn't say which one it is
    return SHARED_SURNAMES.has(surname) || (!isKnownName && (isKnownAnswer || isMisspelled)) ? Match.Unclear : Match.Yes;
}

// i.e. "kiwifruit" is "kiwi fruit" if the clue already told us that it's a fruit
function splitCompoundWord(word: string, answerWords: string[], questionWords: Set<string>) {
    const start = answerWords.find(
        answerWord =>
            answerWord.length >= 4 && word.startsWith(answerWord) && questionWords.has(word.slice(answerWord.length)) && word.length > answerWord.length + 2
    );
    return start ? [start, word.slice(start.length)] : [word];
}

function checkResponse(
    question: string,
    answer: string,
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

    const fullNameMatch = matchFullName(question, answer, answerWords, responseWords, isKnownAnswer);
    if (fullNameMatch !== Match.No) {
        return decide(fullNameMatch);
    }

    const answerInitials = answerWords.filter(isInitial);
    const responseInitials = responseWords.filter(isInitial);

    // George H. W. Bush isn't George W. Bush
    if (answerInitials.length && responseInitials.length && answerInitials.join("") !== responseInitials.join("")) {
        return Incorrect;
    }

    const questionWords = new Set(getWords(cleanText(question)));

    const splitWords = responseWords.flatMap(word => splitCompoundWord(word, answerWords, questionWords));
    if (splitWords.length > responseWords.length) {
        return checkResponse(question, answer, answerWords, splitWords, options);
    }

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

// shorter ways to say the same thing. unlike the rest of the answers we accept, there can't be anything extra along with these.
// i.e. "6" is enough for "6 years", but "6 days" is wrong
// everything else that people call this award, i.e. "the CMAs" and "the Country Music Association Awards"
function getAwardNames(text: string) {
    const [_, article = "", name = "", suffix = ""] = text.match(/^(the |an? )?(.+?)( (?:award|prize|trophy|medal)s?)?$/) ?? [];
    const singularName = name.replace(/ies$/, "y").replace(/s$/, "");

    const award = AWARDS.find(({ nickname, fullNames = [], isUnique }) => {
        if (fullNames.includes(`${name}${suffix.replace(/s$/, "")}`)) {
            return true;
        }

        if (name !== nickname && singularName !== nickname && name !== `${nickname}s`) {
            return false;
        }

        // "the AMA" is for doctors, but "the AMAs" are for musicians
        const isInitials = nickname.length === 3;
        return isUnique || !!suffix || name === `${nickname}s` || (!!article && !isInitials);
    });

    if (!award) {
        return [];
    }

    const { nickname, fullNames = [] } = award;
    return [nickname, `${nickname}s`, `${nickname} award`, `${nickname} prize`, ...fullNames];
}

function getShortForms(question: string, answer: string) {
    const main = answer.replace(/[([][^)\]]*[)\]]/g, " ").trim();
    const words = cleanText(main).replace(/^the /, "").split(" ");

    const shortForms = getAwardNames(cleanText(main));

    // this needs to be lowercase, because "60" isn't enough for "60 Minutes"
    const amount = main.match(/^(.+) (?:feet|miles|years|days|hours|minutes|seconds|degrees|inches|pounds|percent|cents|dollars|weeks|months|times)$/)?.[1];
    if (amount && /^\d+$/.test(getWords(cleanText(amount)).join(""))) {
        shortForms.push(amount);
    }

    const decade = main.match(/^(?:the )?19(\d0)'?s$/i)?.[1];
    if (decade) {
        shortForms.push(`${decade}s`);
    }

    // "Everest", or "the Red" if they already told us it's a sea
    if (words.length === 2 && (words[0] === "mount" || words[0] === "mt")) {
        shortForms.push(words.slice(1).join(" "));
    }

    // "the Webbys", or "the Rockies". a longer name isn't used like this, and neither is anything that would be too vague
    const [first = "", last = "", ...otherWords] = words.filter((word, i) => i > 0 || !/^an?$/.test(word));
    if (!otherWords.length && /^awards?$/.test(last) && !first.endsWith("s") && first !== "academy") {
        shortForms.push(`${first}s`);
    } else if (/^mountains?$/.test(words.at(-1) ?? "") && words.at(-2)?.endsWith("y")) {
        shortForms.push([...words.slice(0, -2), words.at(-2)?.replace(/y$/, "ies")].join(" "));
    }

    const questionWords = new Set(cleanText(question).split(" ").flatMap(getSingulars));
    const isInQuestion = (noun: string) => PLACE_NOUNS.has(noun) && getSingulars(noun).some(word => questionWords.has(word));

    if (words.length > 1 && words.length <= 3 && !words.includes("and") && !words.includes("of")) {
        if (words[0] === "lake" && isInQuestion("lake")) {
            shortForms.push(words.slice(1).join(" "));
        } else if (isInQuestion(words.at(-1) ?? "") && !FIRST_NAMES.has(words[0] ?? "")) {
            shortForms.push(words.slice(0, -1).join(" "));
        }
    }

    const [city = "", state = "", ...others] = main.split(",").map(cleanText);
    if (!others.length && STATES_AND_COUNTRIES.has(state) && !SHARED_CITIES.has(city) && !STATES_AND_COUNTRIES.has(city)) {
        shortForms.push(city);
    }

    return shortForms.map(shortForm => getWords(cleanText(shortForm))).filter(words => words.length);
}

// ==================
// other names
// ==================

const TEAM = new RegExp(`^(?:${TEAM_CITIES.join("|")}) (.+)$`);
const TITLE = /^(?:president|king|queen|emperor|empress|pope|czar|kaiser|prince|princess|sir|lord|captain|general|admiral|senator|professor|doctor|dr) (?=.)/;
const US =
    /^(?:us|united states|american) (?=(?:navy|army|air force|coast guard|marines|marine corps|senate|congress|supreme court|constitution|secret service|treasury|capitol)$)/;
const SCHOOL_CLUE = /\b(?:universit(?:y|ies)|colleges?|schools?|campus|ivy|alma mater|students?|alumni|alumnus|mascot)\b/;
// i.e. the capital of Nebraska is Lincoln, but it isn't Abraham Lincoln
const PLACE_CLUE = /\b(?:cit(?:y|ies)|capitals?|state|towns?|county|river|located|population)\b/;
const CABINET_CLUE = /\b(?:departments?|cabinet|secretary|agency)\b/;

// the same for every way to write a name, i.e. "the Lightning Bugs" and "lightning bug"
function getNameKey(text: string) {
    const words = getWords(cleanText(text).replace(/^(?:the|an|a(?= \w\w)) (?=.)/, ""));
    const last = words.pop() ?? "";
    return [...words, getSingulars(last).at(1) ?? last].join(" ").replace(/ie$|y$/, "y");
}

function groupNames(groups: { answers: string[]; responses: string[] }[]) {
    const names = new Map<string, string[]>();
    for (const { answers, responses } of groups) {
        for (const answer of answers) {
            const key = getNameKey(answer);
            names.set(key, [...(names.get(key) ?? []), ...responses]);
        }
    }

    return names;
}

const OTHER_NAMES = groupNames([...ALIASES.map(names => ({ answers: names, responses: names })), ...SHORTCUTS]);
const FULL_NAMES_BY_LAST_NAME = groupNames(FULL_NAMES.map(([lastName = "", ...fullNames]) => ({ answers: [lastName], responses: fullNames })));
const RELATED_NAMES = groupNames(RELATED.map(names => ({ answers: names, responses: names })));

// did they say one of these names? it doesn't count if the clue already said it, i.e. "In 1989, Burma became..."
function isAnyName(question: string, names: string[], response: string, isKnownAnswer: IsKnownAnswer | undefined) {
    const cleanQuestion = ` ${cleanText(question)} `;
    const responses = getResponseVariants(response);
    const responseKeys = [cleanText(response), cleanText(response).replace(LEAD_IN, "")].map(getNameKey);

    return names.some(name => {
        if (cleanQuestion.includes(` ${cleanText(name)} `)) {
            return false;
        }

        // a short name could be a typo for anything
        const words = getWords(name);
        const isLong = words.join("").length >= 7;
        return (
            responseKeys.includes(getNameKey(name)) ||
            (isLong && responses.some(responseWords => matchInOrder(words, responseWords, isKnownAnswer) === Match.Yes))
        );
    });
}

// names that follow a pattern, so we don't have to know about every single one
function getPatternNames(question: string, answer: string) {
    const name = cleanText(answer).replace(/^the /, "");
    const cleanQuestion = cleanText(question);
    const names: string[] = [];

    // "the Cowboys". if that's all there is to the answer, they're only a team when it's capitalized
    const nickname = name.match(TEAM)?.[1];
    if (nickname && TEAM_NICKNAMES.has(nickname)) {
        names.push(nickname);
    } else if (TEAM_NICKNAMES.has(name) && /^(?:the )?[A-Z0-9]/.test(answer)) {
        names.push(...TEAM_CITIES.map(city => `${city} ${name}`));
    }

    // "the LA Lakers"
    names.push(name.replace(/^los angeles (?=.)/, "la ").replace(/^new york (?=.)/, "ny "));

    const school = name.match(/^university of (.+)$/)?.[1] ?? name.match(/^(.+) university$/)?.[1];
    if (school) {
        names.push(school);
    } else if (SCHOOL_CLUE.test(cleanQuestion)) {
        names.push(`${name} university`, `university of ${name}`);
    }

    const department = name.match(/^(?:us )?department of (?:the )?(.+)$/)?.[1] ?? name.match(/^(.+) department$/)?.[1];
    if (department || CABINET_CLUE.test(cleanQuestion)) {
        const subject = department ?? name;
        names.push(subject, `department of ${subject}`, `department of the ${subject}`, `${subject} department`);
    }

    // i.e. "the Fifth"
    const amendment = name.match(/^(.+) amendment$/)?.[1];
    if (amendment) {
        names.push(amendment);
    } else if (/\bamendments?\b/.test(cleanQuestion)) {
        names.push(`${name} amendment`);
    }

    // "Laurence Olivier" is enough for "Sir Laurence Olivier", but "Arthur" isn't enough for "King Arthur"
    const untitledName = name.replace(TITLE, "");
    if (untitledName.includes(" ") && /^[A-Z][\w.]* [A-Z]/.test(answer)) {
        names.push(untitledName);
    }

    const story = name.replace(/^adventures of /, "");
    names.push(story, `adventures of ${story}`);

    return names;
}

function isOtherName(question: string, answer: string, response: string, isKnownAnswer: IsKnownAnswer | undefined) {
    const main = answer.replace(/[([][^)\]]*[)\]]/g, " ").trim();
    const name = cleanText(main).replace(/^the /, "");
    const responseName = cleanText(response).replace(LEAD_IN, "").replace(/^the /, "");

    if (isAnyName(question, OTHER_NAMES.get(getNameKey(main)) ?? [], response, isKnownAnswer)) {
        return true;
    }

    if (!PLACE_CLUE.test(cleanText(question)) && isAnyName(question, FULL_NAMES_BY_LAST_NAME.get(getNameKey(main)) ?? [], response, isKnownAnswer)) {
        return true;
    }

    const responseKey = getNameKey(responseName);
    if (getPatternNames(question, main).some(otherName => getNameKey(otherName) === responseKey)) {
        return true;
    }

    // "Queen Victoria" is fine if the answer is only "Victoria", but nobody else's title is
    const hasExtraTitle = !TITLE.test(name) && TITLE.test(responseName);
    const plainResponse = (hasExtraTitle ? responseName.replace(TITLE, "") : responseName).replace(US, "");
    return plainResponse === name.replace(US, "");
}

function isSameFraction(answer: string, response: string) {
    const fraction = FRACTIONS.find(names => names.has(cleanText(answer)));
    return !!fraction?.has(cleanText(response).replace(LEAD_IN, ""));
}

interface Amount {
    value: number;
    unit: string;
}

// "$1.5 million", "ten percent", "6 ft" and "minus 40 degrees"
function getAmount(text: string): Amount | undefined {
    const [_, sign, dollars, number = "", rest = ""] =
        text
            .toLowerCase()
            .replace(/[([][^)\]]*[)\]]/g, " ")
            .trim()
            .match(/^(?:what is |whats |what's |it's |its )?(?:about )?(-|minus |negative )?(\$)?([\d,]*\.?\d+|[a-z][a-z -]*?)(?=$|[ %¢]|[a-z])(.*)$/) ?? [];

    const words = `${number}${rest}`.trim();

    for (const names of [...UNITS, [""]]) {
        for (const name of names) {
            if (name && !(words.endsWith(` ${name}`) || (words.endsWith(name) && /[\d ]$/.test(words.slice(0, -name.length))))) {
                continue;
            }

            const amount = words.slice(0, words.length - name.length).trim();
            const [, digits = "", scale = ""] = amount.match(/^([\d,]*\.?\d+)(?: (hundred|thousand|million|billion|trillion))?$/) ?? [];

            const spelledOut = digits ? undefined : getWords(cleanText(amount)).join("");
            const value = digits
                ? parseFloat(digits.replaceAll(",", "")) * (scale === "trillion" ? 1e12 : (NUMBER_SCALES[scale] ?? 1))
                : parseInt(spelledOut ?? "", 10);

            if (Number.isNaN(value) || (spelledOut && !/^\d+$/.test(spelledOut))) {
                continue;
            }

            return { value: sign ? -value : value, unit: names[0] || (dollars ? "dollars" : "") };
        }
    }

    return undefined;
}

// leaving out the unit is fine too, except when it's part of a name like "60 Minutes"
function isSameAmount(answer: string, response: string) {
    const answerAmount = getAmount(answer);
    const responseAmount = getAmount(response);

    if (!answerAmount || !responseAmount || Math.abs(answerAmount.value - responseAmount.value) > 1e-9 * Math.abs(answerAmount.value)) {
        return false;
    }

    return answerAmount.unit === responseAmount.unit || (!responseAmount.unit && !/ [A-Z][a-z]/.test(answer));
}

// "3:00 P.M.", "3 pm" and "three o'clock"
function getTime(text: string) {
    const cleanedText = text
        .toLowerCase()
        .replace(/[.'’]/g, "")
        .replace(/^(?:whats |what is |its |at )/, "")
        .trim();
    const [_, hour = "", minutes = "00", clock = "", half = ""] = cleanedText.match(/^(\d{1,2}|[a-z]+)(?::(\d\d))?( ?o ?clock)?(?: ?([ap])m)?$/) ?? [];
    const value = parseInt(getWords(hour).join(""), 10);

    return value >= 1 && value <= 12 ? { time: `${value}:${minutes}`, half, isObvious: !!(half || clock || cleanedText.includes(":")) } : undefined;
}

function checkTime(answer: string, response: string, canAskAgain: boolean): TriviaClueDecision | undefined {
    const answerTime = getTime(answer.replace(/\([^)]*\)/g, ""));
    const responseTime = getTime(response);

    if (!answerTime?.isObvious || answerTime.time !== responseTime?.time) {
        return undefined;
    }

    if (answerTime.half && responseTime.half && answerTime.half !== responseTime.half) {
        return undefined;
    }

    // was that in the morning?
    return answerTime.half && !responseTime.half && canAskAgain ? TriviaClueDecision.NeedsMoreDetail : TriviaClueDecision.Correct;
}

// "bowl", "bowled" and "bowling" all become "bowl"
function getVerbStem(word: string) {
    const stem = word.replace(/(?<=..)(?:ing|ed)$/, "");
    return (stem === word ? word : stem.replace(/([^aeiouls])\1$/, "$1")).replace(/e$/, "");
}

// the right verb, but not the same form of it. these are only close enough when any form would do (i.e. "to scratch")
function checkVerb(answer: string, response: string, canAskAgain: boolean): TriviaClueDecision | undefined {
    const verb = cleanText(answer).match(/^(?:to )?([a-z]+)$/)?.[1];
    const responseVerb = cleanText(response).replace(LEAD_IN, "").replace(OPTIONAL_START, "");

    // "hanging by a thread" for "to hang by a thread"
    const [_, firstWord = "", rest = ""] = cleanText(answer).match(/^to ([a-z]+) (.+)$/) ?? [];
    const [responseWord = "", ...responseRest] = responseVerb.split(" ");
    if (firstWord.length >= 2 && responseRest.join(" ") === rest && getVerbStem(firstWord) === getVerbStem(responseWord)) {
        return TriviaClueDecision.Correct;
    }

    if (!verb || !(answer.startsWith("to ") || verb.endsWith("ing"))) {
        return undefined;
    }

    // "string" isn't a form of "str"
    const stem = getVerbStem(verb);
    if (stem.length < 3 || !/[aeiouy]/.test(stem) || stem !== getVerbStem(responseVerb)) {
        return undefined;
    }

    return answer.startsWith("to ") || !canAskAgain ? TriviaClueDecision.Correct : TriviaClueDecision.NeedsMoreDetail;
}

// some words only mean something next to a certain answer, i.e. "the letter X" and "Ken Griffey Junior"
function simplifyResponse(answer: string, response: string) {
    const suffix = answer.match(/\b(Jr|Sr)\b/)?.[1];
    if (suffix) {
        return response.replace(suffix === "Jr" ? /(?<=\w),? junior\W*$/i : /(?<=\w),? senior\W*$/i, "");
    }

    return /^[a-z]$/.test(cleanText(answer)) ? response.replace(/\b(?:the )?letter (?=\W?[a-z]\W*$)/i, "") : response;
}

// the same letters, no matter where the spaces are. i.e. "tvshow"
function isSameWithoutSpaces(answer: string, response: string) {
    const getLetters = (text: string) =>
        cleanText(text)
            .replace(LEAD_IN, "")
            .replace(/^(?:the|an?) /, "")
            .replaceAll(" ", "");
    return getLetters(answer).length > 1 && getLetters(answer) === getLetters(response);
}

// only rules on a response if there's no doubt about it, otherwise it's worth asking for a second opinion
export function isObviouslyCorrect(answer: string, response: string) {
    response = simplifyResponse(answer, response);

    if (isSameAmount(answer, response) || isSameWithoutSpaces(answer, response)) {
        return true;
    }

    const responseVariants = getResponseVariants(response).map(words => words.join(""));
    return getAcceptedAnswers(answer).some(answerWords => responseVariants.includes(answerWords.join("")));
}

export function checkAnswer(question: string, answer: string, response: string, options: CheckAnswerOptions = {}): TriviaClueDecision {
    const { isKnownAnswer, canAskAgain = true } = options;
    response = simplifyResponse(answer, response);

    // "the Hoover Dam" isn't a person, no matter who the clue is about
    const isThing = /^\W*(the|an?)\b/i.test(answer);

    // go with whichever interpretation is best for the player
    const decisions = getAcceptedAnswers(answer).flatMap(answerWords =>
        getResponseVariants(response).map(responseWords => checkResponse(question, answer, answerWords, responseWords, { isThing, isKnownAnswer, canAskAgain }))
    );

    const isShortForm = getShortForms(question, answer).some(answerWords =>
        getResponseVariants(response).some(responseWords => matchAnswer(answerWords, responseWords, isKnownAnswer) === Match.Yes)
    );

    const isSame = isSameFraction(answer, response) || isSameAmount(answer, response) || isSameWithoutSpaces(answer, response);
    if (isShortForm || isSame || isOtherName(question, answer, response, isKnownAnswer)) {
        return TriviaClueDecision.Correct;
    }

    for (const decision of [checkVerb(answer, response, canAskAgain), checkTime(answer, response, canAskAgain)]) {
        if (decision) {
            decisions.push(decision);
        }
    }

    if (canAskAgain && isAnyName(question, RELATED_NAMES.get(getNameKey(answer)) ?? [], response, isKnownAnswer)) {
        decisions.push(TriviaClueDecision.NeedsMoreDetail);
    }

    return [TriviaClueDecision.Correct, TriviaClueDecision.NeedsMoreDetail].find(decision => decisions.includes(decision)) ?? TriviaClueDecision.Incorrect;
}
