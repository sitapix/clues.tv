import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import type { NetworkInterfaceInfo } from "node:os";
import { test } from "node:test";

import {
    isSessionNameAllowed,
    isSessionNameComplete,
    parseSessionName,
    getEnumName,
    getPresetGameSettings,
    getWeightedRandomKey,
    SESSION_ANNOUNCEMENT_VOICE_LINES,
    SessionAnnouncement,
    SessionState,
    TriviaClueBonus,
    TriviaClueDecision,
    TriviaGameSettings,
    TriviaGameSettingsPreset,
    VoiceLineType
} from "clues-shared";

import "./no-services";
import { estimateRemainingVoiceMs } from "../client/src/audio/voice-progress";
import { formatLocalVoiceText } from "../client/src/misc/local-voice-text";
import { getSavedUIScale, MAX_UI_SCALE, MIN_UI_SCALE } from "../client/src/misc/saved-ui-scale";
import { generateTriviaGame, getNormalizedAnswer } from "../server/api-requests/generate-trivia-game";
import { checkAnswer, getKnownAnswerKeys, isObviouslyCorrect } from "../server/misc/answer-checker";
import { chooseFreshVoiceLine } from "../server/misc/fresh-voice-lines";
import { getLANAddress } from "../server/misc/lan-address";
import {
    formatClueResponse,
    formatNameText,
    formatSpokenVoiceLine,
    getSpokenAnswer,
    isMediaClue,
    isSameName,
    validatePlayerName
} from "../server/misc/text-utils";
import { Session } from "../server/session/session";
import { getExpirationPeriodMs } from "../server/session/sessions";

test("weighted random never picks something with no weight", () => {
    for (let i = 0; i < 5000; i++) {
        assert.equal(getWeightedRandomKey({ a: 0, b: 0.1, c: 0 }), "b");
    }

    assert.throws(() => getWeightedRandomKey({}));
    assert.throws(() => getWeightedRandomKey({ a: 0 }));
});

test("game settings from an untrusted client are validated", () => {
    const getSettings = () => TriviaGameSettings.clone(getPresetGameSettings(TriviaGameSettingsPreset.Normal));

    assert.equal(getSettings().isInvalid(), false);

    for (const badValue of [NaN, undefined, "10", Infinity, 1.5]) {
        const settings = getSettings();
        Object.assign(settings, { responseDurationSec: badValue });
        assert.equal(settings.isInvalid(), true, `responseDurationSec: ${badValue}`);
    }

    const tooManyRounds = getSettings();
    tooManyRounds.roundSettings = Array(50).fill(tooManyRounds.roundSettings[0]);
    assert.equal(tooManyRounds.isInvalid(), true);

    const noRounds = getSettings();
    noRounds.roundSettings = [];
    assert.equal(noRounds.isInvalid(), true);
});

test("every announcement has something to say", () => {
    for (const announcement of Object.values(SessionAnnouncement)) {
        // wager bonuses choose from their own set of lines, and "start game" is covered by the welcome lines
        if (announcement !== SessionAnnouncement.ClueBonusWager && announcement !== SessionAnnouncement.StartGame) {
            assert.ok(SESSION_ANNOUNCEMENT_VOICE_LINES[announcement].length, getEnumName(SessionAnnouncement, announcement));
        }
    }
});

test("spoken lines keep single periods", () => {
    assert.equal(formatSpokenVoiceLine("The U.S. spent $3.5 million", VoiceLineType.ReadClue), "The U.S. spent $3.5 million");
    assert.equal(formatSpokenVoiceLine("wait.... what", VoiceLineType.ReadClue), "wait; what");
});

test("little words are said clearly when they're quoted by themselves", () => {
    const spokenTexts: Record<string, [string, string]> = {
        'When "in" comes before this word meaning "merciful", it\'s nasty': [
            'When "in" comes before this word meaning merciful, it\'s nasty',
            "When “ˈɪn” comes before this word meaning merciful, it's nasty"
        ],
        'Add an "A" to "the," or “Or”': ['Add an "A" to "the", or "Or"', "Add an “ˈA” to “ðˈʌ”, or “ˈɔɹ”"],

        // these are only the start of a longer quote
        '"On" this school': ["On this school", "On this school"],
        '"If" he "picked a peck"': ["If he picked a peck", "If he picked a peck"],
        '"To" ____ "or not"': ["To blank or not", "To blank or not"],

        // and these aren't little words
        '"in the" air & "IT" & "A"ccounting': ["in the air & IT & Accounting", "in the air & IT & Accounting"]
    };

    for (const [text, [spokenText, localText]] of Object.entries(spokenTexts)) {
        assert.equal(formatSpokenVoiceLine(text, VoiceLineType.ReadClue), spokenText);
        assert.equal(formatLocalVoiceText(spokenText), localText);
    }
});

test("abbreviations are spoken as words", () => {
    const spokenTexts: Record<string, string> = {
        "This 13th c. Italian's memoirs": "This 13th century Italian's memoirs",
        "this 4th c. B.C. Greek": "this 4th century B.C. Greek",
        "17th C. composer": "17th century composer",
        "In the 13th c., mock battles": "In the 13th century, mock battles",
        "dams until the 6th C.": "dams until the 6th century.",
        "her 11th cent. ride": "her 11th century ride",
        "18th & 19th c. art": "18th & 19th century art",
        "made c. 1815": "made circa 1815",
        "in the 5th C.E. or 300 B.C. 2 men": "in the 5th C.E. or 300 B.C. 2 men",
        "Vitamin C. The 4th cat": "Vitamin C. The 4th cat",
        "Lt. Col. Custer met Pres. Grant": "Lieutenant Colonel Custer met President Grant",
        "Gen. 1:1": "Gen. 1:1",
        "Mt. Rainier on Sept. 5": "Mount Rainier on September 5",
        "16 oz., 5 lbs. & 3 mil. people": "16 ounces, 5 pounds & 3 million people",
        "12,000 sq. mi. of land": "12,000 square miles of land",
        "The Wizard of Oz. It was": "The Wizard of Oz. It was",

        // clues that carry on from their category
        "...you can do this": "you can do this",
        '"...Baby One More Time"': "Baby One More Time",
        "Ouch... that hurt": "Ouch; that hurt",
        "the floss(ing)": "the flossing",
        "(electro)magnetic fields": "electromagnetic fields",
        "Bedloe('s Island)": "Bedloe's Island",
        "(Mt.) McKinley": "(Mount) McKinley",
        "The Nat'l team at the Int'l games": "The national team at the international games",
        "It's HQ'd in Chicago": "It's headquartered in Chicago",
        "(Reporting from Chicago, IL.) This city": "(Reporting from Chicago, Illinois.) This city",
        "Its postal abbreviation is IL": "Its postal abbreviation is IL",
        "The answer was St..": "The answer was S.T.",
        "Use Ctrl-C, Ctrl-V and Ctrl-Alt-Delete": "Use Control C, Control V and Control Alt Delete",
        "a 62-sq-mi. country": "a 62 square mile country",
        "Ch. 1, chap. IV and Deut. 19:15": "chapter 1, chapter IV and Deuteronomy 19:15",
        "At the Govt. building on Wall St.: S&P": "At the Government building on Wall Street: S&P",
        "He QB'd a 2-pt. conversion": "He quarterbacked a 2-point conversion",
        "From Hdqtrs in Phoenix": "From Headquarters in Phoenix",
        "In the Sup. Ct. Justice's chambers": "In the Supreme Court Justice's chambers",
        "www.example.org": "W.W.W dot example dot org",
        "Upper Canada (Ontario)'s capital": "Upper Canada Ontario's capital",
        "(Misty) May(-Treanor)": "(Misty) May-Treanor",
        "this-or is it?-word": "this-or is it? - word",
        "'The horror! The horror!'": "'The horror! The horror!",
        "burn it; / he wrote / this": "burn it; he wrote, this",
        "a mlb.com article": "a mlb dot com article",
        "Chewy(.com)": "Chewy dot com",
        "2001(: A Space Odyssey)": "2001: A Space Odyssey",
        "The answer was (F)5.": "The answer was F 5.",
        "It was Lombard St..": "It was Lombard Street.",
        "a 50-ft. cliff, $21 bil. later": "a 50 foot cliff, $21 billion later",
        "Bourbon St. in New Orleans": "Bourbon Street in New Orleans",
        "East 127th St.": "East 127th Street.",
        "Edna St. Vincent Millay": "Edna St. Vincent Millay",
        "Cambridge U., in the U.K.": "Cambridge University, in the U.K.",
        "Lowell, Mass. on the 1872 pres. election": "Lowell, Massachusetts on the 1872 presidential election",
        "Catholic Mass. Then": "Catholic Mass. Then",
        "S. Amer. neighbors & this co. here": "South American neighbors & this company here",
        "the U.S. gov. & the gov. of Ohio": "the U.S. government & the governor of Ohio",
        "accounting at Mississippi St., where": "accounting at Mississippi State, where",
        "Marbury v. Madison": "Marbury versus Madison",
        "50 degrees F. equals": "50 degrees Fahrenheit equals",
        "Geo. Washington & Wm. Penn": "George Washington & William Penn",
        "Nos. 5 & 6 in Vol. 2": "numbers 5 & 6 in volume 2",
        "no. of people per sq. mi.": "number of people per square miles.",
        "4.6 billion yrs. old": "4.6 billion years old",
        "this Brit. chemist at West Pt.": "this British chemist at West Point.",
        "The Morning News, est. 1885": "The Morning News, established 1885",
        "in Eng., from Middle Eng. words": "in England, from Middle English words",
        "She was a temp. Then": "She was a temp. Then"
    };

    for (const [text, spokenText] of Object.entries(spokenTexts)) {
        assert.equal(formatSpokenVoiceLine(text, VoiceLineType.ReadClue), spokenText);
    }
});

