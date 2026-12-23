import cleanTextUtils from "clean-text-utils";
import { MAX_CLUE_RESPONSE_LENGTH, VoiceLineType } from "jparty-shared";
import { isProfane } from "no-profanity";
import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from "obscenity";

const MAX_PLAYER_NAME_LENGTH = 20;

const profanityMatcher = new RegExpMatcher({
    ...englishDataset.build(),
    ...englishRecommendedTransformers
});

const LEET_SUBSTITUTIONS: Record<string, string> = {
    "@": "a",
    "4": "a",
    "3": "e",
    "1": "i",
    "!": "i",
    "0": "o",
    $: "s",
    "5": "s",
    "7": "t",
    "+": "t"
};

function normalizeLeetspeak(text: string) {
    return text.toLowerCase().replace(/[@431!0$57+]/g, char => LEET_SUBSTITUTIONS[char] ?? char);
}

// real names that our filters would otherwise turn away. it's a lot worse to insult someone's name than it is to let a joke through,
// and the host can always remove whoever's being a problem
const REAL_NAMES =
    /\b(an+alis[ea]|ashit|bich|cox|cumming|cummings|dickson|dikshit|fagan|fanny|gaylord|harshit|ho|nishit|phuc|rakshit|shital|shitanshu|slutsky|(van )?dyke|vandyke|wang|willy)\b/g;

// these are only names when there's nothing else next to them
const REAL_FULL_NAMES = ["dick"];

export type ValidationResults = { isValid: true } | { isValid: false; invalidReason: string };

// letters that aren't just another letter with an accent on it, so they'd be lost otherwise
const FOLDED_LETTERS: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ð: "d", þ: "th", ı: "i" };

export function foldLetters(text: string) {
    return text.replace(/[ßæœøłđðþı]/gi, letter => {
        const folded = FOLDED_LETTERS[letter.toLowerCase()] ?? letter;
        return letter === letter.toLowerCase() ? folded : folded.charAt(0).toUpperCase() + folded.slice(1);
    });
}

export function formatText(text: string) {
    // strip HTML tags
    text = text.replace(/<[^>]*>?/gm, "");

    // strip quote escapes AKA backslashes
    text = text.replace(/\\/g, "");

    text = cleanTextUtils.strip.emoji(text);

    // take accents off of their letters, so that we don't throw away the letters too
    text = foldLetters(text)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    text = cleanTextUtils.replace.exoticChars(text);
    text = cleanTextUtils.strip.nonASCII(text);
    text = cleanTextUtils.strip.extraSpace(text);

    return text;
}

export function formatClueResponse(response: string) {
    return formatText(response).slice(0, MAX_CLUE_RESPONSE_LENGTH);
}

// clues that were written for a picture, a video or a sound can't be answered without it
export function isMediaClue(question: string) {
    return /\b(seen|pictured|featured|shown|heard|depicted|displayed|illustrated) here\b|\b(audio|video) (clue|daily double)\b|\bon (the|your) monitor\b/i.test(
        question
    );
}

