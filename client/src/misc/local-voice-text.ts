import { getOrdinalSuffix, LITTLE_WORDS, type LittleWord, parseRomanNumeral } from "clues-shared";

import { speakPronunciations } from "./local-voice-pronunciations";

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
    "twenty third",
    "twenty fourth",
    "twenty fifth",
    "twenty sixth",
    "twenty seventh",
    "twenty eighth",
    "twenty ninth",
    "thirtieth",
    "thirty first"
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// numerals after these names are spoken as ordinals: "Henry VIII" is "Henry the eighth", but "Rocky IV" is "Rocky 4"
const REGNAL_NAMES = new Set([
    "abdulhamid",
    "abdullah",
    "adrian",
    "afonso",
    "ahmed",
    "alaric",
    "albert",
    "alexander",
    "alexandre",
    "alexius",
    "alfonso",
    "alphonso",
    "amenhotep",
    "antiochus",
    "artaxerxes",
    "arsinoe",
    "augustus",
    "baldwin",
    "baudouin",
    "bela",
    "bayezid",
    "benedict",
    "berenice",
    "boleslaw",
    "boniface",
    "calixtus",
    "callixtus",
    "cambyses",
    "canute",
    "carl",
    "carloman",
    "carlos",
    "carol",
    "casimir",
    "catherine",
    "charles",
    "chlotar",
    "christian",
    "clement",
    "cleopatra",
    "clovis",
    "constantine",
    "cosimo",
    "darius",
    "david",
    "edward",
    "elizabeth",
    "emmanuel",
    "erik",
    "eugenius",
    "eumenes",
    "felipe",
    "felix",
    "ferdinand",
    "francis",
    "frederick",
    "fuad",
    "george",
    "gregory",
    "gustav",
    "gustavus",
    "haakon",
    "harald",
    "harold",
    "hassan",
    "henri",
    "henry",
    "hieron",
    "innocent",
    "isabella",
    "ivan",
    "james",
    "john",
    "josef",
    "joseph",
    "julius",
    "justinian",
    "karl",
    "leo",
    "leopold",
    "letsie",
    "louis",
    "ludwig",
    "magnus",
    "makarios",
    "manuel",
    "margrethe",
    "martin",
    "mary",
    "maximilian",
    "mehmed",
    "mehmet",
    "menelik",
    "mentuhotep",
    "mithridates",
    "mohammed",
    "montezuma",
    "moshoeshoe",
    "mswati",
    "muhammad",
    "murad",
    "musa",
    "napoleon",
    "nebuchadnezzar",
    "nicephorus",
    "nicholas",
    "olaf",
    "olav",
    "osman",
    "otto",
    "paul",
    "pedro",
    "pepin",
    "peter",
    "philip",
    "pippin",
    "pius",
    "pomare",
    "ptolemy",
    "rainier",
    "rama",
    "ramesses",
    "ramses",
    "richard",
    "robert",
    "rudolf",
    "sancho",
    "selim",
    "sergius",
    "seti",
    "shah",
    "sigismund",
    "simeon",
    "sixtus",
    "sobhuza",
    "stanislaus",
    "stanislaw",
    "stephen",
    "suleiman",
    "suryavarman",
    "sylvester",
    "tewodros",
    "theodosius",
    "thutmose",
    "tigranes",
    "tupou",
    "umberto",
    "urban",
    "valdemar",
    "valentinian",
    "victor",
    "vlad",
    "vladimir",
    "wenceslas",
    "wilhelm",
    "william",
    "wladyslaw",
    "xerxes",
    "yaroslav",
    "yohannes",
    "zog"
]);

// these names take a suffix like "the second", but only for longer numerals. a single letter could be an initial or the X in Malcolm X
const NUMBERED_NAMES = new Set(
    (
        "adams aquino astor austin blythe bridges byrd connor cornaro ewing field ford griffin jackson johnson jones lee malcolm murray nelson parker perry " +
        "rockefeller strauss thompson vanderbilt wainwright"
    ).split(" ")
);

// a single letter is only treated as a numeral after a regnal name or one of these
const NUMBERED_WORDS = new Set(
    (
        "act annapurna apollo article book bowl chapter class division episode explorer mark part phase rocky saturn scene section sputnik stage title type " +
        "vanguard viking volume voyager vostok war"
    ).split(" ")
);

const FRACTIONS: Record<string, string> = {
    "1/2": "one half",
    "1/3": "one third",
    "2/3": "two thirds",
    "1/4": "one quarter",
    "3/4": "three quarters",
    "1/8": "one eighth",
    "3/8": "three eighths",
    "5/8": "five eighths",
    "7/8": "seven eighths"
};