test("the host spells out initials without giving away what they stand for", () => {
    const spokenTexts: Record<string, string> = {
        "Nothing new, it's BAU": "Nothing new, it's B.A.U",
        "DOB, DOA & the DOD's EAMs": "D.O.B, D.O.A & the D.O.D's E.A.M's",
        "GMTA, OTOH, WYWH & #icymi": "G.M.T.A, O.T.O.H, W.Y.W.H & hashtag I.C.Y.M.I",
        "ADHD, SEO, IoT, TL;DR": "A.D.H.D, S.E.O, I.O.T, T.L.D.R",
        "Bau, BAUHAUS & B.A.U.": "Bau, BAUHAUS & B.A.U.",
        "NASA, NATO, FOMO & SCUBA": "NASA, NATO, FOMO & SCUBA",
        'The two "A"s in NASA': "The two A's in NASA",
        'The "DEW" line': "The dew line",
        "The ACT and ACT UP": "The ACT and act UP",
        "Agents of S.H.I.E.L.D. and CHiPS": "Agents of shield and Chips",
        "The domain is .az": "The domain is dot A.Z"
    };

    for (const [text, spokenText] of Object.entries(spokenTexts)) {
        assert.equal(formatSpokenVoiceLine(text, VoiceLineType.ReadClue), spokenText);
    }

    assert.equal(formatSpokenVoiceLine("The answer was S.W.A.T..", VoiceLineType.ShowCorrectAnswer), "The answer was swat.");
    assert.equal(formatSpokenVoiceLine("tl;dw", VoiceLineType.ReadCategoryName), "T.L.D.W");
});

test("the host spells out what players have to decode", () => {
    const clue = (question: string, category: string) => formatSpokenVoiceLine(question, VoiceLineType.ReadClue, category);
    assert.equal(clue("VII: XXX", "roman times"), "V.I.I, colon, X.X.X");
    assert.equal(clue("III cubed", "roman numeral math"), "I.I.I cubed");
    assert.equal(clue("CIX", "convert the roman numerals"), "C.I.X");
    assert.equal(clue("AAII", "states without consonants"), "A.A.I.I");
    assert.equal(clue("ME", "u.s. postal abbreviations"), "M.E");
    assert.equal(clue("In Europe: BUD", "airport codes"), "In Europe: B.U.D");
    assert.equal(clue("BUD", "flowers"), "BUD");
    assert.equal(clue("The ave., this", "abbreviations"), "The A.V.E., this");
    assert.equal(clue("The V stands for this in Brown v. Board", "legal briefs"), "The V stands for this in Brown V Board");
    assert.equal(clue("Brown v. Board", "legal briefs"), "Brown versus Board");
    assert.equal(clue("A form of a word: dim.", "etymologists' abbreviations"), "A form of a word: D.I.M.");
    assert.equal(clue("LaF (a dialect)", "dict. abbrev."), "L.A.F (a dialect)");
    assert.equal(clue("DAL BAB KLM UAL", "symbolic industries"), "D.A.L B.A.B K.L.M U.A.L");
    assert.equal(clue("Silver chloride: ___Cl", "giff us ze formula!"), "Silver chloride: blank C.L");
    assert.equal(clue("Baking soda: ____HCO3", "missing elements"), "Baking soda: blank H.C.O 3");
    assert.equal(clue("A hint: CXXXVIII", "roman numerals"), "A hint: C.X.X.X.V.I.I.I");
    assert.equal(clue("AAAEE", "consonant-free state capitals"), "A.A.A.E.E");
    assert.equal(clue("LSN", "a state of vwllssnss"), "L.S.N");
    assert.equal(clue("BEN", "the u.n.'s country abbreviation"), "B.E.N");
    assert.equal(clue("Ne: It follows Ezra", "bible book abbreviations"), "N.E: It follows Ezra");
    assert.equal(clue("Symbols Os & Ir", "chemical element pairs"), "Symbols O.S & I.R");
    assert.equal(clue("Ben, NASA & Rocky VII", "movies"), "Ben, NASA & Rocky VII");
    assert.equal(formatSpokenVoiceLine("It was BEN.", VoiceLineType.ShowCorrectAnswer, "the u.n.'s country abbreviation"), "It was BEN.");
});

test("blanks stay separate from letters and underscores in addresses keep their names", () => {
    const say = (text: string) => formatSpokenVoiceLine(text, VoiceLineType.ReadClue);
    assert.equal(say("b__d"), "B blank D");
    assert.equal(say("a_o_l"), '"A" blank O blank L');
    assert.equal(say("A ____ ____"), "A blank blank");
    assert.equal(say("C____ P____"), "C blank P blank");
    assert.equal(say("fake_leg@example.net"), "fake underscore leg@example dot net");
    assert.equal(say("f(x) = ax2 + bx + c"), "F of X equals A.X squared plus B.X plus C");
});

test("the reading of an answer can depend on the question", () => {
    assert.equal(getSpokenAnswer("lead", "elements", "This metal has the symbol Pb"), "led");
    assert.equal(getSpokenAnswer("lead", "journalism", "The top story"), "lead");
    assert.equal(getSpokenAnswer("a bass", "music", "A low singing voice"), "a base");
    assert.equal(getSpokenAnswer("a bass", "fishing", "A freshwater fish"), "a bass");
    assert.equal(getSpokenAnswer("a bow", "theater", "The actor takes one at the curtain call"), "a bough");
    assert.equal(getSpokenAnswer("a bow", "music", "A violinist uses one"), "a bow");
    assert.equal(getSpokenAnswer("Nice", "travel", "This French Riviera city"), "niece");
    assert.equal(getSpokenAnswer("Nice", "adjectives", "Pleasant or kind"), "Nice");
    assert.equal(getSpokenAnswer("Reading", "towns", "This city in Pennsylvania"), "Redding");
    assert.equal(getSpokenAnswer("IV", "nursing", "A drip"), "I.V");
    assert.equal(getSpokenAnswer("IV", "royalty", "The last King William"), "the fourth");
    assert.equal(getSpokenAnswer("Sr", "abbreviations"), "S.R");
    assert.equal(getSpokenAnswer("Henry Sr.", "family"), "Henry Sr.");
});

test("the local voice uses the pronunciation notes in an answer in the order they were given", () => {
    const answer = (text: string) => formatLocalVoiceText(formatSpokenVoiceLine(`It was ${text}.`, VoiceLineType.ShowCorrectAnswer));
    assert.equal(answer("lead [led/leed]"), "It was lˈɛd and lˈid.");
    assert.equal(answer("primer [PRY-mer/PRIHM-er]"), "It was pɹˈIməɹ and pɹˈɪməɹ.");
    assert.equal(answer("primer [PRIHM-er/PRY-mer]"), "It was pɹˈɪməɹ and pɹˈIməɹ.");
    assert.equal(answer('nice ["NYSE"] & Nice ["NEESE"]'), "It was nˈIs & nˈis.");
    assert.equal(answer("permit [per-MIT/PER-mit]"), "It was pəɹmˈɪt and pˈɜɹmɪt.");
    assert.equal(answer("August [AW-gust]/august [aw-GUST]"), "It was ˈɔɡəst and ɔɡˈʌst.");
    assert.equal(answer("wind [unknown]"), "It was wind [unknown].");
    assert.equal(answer("entrance [IN-trunce] & entrance [in-TRANCE]"), "It was ˈɛntɹəns & ɪntɹˈæns.");
    assert.equal(answer("minute [my-NOOT] & minute [MIN-ut]"), "It was mInˈut & mˈɪnət.");
    assert.equal(answer("polish [paw-lish] & Polish [poh-lish]"), "It was pˈɔlɪʃ & pˈOlɪʃ.");
});

test("the host reads Roman numerals with ordinal endings", () => {
    assert.equal(formatSpokenVoiceLine("go IVth & rule", VoiceLineType.ReadCategoryName), "go 4th & rule");
    assert.equal(formatSpokenVoiceLine("the IIIrd, VIth and XXXIIIrd", VoiceLineType.ReadClue), "the 3rd, 6th and 33rd");
    assert.equal(formatSpokenVoiceLine("list, ist, Lilith, IXrd, IV", VoiceLineType.ReadClue), "list, ist, Lilith, IXrd, IV");
});

async function loadPronouncer() {
    const { loadParadee } = await import(new URL("../client/public/voices/heart/paradee.mjs", import.meta.url).href);
    const voice = await loadParadee({ warmup: false });
    return (line: string, type: VoiceLineType = VoiceLineType.ReadClue) => voice.phonemize(formatLocalVoiceText(formatSpokenVoiceLine(line, type)));
}

test("the local voice pronounces letters, names and numbers in context", async () => {
    const pronounce = await loadPronouncer();

    assert.match(await pronounce("It's BAU, this", VoiceLineType.ReadClue), /bˌiˌAjˈu/);
    assert.match(await pronounce("It was S.W.A.T..", VoiceLineType.ShowCorrectAnswer), /swˈɑt/);
    assert.match(await pronounce("It was a SCIF.", VoiceLineType.NobodyBuzzed), /skˈɪf/);
    assert.match(await pronounce("St. Louis & Louis XIV", VoiceLineType.ReadClue), /lˈuəs .*lˈui/);
    assert.match(await pronounce("July 4, 1776", VoiceLineType.ReadClue), /fˈɔɹθ/);
    assert.equal(await pronounce("go ivth & rule", VoiceLineType.ReadCategoryName), await pronounce("go fourth and rule", VoiceLineType.ReadCategoryName));
    assert.match(await pronounce("It was bass [bass/base].", VoiceLineType.ShowCorrectAnswer), /bˈæs .*bˈAs/);
    assert.match(await pronounce("The iPad", VoiceLineType.ReadClue), /ˈIpˌæd/);
    assert.match(await pronounce("XY", VoiceLineType.ReadClue), /ˌɛkswˈI/);
    assert.match(await pronounce("b__d", VoiceLineType.ReadCategoryName), /bˈi blˈæŋk dˈi/);
    assert.match(await pronounce(getSpokenAnswer("intern", "spelled the same"), VoiceLineType.ShowCorrectAnswer), /ˈɪnt.*ɪntˈɜɹn/);
    assert.match(await pronounce(getSpokenAnswer("refuse", "spelled the same"), VoiceLineType.ShowCorrectAnswer), /ɹˈɛfjˌus .*ɹəfjˈuz/);
});

