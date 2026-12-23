// the local voice's text front end is tiny, and mispronounces some things that show up in clues all the time ("Henry VIII", "WWI", "7:30").
// spell those out before handing the text over

const ORDINALS = [
    "",
    "first",
    "second",
    "third",
    "fourth",
    "fifth",
    "sixth",
    "seventh",
    "eighth",
    "ninth",
    "tenth",
    "eleventh",
    "twelfth",
    "thirteenth",
    "fourteenth",
    "fifteenth",
    "sixteenth",
    "seventeenth",
    "eighteenth",
    "nineteenth",
    "twentieth",
    "twenty first",
    "twenty second",
    "twenty third"
];

// numerals after these names are spoken as ordinals: "Henry VIII" is "Henry the eighth", but "Rocky IV" is "Rocky 4"
const REGNAL_NAMES = new Set([
    "adrian",
    "albert",
    "alexander",
    "alfonso",
    "amenhotep",
    "benedict",
    "boniface",
    "carlos",
    "catherine",
    "charles",
    "christian",
    "clement",
    "cleopatra",
    "constantine",
    "darius",
    "edward",
    "elizabeth",
    "emmanuel",
    "ferdinand",
    "francis",
    "frederick",
    "george",
    "gregory",
    "gustav",
    "haakon",
    "harald",
    "henry",
    "innocent",
    "ivan",
    "james",
    "john",
    "julius",
    "leo",
    "leopold",
    "louis",
    "margrethe",
    "mary",
    "maximilian",
    "mehmed",
    "murad",
    "napoleon",
    "nicholas",
    "olav",
    "otto",
    "paul",
    "peter",
    "philip",
    "pius",
    "ptolemy",
    "ramesses",
    "ramses",
    "richard",
    "robert",
    "rudolf",
    "selim",
    "seti",
    "sixtus",
    "suleiman",
    "thutmose",
    "umberto",
    "urban",
    "wilhelm",
    "william",
    "xerxes"
]);

// a single letter is only treated as a numeral after a regnal name or one of these: we don't want to mangle "Malcolm X" or "Vitamin C"
const NUMBERED_WORDS = new Set(["act", "book", "chapter", "class", "episode", "mark", "part", "phase", "stage", "title", "type", "volume", "war"]);

const ROMAN_DIGITS: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };

const FRACTIONS: Record<string, string> = {
    "1/2": "one half",
    "1/3": "one third",
    "2/3": "two thirds",
    "1/4": "one quarter",
    "3/4": "three quarters"
};

const UNITS: Record<string, string> = {
    km: "kilometers",
    cm: "centimeters",
    mm: "millimeters",
    kg: "kilograms",
    lb: "pounds",
    lbs: "pounds",
    ft: "feet",
    mph: "miles per hour"
};

// the voice tries to say these as words ("yoosa", "ookla"), so they have to be spelled with periods. it already knows how to say the ones without any vowels
const INITIALS = new Set(
    (
        "aba abc aclu acc aef afc afi afl akc amc anc aol apb asl aspca atf atm bmi byu ceo cia cio cma csi dna eeg ekg epa espn eu faa fao fbi fda fdic fyi " +
        "gao gop gpa gto hbo hiv hms iba ibm icbm icc icu imf ioc iou ipo iq irs lapd lpga lsu mba mpaa mri mma naacp nba ncaa ncis nea nra nsa nyc nypd nyse " +
        "nyu ocd oed pga plo psa pta rca rko rna sos suv svu tko tsa tva twa uae uaw ucla ufc ufo uk unlv upi usa usaf usb usc usda usgs uso usps uss ussr usta uv " +
        "vmi wga wnba wpa wto wwe xyz ymca ywca"
    ).split(" ")
);

// these could be something else entirely unless they're in capital letters, i.e. "ups and downs"
const CAPITALIZED_INITIALS = new Set(["AI", "AMA", "ESA", "KO", "LAX", "MIT", "UC", "UPS"]);

// not everything without a vowel is an abbreviation
const VOWELLESS_WORDS = new Set([
    "brr",
    "hm",
    "hmm",
    "jr",
    "mm",
    "mmm",
    "mmmm",
    "mr",
    "mrs",
    "ms",
    "dr",
    "mt",
    "nth",
    "pfft",
    "psst",
    "pst",
    "sh",
    "shh",
    "shhh",
    "sr",
    "st",
    "tsk",
    "vs",
    "zzz"
]);

// everything else that ends with an S is more than one of something, i.e. "CDs"
const SINGULAR_INITIALS = new Set(["bs", "cbs", "ds", "pbs", "ss"]);

const TITLES: Record<string, string> = { dr: "Doctor", jr: "Junior", mr: "Mister", mrs: "Missus", ms: "Miz", mt: "Mount", sr: "Senior", st: "Saint" };

function parseRomanNumeral(numeral: string) {
    const values = Array.from(numeral, digit => ROMAN_DIGITS[digit] ?? 0);
    return values.reduce((total, value, i) => total + (value < (values[i + 1] ?? 0) ? -value : value), 0);
}

