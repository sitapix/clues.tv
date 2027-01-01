import cleanTextUtils from "clean-text-utils";
import { getOrdinalSuffix, LITTLE_WORDS, MAX_CLUE_RESPONSE_LENGTH, parseRomanNumeral, VoiceLineType } from "clues-shared";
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

// only the letters and numbers, for when we only care about what something says
export function cleanText(text: string) {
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

function stripMarkup(text: string) {
    // strip HTML tags
    text = text.replace(/<[^>]*>?/gm, "");

    // strip quote escapes AKA backslashes
    text = text.replace(/\\/g, "");

    return cleanTextUtils.strip.emoji(text);
}

export function formatText(text: string) {
    text = stripMarkup(text);

    // take accents off of their letters, so that we don't throw away the letters too
    text = foldLetters(text)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    text = cleanTextUtils.replace.exoticChars(text);
    text = cleanTextUtils.strip.nonASCII(text);
    text = cleanTextUtils.strip.extraSpace(text);

    return text;
}

// a name is only ever shown and spoken, so it gets to keep its accents. use formatText to compare one to something else
export function formatNameText(text: string) {
    text = cleanTextUtils.replace.smartChars(stripMarkup(text)).normalize("NFC");

    // letters from A to Z with an accent, and the ones that we'd otherwise have to fold
    text = text.replace(/[^\x20-\x7eÀ-ÖØ-öø-ɏḀ-ỿ]/g, "");

    return cleanTextUtils.strip.extraSpace(text);
}

export function isSameName(a: string, b: string) {
    return formatText(a).toLowerCase() === formatText(b).toLowerCase();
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
    Chas: "Charles",
    Cmdr: "Commander",
    Col: "Colonel",
    Cpl: "Corporal",
    Det: "Detective",
    Drs: "Doctors",
    Ft: "Fort",
    Gen: "General",
    Gens: "Generals",
    Geo: "George",
    Gov: "Governor",
    Lt: "Lieutenant",
    Msgr: "Monsignor",
    Mt: "Mount",
    Pres: "President",
    Prof: "Professor",
    Pvt: "Private",
    Rep: "Representative",
    Rev: "Reverend",
    Robt: "Robert",
    Sen: "Senator",
    Sens: "Senators",
    Sgt: "Sergeant",
    Thos: "Thomas",
    Wm: "William"
};

// and these only after a number, i.e. "16 oz.", but not "The Wizard of Oz."
const UNIT_ABBREVIATIONS: Record<string, string> = {
    bil: "billion",
    ft: "feet",
    gal: "gallons",
    hr: "hours",
    hrs: "hours",
    in: "inches",
    lb: "pounds",
    lbs: "pounds",
    mi: "miles",
    mil: "million",
    min: "minutes",
    mins: "minutes",
    mos: "months",
    oz: "ounces",
    sec: "seconds",
    sq: "square",
    tbsp: "tablespoons",
    tsp: "teaspoons",
    yd: "yards",
    yds: "yards",
    yr: "years",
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
    Amer: "American",
    Assn: "Association",
    Assoc: "Association",
    Admin: "Administration",
    Bldg: "Building",
    Brit: "British",
    Corp: "Corporation",
    Govt: "Government",
    Ency: "Encyclopedia",
    Eur: "European",
    Inc: "Incorporated",
    Inst: "Institute",
    Intl: "International",
    Ltd: "Limited",
    Mme: "Madame",
    Natl: "National",
    Phila: "Philadelphia",
    Rd: "Road",
    Sci: "Science",
    Secy: "Secretary",
    Wisc: "Wisconsin",
    abbr: "abbreviation",
    abbrev: "abbreviation",
    abbrevs: "abbreviations",
    anniv: "anniversary",
    approx: "approximately",
    assn: "association",
    assoc: "association",
    asst: "assistant",
    ave: "avenue",
    avg: "average",
    blvd: "boulevard",
    bldg: "building",
    capt: "captain",
    corp: "corporation",
    dept: "department",
    depts: "departments",
    deg: "degrees",
    govt: "government",
    hdqrs: "headquarters",
    incl: "including",
    intl: "international",
    lbs: "pounds",
    lt: "lieutenant",
    mgr: "manager",
    mtns: "mountains",
    natl: "national",
    orig: "originally",
    pvt: "private",
    sci: "science",
    secy: "secretary",
    sq: "square",
    tbsp: "tablespoon",
    tsp: "teaspoon",
    univ: "university",
    univs: "universities",
    vs: "versus",
    yr: "year",
    yrs: "years"
};

// these are words too, or somebody's initial. they're only abbreviations when the sentence keeps going right after them
const MID_SENTENCE_ABBREVIATIONS: Record<string, string> = {
    Ala: "Alabama",
    Am: "American",
    Amend: "Amendment",
    Ariz: "Arizona",
    Ark: "Arkansas",
    Az: "Arizona",
    Ca: "California",
    Cal: "California",
    Co: "Company",
    Colo: "Colorado",
    Conn: "Connecticut",
    Decl: "Declaration",
    Dem: "Democratic",
    Dict: "Dictionary",
    Fla: "Florida",
    Found: "Foundation",
    Ga: "Georgia",
    Gen: "General",
    Ger: "German",
    Gov: "Governor",
    Ill: "Illinois",
    Ind: "Indiana",
    Kan: "Kansas",
    Ky: "Kentucky",
    La: "Louisiana",
    Lt: "Lieutenant",
    Mass: "Massachusetts",
    Md: "Maryland",
    Mich: "Michigan",
    Minn: "Minnesota",
    Miss: "Mississippi",
    Mo: "Missouri",
    Mont: "Montana",
    Mts: "Mountains",
    Neb: "Nebraska",
    Nebr: "Nebraska",
    Nev: "Nevada",
    Okla: "Oklahoma",
    Op: "Opus",
    Ore: "Oregon",
    Pa: "Pennsylvania",
    Penn: "Pennsylvania",
    Pres: "President",
    Reps: "Representatives",
    Sat: "Saturday",
    Sec: "Secretary",
    Soc: "Society",
    Tech: "Technology",
    Tenn: "Tennessee",
    Tex: "Texas",
    Va: "Virginia",
    Vt: "Vermont",
    Wash: "Washington",
    Wis: "Wisconsin",
    admin: "administration",
    apt: "apartment",
    bros: "brothers",
    co: "company",
    cos: "companies",
    esp: "especially",
    exec: "executive",
    fed: "federal",
    gen: "general",
    gov: "governor",
    mag: "magazine",
    op: "opus",
    org: "organization",
    pop: "population",
    pres: "president",
    prof: "professor",
    reg: "regular",
    rep: "representative",
    sec: "secretary",
    sen: "senator",
    temp: "temperature"
};

// clues sometimes open with a reporter's location, like "(in Atlanta, GA.)". elsewhere the state might be what we're asking for
const STATE_NAMES: Record<string, string> = {
    AL: "Alabama",
    AK: "Alaska",
    AZ: "Arizona",
    AR: "Arkansas",
    CA: "California",
    CO: "Colorado",
    CT: "Connecticut",
    DE: "Delaware",
    FL: "Florida",
    GA: "Georgia",
    HI: "Hawaii",
    ID: "Idaho",
    IL: "Illinois",
    IN: "Indiana",
    IA: "Iowa",
    KS: "Kansas",
    KY: "Kentucky",
    LA: "Louisiana",
    ME: "Maine",
    MD: "Maryland",
    MA: "Massachusetts",
    MI: "Michigan",
    MN: "Minnesota",
    MS: "Mississippi",
    MO: "Missouri",
    MT: "Montana",
    NE: "Nebraska",
    NV: "Nevada",
    NH: "New Hampshire",
    NJ: "New Jersey",
    NM: "New Mexico",
    NY: "New York",
    NC: "North Carolina",
    ND: "North Dakota",
    OH: "Ohio",
    OK: "Oklahoma",
    OR: "Oregon",
    PA: "Pennsylvania",
    RI: "Rhode Island",
    SC: "South Carolina",
    SD: "South Dakota",
    TN: "Tennessee",
    TX: "Texas",
    UT: "Utah",
    VT: "Vermont",
    VA: "Virginia",
    WA: "Washington",
    WV: "West Virginia",
    WI: "Wisconsin",
    WY: "Wyoming"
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

    text = text.replace(/^(\([^)]*\b[A-Z][A-Za-z'-]+, )([A-Z]{2})(?=\.?\))/, (_, intro: string, code: string) => intro + (STATE_NAMES[code] ?? code));
    text = text.replace(/\bNat'l\b/gi, "national");
    text = text.replace(/\bInt'l\b/gi, "international");
    text = text.replace(/\bHQ'd\b/g, "headquartered");
    text = text.replace(/\bHdqtrs\b/g, "Headquarters");
    text = text.replace(/\bQB'd\b/g, "quarterbacked");
    text = text.replace(/(\d)-pt\. (?=conversion|shot|lead|play)/g, "$1-point ");
    text = text.replace(/(\d)-mo\. (?=[a-z])/g, "$1-month ");
    text = text.replace(/\bsquare-mi\. (?=[a-z])/g, "square mile ");
    text = text.replace(/\bSup\. Ct\. (?=Justice)/g, "Supreme Court ");
    text = text.replace(/\bper qt\./g, "per quart");
    text = text.replace(/\bProf\. of\b/g, "Professor of");
    text = text.replace(/\bMass\. (?=Bay|General|Governor|Avenue)/g, "Massachusetts ");
    text = text.replace(/\bcont\. (?=European|U\.S\.)/g, "continental ");
    text = text.replace(/\bpt\. (?=in|where)/g, "point ");
    text = text.replace(/\bNat\. (?=[A-Z])/g, "National ");
    text = text.replace(/\bch\. (?=[A-Z])/g, "champion ");
    text = text.replace(/\b(?:Ch|chap)\. (?=\d|[IVX]+\b)/g, "chapter ");
    text = text.replace(/\bDeut\. (?=\d)/g, "Deuteronomy ");
    text = text.replace(/\bCtrl[-+](Alt[-+])?/gi, (_, alt?: string) => (alt ? "Control Alt " : "Control "));
    text = text.replace(/(\d)-wd\b/g, "$1-word");
    text = text.replace(
        /(\d)(?:-sq[- ]| square-)(mi\.|mile\b|ft\.)/g,
        (_, digit: string, unit: string) => `${digit} square ${unit === "ft." ? "foot" : "mile"}`
    );

    // "13th c." is a century, "c. 1300" is circa, and "5th C.E." is neither
    expand(/(\d(?:st|nd|rd|th))[ -]c(?:ent)?(?:\.(?!E\.)|(?=\s|$))/gi, (ordinal = "") => `${ordinal} century`);
    expand(/(?<![\w.])c\. ?(?='?\d)/g, () => "circa ");

    // "Bourbon St. in New Orleans" and "East 127th St." are streets, but "Edna St. Vincent Millay" is a saint
    expand(/(\d(?:st|nd|rd|th)) St\./g, (ordinal = "") => `${ordinal} Street`);
    expand(/(?<=\b(?:Arizona|Florida|Iowa|Kansas|Michigan|Mississippi|Ohio|Oklahoma|Oregon|Penn) )St\./g, () => "State");
    expand(/\bOK\. St\./g, () => "Oklahoma State");
    expand(/\bSt,(?= [A-Z])|\bSt\.(?= blank\b|;)/g, () => "Saint");
    expand(/(?<=\b[A-Z]\.[A-Z]\. )St\.(?=\?)/g, () => "Street");
    expand(/(?<=\b[A-Z]\w+ )St\.(?=:)/g, () => "Street");
    text = text.replace(/(?<=\b[A-Z]\w+ )St(?= is\b)/g, "Street");
    expand(/(?<=[A-Z]\w+ )St\.(?= [a-z&]|,|$)/g, () => "Street");
    text = text.replace(/\bSt\.(?=$| was the answer\b)/g, "S.T.");
    expand(/(?<=, )Mt\.(?=,|$)/g, () => "Montana");
    expand(/(?<='s )Mt\.(?= was\b)/g, () => "Mountain");

    // "Cambridge U.", but not "Cambridge U.K."
    expand(/(?<=[A-Z]\w+ )U\.(?! ?[A-Z]\.|\w)/g, () => "University");
    expand(/\b([NS])\. (?=Amer)/g, (direction = "") => (direction === "N" ? "North " : "South "));
    expand(/(degrees) ([CF])\./g, (degrees = "", scale = "") => `${degrees} ${scale === "C" ? "Celsius" : "Fahrenheit"}`);
    expand(/(?<=(?:U\.S\.|US|federal) )gov\.(?! of)/g, () => "government");
    expand(/\bpres\. (?=campaign|candidate|debate|election|hopeful|library|nominee|primary|race|term)/g, () => "presidential ");

    // "a 50-ft. cliff" is a 50 foot cliff
    expand(/(\d)-(ft|gal|lb|mi|oz|yd|yr|min|sec|hr)\. ?(?=[a-z])/g, (digit = "", unit = "") => {
        const words = UNIT_ABBREVIATIONS[unit] ?? unit;
        return `${digit} ${unit === "ft" ? "foot" : words.replace(/s$/, "")} `;
    });

    expand(/\bPt\. (?=\d|[IVX]+\b)/g, () => "Part ");
    expand(/\bEng\.(?=,| &)/g, () => "England");
    expand(/\bEng\. (?=[a-z])/g, () => "English ");
    expand(/(?<=West )Pt\./g, () => "Point");
    expand(/(?<=People's )Rep\. (?=of)/g, () => "Republic ");
    expand(/\bSo\. (?=Hemis|Calif|Carolina|Dakota|Africa|Korea)/g, () => "South ");

    // "Vol. 2", "Nos. 5 & 6", and "no. of people"
    expand(/\bvol\. (?=\d|[IVX]+\b)/gi, () => "volume ");
    expand(/\bnos\. (?=\d)/gi, () => "numbers ");
    expand(/\bno\. (?=of\b)/gi, () => "number ");
    expand(/\bpgs?\. (?=\d)/gi, () => "page ");
    expand(/\bPop\. (?=\d)/g, () => "Population ");
    expand(/\best\. (?=(?:in )?[12]\d{3}\b(?!,))/gi, () => "established ");
    expand(/\b(Mar|Apr|Jun|Jul)\. (?=\d)/g, (month = "") => `${{ Mar: "March", Apr: "April", Jun: "June", Jul: "July" }[month]} `);
    expand(/(?<=\w) v\. (?=[A-Zt])/g, () => " versus ");

    expand(new RegExp(`(?<![\\w.])${getPattern(NAME_ABBREVIATIONS)}(?=\\)? [A-Z])`, "g"), (word = "") => NAME_ABBREVIATIONS[word] ?? word);
    expand(
        new RegExp(`(\\d)[ -]?${getPattern(UNIT_ABBREVIATIONS)}`, "gi"),
        (digit = "", word = "") => `${digit} ${UNIT_ABBREVIATIONS[word.toLowerCase()] ?? word}`
    );
    expand(/\b(square|sq\.) (mi|ft)\./g, (_, unit = "") => `square ${unit === "mi" ? "miles" : "feet"}`);
    expand(new RegExp(`(?<![\\w.])${getPattern(SPOKEN_ABBREVIATIONS)}`, "g"), (word = "") => SPOKEN_ABBREVIATIONS[word] ?? word);
    expand(
        new RegExp(`(?<![\\w.'-])${getPattern(MID_SENTENCE_ABBREVIATIONS)}(?=[,;)]| [a-z\\d&(])(?! \\d+:)`, "g"),
        (word = "") => MID_SENTENCE_ABBREVIATIONS[word] ?? word
    );

    return text;
}

// these sound like words to a voice, but the letters are often the whole clue. keep the case so that names like "Bau" are still names
const SPOKEN_INITIALS = new Set(
    (
        "AAK ADM ADHD ATEOTD AYOR BAU BION BOL BTO CACM CWOT CYT DAE DHYB DOA DOB DOD EAM ESL FCOL FHO FWIW GMTA HMU IANAD IANAL ICYMI IMHO IYKYK JAS JSYK LMSO LOL LYL " +
        "MEGO MMS MYOB NIFOC NIL OMG OMW OPCW OTB OTD OTOH OTP POS QAP REL ROFL ROTFL RUMORF SEO SITD SOML SSEWBA TCOB TIL TMI TMYK TOJ TWITA UNSC WTMI WYWH YBS YGTI YOYO"
    ).split(" ")
);

function spellLetters(letters: string) {
    return Array.from(letters.toUpperCase()).join(".");
}

// the answers here give the noun first, then the verb. a little context helps both voices give them different stresses
const SPELLED_THE_SAME = new Map([
    ["compact", "a compact and to compact"],
    ["intern", "an intern and to intern"],
    ["desert", "a desert and to desert"],
    ["produce", "produce and to produce"],
    ["refuse", "refuse and to refuse"]
]);

// the voice only hears the answer at reveal time, so give it the reading that fits the clue
export function getSpokenAnswer(answer: string, category = "", question = "") {
    if (category === "spelled the same") {
        return SPELLED_THE_SAME.get(answer) ?? answer;
    }
    if (/^[MDCLXVI]{2,}$/.test(answer) && /roman numeral/i.test(`${category} ${question}`)) {
        return spellLetters(answer);
    }
    if (answer === "IV") {
        return /\b(?:King|William)\b/.test(question) ? "the fourth" : "I.V";
    }
    if (category === "2-letter abbrev." || category === "abbreviated u.s. states" || category === "chemical elements go postal") {
        return answer.replace(/\b[A-Z]{2}\b/g, spellLetters);
    }
    if (category === "giff us ze formula!" || category === "abbreviations") {
        return answer.replace(/^[A-Z][a-z]$/, spellLetters);
    }
    if (category === "need help with pronunciation?" && answer === "Hue") {
        return "whey";
    }
    if (answer === "@" || answer === "the @ sign") {
        return "the at sign";
    }
    switch (answer.toLowerCase()) {
        case "lead":
        case "a lead sled":
            return /\b(element|metal|plumbum|pollutant|galena|Pb)\b/i.test(question) ? answer.replace(/lead/i, "led") : answer;
        case "bass":
        case "a bass":
        case "the bass":
            return /\b(instruments?|guitar|violin|fiddle|voice|singer|jazz|band|opera)\b/i.test(`${category} ${question}`)
                ? answer.replace(/bass/i, "base")
                : answer;
        case "bow":
        case "a bow":
            return /\b(curtain call|handshake|ship|scrape)\b/i.test(`${category} ${question}`) ? answer.replace(/bow/i, "bough") : answer;
        case "reading":
            return /\b(city|town|pennsylvania)\b/i.test(question) ? "Redding" : answer;
        case "nice":
            return /\b(city|riviera|france|cote d'azur)\b/i.test(question) ? "niece" : answer;
        case "mobile":
            return /\bAlabama\b/i.test(question) ? "Mo-beel" : answer;
        case "does":
            return /\b(bucks|deer|female)\b/i.test(question) ? "doze" : answer;
        case "live":
            return /\b(telecast|broadcast)\b/i.test(question) ? "lyve" : answer;
        case "resume":
        case "a resume":
            return /\b(employers|work experience|curriculum vitae)\b/i.test(question) ? answer.replace(/resume/i, "resumay") : answer;
        default:
            return answer;
    }
}

// in these categories the puzzle is the string of letters itself, even when it looks like a word
const LETTER_PUZZLES = new Set([
    "50-point scrabble words",
    "new to the scrabble players dictionary",
    "add some consonants",
    "consonant craving",
    "consonant-free state capitals",
    "states without consonants",
    "consonant-less countries",
    "countries without their vowels",
    "missing vowels",
    "mssng vwls",
    "mything vowels",
    "disemvowelment",
    "the vowels are mything",
    "airport codes",
    "international airport codes",
    "international road vehicle stickers",
    "stock symbols",
    "stock symbol shopping",
    "stock symbol primer",
    "stock symbol-ic",
    "symbolic industries",
    "symbolic stocks",
    "a stockpile",
    "canadian postal abbreviations",
    "american postal abbreviations",
    "u.s. postal abbreviations",
    "the u.n.'s country abbreviation",
    "u.n. country abbreviations",
    "abbrev. tv"
]);

function speakLetterPuzzles(text: string, category: string) {
    // the garbled text in the millennium bug clue is part of the joke
    if (category === "alphanumeric terms") {
        return text.replace(/\+f6\$>z!Q/g, "plus F six dollar sign greater than Z exclamation point Q");
    }

    if (category === "@$&!") {
        return text.replace("The $ ", "The dollar sign ").replace(" &s ", " ampersands ");
    }

    // expanding "ave." to "avenue" or "v." to "versus" can give away the whole answer
    if (/\bV stands for\b/.test(text)) {
        return text.replace(/\bv\.(?= [A-Z])/g, "V");
    }
    if (category === "dict. abbrev.") {
        return text.replace(/^[a-z]+(?=\.? \()/i, spellLetters);
    }
    if (category === "etymologists' abbreviations") {
        return text.replace(/(?<=: )[a-z]{2,}(?=\.$)/i, spellLetters);
    }
    if (category === "dictionary abbr.") {
        return text.replace(/\bn\.pl\./g, "N.P.L").replace(/\b(?:colloq|syn|Ob|obs)(?=\.)|\b(?:LL|LME)\b/g, spellLetters);
    }
    if (category.includes("abbr")) {
        text = text.replace(/\b(?:apt|bldg|bdrm|avg|ave|pref|suff|Isth|whf|ml|fl|oz|imper|lb)(?=\.)|\b(?:DBA|PIP)\b/g, spellLetters);
    }

    // saying "seven" for VII gives away part of the answer in "roman times"
    if (category === "roman times") {
        return text.replace(/\b[IVXL]+\b/g, spellLetters).replace(": ", ", colon, ");
    }

    if (category === "roman numeral math") {
        return text.replace(/\b[MDCLXVI]+\b/g, spellLetters);
    }

    if (/^(?:convert the )?roman numerals?$/.test(category) || /\broman numerals?\b|From Roman, that is/i.test(text)) {
        return text.replace(/\b[MDCLXVI]{2,}\b/g, spellLetters);
    }

    if (category === "giff us ze formula!" || category === "missing elements") {
        return text.replace(/(?<=_)[A-Za-z0-9]+/g, formula => formula.replace(/[A-Za-z]+/g, spellLetters).replace(/(?<=\d)(?=[A-Z])|(?<=[A-Z])(?=\d)/g, " "));
    }

    if (category === "this category is abbreviated" || category === "an abbrev. categ.") {
        return text.replace(/(?<=: )[A-Za-z]{2,3}$/g, spellLetters);
    }

    if (category === "bible book abbreviations" || category === "cartographic abbreviations" || category === "elemental clues") {
        return text.replace(/^([A-Za-z]{2,4})-?(?=[.,: ])/g, (_, letters: string) => spellLetters(letters));
    }

    if (LETTER_PUZZLES.has(category) || /\bvwll?ss/.test(category)) {
        return text.replace(/(?<![\w.])[A-Z]{2,}(?!\w|\.\w)/g, spellLetters);
    }

    return text;
}

function speakAcronyms(text: string) {
    // a few acronyms are written with periods even though they're said as words
    text = text.replace(/\b(?:S\.W\.A\.T|S\.H\.I\.E\.L\.D|S\.W\.I\.N\.E|e\.l\.f)\b(?!\.\w)\.?/g, word => word.replaceAll(".", "").toLowerCase());
    text = text.replace(/\bCHiPS\b/g, "Chips");
    text = text.replace(/\bM3GAN\b/g, "Megan");
    text = text.replace(/\bEMILYs\b/g, "Emily's");
    text = text.replace(/\bVRBO\b/g, "Vrbo");

    // category names and some texting clues don't have the capital letters to go by
    text = text.replace(/\b(?:ana(?=: another new acronym)|maa(?= \(military acronyms))/g, spellLetters);
    text = text.replace(/#icymi\b/gi, "hashtag ICYMI");
    text = text.replace(/\b(?:Omg|omg|lol|iykyk|(?:hmu|dae)(?= (?:stands for|is short for)\b))\b/g, spellLetters);
    text = text.replace(/\btl;d([rw])\b/gi, (_, letter: string) => spellLetters(`tld${letter}`));
    text = text.replace(/\beli5\b/gi, "E.L.I 5");
    text = text.replace(/\bA\/S\/L\b/g, "A.S.L");
    text = text.replace(/\bIoT\b/g, "I.O.T");
    text = text.replace(/\bAM(?=(?:-| & )FM\b)/g, "A.M");
    text = text.replace(/\bQE ?II\b/gi, "Q.E. two");
    text = text.replace(/\bBush I(?='s\b)/g, "Bush one");
    text = text.replace(/\bGN'R\b/g, "G.N.R");
    text = text.replace(/\bmp3(s?)\b/gi, "MP3$1");
    text = text.replace(/\bC-?3PO\b/gi, "C 3 P.O");
    text = text.replace(/\bRGIII\b/g, "R.G. three");
    text = text.replace(/\b(\d+) Ms\b/g, "$1 M's");
    // keep the element a mystery when the clue gives its symbol
    text = text.replace(/(?<=\b(?:[Ss]ymbols?|abbreviated|[Ss]ymbols [A-Z][a-z] &) )[A-Z][a-z]\b/g, spellLetters);

    // the same letters can have different readings, like the college test and the group ACT UP
    text = text.replace(/\bACT(?=[ -]UP\b)/g, "act");
    text = text.replace(/\bDEW(?= [Ll]ine\b)/g, "dew");
    text = text.replace(/\bCAP(?= in ASCAP\b)/g, "cap");

    return text.replace(/(?<![\w.])([A-Z]{3,})(s?)(?!\w|\.\w)/g, (match, letters: string, plural: string) =>
        SPOKEN_INITIALS.has(letters) ? spellLetters(letters) + (plural ? "'s" : "") : match
    );
}

// a little word that's in quotes by itself is usually about the word, so the voice has to say it clearly: 'when "in" comes before "merciful"'.
// but if there's a blank right after it, it's only the start of a longer quote: '"on" this school', or '"if" he "picked a peck"'
const QUOTED_LITTLE_WORD_PATTERN = new RegExp(
    `(?<!\\w)"(${LITTLE_WORDS.join("|")})([.,;:!?]?)"(?!\\w| (?:this|these|those|one of|which of|of these|do this|him|her|he|she|it|it's|they|them|we|_+)\\b)`,
    "gi"
);

export function formatSpokenVoiceLine(text: string, type: VoiceLineType, categoryName = "") {
    text = formatText(text);

    if (type === VoiceLineType.ReadClue) {
        text = speakLetterPuzzles(text, categoryName.toLowerCase());
    }

    // invisible characters that ended up in the clue as text
    text = text.replace(/&(?:NoBreak|ZWNJ|nbsp);/gi, "");
    text = text.replace(/&#(?:699|191);|\[sic\]|\[unable to identify speaker\] */gi, "");
    text = text.replace(/&pi;/g, "pi ");

    // the two "A"s in NASA would otherwise sound like "as"
    text = text.replace(/"([A-Z])"s\b/g, "$1's");
    text = text.replace(/"iv"/gi, "I.V");
    text = text.replace(/(\d)-(?="[A-Z]")/g, "$1 ");

    // quotation marks shouldn't be spoken or accidentally interrupt the voice's flow, except for the ones around a little word
    text = text.replace(QUOTED_LITTLE_WORD_PATTERN, (match, word: string, punctuation: string) => {
        // "IT" and "US" are probably something else
        return word.length > 1 && word === word.toUpperCase() ? match : `“${word}”${punctuation}`;
    });
    text = text.replace(/"/g, "").replace(/[“”]/g, '"');

    text = speakAcronyms(text);

    // "go ivth & rule" and "the IIIrd". check the suffix and keep ordinary words like "list" and "ist" out of it
    text = text.replace(/\b(?=[ivx])(?!ist\b)((?:xl|x{0,3})(?:ix|iv|v?i{0,3}))(st|nd|rd|th)\b/gi, (match, numeral: string, suffix: string) => {
        const value = parseRomanNumeral(numeral);
        return getOrdinalSuffix(String(value)) === suffix.toLowerCase() ? `${value}${suffix.toLowerCase()}` : match;
    });

    // "b__d" has three distinct sounds. in e-mail addresses the same character is an underscore
    if (text.includes("_")) {
        const isAddress = /@|\.php\b|\. Subject:/.test(text);
        if (!isAddress) {
            text = text.replace(/(?<![a-z])[a-z](?=_)|(?<=_)[a-z](?![a-z])/gi, letter => (letter.toLowerCase() === "a" ? '"A"' : letter.toUpperCase()));
        }
        text = text.replace(/_+/g, (blank, offset: number) => {
            const before = /[\w"]/.test(text.charAt(offset - 1)) ? " " : "";
            const after = /[\w"]/.test(text.charAt(offset + blank.length)) ? " " : "";
            return before + (isAddress && blank.length === 1 ? "underscore" : "blank") + after;
        });
    }

    // an answer like "Lombard St." can end up with a second period from the host's line
    text = text.replace(/(\w)\.\.$/, "$1.");

    // "...." shouldn't be spoken but rather, create a pause in speech. there's nothing to pause for at the start
    text = text.replace(/^\W*\.{2,}\s*/, "");
    text = text.replace(/[,;]?\s*\.{2,}\s*(?=[\w&$('])/g, "; ");
    text = text.replace(/\s*\.{2,}/g, ";");

    // "'The horror!' he said", and "for a spin-or was it?-around the block". a voice could take any of this punctuation for a part of the word next to it
    text = text.replace(/([.,!?])'(?!\w)/g, "$1");
    text = text.replace(/!(?='s\b)/g, "");
    text = text.replace(/([!?)])--? *(?=['\w&])/g, "$1 - ");
    text = text.replace(/(\w)\(, ([^()]*)\)/g, "$1, $2");
    text = text.replace(/(?<=\s)'(?=\$\d)/g, "");
    text = text.replace(/\/(?=\$\d)/g, " or ");
    text = text.replace(/\)\(/g, ") (");
    text = text.replace(/\.\)(?=[A-Z])/g, ".) ");
    text = text.replace(/\((\w[^()]*)\)'s\b/g, "$1's");
    text = text.replace(/([.,;:!?])? \/ /g, (_, punctuation = ",") => `${punctuation} `);
    text = text.replace(/-(?=\$\d)/g, " - ");

    // "floss(ing)" and "(electro)magnetic" are single words
    text = text.replace(/\([!?]\)/g, "");
    text = text.replace(/\('s ([^()]+)\)/g, "'s $1");
    text = text.replace(/\(([A-Z])\)(?=\d)/g, "$1 ");
    text = text.replace(/(\w)\(\.(\w+)\)/g, "$1.$2");
    text = text.replace(/\(: ([^()]+)\)/g, ": $1");
    // keep the grouping audible if the question is about the order of operations
    if (text.includes("=")) {
        text = text.replace(/\bf\(x\) ?= ?ax2 \+ bx \+ c\b/gi, "F of X equals A.X squared plus B.X plus C");
        text = text.replace(/(?<=[\d)])x(?=[\d(])/g, " times ");
        text = text.replace(/\((\d+(?: times \d+)+)\)/g, "open parenthesis $1 close parenthesis");
    }
    text = text.replace(/(\w)\((-?\w[^()]*)\)/g, "$1$2");
    text = text.replace(/\(([^()\d]*[a-z]-?)\)(?=[a-z])/gi, "$1");

    text = text.replace(
        /\bwww\.([\w-]+(?:\.[\w-]+)*)/gi,
        (_, domain: string) =>
            "W.W.W dot " +
            domain
                .split(".")
                .map(part => (part.length === 2 ? spellLetters(part) : part))
                .join(" dot ")
    );
    text = text.replace(/\?\.(?=com\b)/g, " question mark dot ");
    text = text.replace(/(\w)\.(com|org|gov|net|edu|mil|tv)\b/g, "$1 dot $2");
    text = text.replace(/(?<=\s)\.([a-z]{2})\b/g, (_, domain: string) => `dot ${spellLetters(domain)}`);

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

    const name = formatText(playerName).toLowerCase();

    if (!REAL_FULL_NAMES.includes(name) && isRude(name.replace(REAL_NAMES, "").trim())) {
        // don't repeat it back to them. it might be a real name that we don't know about
        return { isValid: false, invalidReason: "our filter didn't like it. Try a different spelling" };
    }

    return { isValid: true };
}