test("the local voice reads surnames in categories, clues and revealed answers", async () => {
    const pronounce = await loadPronouncer();

    assert.match(await pronounce("the quotable oscar wilde", VoiceLineType.ReadCategoryName), /wˈIld$/);
    assert.match(await pronounce("Dvořák’s New World Symphony"), /dvˈɔɹʒˌɑks/);
    assert.match(await pronounce("Luka Dončić's shot"), /dˈɑnʧɪʧᵻz/);
    assert.match(await pronounce("Margaret Bourke-White's photographs"), /bˈɜɹk wˈIts/);
    assert.match(await pronounce("The youngest of the Brontës"), /bɹˈɑntiz$/);
    assert.match(await pronounce("Lupita Nyong’o"), /njˈɔŋO$/);
    assert.match(await pronounce("César Chávez"), /sˈɛsɑɹ ʧˈɑvɛz/);
    assert.match(await pronounce("Benoît Blanc's case"), /bɛnwˈɑ blˈɑŋks/);
    assert.match(await pronounce("Chidi Anagonye"), /ʧˈidi ˌænəɡˈɑnjA$/);
    assert.match(await pronounce("Edmond Dantès"), /dɑntˈɛs$/);
    assert.match(await pronounce("Achilles' heel"), /əkˈɪliz/);
    assert.match(await pronounce("It was (Truman) Capote.", VoiceLineType.ShowCorrectAnswer), /kəpˈOTi/);
    assert.match(await pronounce("It was (Dale) Chihuly.", VoiceLineType.ShowCorrectAnswer), /ʧɪhˈuli/);
    assert.match(await pronounce("It was Atreides.", VoiceLineType.NobodyBuzzed), /ətɹˈAədiz/);

    // the same spelling can belong to two people or even be a pair of initials
    assert.match(await pronounce("It was (Celeste) Ng.", VoiceLineType.ShowCorrectAnswer), /ˈɪŋ/);
    assert.match(await pronounce("Kim Ng & the initials NG"), /ˈæŋ .*ˌɛnʤˈi/);
    assert.match(await pronounce("(Joe) Louis and Louis XIV"), /lˈuəs .*lˈui/);
    assert.match(await pronounce("Jean Sibelius and Jean Smart"), /ʒˈɑn .*ʤˈin/);
    assert.match(await pronounce("Jim Bowie and David Bowie"), /bˈui .*bˈOi/);
    assert.match(await pronounce("Richard Wagner and Honus Wagner"), /vˈɑɡnəɹ .*wˈæɡnəɹ/);
    assert.match(await pronounce("Eugene Levy and a tax levy"), /lˈivi .*lˈɛvi/);
});

test("the local voice uses the rest of the name to pick a pronunciation", async () => {
    const pronounce = await loadPronouncer();

    assert.match(await pronounce("Jan Hus and Jan Brady"), /jˈɑn hˈus .*ʤˈæn/);
    assert.match(await pronounce("Ian Ziering and Ian Fleming"), /ˈIən zˈɪɹɪŋ .*ˈiən/);
    assert.match(await pronounce("Kirsten Gillibrand and Kyrsten Sinema"), /kˈɪɹstən ʤˈɪlɪbɹænd .*kˈɪɹstən sˈɪnəmə/);
    assert.match(await pronounce("Joel Embiid and Billy Joel"), /ʤOˈɛl ɛmbˈid .*ʤˈOᵊl/);
    assert.match(await pronounce("Ego Nwodim's alter ego"), /ˈɛɡO wˈOdɪmz .*ˈiɡO/);
    assert.match(await pronounce("Paul Mescal and a bottle of mescal"), /mˈɛskᵊl .*mɛskˈæl/);
    assert.match(await pronounce("It was (Paul) Mescal.", VoiceLineType.ShowCorrectAnswer), /mˈɛskᵊl/);
    assert.match(await pronounce("Olympe de Gouges"), /ɡˈuʒ$/);
    assert.match(await pronounce("He gouges a hole in the wood"), /ɡˈWʤᵻz/);
});

test("the local voice says names the same way when they own something", async () => {
    const frontend = new URL("../client/public/voices/heart/frontend/", import.meta.url);
    const { parsePlx2 } = await import(new URL("plx2.mjs", frontend).href);
    const lexicon = parsePlx2(readFileSync(new URL("us.plx2", frontend)));

    for (const [word, ending] of Object.entries({ Chicago: "z", China: "z", Europe: "s", Smith: "s", here: "z" })) {
        assert.equal(lexicon.get(`${word}'s`), lexicon.get(word) + ending);
    }

    // these aren't said like the word that they start with
    assert.equal(lexicon.get("it's"), "ɪts");
});