// names that nobody could sound out
const NAMES: Record<string, string> = {
    "*NSYNC": "In Sync",
    "2lt": "2 L.T",
    "23andMe": "23 and Me",
    "4chan": "4 chan",
    A$AP: "Aysap",
    "AC/DC": "A.C D.C",
    AAA: "triple A",
    Airbnb: "Air B.N.B",
    "B*Witched": "Bewitched",
    BFF4Ls: "B.F.F 4 L's",
    CoQ10: "Co Q 10",
    "Cs-2": "C.S 2",
    "E-2Cs": "E two C's",
    "E!lucidates": "elucidates",
    Ei8ht: "Eight",
    IEEE: "I triple E",
    Ke$ha: "Kesha",
    "M&M": "M and M",
    "M*A*S*H": "Mash",
    "M'm": "Mmm",
    "M!ssundaztood": "Misunderstood",
    NaCl: "N.A.C.L",
    "Ni-Cd": "N.I C.D",
    NSYNC: "In Sync",
    Numb3rs: "Numbers",
    "P!NK": "Pink",
    "P!nk": "Pink",
    RISD: "Rizdee",
    "R'n'B": "R and B",
    RZA: "Rizza",
    S$: "S dollar sign",
    SZA: "Sizza",
    Se7en: "Seven",
    Sk8er: "Skater",
    SPf66: "S.P.F 66",
    "ST:TNG": "S.T. T.N.G",
    "U-Pb": "U.P.B",
    USAID: "U.S. Aid",
    Vega$: "Vegas",
    crwth: "crooth",
    "dc-3": "D.C 3",
    gr8: "great",
    iOS: "I.O.S",
    mRNA: "M.R.N.A",
    n00bs: "noobs",
    str8: "straight"
};

const NAME_PATTERN = new RegExp(
    `(?<![\\w*])(${Object.keys(NAMES)
        .map(name => name.replace(/[*$]/g, "\\$&"))
        .join("|")})(?!\\w{2}|[^\\Ws])`,
    "g"
);

const UNITS: Record<string, string> = {
    km: "kilometers",
    cm: "centimeters",
    mm: "millimeters",
    kg: "kilograms",
    mg: "milligrams",
    ml: "milliliters",
    mL: "milliliters",
    cc: "cubic centimeters",
    hp: "horsepower",
    kw: "kilowatts",
    kW: "kilowatts",
    kWh: "kilowatt hours",
    kHz: "kilohertz",
    db: "decibels",
    dB: "decibels",
    mpg: "miles per gallon",
    lb: "pounds",
    lbs: "pounds",
    ft: "feet",
    mph: "miles per hour"
};
const UNIT_PATTERN = new RegExp(`(\\d)[ -]?(${Object.keys(UNITS).join("|")})\\b`, "g");

// the voice tries to say these as words ("yoosa", "ookla"), so they have to be spelled with periods. it already knows how to say the ones without any vowels
const INITIALS = new Set(
    (
        "aba abc aclu acc aef afc afi afl akc amc anc aol apb asl aspca atf atm bmi byu ceo cia cio cma csi dna eeg ekg epa espn eu faa fao fbi fda fdic fyi " +
        "gao gop gpa gto hbo hiv hms iba ibm icbm icc icu imf ioc iou ipo iq irs lapd lgbtq lpga lsu mba mpaa mri mma naacp nba ncaa ncis nea nps nra nsa nyc nypd nyse " +
        "nyu ocd oed pga plo psa pta rca rko rna sos suv svu tko tsa tva twa uae uaw ucla ufc ufo uk unlv upi usa usaf usb usc usda usgs uso usps uss ussr usta uv " +
        "vmi wga wnba wpa wto wwe xyz ymca ywca"
    ).split(" ")
);