function speakRomanNumerals(text: string) {
    return text.replace(/\b([A-Z][A-Za-z]*) (?=[IVXL]+\b)((?:XL|L?X{0,3})(?:IX|IV|V?I{0,3}))\b(?!\.\w)/g, (match, word: string, numeral: string) => {
        const lowerWord = word.toLowerCase();
        const isRegnal = REGNAL_NAMES.has(lowerWord);

        if (numeral.length === 1 && !isRegnal && !NUMBERED_WORDS.has(lowerWord)) {
            return match;
        }

        // "AN IV DRIP"
        if (["a", "an", "the", "by"].includes(lowerWord)) {
            return match;
        }

        const value = parseRomanNumeral(numeral);
        return isRegnal && ORDINALS[value] ? `${word} the ${ORDINALS[value]}` : `${word} ${value}`;
    });
}

// category names are all lowercase, so there's less to go by: "world war i" and "henry viii", but not "what am i?" or "starts with vi"
function speakLowercaseRomanNumerals(text: string) {
    return text.replace(/\b([a-z]+) (?=[ivxl]+\b)((?:xl|l?x{0,3})(?:ix|iv|v?i{0,3}))\b(?!\.\w)/g, (match, word: string, numeral: string) => {
        const isRegnal = REGNAL_NAMES.has(word);

        if (!isRegnal && !NUMBERED_WORDS.has(word)) {
            return match;
        }

        const value = parseRomanNumeral(numeral.toUpperCase());
        return isRegnal && ORDINALS[value] ? `${word} the ${ORDINALS[value]}` : `${word} ${value}`;
    });
}

function speakInitials(text: string) {
    return text.replace(/(?<![\w.'’-])([A-Za-z]{2,5}?)(['’]?s)?(?![\w'’]|\.\w)/g, (match, letters: string, suffix = "") => {
        // "PBS" isn't more than one "PB"
        if (VOWELLESS_WORDS.has(match.toLowerCase()) || SINGULAR_INITIALS.has(match.toLowerCase())) {
            return VOWELLESS_WORDS.has(match.toLowerCase()) ? match : match.toUpperCase();
        }

        const isWhole = INITIALS.has(match.toLowerCase()) || CAPITALIZED_INITIALS.has(match);
        const initials = isWhole ? match : letters;

        if (isWhole || INITIALS.has(initials.toLowerCase()) || CAPITALIZED_INITIALS.has(initials)) {
            return Array.from(initials.toUpperCase()).join(".") + (isWhole || !suffix ? "" : "'s");
        }

        // "vwllss" is a joke, not an abbreviation
        return /[aeiouy]/i.test(letters) || letters.length > 4 ? match : letters.toUpperCase() + suffix;
    });
}

export function formatLocalVoiceText(text: string) {
    text = text.replace(/\bWW ?(III|II|I)\b/gi, (_, numeral: string) => `World War ${numeral.length}`);
    text = speakRomanNumerals(text);
    text = speakLowercaseRomanNumerals(text);

    // "dr. seuss", and "Martin Luther King Jr."
    // but "this London st." is a street
    text = text.replace(/(?<!\b[A-Z]\w* )\b(dr|mrs?|ms|mt|st)\. (?=[a-z])/g, (_, title: string) => `${TITLES[title]} `);
    text = text.replace(/\b([JS]r|[js]r)\.?(?![\w'])/g, (_, title: string) => TITLES[title.toLowerCase()] ?? title);

    // "LeBron" loses its first letter unless it's spelled "Lebron"
    text = text.replace(/\b(Le|De|La|Di|Du)([A-Z])(?=[a-z])/g, (_, prefix: string, letter: string) => prefix + letter.toLowerCase());

    text = text.replace(/\bAT&T\b/g, "A.T. and T");
    text = text.replace(/\bSt\. (?=[A-Z])/g, "Saint ");
    text = text.replace(/(?:\bNo\. ?|#)(?=\d)/g, "number ");

    // times: "7:30" -> "7 30", "7:05" -> "7 oh 5", "7:00" -> "7"
    text = text.replace(/\b(\d{1,2}):([0-5])(\d)\b/g, (_, hour: string, tens: string, ones: string) => {
        if (tens === "0") {
            return ones === "0" ? hour : `${hour} oh ${ones}`;
        }

        return `${hour} ${tens}${ones}`;
    });

    // "5 1/2" -> "5 and one half"
    text = text.replace(/(?<![\d/])(\d+ )?([123]\/[234])(?![\d/])/g, (match, whole: string | undefined, fraction: string) => {
        const spokenFraction = FRACTIONS[fraction];
        return spokenFraction ? (whole ? `${whole}and ${spokenFraction}` : spokenFraction) : match;
    });

    // "1914-1918" -> "1914 to 1918", but leave things that aren't a pair of numbers alone, like phone numbers
    text = text.replace(/(?<![\d-])(\d{1,4})-(\d{1,4})(?![\d-])/g, "$1 to $2");

    text = text.replace(/(\d) ?(km|cm|mm|kg|lbs?|ft|mph)\b/g, (_, digit: string, unit: string) => `${digit} ${UNITS[unit]}`);
    text = text.replace(/ = /g, " equals ");

    // this has to be last, so that units are already words
    text = speakInitials(text);

    return text;
}