test("local voice text is spelled out", () => {
    const spokenTexts: Record<string, string> = {
        "Henry VIII & Louis XIV": "Henry the eighth & Louis the fourteenth",
        "Elizabeth II's coronation": "Elizabeth the second's coronation",
        "Rocky IV and World War II": "Rocky 4 and World War 2",
        "Super Bowl XLIX": "Super Bowl 49",
        "Act V": "Act 5",
        "the book I'll read, chapter XI, act IV": "the book I'll read, chapter 11, act 4",
        "chapter I of the book I read": "chapter 1 of the book I read",
        "Act 1, Scene iv": "Act 1, Scene 4",
        "1914: XV": "1914: 15",
        "1990: I'm ready": "1990: I'm ready",
        "1992: I.W.A.L.Y.": "1992: I.W.A.L.Y.",
        "David I. Smith": "David I. Smith",
        "Henry Ford II & John Adams II": "Henry Ford the second & John Adams the second",
        "Pomare IV and Yohannes IV": "pˈOmɑɹˌA the fourth and jOhˈɑnɛs the fourth",
        "WWI & WWII": "World War 1 & World War 2",
        "World War I & II": "World War 1 & 2",
        "both World Wars I and II": "both World Wars 1 and 2",
        "in WWs I & II": "in World Wars 1 & 2",
        "Class IV & V rapids": "Class 4 & 5 rapids",
        "Super Bowls I, II & IV": "Super Bowls 1, 2 & 4",
        "Charles I & II": "Charles the first & the second",
        "I'm Henry VIII, I Am": "I'm Henry the eighth, I Am",
        "XX or XY, XL & XXL": "XX or X.Y, XL & XXL",
        "Pedro I & Article I": "Pedro the first & Article 1",
        "a Saturn V at Super Bowl L": "a Saturn 5 at Super Bowl 50",
        "Louis L'Amour": "Louis L'Amour",

        // a period here would sound like the end of a sentence
        "This was Mr. Smith's car": "This was mˈɪstəɹ Smith's car",
        "Mr. & Mrs. Smith": "mˈɪstəɹ & mˈɪsᵻz Smith",

        "a $5 bill": "a 5 dollar bill",
        "$25K and a $7k bill": "$25,000 and a 7,000 dollar bill",
        "a $1.5 million prize": "a 1.5 million dollar prize",
        "the $2 million in cash": "the $2 million in cash",
        "for $5 million": "for $5 million",
        "$100,000-a-year": "$100,000 a year",
        "1/100 of it": "1 100th of it",
        "3/5 of 1 2/5": "3 fifths of 1 and 2 fifths",
        "9/11, 24/7 & 1/273.16": "9/11, 24/7 & 1/273.16",
        "in 4/4 time": "in 4 4 time",
        "CO2, UB40 & a RAV4": "C.O2, U.B40 & a RAV4",
        "007, not 20,007": "double oh 7, not 20,007",
        "call 911": "call 9 1 1",
        "in 911, a Porsche 911": "in 911, a Porsche 9 11",
        "a 4x4 from '05": "a 4 by 4 from oh 5",
        "w/this, w/o that": "with this, without that",
        "A&E and R&B": "ˈA & E and R&B",
        INXS: "ˌɪnəksˈɛs",
        "a tear in his eye": "a tear in his eye",
        "King George III & I": "King George the third & I",
        "Malcolm X, Vitamin C and an IV": "Malcolm X, Vitamin C and an I.V",
        "the IV drip": "the I.V drip",
        "Class II-IV": "Class 2 to 4",
        "Then I left": "Then I left",
        "THE CIVIL WAR MIX": "THE CIVIL WAR MIX",
        "LeBron James & Leonardo DiCaprio": "ləbɹˈɑn James & Leonardo dikˈæpɹiO",
        "From 1914-1918": "From 1914 to 1918",
        "call 555-867-5309": "call 555-867-5309",
        "7:30, 7:05 and 7:00": "7 30, 7 oh 5 and 7",
        "5 1/2 cups, 3/4 full": "5 and one half cups, three quarters full",
        "on 1/2/1999": "on January 2nd, 1999",
        "On 7/3/76": "On July 3rd, '76",
        "9/11/01": "September 11th, oh 1",
        "11-19-1999": "November 19th, 1999",
        "8-9-10": "8-9-10",
        "9/11 and 24/7": "9/11 and 24/7",
        "ISBN, MCI and OTC": "I.S.B.N, M.C.I and O.T.C",
        "Sk8er and Numb3rs": "Skater and Numbers",
        "17-kHz": "17 kilohertz",
        "Macaulay Culkin": "məkˈɔli Culkin",
        "Sault Ste. Marie": "sˈu sˈAnt məɹˈi",
        "St. Louis' #1 song, No. 5": "Saint lˈuəs number 1 song, number 5",
        "Robert Louis Stevenson": "Robert lˈuəs Stevenson",
        "Billie Jean King and Jean Valjean": "Billie Jean King and ʒˈɑn vælʒˈɑn",
        "Jay-Z/Beyonce": "Jay-Z biˈɑnsA",
        "May 11, August 23, March 21st, and July 2021": "May 11th, August 23rd, March 21st, and July 2021",
        "325 mg, 10 mL and 425-hp": "325 milligrams, 10 milliliters and 425 horsepower",
        "E = mc2": "E equals M.C squared",
        "NaCl & CHCl3": "N.A.C.L & C.H.C.L 3",
        "March 26's date": "March twenty sixth's date",
        "AIG, BYOB, YSL & RFID": "A.I.G, B.Y.O.B, Y.S.L & R.F.I.D",
        "TiCl4 and Fe2O3": "T.I.C.L 4 and F.E 2 O 3",
        "Shia LaBeouf and Oprah": "ʃˈIə ləbˈʌf and ˈOpɹə",
        "Lennon-McCartney": "Lennon mə kˈɑɹtni",
        "Airbnb and 23andMe": "Air B.N.B and 23 and Me",
        "TCU & ASMR": "T.C.U & A.S.M.R",
        "A-T-L-A-S": "A.T.L.A.S",
        "AT&T": "A.T. and T",
        "a 100 km race": "a 100 kilometers race",
        "The U.S. spent $3.5 million": "The U.S. spent $3.5 million",

        // category names are all lowercase
        "reality tv": "reality TV",
        "tv's dr. house": "TV's Doctor house",
        "the nba & the nfl": "the N.B.A & the NFL",
        "In the USA, the FBI's CEOs": "In the U.S.A, the F.B.I's C.E.O's",
        "cds & dvds on pbs": "CDs & DVDs on PBS",
        "the uss enterprise": "the U.S.S enterprise",
        "ups and downs, by UPS": "ups and downs, by U.P.S",
        "nasa, nato & the us": "nasa, nato & the us",
        "world war ii": "world war 2",
        "world wars i & ii": "world wars 1 & 2",
        "ww ii aviation": "World War 2 aviation",
        "henry viii's wives": "henry the eighth's wives",
        "what am i? starts with vi": "what am i? starts with vi",
        "mr. music vs. mrs. smith": "Mister music vs. Missus smith",
        "hmm, shh": "hmm, shush",
        "In L.A. or D.C.": "In L.A. or D.C.",
        "an HBCU's CFO": "an H.B.C.U's C.F.O",
        "slaves & POWs": "slaves & P.O.W's",
        "P.O.W.s, G.I.s & a P.O.W. camp": "P.O.W's, G.I's & a P.O.W. camp",
        "POW! Right in the kisser!": "pow! Right in the kisser!",
        "1000 RBIs, said the SEC's CEO": "1000 R.B.I's, said the S.E.C's C.E.O",
        "W.E.B. Du Bois' book, by W.E.B. DuBois": "W.E.B. dubˈYs book, by W.E.B. dubˈYs",
        "Blanche DuBois": "Blanche dubwˈɑ",
        "super PACs": "super pˈæks",
        "Cio-Cio-San": "ʧˈO ʧˈO San",
        "the A in ARC": "the ˈA in ARC",
        "WYSIWYG and MS-DOS": "wˈɪziwˌɪɡ and MS dˈɑs",
        "NASDAQ and EBITDA": "nˈæzdˌæk and ˈibɪtdˌɑ",

        // these are written in the voice's own phonemes, because it gets them wrong otherwise
        "Emily's friend Sean": "ˈɛməliz friend ʃˈɔn",
        "'Emily!'": "'ˈɛməli!'",
        "jose & the Kardashians": "hOzˈA & the kɑɹdˈæʃiənz",
        "touches chaos": "touches kˈAˌɑs",
        "McGregor, McDonald's & McEnroe": "mə ɡɹˈɛɡəɹ, mək dˈɑnᵊldz & mˈækənɹˌO",
        "O'Connor at five o'clock": "ˌO kˈɑnəɹ at five o'clock",
        "SpaceX & MythBusters, aka MacArthur": "Space X & Myth Busters, A.K.A MacArthur",
        "Steve Jobs": "Steve Jobs",
        "Van Gogh": "væn ɡˈO",
        "Van Gogh's ear": "væn ɡˈOz ear",

        "a live-action Anheuser-Busch ad": "a lˈIv action ˈænhˌYzəɹ bˈʊʃ ad",
        "James' & Thomas' books": "James' & tˈɑməs books",
        "a 200-mph wind": "a 200 miles per hour wind",

        // words that depend on what they mean
        "where they live": "where they lˈɪv",
        "Saturday Night Live": "Saturday Night lˈIv",
        "the lives of a man who lives in Rome": "the lives of a man who lˈɪvz in Rome",
        "a lead singer with lead poisoning": "a lead singer with lˈɛd poisoning",
        lead: "lˈɛd",
        "(Kevin Bacon presents the clue.)": "(Kevin Bacon pɹəzˈɛnts the clue.)",
        "Christmas presents": "Christmas presents",
        "to record a record": "to ɹəkˈɔɹd a record",
        "he used to use the use of": "he jˈust to use the jˈus of",
        "it came to a close; close your eyes": "it came to a klˈOz; klˈOz your eyes",
        "a sea bass & a bass guitar": "a sea bass & a bˈAs guitar",
        "Symbol Mg, by Celeste Ng": "Symbol MG, by Celeste ˈɪŋ",
        "(Bette) Davis & Bette Midler": "(bˈɛti) Davis & Bette Midler",
        "Ralph Fiennes & Ralph Ellison": "ɹˈAf fˈInz & ɹˈælf Ellison",
        "Colin Powell & Colin Firth": "kˈOlɪn Powell & kˈɑlən Firth",
        "Ursula K. Le Guin": "Ursula K. lə ɡwˈɪn",
        "Celeste Ng's novel": "Celeste ˈɪŋz novel",
        "Philip Ng": "Philip ˈɛŋ",
        "President Xi and the Greek letter xi": "President ʃˈi and the Greek letter xi",
        "Premier XI and Pius XI": "Premier ʃˈi and Pius the eleventh",
        "Xi Jinping": "ʃˈi ʤɪnpˈɪŋ",
        "Sade & the Marquis de Sade": "ʃɑdˈA & the mɑɹkˌi də sˈɑd",
        "Edvard Munch and John Munch": "Edvard mˈʊŋk and John mˈʌnʧ",
        "to munch on a snack": "to munch on a snack",
        "Sonny Bono and Bono": "Sonny bˈOnO and bˈɑnO",
        "a pro bono case": "a pro bono case",
        "he signed with LIV": "he signed with LIV",
        "Super Bowl LIV": "Super Bowl 54",
        "the AK-47": "the A.K-47",
        "A$AP, Ke$ha, *NSYNC & M*A*S*H": "ˈAsˌæp, kˈɛʃə, In Sync & Mash",
        "M&Ms": "M and M's",
        "John McCain (III)": "John mə Cain the third",
        "Super Bowl LVII": "Super Bowl 57",
        "part II of this": "part 2 of this",
        "the Roman numeral XIV": "the Roman numeral XIV",
        "Genesis 1:3": "Genesis 1 3",
        "he's 6'8 at 5 PM": "he's 6 foot 8 at 5 P.M",
        "is no. 62": "is number 62",
        "#AtoZ": "hashtag AtoZ",
        "a 2 1/8 inch": "a 2 and one eighth inch",
        "meet me in st. louis": "meet me in Saint lˈuəs",
        "This London st. became famous": "This London st. became famous",
        "vwllss movies": "vwllss movies",
        "a 5 km race": "a 5 kilometers race"
    };

    for (const [text, spokenText] of Object.entries(spokenTexts)) {
        assert.equal(formatLocalVoiceText(text), spokenText);
    }
});

test("game codes are easy to read, and never rude", () => {
    for (const name of ["bdfg", "kcwn", "vwxz"]) {
        assert.ok(isSessionNameAllowed(name), name);
    }

    for (const name of ["fckb", "bfck", "vvbd", "bbbb", "btch", "xsht"]) {
        assert.ok(!isSessionNameAllowed(name), name);
    }
});

test("a game code is whatever's left of what someone typed", () => {
    assert.equal(parseSessionName(" k c-w.n "), "KCWN");
    assert.equal(parseSessionName("ko"), "K");
    assert.equal(parseSessionName("kq0"), "K");
    assert.equal(parseSessionName("kcwnb"), "KCWN");

    assert.ok(isSessionNameComplete("kcwn"));

    for (const text of ["", "kcw", "kcwo", "    "]) {
        assert.ok(!isSessionNameComplete(text), text);
    }
});

test("player names", () => {
    assert.equal(validatePlayerName("steven").isValid, true);
    assert.equal(validatePlayerName("").isValid, false);
    assert.equal(validatePlayerName("a".repeat(21)).isValid, false);

    for (const name of ["wang", "phuc", "harshit", "nishit patel", "annalise", "analisa", "dick", "van dyke", "fanny", "willy", "cox", "ho"]) {
        assert.equal(validatePlayerName(name).isValid, true, name);
    }

    for (const name of ["fuck", "sh1t", "big dick", "cunt", "phuc shit"]) {
        assert.equal(validatePlayerName(name).isValid, false, name);
    }
});