// these could be something else entirely unless they're in capital letters, i.e. "ups and downs"
const CAPITALIZED_INITIALS = new Set(
    (
        "UC AARP AB ABT AC ACB ACD ACL ADR ADU ADX AEC AED AEO AF AFGL AFM AGI AHS AI AIA AIU AK AKA ALCS ALDS ALS AMA AME AMF AMNH AMT AOC AOM AOTY AP APA AQI ATA ATK " +
        "ATP ATSA ATV AU AWD AZT BBWI BCI BFI BGE BMOC BQE BRI BTU CBE CBO CCA CFO CGI CMU CMYK COPD CPA CPE CPU CSNY CSO CSU CTA CTE CTU DCA DCI DGA DIY DNI " +
        "DTI DUI EA EAC ECB EDM EDP EEOC EHC EJI ELO ELR EMF EOD EP ERA ESA ESP ETF EV EVN EVOO EWR FEC FIVB FKA FSO FYP GE GLI GMA GME GPU GTA GYN HBCU HHA HMI " +
        "HMO HOA IAEA IAU IB ICD ICJ ICTY IDK IED IG IHS IMO IP IPA IRA IRC IRL ISS IUCN IVF IWF IWW JJA KBOO KDKA KFPU KO KPI LAUSD LAX LGA LMFAO LSO MBE MBTA MCO MCU " +
        "MDA MFA MIA MIT MLA MMORPG MOS NALC NASL NCO NGRI NHRA NIL NMAI NMWA NWA NWSA NYT OAS OB OC OCBD OCS ODI OG OGD OJ OKC OMB OP OSA OSS OT PCOS PE PFE POV RAA " +
        "REI REO RIAA ROI ROTC SAS SEO SFO SGA SMU SRO SSO TCA TCI TGIF TMUS UA UCF UCI UCMJ UCSD UFP UHF UHNWI UN UNC UNCF UNHCR UNSG UPC UPS URI URL URW USCG " +
        "USHMM USP USPA USPTO UT UVA UX VBAC VIP VLA VOD WBAL WCO WCTU WFIL WSOP WTA XO YA " +
        "AAU ABM ALA BCAA BET CME EMP EMT EVA FAQ FDNY GI GMO IBF ID KBO LED LFO MRE NEO NYCB PDA POW PTSA RAF RBI RSI SAT SEC TFA VMA VOC WBA WHA " +
        "AAUP AAV ABD ABQ ABV ACM ACPT ACUI ADW AFP AGT AHCD AJ AJR AJP AOS APLA APR AR ASD ASMR ATMI AVR AZN BGSU BOC BPO BSEE BSOD BSO BSU BWE BWRAF BYA " +
        "CBOT CES CIW CMCSA CO CPI CSA CU CVA DBEYR DE DHMO DIA DITL DPI DYFI ECT EDT EFX ENT EOM EUV EW FA FAF FGA FHBA FIH GIS GPO HBU HDMI HOF HOV HRE " +
        "IBC ICBC ICCF ICRC ICTV IFC IIT IPCC IPV IQD IR ISP ITC IUD IWB JIC KACL KE KOIT KXAN LAPL LBO LSE LTTE LWOP MRNA NAGC NDA NEC NEH NFPA NFPO NHA NIH NIS " +
        "NKOTB NRLCA NY NYPL OBJ OLTL ONJ OOO OOTD OPS ORD OTR PBUH PDE PFWA PPI PTFE RATM RSPCA RTO SAF SATB SBUX SE SEL SHSU SNHU SOTY SPI STBA TBI TCU TDI " +
        "UEA UNHCHR UPEB UPN USAFF USCCR USMA USNA USX UTC UVB VLO VOA VRA WNYX WOIO WTOL XOM " +
        "AAM AAR ADA ADC ADL AE AFB AFK AIG AIP AMD ANTM ASU AVP AXP AYSO AZ BBBY BDA BEV BWI BYOB CA CAA CDU CFDA CWA DAR DEA DKNY ECG EF ELP EMR EPS " +
        "FFA FHA FSA FSU GA GRE GTI HDPE HIMYM IBS ICBL IL IM ISF ITTF JLA LEV LMU LOC MCA MTA NGO OBE OCR OPI OPV OWH PSU RA RDA RFID SAR SBA SDI SEIU SPCA " +
        "KXLU SRI TCBY UAL UDHR UO UPF USBGN USG USMC USNS VA VGA WABC WBO WDIV WEWS WPRI XY YSL " +
        "ACS AJC BCE EBV EEC EMI FBLA IAAF IBD MDI MDMA MSU OAU OBP OSU RTOS TGI UBS USF YVR " +
        "AAMOF AAPL AFROTC AL AMR AMS AV BEF BOMC BPOE BYO CEEB CCU CI CPO DBA DMI ECSC EDS EITC EOE ETS EWF FIV FTASB FYEO GED GTE HEW IBEW IFO ILM " +
        "ISBN ISDN ITT KABC LLLI LOTR LTIC MCI MIB MSA MWA NCPA OHS OTC PBA PFDA PSI PWA QED RFI RI SASE SLA TWIMC ULC UMW USFL USGA USN UST UW VAB WMO YTD"
    ).split(" ")
);

// not everything without a vowel is an abbreviation
const VOWELLESS_WORDS = new Set([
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
    "shhh",
    "sr",
    "st",
    "vs",
    "zzz"
]);

// everything else that ends with an S is more than one of something, i.e. "CDs"
const SINGULAR_INITIALS = new Set(["bs", "cbs", "ds", "pbs", "ss", "nps"]);

const TITLES: Record<string, string> = { dr: "Doctor", jr: "Junior", mr: "Mister", mrs: "Missus", ms: "Miz", mt: "Mount", sr: "Senior", st: "Saint" };

