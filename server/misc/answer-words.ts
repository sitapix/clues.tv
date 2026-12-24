// the vocabulary that our answer checker knows about. there's no logic in here, so it's safe to add to any of these lists

const toSet = (words: string) => new Set(words.trim().split(/\s+/));

export const FILLER_WORDS = toSet("a an the of and n jr sr");

export const NUMBER_WORDS: Record<string, number> = {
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

export const NUMBER_SCALES: Record<string, number> = { hundred: 100, thousand: 1000, million: 1_000_000, billion: 1_000_000_000 };

export const DECADES: Record<string, string> = {
    twenties: "20s",
    thirties: "30s",
    forties: "40s",
    fifties: "50s",
    sixties: "60s",
    seventies: "70s",
    eighties: "80s",
    nineties: "90s"
};

// different ways to say the same amount
export const FRACTIONS = [
    new Set(["1 2", "half", "a half", "one half", "1 half"]),
    new Set(["1 3", "a third", "one third"]),
    new Set(["2 3", "two thirds"]),
    new Set(["1 4", "a quarter", "one quarter", "a fourth", "one fourth"]),
    new Set(["3 4", "three quarters", "three fourths"])
];

// only when they're next to a day (i.e. "jan 6"), because some of these are also words or names
export const MONTH_ABBREVIATIONS: Record<string, string> = {
    jan: "january",
    feb: "february",
    mar: "march",
    apr: "april",
    jun: "june",
    jul: "july",
    aug: "august",
    sep: "september",
    sept: "september",
    oct: "october",
    nov: "november",
    dec: "december"
};

export const ROMAN_NUMERALS: Record<string, number> = {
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

// these are usually just letters, unless they're at the very end (i.e. "World War I")
export const SINGLE_LETTER_ROMAN_NUMERALS: Record<string, number> = { i: 1, v: 5, x: 10 };

export const WORD_ABBREVIATIONS: Record<string, string> = {
    mt: "mount",
    ft: "fort",
    dr: "doctor",
    mr: "mister",
    prof: "professor",
    xmas: "christmas",
    vs: "versus",
    dept: "department",
    ave: "avenue",
    blvd: "boulevard",
    hwy: "highway",
    rd: "road",
    univ: "university",
    bros: "brothers",
    tv: "television",
    chevy: "chevrolet",
    vw: "volkswagen",
    bbq: "barbecue"
};

// everything else just has an "s" on the end, more or less
export const IRREGULAR_PLURALS: Record<string, string> = {
    antennae: "antenna",
    bacteria: "bacterium",
    cacti: "cactus",
    children: "child",
    feet: "foot",
    foci: "focus",
    fungi: "fungus",
    geese: "goose",
    hippopotami: "hippopotamus",
    lice: "louse",
    loaves: "loaf",
    men: "man",
    mice: "mouse",
    nuclei: "nucleus",
    octopi: "octopus",
    oxen: "ox",
    radii: "radius",
    stimuli: "stimulus",
    teeth: "tooth",
    vertebrae: "vertebra",
    women: "woman"
};

// there's more than one right way to spell these. everything else is close enough to count as a typo, or follows a pattern (i.e. "colour")
export const WORD_SPELLINGS: Record<string, string> = {
    axe: "ax",
    barbeque: "barbecue",
    cesarean: "caesarean",
    chanukah: "hanukkah",
    chanukkah: "hanukkah",
    donut: "doughnut",
    donuts: "doughnuts",
    draught: "draft",
    draughts: "drafts",
    foetus: "fetus",
    jewellery: "jewelry",
    kerb: "curb",
    manoeuvre: "maneuver",
    mohammad: "muhammad",
    mohammed: "muhammad",
    moslem: "muslim",
    moslems: "muslims",
    mould: "mold",
    oestrogen: "estrogen",
    plough: "plow",
    pyjamas: "pajamas",
    quran: "koran",
    tsar: "czar",
    tsars: "czars",
    whisky: "whiskey",
    yoghurt: "yogurt"
};

interface Award {
    nickname: string;
    fullNames?: string[];
    // it's never anything else, even without "the" or "award" next to it. "Oscar" might be a grouch, and "Pulitzer" might be Joseph
    isUnique?: boolean;
}

// what people really call them. anything like "the Webbys" already works by itself
export const AWARDS: Award[] = [
    { nickname: "oscar", fullNames: ["academy award"] },
    { nickname: "emmy", isUnique: true },
    { nickname: "grammy", isUnique: true },
    { nickname: "tony", fullNames: ["antoinette perry award"] },
    { nickname: "golden globe", isUnique: true },
    { nickname: "cma", fullNames: ["country music association award"] },
    { nickname: "acm", fullNames: ["academy of country music award"] },
    { nickname: "vma", fullNames: ["video music award", "mtv video music award", "mtv music video award", "mtv vma"] },
    { nickname: "ama", fullNames: ["american music award"] },
    { nickname: "sag", fullNames: ["screen actors guild award"] },
    { nickname: "bafta", fullNames: ["british academy film award"], isUnique: true },
    { nickname: "razzie", fullNames: ["golden raspberry award"], isUnique: true },
    { nickname: "espy", isUnique: true },
    { nickname: "peoples choice" },
    { nickname: "kids choice" },
    { nickname: "cy young" },
    { nickname: "heisman" },
    { nickname: "newbery" },
    { nickname: "caldecott" },
    { nickname: "pulitzer" },
    { nickname: "nobel" },
    { nickname: "pritzker" },
    { nickname: "booker", fullNames: ["man booker prize"] }
];

// only when they're the entire answer. "Captain America" isn't a country.
// longer initials already work by themselves (i.e. "kfc"), but there are too many things that two letters could stand for
export const ANSWER_ABBREVIATIONS: Record<string, string> = {
    us: "united states",
    usa: "united states",
    america: "united states",
    "united states america": "united states",
    uk: "united kingdom",
    uae: "united arab emirates",
    ussr: "soviet union",
    un: "united nations",
    eu: "european union",
    la: "los angeles",
    ny: "new york",
    nyc: "new york city",
    dc: "washington dc",
    ww1: "world war 1",
    wwi: "world war 1",
    ww2: "world war 2",
    wwii: "world war 2",
    tv: "television",
    jfk: "john f kennedy",
    rfk: "robert f kennedy",
    fdr: "franklin d roosevelt",
    lbj: "lyndon b johnson",
    mlk: "martin luther king",
    xmas: "christmas",
    feb: "february",
    apr: "april",
    aug: "august",
    sep: "september",
    sept: "september",
    oct: "october",
    nov: "november",
    dec: "december",
    ge: "general electric",
    gm: "general motors",
    hp: "hewlett packard",
    // these are one word, so that they don't match anyone else with the same last name
    jj: "johnsonjohnson",
    pg: "proctergamble",
    bk: "burger king",
    dq: "dairy queen",
    ai: "artificial intelligence",
    vr: "virtual reality",
    ac: "air conditioning",
    iq: "intelligence quotient",
    cd: "compact disc",
    dj: "disc jockey",
    vp: "vice president",
    aa: "alcoholics anonymous",
    nz: "new zealand",
    hk: "hong kong",
    pr: "puerto rico",
    bc: "british columbia",
    sf: "san francisco",
    nc: "north carolina",
    sc: "south carolina",
    nd: "north dakota",
    sd: "south dakota",
    nh: "new hampshire",
    nj: "new jersey",
    nm: "new mexico",
    ri: "rhode island",
    wv: "west virginia"
};

export const PERSON_CLUE =
    /\b(he|she|his|her|hers|him|himself|herself|man|woman|actor|actress|author|president|singer|poet|composer|king|queen|playwright|novelist|scientist|inventor|explorer|general|senator|painter|artist|director|philosopher)\b/;

// the end of a last name that has more than one word in it (i.e. "van Gogh")
export const SURNAME_PARTICLES = toSet("van von der den da de del della di du la le el al bin ibn ter st saint");

// too many famous people have these for the last name to be enough
export const SHARED_SURNAMES = toSet(`
    adams allen antony armstrong barrymore berry brady bronte brown browning buffett bunyan burns burroughs bush carson chamberlain clinton
    collins cooper dole douglas fonda ford franklin gandhi harrison henry hughes jackson james johnson jones joplin king lee lewis marlowe
    marshall martin marx mccarthy miller monroe moore morrison obama parker penn peron perry potter rice rockefeller rogers roosevelt sawyer
    sheen shelley shepard simon smith stevenson stewart strauss swift taylor thomas turner wallace webster wilder williams wilson wolfe
    wright
`);

// for these, even the first and last name together aren't enough. there are two President George Bushes, and two President John Adamses
export const SHARED_FULL_NAMES = toSet("adams bush");

// nobody needs to say these again if the clue already did (i.e. "this river")
export const PLACE_NOUNS = toSet("river sea ocean desert mountains canal strait peninsula bay lake");

export const STATES_AND_COUNTRIES = new Set(
    `alabama,alaska,arizona,arkansas,california,colorado,connecticut,delaware,florida,georgia,hawaii,idaho,illinois,indiana,iowa,kansas,kentucky,
    louisiana,maine,maryland,massachusetts,michigan,minnesota,mississippi,missouri,montana,nebraska,nevada,new hampshire,new jersey,new mexico,
    new york,north carolina,north dakota,ohio,oklahoma,oregon,pennsylvania,rhode island,south carolina,south dakota,tennessee,texas,utah,vermont,
    virginia,washington,west virginia,wisconsin,wyoming,australia,austria,belgium,brazil,canada,china,egypt,england,france,germany,greece,india,
    ireland,israel,italy,japan,mexico,ontario,poland,quebec,russia,scotland,spain,sweden,switzerland,turkey,wales,afghanistan,alberta,argentina,
    bolivia,british columbia,chile,colombia,croatia,cuba,czech republic,denmark,ecuador,ethiopia,finland,hungary,iceland,indonesia,iran,iraq,kenya,
    lebanon,liberia,malaysia,manitoba,morocco,nepal,netherlands,new zealand,nicaragua,nigeria,north korea,northern ireland,norway,nova scotia,pakistan,
    paraguay,peru,philippines,portugal,puerto rico,romania,saudi arabia,south africa,south korea,sudan,syria,thailand,ukraine,uruguay,venezuela,
    vietnam`.split(/,\s*/)
);

// there's more than one of these, so the name of the city isn't enough
export const SHARED_CITIES = new Set(
    `alexandria,athens,aurora,berlin,bethlehem,birmingham,bloomington,cairo,cambridge,charleston,columbia,columbus,dover,dublin,florence,geneva,
    georgetown,glendale,granada,hollywood,jackson,kansas city,lima,lincoln,london,manchester,melbourne,milan,moscow,naples,newport,odessa,oxford,
    paris,pasadena,perth,portland,rochester,rome,springfield,st petersburg,toledo,valencia,venice,vienna,warsaw,washington,wilmington`.split(/,\s*/)
);

// "island" isn't Rhode's last name
export const GENERIC_NOUNS = toSet(`
    airport avenue awards battle bay beach book bowl building bridge canal castle cat church city club company country county cup day desert dog empire
    falls fever forest fort gambit game gate gulf hall house island islands isles kingdom lake land law league march monument mountain mountains museum ocean
    palace park park pass party peninsula prize river road republic revolution school sea square state states street team theater theory tower town
    treaty tree union university valley virus wall war wars
`);

// nobody needs to hear the rest of their name
export const MONONYMS = toSet(`
    adele aristotle beyonce bjork buddha caligula cher cleopatra confucius dante donatello elvis enya galileo liberace madonna michelangelo
    moby napoleon nefertiti oprah pele plato pocahontas raphael rembrandt rihanna sacagawea shakira socrates tutankhamun voltaire
`);

// everything that people write after (or before) a number. the first one is how they're written in most answers
export const UNITS = [
    "percent % pct",
    "dollars $ dollar bucks buck",
    "cents cent ¢",
    "feet ft foot",
    "inches in inch",
    "yards yds yd yard",
    "miles mi mile",
    "miles_per_hour mph miles_an_hour",
    "pounds lbs lb pound",
    "ounces oz ounce",
    "degrees degree deg",
    "seconds sec secs second",
    "minutes min mins minute",
    "hours hrs hr hour",
    "years yrs yr year"
].map(names => names.split(" ").map(name => name.replaceAll("_", " ")));

// "Truth or Dare" isn't a choice between two answers, unlike "Kenya or Tanzania"
export const EXPRESSION_WORDS =
    /\b(?:not?|never|it|die|dare|daredevil|death|alive|dead|treat|trick|consequences|nothing|deal|fight|liberty|high water|crispy|plastic|wrong|worse|swim|crook|nay|highway|poor|briefs|tails|egg|stick|rain|leave|lose|lender|glenda)\b/i;

// if an answer starts with one of these, it's probably a person
export const FIRST_NAMES = toSet(`
    aaron abe abel abigail abner abraham adam adlai adolf adolph adrien agatha akira al alan alben albert alberto aldous alec aleksandr
    alessandro alex alexander alexandre alexis alf alfred alice alison allan allen alvin amanda ambrose amelia amerigo amy anais anders andre
    andrea andrei andres andrew andy angela angelina anita ann anna anne annie annika ansel anthony antoine anton antonin antonio anwar archie
    aretha arianna aristotle arnold art arthur ashley audrey auguste augusto augustus ayn babe barack barbara barney barry beatrix bela ben
    benazir benedict benito benjamin benny bernard bernardo bernie bert bessie beth betsy bette betty beverly bill billie billy blaise blake bob
    bobby bonnie booker boris brad bram brandon bret brett brian bruce bruno bryan buckminster bud buddy bugsy burt buster buzz byron calvin
    cameron camille candace carl carlos carly carmen carol carolus carrie carroll carson cary casey catherine cecil cesar charles charlie
    charlotte che chelsea cheryl chester chris christian christina christine christopher chuck cindy claire clara clarence clark claude claudia
    clement clifford clint clive clyde coco colin colleen colson conan condoleezza connie conrad constantin corazon cordell cormac cornelius
    craig curt cyrus dag dale dalton dan dana daniel danielle danny darius darryl daryl dashiell dave david davy dean debbie deborah demi dennis
    denzel derek desmond dewitt dian diana diane dianne dick diego dirk dizzy dmitri dolly dominique don donald donna doris dorothy doug douglas
    drew duke duncan dwight dylan ebenezer ed eddie edgar edith edmond edmund edna edouard edvard edward edwin eero elaine elbridge eleanor
    elena eli elias elie eliot elisha eliza elizabeth ella ellen elton emile emiliano emily emma emmett enrico eric erica erich erik erin erle
    erma ernest ernesto ernie ernst erwin ethan ethel eugene eva evan evelyn everett ezra fannie fanny federico felix ferdinand fernando fidel
    florence forrest frances francis francisco francois frank frankie franklin franz fred freddie freddy frederic frederick frida friedrich
    fulgencio fyodor gabby gabriel gabrielle gail gamal garry gary gene geoffrey georg george georges gerald geraldine gerard gerardus gerry
    gertrude giacomo gian gianni gilbert gioacchino gioachino giorgio giovanni giuseppe glen glenn gloria golda gordon grace graham greg gregg
    gregor gregory greta gretchen grover guglielmo gustav gustave gutzon guy gwen haile hakeem hal halle hank hannibal hans harold harper
    harriet harrison harry harvey hector heinrich helen helmut henri henrik henry herb herbert hercule herman hermann hernando hideki hieronymus
    hilary hillary homer honore horace horatio hosni howard hubert huey hugh hugo humphrey ian ida igor immanuel indira ingmar ingrid ira irene
    irving isaac isabel isak itzhak ivan izaak jack jackie jacob jacqueline jacques jake james jamie jan jane janet janis jared jason jasper
    jawaharlal jay jean jeane jeff jeffrey jenna jennifer jenny jeremy jerome jerry jesse jessica jhumpa jill jim jimi jimmy joan joe joel joey
    johann johannes john johnny jomo jon jonas jonathan jose josef joseph josephine josh joyce juan judith judy jules julia julian julie
    juliette julius justin kamala karen karl kate katharine katherine kathryn kathy katie keith kelly kemal ken kenneth kenny kevin kiefer kim
    kirk kit kobe kofi konrad konstantin kris kristen kristin kurt lance langston larry laura lauren laurence lawrence lech lee leif leland lena
    leo leon leona leonard leonardo leonid leopold les leslie lester levi lew lewis lillian linda lindsey linus lionel lisa liv liz lizzie lloyd
    lorenz loretta lorraine lou louis louisa louise luciano lucille lucy ludwig luke luther lyndon madeleine mae maggie mahatma malcolm manuel
    mao marc marcel marco marcus margaret margot maria marie marilyn mario marion marjorie mark marlon marshall martha martin marty marvin mary
    mathew matt matthew maureen maurice max maya medgar meg meghan mel melissa melvil melvin menachem meredith meriwether meryl mia michael
    michelle mickey miguel mike mikhail miles millard milton minnie miranda mitch mitt mohandas molly morgan moses moshe muammar muhammad nancy
    naomi nat natalie nathan nathanael nathaniel neil nellie nelson neville niccolo nicholas nick nicolas nicolaus nicole niels nikita nikki
    nikola noah noel nora norm norma norman octavia octavio ogden oliver olivia omar orrin orson orville oscar oskar otto owen paavo pablo pam
    pat patricia patrick patsy patti patty paul paula pearl pedro peggy percy perry pete peter phil philip phoebe phyllis pierre piet pieter
    placido pontius pyotr rabbie rachel rafael rainer ralph randy raoul ray raymond reese reggie rene renee richard richie rick ricky ringo rita
    roald rob robbie robert roberto robin rocky rod rodney roger roland ron ronald ronnie rosa rosalind rosalynn rosemary ross roy ruby rudolf
    rudolph rudy rudyard rupert russ russell ruth rutherford ryan saddam sally salman salvador sam samantha sammy samuel sandra sara sarah sasha
    saul scarlett scott sean sebastian serena sergei sergey sergio seth shannon sharon shawn shelley sheryl shirley sid sidney sigmund simon
    simone sinclair sofia solomon somerset sonia sophia spencer spike spiro stan stanley stella stephen stephenie steve steven stevie stieg
    stonewall strom stuart sue sully susan suzanne sylvia tammy taylor ted teddy tennessee tenzing teresa terry theodore thomas thornton
    thurgood tiger tim timothy tina tom tommy toni tony tracy travis troy truman ty tycho tyler ulysses umberto upton ursula usain valentina
    valerie vanessa vasco venus veronica victor victoria vidkun vijay vince vincent vincente virgil virginia vitus vladimir wallace wallis wally
    walt walter warren washington wayne wendy werner wes wilhelm will willa william willie willy wilt winnie winslow winston wolfgang woodrow
    woody wyatt yakov yasser yitzhak yoko yuri zachary zane zebulon zora
`);

// each line is one name
export const NICKNAMES = [
    "abraham abe",
    "alexander alex",
    "andrew andy",
    "anthony tony",
    "benjamin ben",
    "charles charlie chuck",
    "christopher chris",
    "daniel dan danny",
    "david dave",
    "donald don",
    "edward ed eddie ted",
    "elizabeth liz beth",
    "franklin frank",
    "frederick fred",
    "gerald gerry jerry",
    "james jim jimmy",
    "john johnny jack",
    "joseph joe",
    "katherine catherine kate",
    "lawrence larry",
    "leonard leo",
    "margaret maggie",
    "matthew matt",
    "michael mike",
    "nicholas nick",
    "richard dick rick",
    "robert bob bobby rob",
    "ronald ron",
    "samuel sam",
    "stephen steven steve",
    "theodore teddy ted",
    "thomas tom",
    "timothy tim",
    "walter walt",
    "william bill billy will"
].map(toSet);