test("names keep their accents", () => {
    for (const name of ["Renée O'Brien", "Zoë", "Łukasz", "Søren", "Nguyễn", "Müller"]) {
        assert.equal(formatNameText(name), name);
        // some phones send the letter and its accent separately
        assert.equal(formatNameText(name.normalize("NFD")), name);
    }

    assert.equal(formatNameText(" <b>Zoë</b>  B. 🎉李"), "Zoë B.");
    assert.equal(formatNameText("O’Brien"), "O'Brien");
    assert.ok(isSameName("Renée", "renee"));
    assert.ok(!isSameName("Renée", "Rene"));
    assert.equal(validatePlayerName("fück").isValid, false);
    assert.equal(formatSpokenVoiceLine("renée, pick a clue", VoiceLineType.PromptClueSelection), "renee, pick a clue");
});

test("clues that need a picture or a sound are left out", () => {
    for (const question of ["The bird seen here is one", "The song Heard Here was a hit", "(Audio clue) Name it", "It's the flag on the monitor"]) {
        assert.ok(isMediaClue(question), question);
    }

    for (const question of ["He was last seen in 1937", '"I was here" was heard often', "This band's first video was for this song"]) {
        assert.ok(!isMediaClue(question), question);
    }
});

test("phones are sent to an address they can reach", () => {
    const info = (address: string, internal = false) => [{ address, internal, family: "IPv4" } as NetworkInterfaceInfo];

    assert.equal(getLANAddress({ lo0: info("127.0.0.1", true), utun4: info("10.8.0.2"), en0: info("192.168.1.20") }), "192.168.1.20");
    assert.equal(getLANAddress({ "vEthernet (WSL)": info("172.20.0.1"), "Wi-Fi": info("10.0.0.5") }), "10.0.0.5");
    assert.equal(getLANAddress({ bridge100: info("192.168.64.1"), en0: info("10.0.0.5") }), "10.0.0.5");
    assert.equal(getLANAddress({ en5: info("169.254.3.4"), en0: info("172.16.0.9") }), "172.16.0.9");
    assert.equal(getLANAddress({ lo0: info("127.0.0.1", true) }), undefined);
});

test("equivalent answers are treated as duplicates", () => {
    assert.equal(getNormalizedAnswer("The Beatles"), getNormalizedAnswer("beatles"));
    assert.notEqual(getNormalizedAnswer("Paris"), getNormalizedAnswer("London"));
});

test("generated games are complete and don't repeat categories", async () => {
    const settings = getPresetGameSettings(TriviaGameSettingsPreset.Normal);
    const game = await generateTriviaGame(settings);

    assert.equal(game.rounds.length, settings.roundSettings.length);

    game.rounds.forEach((round, roundIndex) => {
        const roundSettings = settings.roundSettings[roundIndex];
        assert.equal(round.categories.length, roundSettings.numCategories);

        const clues = round.categories.flatMap(category => category.clues);
        assert.equal(clues.length, roundSettings.numCategories * roundSettings.numClues);

        for (const [bonus, count] of Object.entries(roundSettings.clueBonusCounts)) {
            if (parseInt(bonus, 10) !== TriviaClueBonus.None) {
                assert.equal(clues.filter(clue => clue.bonus === parseInt(bonus, 10)).length, count);
            }
        }
    });

    const boardCategoryIDs = game.rounds.slice(0, 2).flatMap(round => round.categories.map(category => category.id));
    assert.equal(new Set(boardCategoryIDs).size, boardCategoryIDs.length);
});

test("answers are judged fairly without any help from the AI", () => {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;
    const person = "He was the 16th president of the U.S.";
    const place = "It's the capital of Finland";

    const cases: [string, string, string, TriviaClueDecision][] = [
        [place, "Helsinki", "helsinki", Correct],
        [place, "Helsinki", "what is helsinki?", Correct],
        [place, "Helsinki", "helsinky", Correct],
        [place, "Helsinki", "stockholm", Incorrect],
        [place, "Helsinki", "", Incorrect],
        [place, "Helsinki", "correct", Incorrect],
        [place, "Helsinki", "helsinki or oslo", NeedsMoreDetail],
        [person, "Abraham Lincoln", "lincoln", Correct],
        [person, "Abraham Lincoln", "abraham", NeedsMoreDetail],
        [person, "(Abraham) Lincoln", "abe", Incorrect],
        ["This war ended in 1865", "the Civil War", "war", Incorrect],
        ["This war ended in 1865", "the Civil War", "civil", NeedsMoreDetail],
        ["Anne Boleyn's husband", "Henry VIII", "henry the 8th", Correct],
        ["Anne Boleyn's husband", "Henry VIII", "henry the seventh", Incorrect],
        ["The year Columbus sailed", "1492", "1493", Incorrect],
        ["It borders Iraq", "Iran", "iraq", Incorrect],
        ["A country in Africa", "Zambia", "gambia", Incorrect],
        ["A country in Europe", "the U.K. (or Great Britain)", "great britain", Correct],
        ["A country in Europe", "the U.K. (or Great Britain)", "uk", Correct],
        ["A breakfast", "ham & eggs", "ham and eggs", Correct],
        ["A singer", "Beyoncé", "beyonce", Correct],
        ["A sport", "basketball", "basket ball", Correct]
    ];

    for (const [question, answer, response, decision] of cases) {
        assert.equal(checkAnswer(question, answer, response), decision, `"${response}" for "${answer}"`);
    }

    // the AI gets to rule on anything that isn't exact
    assert.ok(isObviouslyCorrect("The Beatles", "who are the beatles"));
    assert.ok(!isObviouslyCorrect("Claude Monet", "claude manet"));
    assert.ok(!isObviouslyCorrect("Helsinki", "helsinky"));
});

// every group of responses should get the same decision, no matter what the clue says
function assertDecisions(decision: TriviaClueDecision, cases: Record<string, string[]>, options?: Parameters<typeof checkAnswer>[3]) {
    for (const [answer, responses] of Object.entries(cases)) {
        for (const response of responses) {
            const actualDecision = checkAnswer("This is the one we're looking for", answer, formatClueResponse(response), options);
            assert.equal(actualDecision, decision, `"${response}" for "${answer}"`);
        }
    }
}

test("formatting never matters", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "Crème brûlée": ["creme brulee", "crème brûlée"],
        Strauß: ["strauss"],
        Łódź: ["lodz", "łódź"],
        Æsop: ["aesop"],
        "Søren Kierkegaard": ["soren kierkegaard"],
        "Spider-Man": ["spiderman", "spider man", "spider-man"],
        "O'Hare": ["ohare", "o hare", "o’hare"],
        "J.R.R. Tolkien": ["jrr tolkien", "j r r tolkien"],
        "AC/DC": ["acdc", "ac dc"],
        "rock & roll": ["rock n roll", "rock and roll"],
        "Mount Everest": ["mt everest", "mt. everest"],
        "St. Louis": ["saint louis", "st louis"],
        "Wall Street": ["wall st"],
        cats: ["cat"],
        wolves: ["wolf"],
        tomato: ["tomatoes"]
    });
});

test("there's more than one way to say it", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "the Eiffel Tower": ["what's the eiffel tower", "it's the eiffel tower", "i think its the eiffel tower"],
        "It's a Wonderful Life": ["its a wonderful life", "a wonderful life"],
        "Who's Afraid of Virginia Woolf?": ["what is whos afraid of virginia woolf", "whos afraid of virginia wolf"],
        "the United States": ["usa", "us", "america", "united states of america"],
        "the United Kingdom": ["uk"],
        "World War II": ["ww2", "wwii", "world war 2", "world war two"],
        "World War I": ["ww1", "world war 1"],
        "Henry V": ["henry the fifth"],
        "1984": ["nineteen eighty four"],
        "25": ["twenty five", "twenty-five"],
        "100": ["one hundred"],
        "salt and pepper": ["pepper and salt"]
    });
});

test("common abbreviations are accepted", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "General Electric": ["ge", "GE", "g.e.", "g e", "what is ge"],
        "Johnson & Johnson": ["j&j", "j and j", "jj"],
        "Procter & Gamble": ["p&g", "pg"],
        "North Carolina": ["nc", "n c"],
        GE: ["general electric", "g e"],
        "The Twelve Days of Christmas": ["12 days of xmas", "the 12 days of xmas"],
        Christmas: ["xmas"]
    });

    // these are all something else
    assertDecisions(TriviaClueDecision.Incorrect, {
        "Santa Claus": ["sc"],
        "South Carolina": ["nc"],
        "General Motors": ["ge"],
        "Air France": ["ac"],
        "A, B & C": ["bc"],
        "Dwayne Johnson": ["jj", "j&j"],
        "(James) Gamble": ["pg"]
    });

    const bird = "It's a bird! It's a fruit!";
    assert.equal(checkAnswer(bird, "a Kiwi", "kiwifruit"), TriviaClueDecision.Correct);
    assert.equal(checkAnswer(bird, "a Kiwi", "kiwibread"), TriviaClueDecision.Incorrect);
    assert.equal(checkAnswer("He's in a band", "a drum", "drummer"), TriviaClueDecision.Incorrect);
});