function createNumeralListPattern(numeral: string) {
    return new RegExp(`(?:\\b([A-Za-z]+) )?\\b(${numeral}(?:(?:, (?:and |or |& )?| (?:&|and|or|to|through) )${numeral})+)(?!\\.\\w)`, "g");
}

const NUMERAL_LIST_PATTERN = createNumeralListPattern("(?=[IVXL])(?:XL|L?X{0,3})(?:IX|IV|V?I{0,3})(?!\\w)");
const LOWERCASE_NUMERAL_LIST_PATTERN = createNumeralListPattern("(?=[ivxl])(?:xl|l?x{0,3})(?:ix|iv|v?i{0,3})(?!\\w)");

// a single letter has to be a numeral if it's counting up to another one: "World Wars I & II", "Class IV & V", "Charles I & II"
function speakRomanNumeralLists(text: string) {
    const isAboutNumerals = /numeral/i.test(text);

    const speakList = (match: string, word: string | undefined, list: string) => {
        const lowerWord = word?.toLowerCase() ?? "";
        const isRegnal = REGNAL_NAMES.has(lowerWord);
        const isNumbered = isRegnal || NUMBERED_WORDS.has(lowerWord) || NUMBERED_WORDS.has(lowerWord.replace(/s$/, ""));
        const numerals = list.match(/\b[IVXL]+\b/gi) ?? [];
        const values = numerals.map(parseRomanNumeral);

        // "Henry VIII, I Am"
        if (values.some((value, i) => i > 0 && value <= (values[i - 1] ?? 0))) {
            return match;
        }

        // without a word to go by, there has to be something that can't be a letter
        const isLowercase = list === list.toLowerCase();
        if (!isNumbered && (isLowercase || isAboutNumerals || numerals.every(numeral => numeral.length === 1))) {
            return match;
        }

        const spokenList = list.replace(/\b[IVXL]+\b/gi, numeral => {
            const value = parseRomanNumeral(numeral);
            return isRegnal && ORDINALS[value] ? `the ${ORDINALS[value]}` : `${value}`;
        });

        return word ? `${word} ${spokenList}` : spokenList;
    };

    return text.replace(NUMERAL_LIST_PATTERN, speakList).replace(LOWERCASE_NUMERAL_LIST_PATTERN, speakList);
}

function speakRomanNumerals(text: string) {
    return text.replace(
        /\b([A-Z][A-Za-z]*) (?![IVXL]\. [A-Z])(?=[IVXL]+\b(?!\.\w))((?:XL|L?X{0,3})(?:IX|IV|V?I{0,3}))\b/g,
        (match, word: string, numeral: string) => {
            const lowerWord = word.toLowerCase();
            const isRegnal = REGNAL_NAMES.has(lowerWord);

            if (numeral.length === 1 && !isRegnal && !NUMBERED_WORDS.has(lowerWord)) {
                return match;
            }

            // nobody has been the 50th, but the Super Bowl has
            if (numeral === "L" && lowerWord !== "bowl") {
                return match;
            }

            // "AN IV DRIP"
            if (["a", "an", "the", "by"].includes(lowerWord)) {
                return match;
            }

            const value = parseRomanNumeral(numeral);
            const isName = isRegnal || NUMBERED_NAMES.has(lowerWord);
            return isName && ORDINALS[value] ? `${word} the ${ORDINALS[value]}` : `${word} ${value}`;
        }
    );
}

// category names are lowercase, and clues can have a lowercase word before a numeral too, like "chapter XI"
function speakLowercaseRomanNumerals(text: string) {
    return text.replace(/\b([a-z]+) (?=[ivxl]+\b(?!\.\w))((?:xl|l?x{0,3})(?:ix|iv|v?i{0,3}))\b/gi, (match, word: string, numeral: string, offset: number) => {
        const isRegnal = REGNAL_NAMES.has(word);

        const numberedWord = numeral === numeral.toLowerCase() ? word.toLowerCase() : word;
        if (!isRegnal && !NUMBERED_WORDS.has(numberedWord)) {
            return match;
        }

        // "chapter I of the book I read"
        if (numeral === "I" && !/^(?: of\b|[.,:;!?)]|$)/.test(text.slice(offset + match.length))) {
            return match;
        }

        const value = parseRomanNumeral(numeral);
        return isRegnal && ORDINALS[value] ? `${word} the ${ORDINALS[value]}` : `${word} ${value}`;
    });
}

const FRACTION_DENOMINATORS: Record<string, string> = {
    "5": "fifths",
    "6": "sixths",
    "9": "ninths",
    "10": "tenths",
    "12": "twelfths",
    "16": "sixteenths",
    "32": "thirty seconds",
    "64": "sixty fourths",
    "100": "hundredths"
};