// i.e. "[Points to his forehead]"
export function isGestureAnswer(answer: string) {
    return /^\s*\[/.test(answer);
}

// i.e. "ann, bob and cat"
export function joinWithAnd(texts: string[]) {
    const last = texts.at(-1) ?? "";
    return texts.length > 1 ? `${texts.slice(0, -1).join(", ")} and ${last}` : last;
}

// captures every quoted segment in a category name (i.e. `hollowed "ground"` -> ["ground"])
export function getQuotedCategoryTexts(categoryName: string) {
    return [...categoryName.matchAll(/["“”]([^"“”]+)["“”]/g)].map(([_, quotedText = ""]) => quotedText.trim());
}

// these only mean something right before a name, i.e. "Gen. Grant", but not "Gen. 1:1"
const NAME_ABBREVIATIONS: Record<string, string> = {
    Adm: "Admiral",
    Capt: "Captain",
    Col: "Colonel",
    Ft: "Fort",
    Gen: "General",
    Gov: "Governor",
    Lt: "Lieutenant",
    Mt: "Mount",
    Pres: "President",
    Prof: "Professor",
    Rep: "Representative",
    Rev: "Reverend",
    Sen: "Senator",
    Sgt: "Sergeant"
};

// and these only after a number, i.e. "16 oz.", but not "The Wizard of Oz."
const UNIT_ABBREVIATIONS: Record<string, string> = {
    ft: "feet",
    lb: "pounds",
    lbs: "pounds",
    mi: "miles",
    mil: "million",
    oz: "ounces",
    sq: "square",
    yrs: "years"
};

const SPOKEN_ABBREVIATIONS: Record<string, string> = {
    Jan: "January",
    Feb: "February",
    Aug: "August",
    Sept: "September",
    Oct: "October",
    Nov: "November",
    Dec: "December",
    Ave: "Avenue",
    Blvd: "Boulevard",
    Bros: "Brothers",
    Calif: "California",
    Dept: "Department",
    Univ: "University",
    anniv: "anniversary",
    dept: "department",
    govt: "government",
    intl: "international",
    natl: "national",
    univ: "university",
    vs: "versus"
};

// clues are full of abbreviations that voices would read letter by letter, or not at all
function expandAbbreviations(text: string) {
    const expand = (pattern: RegExp, getWords: (...groups: string[]) => string) => {
        text = text.replace(pattern, (match: string, ...args: unknown[]) => {
            const groups = args.filter(arg => typeof arg === "string").slice(0, -1);

            // it might have been the end of the sentence too
            const isEnd = match.endsWith(".") && text.endsWith(match) && args.includes(text.length - match.length);
            return getWords(...groups) + (isEnd ? "." : "");
        });
    };

    const getPattern = (abbreviations: Record<string, string>) => `(${Object.keys(abbreviations).join("|")})\\.`;

    // "13th c." is a century, "c. 1300" is circa, and "5th C.E." is neither
    expand(/(\d(?:st|nd|rd|th))[ -]c(?:ent)?(?:\.(?!E\.)|(?=\s|$))/gi, (ordinal = "") => `${ordinal} century`);
    expand(/(?<![\w.])c\. ?(?=\d)/g, () => "circa ");

    expand(new RegExp(`(?<![\\w.])${getPattern(NAME_ABBREVIATIONS)}(?= [A-Z])`, "g"), (word = "") => NAME_ABBREVIATIONS[word] ?? word);
    expand(new RegExp(`(\\d) ?${getPattern(UNIT_ABBREVIATIONS)}`, "g"), (digit = "", word = "") => `${digit} ${UNIT_ABBREVIATIONS[word] ?? word}`);
    expand(/\b(square) mi\./g, (square = "") => `${square} miles`);
    expand(new RegExp(`(?<![\\w.])${getPattern(SPOKEN_ABBREVIATIONS)}`, "g"), (word = "") => SPOKEN_ABBREVIATIONS[word] ?? word);

    return text;
}

export function formatSpokenVoiceLine(text: string, type: VoiceLineType) {
    text = formatText(text);

    // quotation marks shouldn't be spoken or accidentally interrupt the voice's flow
    text = text.replace(/["“”]/g, "");

    // "_____" should be spoken as "blank"
    text = text.replace(/_+/g, "blank");

    // "...." shouldn't be spoken but rather, create a pause in speech
    text = text.replace(/\.{2,}/g, ";");

    text = expandAbbreviations(text);

    if (type === VoiceLineType.Announcement) {
        // prefer to say "... for one hundred" instead of "... for one hundred dollars", for example
        text = text.replace("$", "");
    }

    return text;
}

function isRude(text: string) {
    const normalizedText = normalizeLeetspeak(text);
    return [text, normalizedText].some(text => profanityMatcher.hasMatch(text) || isProfane(text));
}

export function validatePlayerName(playerName: string): ValidationResults {
    if (!playerName) {
        return { isValid: false, invalidReason: "it needs at least one letter from A to Z, or a number" };
    }

    if (playerName.length > MAX_PLAYER_NAME_LENGTH) {
        return { isValid: false, invalidReason: "it's too long" };
    }

    const name = playerName.toLowerCase();

    if (!REAL_FULL_NAMES.includes(name) && isRude(name.replace(REAL_NAMES, "").trim())) {
        // don't repeat it back to them. it might be a real name that we don't know about
        return { isValid: false, invalidReason: "our filter didn't like it. Try a different spelling" };
    }

    return { isValid: true };
}