test("numbers, dates and spellings can be written differently", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "Pearl Harbor": ["pearl harbour"],
        "Lady Jane Grey": ["lady jane gray"],
        "Ford's Theatre": ["fords theater"],
        "180": ["one hundred eighty", "one hundred and eighty"],
        "1984": ["one thousand nine hundred eighty four", "nineteen eighty four"],
        "2,500": ["two thousand five hundred", "2500", "twenty five hundred"],
        "$1,000,000": ["one million", "a million", "1 million"],
        "100": ["a hundred"],
        "101 Dalmatians": ["one hundred one dalmatians"],
        "the Hundred Years' War": ["hundred years war", "100 years war"],
        "July 4th": ["jul 4", "4 july", "july 4"],
        October: ["oct"],
        "the 1960s": ["60s", "the 60's", "sixties", "the nineteen sixties", "1960s"],
        "6 years": ["6", "six", "6 years"],
        "Kramer vs. Kramer": ["kramer versus kramer", "kramer v kramer"],
        "Roe v. Wade": ["roe versus wade", "roe vs wade"],
        "one-half": ["1/2", "half", "a half"],
        "two-thirds": ["2/3"],
        "a quarter": ["quarter", "1/4"],
        "to scratch": ["scratching", "scratch"],
        "Defense [accept Pentagon]": ["defense"]
    });

    assertDecisions(TriviaClueDecision.Incorrect, {
        "180": ["one hundred eighteen", "eighty"],
        "the 1860s": ["60s"],
        "6 years": ["6 days", "7"],
        "one-half": ["1/3"],
        "July 4th": ["jul 5", "jun 4"],
        king: ["k"],
        string: ["str"]
    });

    assertDecisions(TriviaClueDecision.NeedsMoreDetail, { bowling: ["bowl"], swimming: ["swim"], "60 Minutes": ["minutes"] });
});

test("amounts and times can be written differently", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "10%": ["10 percent", "ten percent", "10"],
        $10: ["10 dollars", "ten bucks", "10"],
        "$1.5 million": ["1.5 million dollars", "1500000"],
        "10 feet": ["10 ft", "10ft", "ten feet"],
        "100 miles per hour": ["100 mph"],
        "-40 degrees": ["minus 40", "negative 40 degrees"],
        "3:00 P.M.": ["3 pm", "3pm", "3 o'clock pm"],
        "3:00": ["three o'clock", "3"],
        "5:1": ["5 to 1"],
        MMI: ["2001"]
    });

    assertDecisions(TriviaClueDecision.Incorrect, {
        "10 feet": ["10 inches", "11 ft"],
        "$1.5 million": ["15 million", "1.5 billion"],
        "37.9%": ["379"],
        "3:00 P.M.": ["3 am", "4 pm"],
        "50 Cent": ["50"],
        "One Second": ["1"],
        U2: ["2"]
    });

    assertDecisions(TriviaClueDecision.NeedsMoreDetail, { "3:00 P.M.": ["3 o'clock"], $10: ["10 percent"] });
});

test("any of the answers that a clue would accept are enough", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "a guitar (or a fiddle or a trumpet)": ["guitar", "fiddle", "trumpet"],
        "Benjamin Franklin (or John Adams, John Jay, or Henry Laurens)": ["john jay", "henry laurens"],
        "a paddock (stockyard or stockade also acceptable)": ["stockyard", "stockade"],
        "James I (also known as James VI of Scotland)": ["james vi of scotland"],
        "Kenya or Tanzania": ["kenya", "tanzania"],
        "a gun or a pistol": ["gun", "pistol"],
        "a quill or pen": ["quill", "a pen"],
        "rabbit or hare": ["rabbit", "hare"],
        "Joni Mitchell": ["mitchell"],
        "E(lectronic) A(rts)": ["electronic arts"],
        "2 of (Athos, Porthos & Aramis)": ["porthos and aramis"],
        "(2 of) France, Italy & the UK": ["italy and the uk"],
        "Ken Griffey, Jr.": ["ken griffey junior", "ken griffey"],
        "Sir Laurence Olivier": ["laurence olivier"],
        "to hang by a thread": ["hanging by a thread"],
        "Riyadh, Saudi Arabia": ["riyadh"],
        "a TV show": ["tvshow"],
        X: ["the letter x"]
    });

    assertDecisions(TriviaClueDecision.NeedsMoreDetail, {
        "Truth or Dare": ["truth"],
        "sink or swim": ["sink"],
        "heads or tails": ["heads"],
        "King Arthur": ["arthur"],
        "Ken Griffey, Jr.": ["ken griffey senior"]
    });
    assertDecisions(TriviaClueDecision.Incorrect, { X: ["the letter y"], "the rapist": ["therapist"], "to go up": ["going down"] });
});

test("places don't need to repeat what the clue already said", () => {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;

    const cases: [string, string, string, TriviaClueDecision][] = [
        ["Edmund Hillary climbed it", "Mount Everest", "everest", Correct],
        ["Moses parted this sea", "the Red Sea", "red", Correct],
        ["Moses parted it", "the Red Sea", "red", NeedsMoreDetail],
        ["Moses parted this sea", "the Red Sea", "black sea", Incorrect],
        ["Chicago is on this Great Lake", "Lake Michigan", "michigan", Correct],
        ["Chicago is on it", "Lake Michigan", "michigan", NeedsMoreDetail],
        ["It opened in 1869", "the Suez Canal", "panama canal", Incorrect],
        ["Rosa Parks lived here", "Montgomery, Alabama", "montgomery", Correct],
        ["Rosa Parks lived here", "Montgomery, Alabama", "alabama", NeedsMoreDetail],
        ["A city in the northeast", "Portland, Maine", "portland", NeedsMoreDetail],
        ["He sang about the ocean", "Frank Ocean", "frank", NeedsMoreDetail]
    ];

    for (const [question, answer, response, decision] of cases) {
        assert.equal(checkAnswer(question, answer, response), decision, `"${response}" for "${answer}"`);
    }
});

test("typos and phonetic spellings are forgiven", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        Mississippi: ["missisipi"],
        Philippines: ["phillipines"],
        Rhythm: ["rithm", "rythm"],
        quiche: ["keesh"],
        knight: ["night"],
        guillotine: ["gilotine"],
        bureaucracy: ["burocracy"],
        fettuccine: ["fetuchini"],
        "Friedrich Nietzsche": ["neitzche", "nietzche"],
        "Pyotr Tchaikovsky": ["chaikovsky"],
        "Arnold Schwarzenegger": ["shwartzenegger"],
        "Michael Jordan": ["micheal jorden"]
    });

    // short words are easy to mix up, so ask them again. unless they'd never get the chance
    const shortTypos = { Peru: ["preu"], horse: ["house"], copper: ["cooper"] };
    assertDecisions(TriviaClueDecision.NeedsMoreDetail, shortTypos);
    assertDecisions(TriviaClueDecision.Correct, shortTypos, { canAskAgain: false });
});

test("awards and mountains have shorter names", () => {
    const { Correct, NeedsMoreDetail } = TriviaClueDecision;

    const cases: [string, string, TriviaClueDecision][] = [
        ["the Webby Awards", "the webbys", Correct],
        ["the Tony Awards", "the tonys", Correct],
        ["a Grammy Award", "grammys", Correct],
        ["the Emmy Awards", "emmys", Correct],
        ["the Rocky Mountains", "the rockies", Correct],
        ["the Great Smoky Mountains", "the great smokies", Correct],
        ["the Academy Awards", "academy", NeedsMoreDetail],
        ["the Country Music Awards", "country music", NeedsMoreDetail]
    ];

    for (const [answer, response, decision] of cases) {
        assert.equal(checkAnswer("Winners go home with one of these", answer, response), decision, `"${response}" for "${answer}"`);
    }
});

test("awards go by more than one name", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "the Country Music Association Awards": ["the CMAs", "CMA", "CMA awards", "the cma's"],
        "the CMAs": ["CMA awards", "country music association awards"],
        "the Academy Awards": ["the oscars", "oscar"],
        "an Oscar": ["academy award"],
        "the Emmys": ["emmies", "emmy awards"],
        "the Golden Globes": ["golden globe awards"],
        "the Video Music Awards": ["VMAs", "mtv vmas", "mtv video music awards"],
        "the American Music Awards": ["AMAs"],
        "the SAG Awards (Screen Actors Guild)": ["sag", "screen actors guild awards"],
        "the Pulitzer Prize": ["pulitzer"],
        "a Pulitzer": ["pulitzer prize"]
    });

    assertDecisions(TriviaClueDecision.Incorrect, {
        "the Country Music Association Awards": ["ACMs"],
        "the American Music Awards": ["CMAs"],
        "the Academy Awards": ["emmys", "oscar wilde"],
        "the Pulitzer Prize": ["nobel prize"],
        // these aren't awards
        "Oscar Wilde": ["academy award"],
        "Joseph Pulitzer": ["pulitzer prize"],
        "the Screen Actors Guild": ["sag awards"]
    });

    // it's a different award
    assertDecisions(TriviaClueDecision.NeedsMoreDetail, { "the Latin Grammys": ["grammys"], "the Nobel Peace Prize": ["nobel prize"] });
});