// "1/100" -> "1 100th", and "3/5" -> "3 fifths". anything that isn't obviously a fraction is left alone, like "9/11" and "24/7"
function speakFractions(text: string) {
    text = text.replace(/\b(\d{1,2})\/([48])(?= time\b)/g, "$1 $2");
    text = text.replace(/\b(\d+)\/100ths\b/g, "$1 hundredths");

    // "5 1/2" -> "5 and one half"
    text = text.replace(/(?<![\d/])(\d+ )?([1-7]\/[2348])(?![\d/])/g, (match, whole: string | undefined, fraction: string) => {
        const spokenFraction = FRACTIONS[fraction];
        return spokenFraction ? (whole ? `${whole}and ${spokenFraction}` : spokenFraction) : match;
    });

    return text.replace(
        /(?<![\d/.,])(\d+ )?(\d{1,2})\/(\d{1,3}(?:,\d{3})+|\d+)(?:st|nd|rd|th)?(?![\d/]|[,.]\d)/g,
        (match, whole = "", numerator: string, denominator: string) => {
            const isOne = numerator === "1" && !["1", "11"].includes(denominator);
            const plural = parseInt(numerator, 10) < parseInt(denominator, 10) ? FRACTION_DENOMINATORS[denominator] : undefined;

            if (!isOne && !plural) {
                return match;
            }

            return `${whole ? `${whole}and ` : ""}${numerator} ${isOne ? `${denominator}${getOrdinalSuffix(denominator)}` : plural}`;
        }
    );
}

// the voice always says "dollars" at the end: "a $5 bill" would be a "five dollars bill", and "$100-a-day" would be "one hundred a day dollars"
function speakPrices(text: string) {
    text = text.replace(/\b(\d+)\$(?!\w)/g, "$$$1");
    text = text.replace(/\$(\d+)[kK]\b/g, "$$$1,000");
    text = text.replace(/\bNZ(?=\$\d)/g, "New Zealand ");
    text = text.replace(/(\$[\d,.]*\d)-(?=(?:million|billion|trillion)\b)/g, "$1 ");
    text = text.replace(/(\$[\d,.]*\d(?: (?:million|billion|trillion))?)-(an?|per)-(?=[a-z])/g, "$1 $2 ");

    return text.replace(
        /\b(an?|the|this|that|his|her|their|its|another|first|1st)( |-)\$(\d[\d,]*|\d+\.\d+(?= [mbt]r?illion))((?: (?:million|billion|trillion))?)[ -](?!(?:an?|after|and|are|as|at|by|each|every|for|found|from|had|has|he|if|in|into|is|it|less|more|of|off|on|or|over|paid|per|plus|raised|she|so|spent|stolen|that|the|they|to|was|were|when|which|who|with|won|worth|would|you|million|billion|trillion)\b)(?=[a-z])/gi,
        (_, word: string, space: string, amount: string, scale: string) => `${word}${space}${amount}${scale} dollar `
    );
}

// "CO2" and "UB40" aren't words, but "RAV4" is
function speakInitialsWithNumbers(text: string) {
    return text.replace(/(?<![A-Za-z.])(?!(?:CAT|FOX|MAX|PAC|RAV)\d)(?=[A-Z]*[AEIOU])([A-Z]{2,3})(?=\d)/g, letters => Array.from(letters).join("."));
}

function speakInitials(text: string) {
    // "P.O.W.s" would have an S as its last letter
    text = text.replace(/(?<![\w.])((?:[A-Z]\.)+[A-Z])\.['’]?s(?![\w'’])/g, "$1's");

    // "POW! Right in the kisser!"
    text = text.replace(/\bPOW(?=!)/g, "pow");

    return text.replace(/(?<![\w.'’])([A-Za-z]{2,6}?)(['’]?s)?(?![\w'’]|\.\w)/g, (match, letters: string, suffix = "", offset: number) => {
        // "PBS" isn't more than one "PB"
        if (VOWELLESS_WORDS.has(match.toLowerCase()) || SINGULAR_INITIALS.has(match.toLowerCase())) {
            return VOWELLESS_WORDS.has(match.toLowerCase()) ? match : match.toUpperCase();
        }

        // "Cio-Cio-San" isn't a job, and Ng can be a surname even without a vowel
        if (letters === "Ng" || (/^[A-Z][a-z]+$/.test(letters) && /[aeiouy]/i.test(letters))) {
            return match;
        }

        const isWhole = INITIALS.has(match.toLowerCase()) || CAPITALIZED_INITIALS.has(match);
        const initials = isWhole ? match : letters;

        if (isWhole || INITIALS.has(initials.toLowerCase()) || CAPITALIZED_INITIALS.has(initials)) {
            return Array.from(initials.toUpperCase()).join(".") + (isWhole || !suffix ? "" : "'s");
        }

        // "vwllss" is a joke, not an abbreviation
        const isPartOfWord = text[offset - 1] === "-" || text[offset + match.length] === "-";
        return isPartOfWord || /[aeiouy]/i.test(letters) || letters.length > 4 ? match : letters.toUpperCase() + suffix;
    });
}