test("things go by more than one name", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        Myanmar: ["burma"],
        "a hippopotamus": ["hippo", "hippos"],
        fireflies: ["lightning bugs", "a lightning bug"],
        "M*A*S*H": ["mash", "m*a*s*h"],
        "Independence Day": ["fourth of july", "the 4th of july", "july 4th"],
        "World War I": ["the great war", "ww1"],
        "Coca-Cola": ["coke"],
        "the femur": ["thigh bone"],
        "(Mark) Twain": ["twain"],
        "Mark Twain": ["samuel clemens"],
        Nixon: ["richard nixon", "president nixon"],
        "the Dallas Cowboys": ["cowboys"],
        "the Cowboys": ["dallas cowboys"],
        "the University of Michigan": ["michigan"],
        "the Department of Agriculture": ["agriculture", "agriculture department", "usda"],
        "the Adventures of Huckleberry Finn": ["huckleberry finn"],
        "the U.S. Navy": ["navy"],
        Victoria: ["queen victoria"],
        Texas: ["tx"],
        "a doughnut": ["donut"],
        Koran: ["quran"],
        "a tooth": ["teeth"],
        cacti: ["cactus"],
        "the tibia": ["shin bone", "shinbone"],
        "George Orwell": ["eric blair"],
        "Louis Armstrong": ["satchmo"],
        "Los Angeles Lakers": ["la lakers"],
        "New York Yankees": ["ny yankees"],
        "Fifth Avenue": ["5th ave", "5th ave."],
        "Sunset Boulevard": ["sunset blvd"],
        "Abbey Road": ["abbey rd"],
        "Ave Maria": ["ave maria", "hail mary"],
        "the Fifth Amendment": ["5th", "the fifth", "5th amendment"],
        "the 21st Amendment": ["twenty-first"]
    });

    assertDecisions(TriviaClueDecision.NeedsMoreDetail, {
        Constantinople: ["istanbul"],
        Cupid: ["eros"],
        soccer: ["football"],
        Nixon: ["pat nixon"],
        // there's no way to tell that they mean the team
        cowboys: ["dallas cowboys"]
    });

    assertDecisions(TriviaClueDecision.Incorrect, {
        "the Dallas Cowboys": ["texans"],
        gas: ["gasoline"],
        X: ["twitter"],
        "the Fifth Amendment": ["the first", "4th"],
        "Fifth Avenue": ["6th ave"],
        // somewhere else on the list, but it isn't the same thing
        "a tooth": ["foot"],
        "the tibia": ["femur"],
        "the Fates": ["destiny"],
        "Los Angeles Lakers": ["la clippers"],
        "a hippopotamus": ["rhino"]
    });

    // the clue already said that part
    const question = "In 1989, Burma changed its name to this";
    assert.equal(checkAnswer(question, "Myanmar", "myanmar"), TriviaClueDecision.Correct);
    assert.equal(checkAnswer(question, "Myanmar", "burma"), TriviaClueDecision.Incorrect);

    const capital = "It's the capital of Nebraska";
    assert.equal(checkAnswer(capital, "Lincoln", "abraham lincoln"), TriviaClueDecision.NeedsMoreDetail);
    assert.equal(checkAnswer("He gave the Gettysburg Address", "Lincoln", "abraham lincoln"), TriviaClueDecision.Correct);

    const school = "This Ivy League school is in Connecticut";
    assert.equal(checkAnswer(school, "Yale", "yale university"), TriviaClueDecision.Correct);
});

test("a college goes by a lot of names, but never by another college's", () => {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;
    const question = "This university's marching band is older than its football team";

    const assertColleges = (decision: TriviaClueDecision, cases: Record<string, string[]>, options?: Parameters<typeof checkAnswer>[3]) => {
        for (const [answer, responses] of Object.entries(cases)) {
            for (const response of responses) {
                assert.equal(checkAnswer(question, answer, response, options), decision, `"${response}" for "${answer}"`);
            }
        }
    };

    assertColleges(Correct, {
        "Texas A&M": ["texas a&m", "texas a and m", "Texas AM", "TexasAM", "texas a & m university", "tx a&m", "a&m", "tamu", "texas a&m aggies"],
        Missouri: ["mizzou", "Mizou", "university of missouri", "missouri tigers"],
        "the University of Missouri": ["mizzou", "missouri", "u of missouri"],
        USC: ["university of southern california", "southern cal", "usc trojans"],
        "USC (University of Southern California)": ["usc", "southern california"],
        // both of them really go by that
        "the University of South Carolina": ["usc", "south carolina", "carolina"],
        Florida: ["university of florida", "uf", "florida gators", "the university of florida"],
        "Florida State": ["fsu", "florida st.", "fla state", "florida state university"],
        "(University of) Michigan": ["michigan", "u of m", "UofM", "umich", "michagan", "university of michigan ann arbor"],
        "Ohio State": ["the ohio state university", "osu", "ohio st"],
        "the University of Connecticut": ["uconn", "u conn", "connecticut"],
        "Ole Miss": ["mississippi", "university of mississippi"],
        "Georgia Tech": ["georgia institute of technology", "ga tech"],
        Caltech: ["cal tech", "california institute of technology"],
        "University of California, Los Angeles": ["ucla"],
        "the University of California, Berkeley": ["cal", "berkeley", "uc berkeley"],
        "William & Mary": ["college of william and mary", "william and mary", "w&m"],
        "University of North Carolina": ["unc", "chapel hill", "carolina"],
        "North Carolina State": ["nc state", "n.c. state"],
        "U.S. Naval Academy": ["navy", "annapolis", "naval academy"],
        "West Point": ["army", "us military academy"],
        "Miami of Ohio": ["miami university", "miami ohio"],
        "Washington University in St. Louis": ["wash u", "washington university"],
        Dartmouth: ["dartmouth college", "dartmouth university"],
        "Penn (the University of Pennsylvania)": ["penn", "upenn", "pennsylvania"]
    });

    assertColleges(Incorrect, {
        Florida: ["florida state", "fsu", "florida a&m"],
        "the University of Florida": ["florida state"],
        "Florida State": ["university of florida", "uf"],
        Texas: ["texas a&m", "texas tech", "texas state"],
        "the University of Texas": ["texas a&m", "a&m"],
        Michigan: ["michigan state"],
        Washington: ["washington state", "george washington university"],
        "the University of Mississippi": ["mississippi state"],
        "the University of Pennsylvania": ["penn state"],
        "Penn State": ["university of pennsylvania"],
        "the University of Miami": ["miami of ohio"],
        "Boston College": ["boston university"],
        USC: ["ucla"],
        MIT: ["caltech"]
    });

    // that could be as far as they got
    const unfinishedNames = { "Florida State": ["florida"], "Texas A&M": ["texas"], "Georgia Tech": ["georgia"], "Penn State": ["penn"] };
    assertColleges(NeedsMoreDetail, unfinishedNames);
    assertColleges(Incorrect, unfinishedNames, { canAskAgain: false });

    // it does go by that, but so does a school that's better known
    const sharedNames = { "Miami of Ohio": ["miami"], UCLA: ["university of california"], "Boston College": ["boston"] };
    assertColleges(NeedsMoreDetail, sharedNames);
    assertColleges(Correct, sharedNames, { canAskAgain: false });

    // either one is fine
    assertColleges(Correct, { "Michigan (or Ohio State)": ["osu", "university of michigan"] });
});

test("a name is only a college if that's what the clue is about", () => {
    const { Correct, Incorrect } = TriviaClueDecision;
    const check = (category: string, question: string, answer: string, response: string) => checkAnswer(question, answer, response, { category });

    // the category might be the only thing that says so
    assert.equal(check("COLLEGE NICKNAMES", "Gators", "Florida", "uf"), Correct);
    assert.equal(check("COLLEGE NICKNAMES", "Gators", "Florida", "florida state"), Incorrect);

    // the state, not the school in it
    assert.equal(check("STATE CAPITALS", "This state's capital is Olympia", "Washington", "washington state"), Correct);
    assert.equal(check("STATE THE COLLEGE", "Gonzaga, Whitman", "Washington", "washington state"), Correct);
    assert.equal(check("COLLEGE TOWNS", "Pullman is in this state", "Washington", "washington state"), Correct);

    assert.equal(check("PRESIDENTS", "He was the first one", "Washington", "george washington"), Correct);
    assert.equal(check("THE MILITARY", "This branch has the most ships", "the Navy", "annapolis"), Incorrect);
    assert.equal(check("COLONIAL AMERICA", "A colony was named for this Quaker", "Penn", "university of pennsylvania"), Incorrect);

    // the clue already said it
    assert.equal(check("COLLEGES", "Its name is short for the University of Mississippi", "Ole Miss", "university of mississippi"), Incorrect);
});

test("a last name is enough, but a first name isn't", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "Albert Einstein": ["einstein"],
        "Edgar Allan Poe": ["poe"],
        "Vincent van Gogh": ["van gogh"],
        "Leonardo da Vinci": ["da vinci"],
        "Martin Luther King Jr.": ["martin luther king"],
        "Franklin D. Roosevelt": ["franklin roosevelt"],
        "John F. Kennedy": ["jfk", "kennedy"],
        "John Quincy Adams": ["john q adams"],
        "Abraham Lincoln": ["abe lincoln"],
        "Oprah Winfrey": ["oprah"]
    });

    const sharedNames = { "Theodore Roosevelt": ["roosevelt"], "George W. Bush": ["bush", "george bush"], "John Quincy Adams": ["john adams"] };
    assertDecisions(TriviaClueDecision.NeedsMoreDetail, sharedNames);
    assertDecisions(TriviaClueDecision.Correct, sharedNames, { canAskAgain: false });

    assertDecisions(TriviaClueDecision.NeedsMoreDetail, {
        "Albert Einstein": ["albert"],
        "Leonardo da Vinci": ["leonardo"],
        "Virginia Woolf": ["virginia"],
        "Rhode Island": ["island", "rhode"],
        "North Korea": ["korea"]
    });

    assert.equal(checkAnswer("He has one named after him", "the Hoover Dam", "dam"), TriviaClueDecision.NeedsMoreDetail);
});