// how these sound when nobody's rushing through them
const CLEAR_LITTLE_WORDS: Record<LittleWord, string> = {
    a: "ˈA",
    an: "ˈæn",
    and: "ˈænd",
    am: "ˈæm",
    are: "ˈɑɹ",
    as: "ˈæz",
    at: "ˈæt",
    be: "bˈi",
    been: "bˈɪn",
    but: "bˈʌt",
    by: "bˈI",
    can: "kˈæn",
    could: "kˈʊd",
    for: "fˈɔɹ",
    from: "fɹˈʌm",
    had: "hˈæd",
    has: "hˈæz",
    have: "hˈæv",
    he: "hˈi",
    her: "hˈɜɹ",
    him: "hˈɪm",
    his: "hˈɪz",
    i: "ˈI",
    if: "ˈɪf",
    in: "ˈɪn",
    is: "ˈɪz",
    it: "ˈɪt",
    its: "ˈɪts",
    me: "mˈi",
    must: "mˈʌst",
    my: "mˈI",
    of: "ˈʌv",
    on: "ˈɔn",
    or: "ˈɔɹ",
    our: "ˈWəɹ",
    shall: "ʃˈæl",
    she: "ʃˈi",
    should: "ʃˈʊd",
    so: "sˈO",
    some: "sˈʌm",
    than: "ðˈæn",
    that: "ðˈæt",
    the: "ðˈʌ",
    their: "ðˈɛɹ",
    them: "ðˈɛm",
    there: "ðˈɛɹ",
    they: "ðˈA",
    this: "ðˈɪs",
    to: "tˈu",
    up: "ˈʌp",
    us: "ˈʌs",
    was: "wˈʌz",
    we: "wˈi",
    were: "wˈɜɹ",
    what: "wˈʌt",
    when: "wˈɛn",
    where: "wˈɛɹ",
    which: "wˈɪʧ",
    who: "hˈu",
    will: "wˈɪl",
    with: "wˈɪð",
    would: "wˈʊd",
    you: "jˈu",
    your: "jˈʊɹ"
};

const QUOTED_LITTLE_WORD_PATTERN = new RegExp(`"(${LITTLE_WORDS.join("|")})"`, "gi");

export function formatLocalVoiceText(text: string) {
    text = text.replace(/\(x\^2\)\/4p\b/g, "X squared over four P");
    text = text.replace(/\(C5H5\)2\b/g, "open parenthesis C 5 H 5 close parenthesis 2");
    text = text.replace(/\b(\d+)x(?= \+ )/g, "$1 X");
    text = text.replace(/\b42Rr\b/g, "42 capital R lowercase R");
    text = text.replace(/\bmc2\b/g, "M.C squared");
    text = text.replace(/\bmv2\b/g, "M.V squared");
    text = text.replace(/(?:\(4\/3\)|\b4\/3 x )pi ?r3\b/g, "4 thirds pi R cubed");
    text = text.replace(/\by2 ?= ?2px\b/g, "Y squared equals 2 P X");
    text = text.replace(
        /\(([xy]) ([+-]) (\d+)\)2\b/gi,
        (_, variable: string, sign: string, value: string) => `(${variable} ${sign === "+" ? "plus" : "minus"} ${value}) squared`
    );
    // "TiCl4" sounds like "tickle four" unless each letter is separate. keep numbers like the 15 in C10H15NO together
    text = text.replace(/\b(?:AuH2O|C4H8Cl2S|C10H15NO|CaCO3|CaSO4|CHCl3|Cu2S|Fe2O3|FePO4|FeTiO3|SiO2|SnF2|TiCl4)\b/g, formula =>
        formula.replace(/[a-z]+/gi, letters => Array.from(letters.toUpperCase()).join(".")).replace(/(?<=\d)(?=[A-Z])|(?<=[A-Z])(?=\d)/g, " ")
    );
    text = text.replace(/\b(\d+)-([A-Z])s\b/g, "$1 $2's");
    text = text.replace(/\bM&Ms\b/g, "M and M's");
    text = text.replace(NAME_PATTERN, name => NAMES[name] ?? name);
    text = text.replace(/\*/g, "");
    text = text.replace(/\baka\b/gi, "A.K.A");

    // the voice doesn't know that this is an abbreviation once "Mr" has been replaced with its phonemes, so it would stop there like it's the end of a sentence
    text = text.replace(/\b(Mrs?)\. /g, "$1 ");

    text = text.replace(/\bw\/o(?:ut)?\b ?/g, "without ");
    text = text.replace(/\bw\/ ?(?=[\w"'$])/g, "with ");

    // sounds that people make
    text = text.replace(/\bBzz+t\b/gi, "buzz");
    text = text.replace(/\bGrrr+\b/gi, "growl");
    text = text.replace(/\b(?:Bl(?:bl)*-){2,}Bl(?:bl)*\b/gi, "blah blah blah");
    text = text.replace(/\b(?:Ps-){2,}ps\b/gi, "psst");
    text = text.replace(/\bMmgh-mm-mm\b/gi, "Mmm");
    text = text.replace(/\bm{5,}\b|\bm'm\b/gi, "Mmm");
    text = text.replace(/\bs+h{2,}\b/gi, "shush");
    text = text.replace(/\bbr{2,}\b/gi, "burr");
    text = text.replace(/\btsk\b/gi, "tisk");
    text = text.replace(/\bgr{2,}l(s?)\b/gi, "girl$1");

    text = text.replace(/\bWW ?(III|II|I)\b/gi, (_, numeral: string) => `World War ${numeral.length}`);
    text = text.replace(/\bWWs(?= [IVX])/g, "World Wars");
    // keep the president's name out of the Roman numerals, even when it's in all caps
    text = text.replace(/(?<=\b(?:President|Premier|Chairman) )XI\b|\bXI(?= Jinping\b)/gi, "Xi");
    text = text.replace(/\b([Cc]lass) ([IVXL]+)-([IVXL]+)\b/g, "$1 $2 to $3");
    text = text.replace(/(?<=\ban )IV\b|\bIV(?= (?:drip|line|bag|fluid|pole)s?\b)/gi, "I.V");
    // a year followed by just a numeral, like "1914: XV". "1995: I..." could be a title or a quote
    text = text.replace(/(?<=^\d{4}: )[IVX]{2,}$|^[IVX]{2,}(?=: )/g, numeral => String(parseRomanNumeral(numeral)));
    text = speakRomanNumeralLists(text);
    text = speakRomanNumerals(text);
    text = speakLowercaseRomanNumerals(text);

    // "John McCain (III)", and "his father, the III"
    text = text.replace(
        /(?<=\b[Tt]he (?:last )?)(IV|VI|XI|XIII)(?= (?:of (?:his|this) name|king of this name|& last pope|to serve as)\b)/g,
        numeral => ORDINALS[parseRomanNumeral(numeral)] ?? numeral
    );
    text = text.replace(/(\w )\(([IVXL]{2,})\)|\b(the )(III?|IV|VIII?)\b/g, (match, name = "", numeral = "", article = "", ordinal = "") => {
        const word = ORDINALS[parseRomanNumeral(numeral || ordinal)];
        return word ? `${name ? `${name}the ` : article}${word}` : match;
    });

    // these can't be anything else, but the clue might be about the numerals themselves
    if (!/numeral/i.test(text)) {
        text = text.replace(
            /\b(III?|VIII?|XI{2,3}|XIV|XVI{1,3}|XX(?:I{1,3}|IV|VI{0,3}|IX)|LI{2,3}|(?<=Bowl )LIV|LVI{1,3}|LIX)\b(?!\.\w)/g,
            numeral => `${parseRomanNumeral(numeral)}`
        );
    }

    // "dr. seuss", and "Martin Luther King Jr."
    // but "this London st." is a street
    text = text.replace(/(?<!\b[A-Z]\w* )\b(dr|mrs?|ms|mt|st)\. (?=[a-z&])/g, (_, title: string) => `${TITLES[title]} `);
    text = text.replace(/\b([JS]r|[js]r)\.?(?![\w'])/g, (_, title: string) => TITLES[title.toLowerCase()] ?? title);

    // "LeBron" loses its first letter unless it's spelled "Lebron"
    text = text.replace(/\b(Le|De|La|Di|Du)([A-Z])(?=[a-z])/g, (_, prefix: string, letter: string) => prefix + letter.toLowerCase());

    text = text.replace(/\bAT&T\b/g, "A.T. and T");
    text = text.replace(/\bSt\.?(\)?) (?=[A-Z]|this\b)/g, "Saint$1 ");
    text = text.replace(/\bSt\.?-(?=[A-Z])/g, "Saint-");
    text = text.replace(/(?:\b[Nn]o\. ?|#)(?=\d)/g, "number ");
    text = text.replace(/#([A-Za-z]+)(?=\d{4}\b)/g, "#$1 ");
    text = text.replace(/#(?=[A-Za-z])/g, "hashtag ");

    // "6'8"
    text = text.replace(/\b(\d)'(\d|1[01])\b/g, "$1 foot $2");
    text = text.replace(/(\d ?)([AP])M\b/g, "$1$2.M");

    // read the date before the fractions pass can turn "7/3/76" into a fraction. the clue may be from any century
    text = text.replace(/\bb (?=\d{1,2}\/\d{1,2}\/\d{2}\b)/g, "born ");
    text = text.replace(
        /(?<![\d/-])\b(0?[1-9]|1[0-2])([/-])(0?[1-9]|[12]\d|3[01])\2(\d{2}|\d{4})\b(?![/-]\d)/g,
        (date, month: string, separator: string, day: string, year: string, offset: number) => {
            // "on 8-3-87", but leave a bowling split or a sequence like "8-9-10" alone
            if (separator === "-" && year.length === 2 && !/\bon $/i.test(text.slice(0, offset))) {
                return date;
            }
            const spokenYear = year === "00" ? "2000" : year.length === 2 ? `'${year}` : year;
            return `${MONTHS[Number(month) - 1]} ${Number(day)}, ${spokenYear}`;
        }
    );

    // "July 4" is the fourth, but leave years, ranges and dates like "July 4th" alone
    text = text.replace(
        /\b(January|February|March|April|May|June|July|August|September|October|November|December) ([12]\d|3[01]|[1-9])\b(?![.,:/-]\d| ever\b)/gi,
        (date, month: string, day: string, offset: number) =>
            text.startsWith("'s", offset + date.length) ? `${month} ${ORDINALS[Number(day)]}` : date + getOrdinalSuffix(day)
    );

    text = text.replace(/\b16ths\b/g, "sixteenths");
    text = text.replace(/\b(\d+)pk\b/g, "$1 P.K");

    // times: "7:30" -> "7 30", "7:05" -> "7 oh 5", "7:00" -> "7"
    text = text.replace(/\bthis:00\b/g, "this o'clock");
    text = text.replace(/\b(\d{1,2});(?=[0-5]\d\b)/g, "$1:");
    text = text.replace(/\b(\d{1,2}):([0-5])(\d)\b/g, (_, hour: string, tens: string, ones: string) => {
        if (tens === "0") {
            return ones === "0" ? hour : `${hour} oh ${ones}`;
        }

        return `${hour} ${tens}${ones}`;
    });

    // everything else is a bible verse or a finish time: "Genesis 1:3" -> "Genesis 1 3"
    text = text.replace(/(\d):(?=\d)/g, "$1 ");

    text = speakFractions(text);
    text = speakPrices(text);

    // "4x4", and "the class of '05"
    text = text.replace(/(?<=\b\d+)x(?=\d+\b)/g, " by ");
    text = text.replace(/(?<![\w])'0([1-9])\b/g, "oh $1");
    text = text.replace(/(?<![\d,.-])\b007\b(?!-)/g, "double oh 7");

    // the emergency number, unless it's the car
    const isCar = /\b(?:porsche|carrera|speedster|spyder|\w*maker)\b/i.test(text);
    text = text.replace(/(?<!\b(?:in|by|of|to|year|since|until|about|around|circa|a\.d\.) |[\d$,.-])\b911\b(?![\d,.-]?\d| [ab]\.)/gi, isCar ? "9 11" : "9 1 1");

    // "1914-1918" -> "1914 to 1918", but leave things that aren't a pair of numbers alone, like phone numbers
    text = text.replace(/(?<![\d-])(\d{1,4})-(\d{1,4})(?![\d-])/g, "$1 to $2");

    text = text.replace(UNIT_PATTERN, (_, digit: string, unit: string) => `${digit} ${UNITS[unit]}`);
    text = text.replace(/ ?=+ ?/g, " equals ");

    // this has to be after the units, so that they're already words
    text = text.replace(/\b(?!([A-Z])-\1-\1\b)(?:[A-Z]-){2,}[A-Z]\b/g, spelling => spelling.replaceAll("-", "."));
    text = speakInitialsWithNumbers(text);
    text = speakInitials(text);

    // except for these, because nothing else should touch the phonemes
    text = speakPronunciations(text);

    // "A&E" isn't "a and E"
    text = text.replace(/(?<![\w.'&])A ?& ?(?=[A-Z]\b)/g, "ˈA & ");
    text = text.replace(/(?<=\b[Tt]he )A(?= (?:in|of)\b)/g, "ˈA");

    // the only quotes left are around little words. the voice slows down for them too
    return text.replace(QUOTED_LITTLE_WORD_PATTERN, (_, word: string) => `“${CLEAR_LITTLE_WORDS[word.toLowerCase() as LittleWord]}”`);
}