test("a full name is fine when the answer is only a last name", () => {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;
    const poet = "One of her poems says, 'Dying is an art, like everything else. I do it exceptionally well'";
    const knownAnswers = new Set(["sylviaplath", "freddiemercury", "abrahamlincoln", "samadams"]);
    const isKnownAnswer = (key: string) => knownAnswers.has(key);

    for (const canAskAgain of [true, false]) {
        const check = (question: string, answer: string, response: string) => checkAnswer(question, answer, response, { isKnownAnswer, canAskAgain });

        assert.equal(check(poet, "Plath", "sylvia plath"), Correct);
        assert.equal(check(poet, "Plath", "who is sylvia plath"), Correct);
        assert.equal(check(poet, "Plath", "emily dickinson"), Incorrect);
        assert.equal(check(poet, "Plath", "plath or dickinson"), NeedsMoreDetail);

        // the same last name, but not the same thing
        assert.notEqual(check("It's the closest planet to the sun", "Mercury", "freddie mercury"), Correct);
        assert.notEqual(check("He'd be proud of this capital of Nebraska", "Lincoln", "abraham lincoln"), Correct);

        // nobody gets a second try in an all play, so they get the benefit of the doubt
        const unclear = canAskAgain ? NeedsMoreDetail : Correct;
        assert.equal(check(poet, "Plath", "silvia plath"), unclear);
        assert.equal(check("He signed the Declaration of Independence", "Adams", "sam adams"), unclear);
    }

    assert.equal(checkAnswer(poet, "Plath", "sylvia plath"), Correct, "even if we can't look it up");
});

test("the right words can be in the wrong form", () => {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;
    const question = "A statement that implies the opposite of an earlier one & a method to prevent pregnancy";
    const answer = "contradict & contraception";
    const isKnownAnswer = (key: string) => ["contradiction", "contraption", "contraceptive", "contraction", "invention", "inventor"].includes(key);

    // with and without knowing which of these are words of their own
    for (const options of [{ isKnownAnswer }, {}, { isKnownAnswer, canAskAgain: false }]) {
        const check = (response: string) => checkAnswer(question, answer, response, options);

        assert.equal(check("contradictive and contraceptive"), Correct);
        assert.equal(check("contradiction and contraception"), Correct);
        assert.equal(check("contradict contracept"), Correct);
        assert.equal(check("contradictory and contraption"), Correct);

        assert.equal(check("contradict"), NeedsMoreDetail, "that's only half of it");
        assert.equal(check("contrast and condom"), Incorrect);
        assert.notEqual(check("contradict and abstinence"), Correct);
    }

    // there's nothing else to go on here, so it has to be the right word
    assert.equal(checkAnswer("Edison was one", "inventor", "invention", { isKnownAnswer }), Incorrect);
    assert.equal(checkAnswer("It's how a muscle moves", "contraction", "contraption", { isKnownAnswer }), Incorrect);
});

test("a first name can be off by one letter, as long as it isn't someone else", () => {
    assertDecisions(TriviaClueDecision.Correct, { "Eva Braun": ["ava braun", "braun"], "Michael Jackson": ["micheal jackson"] });
    assertDecisions(TriviaClueDecision.NeedsMoreDetail, { "John Adams": ["joan adams"], "Eva Braun": ["eva"] });
    assertDecisions(TriviaClueDecision.Incorrect, { "Eva Braun": ["anna braun", "ava brown", "ava"], "Neil Armstrong": ["neil young"] });

    // "ava" is an answer to something else, but "ava braun" isn't
    const getOptions = (answer: string) => {
        const knownAnswers = new Set(getKnownAnswerKeys(answer));
        return { isKnownAnswer: (key: string) => knownAnswers.has(key) };
    };
    assertDecisions(TriviaClueDecision.Correct, { "Eva Braun": ["ava braun"] }, getOptions("Ava"));
    assertDecisions(TriviaClueDecision.NeedsMoreDetail, { "Eva Braun": ["ava braun"] }, getOptions("Ava Braun"));
});

test("a different answer isn't a typo", () => {
    const answers = {
        Iran: ["iraq"],
        Austria: ["australia"],
        Slovakia: ["slovenia"],
        Niger: ["nigeria"],
        "North Dakota": ["south dakota"],
        "1865": ["1866"],
        "World War I": ["world war 2"],
        "Louis XIV": ["louis xvi"],
        "George W. Bush": ["george h w bush"],
        "Theodore Roosevelt": ["franklin roosevelt"],
        "Abraham Lincoln": ["thomas lincoln"],
        "This Is Us": ["america"],
        chip: ["ship"],
        lion: ["line"]
    };

    assertDecisions(TriviaClueDecision.Incorrect, answers);
    assertDecisions(TriviaClueDecision.Incorrect, answers, { canAskAgain: false });

    const knownAnswers = new Set(["Edouard Manet", "a house", "hungry", "night", "hop"].flatMap(getKnownAnswerKeys));
    const knownOptions = { isKnownAnswer: (key: string) => knownAnswers.has(key) };
    // when we know that it isn't something else, we can be more forgiving
    assertDecisions(TriviaClueDecision.Correct, { Denver: ["dnver", "denvwr"], "New Zealand": ["nwe zealand"] }, knownOptions);
    assertDecisions(
        TriviaClueDecision.Incorrect,
        { "Claude Monet": ["manet", "claude manet"], horse: ["house"], Hungary: ["hungry"], hope: ["hop"] },
        knownOptions
    );
    assertDecisions(TriviaClueDecision.Correct, { knight: ["night"] }, knownOptions);
});

// all of these are written the same way as the clues in our database
test("notes for the host aren't held against the players", () => {
    assertDecisions(TriviaClueDecision.Correct, {
        "(1 of) Gerald Ford or Calvin Coolidge": ["gerald ford", "coolidge", "ford and coolidge"],
        "(1 of 3) Bombay, Calcutta or Madras": ["madras", "bombay, calcutta or madras"],
        "(2 of) the epee, sabre & foil": ["foil and epee", "sabre foil", "epee, sabre and foil"],
        "DNA (deoxyribonucleic acid)": ["dna", "deoxyribonucleic acid"],
        "FDR (Franklin Delano Roosevelt)": ["fdr", "franklin roosevelt", "franklin delano roosevelt"],
        NATO: ["north atlantic treaty organization"],
        "the American bison (a buffalo)": ["buffalo", "american bison", "bison"],
        "Soviet Union/Russia": ["russia", "soviet union"],
        "your esophagus": ["esophagus", "the esophagus", "my esophagus"],
        "to sterilize": ["sterilize"],
        "its tail": ["tail"],
        "M-E-R-I-N-G-U-E": ["meringue", "m-e-r-i-n-g-u-e"],
        house: ["houses"],
        bikini: ["bikinis"]
    });

    assertDecisions(TriviaClueDecision.NeedsMoreDetail, { "(2 of) the epee, sabre & foil": ["foil"] });
    assertDecisions(TriviaClueDecision.Incorrect, { "(1 of) Gerald Ford or Calvin Coolidge": ["nixon"], "AC/DC": ["ac"] });
});

test("a host hears every line before any of them repeat", () => {
    const lines = ["a", "b", "c"];
    const heard = lines.map(() => chooseFreshVoiceLine("host", lines));
    assert.deepEqual(heard.sort(), lines);
    assert.ok(lines.includes(chooseFreshVoiceLine("host", lines)));
});

test("a game that nobody finished is kept for much longer than anything else", () => {
    const session = new Session("abcd", "host", "client");
    const getPeriodMin = (state: SessionState) => {
        session.state = state;
        return getExpirationPeriodMs(session) / 60 / 1000;
    };

    assert.equal(getPeriodMin(SessionState.Lobby), 10);
    assert.equal(getPeriodMin(SessionState.PromptClueSelection), 12 * 60);
    assert.equal(getPeriodMin(SessionState.GameOver), 10);
});

test("how long a built-in voice still needs comes from how fast it says each word", () => {
    const text = "one two six ten, all in a row.";
    const getWords = (msPerCharacter: number) => [0, 4, 8, 12, 17, 21].map(charIndex => ({ charIndex, timeMs: 500 + charIndex * msPerCharacter }));

    assert.equal(estimateRemainingVoiceMs(text, getWords(50).slice(0, 3)), undefined, "it's too early to tell");

    const remainingMs = estimateRemainingVoiceMs(text, getWords(50))!;
    const slowRemainingMs = estimateRemainingVoiceMs(text, getWords(100))!;
    assert.ok(remainingMs > 500 && remainingMs < 800, `${remainingMs}`);
    assert.ok(slowRemainingMs > remainingMs);

    // "1999" has a lot more to say than "then"
    const words = getWords(50).slice(0, 4);
    assert.ok(estimateRemainingVoiceMs("one two six in 1999", words)! > estimateRemainingVoiceMs("one two six in then", words)!);
    assert.equal(
        estimateRemainingVoiceMs(
            text,
            [0, 0, 0, 0].map(() => ({ charIndex: 0, timeMs: 5 }))
        ),
        undefined
    );
});

test("a text size from before 100% was larger still looks the same", () => {
    assert.equal(getSavedUIScale({}, false), 100);
    assert.equal(getSavedUIScale({ uiScale: "115" }, false), 100);
    assert.equal(getSavedUIScale({ uiScale: "130" }, false), 115);
    assert.equal(getSavedUIScale({ uiScale: "150" }, false), MAX_UI_SCALE);
    assert.equal(getSavedUIScale({ uiScale: "50" }, false), MIN_UI_SCALE);

    // that's what it said before they ever touched it
    assert.equal(getSavedUIScale({ uiScale: "100" }, false), 100);

    // the big screen has its own, and whatever they picked last wins
    assert.equal(getSavedUIScale({ uiScale: "130" }, true), 100);
    assert.equal(getSavedUIScale({ bigScreenUIScale: "130" }, true), 115);
    assert.equal(getSavedUIScale({ uiScale: "130", textSize: "90" }, false), 90);
    assert.equal(getSavedUIScale({ textSize: "nonsense" }, false), 100);
});
