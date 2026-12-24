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

// two names for (about) the same thing, where either one is enough. "sink or swim" is written the same way, so these can't be guessed
export const EITHER_ANSWERS = new Set([
    "add or augment",
    "archaeology or paleontology",
    "archers or bowmen",
    "cabinetmaking or furniture making",
    "cafe or restaurant",
    "canine teeth or eye teeth",
    "capital punishment or the death penalty",
    "circular or round",
    "claw or talon",
    "cosmos or universe",
    "cryptology or cryptography",
    "cubs or kits",
    "decorator or designer",
    "dinner or supper",
    "drones or males",
    "duck-billed platypus or echidna",
    "dwarfs or dwarves",
    "engines or motors",
    "flags or banners",
    "flinch or cringe",
    "fluting or crimping",
    "food or meals",
    "heliotropism or phototropism",
    "intoxicated or inebriated",
    "laughing gas or nitrous oxide",
    "manatee or sea cow",
    "marionettes or string puppets",
    "mobile home or trailer",
    "mollusks or crustaceans",
    "novocaine or procaine",
    "oil or petroleum",
    "palmistry or palm reading",
    "pesticides or insecticides",
    "puma or mountain lion",
    "rabbit or hare",
    "reindeer or caribou",
    "rooster or cock",
    "scripts or screenplays",
    "senior or elder care",
    "sheath or scabbard",
    "suntan lotion or sunscreen",
    "ventral or abdominal",
    "wheel or helm"
]);

// if an answer starts with one of these, it's probably a person
export const FIRST_NAMES = toSet(`
    aaron abby abe abel abigail abner abraham adam adele adlai adolf adolph adrian adrien agatha agnes aimee akira al alan alben albert alberto
    aldo aldous alec alejandro aleksandr alessandro alex alexander alexandre alexei alexis alf alfred alice alicia alison allan allen allison
    alvin amadeo amanda ambrose amedeo amelia amerigo ami amy anais anatoly anders andre andrea andreas andrei andres andrew andy angela angelina
    angie anita ann anna anne annette annie annika ansel anthony antoine anton antonia antonin antonio anwar aram archie aretha arianna ariel
    aristotle arlene armand arnold art arthur artie arturo ashley audrey auguste augusto augustus ava ayn babe barack barbara barbra barnaby
    barney barry bart bartolomeo bea beatrice beatrix becky bela belinda bella ben benazir benedict benito benjamin benny bernadette bernard
    bernardo bernie bert bertrand bess bessie beth betsy bette betty beverly bill billie billy blaise blake bob bobbi bobbie bobby bonnie booker
    boris brad bram brandi brandon brenda brent bret brett brian bridget brigitte brittany brooke bruce bruno bryan bryce buckminster bud buddy
    bugsy burt buster buzz byron calvin cameron camille candace candice carl carlo carlos carly carmen carol carole caroline carolus carolyn
    carrie carroll carson cary casey caspar catherine cathy cecil celia cesar chaim charles charlie charlize charlotte che chelsea cheryl chester
    chet chris christiaan christian christina christine christoph christopher christy chuck chynna cindy claire clara clarence clark claude
    claudia clement clifford clifton clint clive clyde coco cody cole colin colleen colson conan condoleezza connie conrad constantin corazon
    cordell coretta cormac cornelius cory courtney craig cris cristina curt curtis cynthia cyrus dag dale dalton damon dan dana daniel danielle
    danny darius darrell darren darryl daryl dashiell dave davey david davy dean deb debbie debi deborah debra del demi denis denise dennis denny
    denzel derek desi desmond dewitt dian diana diane dianne dick diego dina dinah dirk dizzy django dmitri dobie dolly dominic dominick
    dominique don donald donna donnie donny doris dorothea dorothy doug douglas doyle drew duke duncan dustin dwight dylan ebenezer ed edd eddie
    eddy edgar edie edith edmond edmund edna edouard edvard edward edwin eero efrem eileen elaine elbridge eleanor elena eli elias elie elihu
    elinor eliot elisabeth elisha eliza elizabeth ella ellen ellery ellie elliot elliott elmer elton emil emile emilia emiliano emilio emily emma
    emmanuel emmett enrico eric erica erich erik erin erle erma ernest ernesto ernie ernst errol erwin estelle esther ethan ethel etta eugene
    eunice eva evan evelyn everett ezra fannie fanny farrah fay faye federico felix ferdinand fernando fidel flo florence florenz forrest fran
    frances francis francisco francois frank frankie franklin frans franz fred freddie freddy frederic frederick fredric frida friedrich fritz
    fulgencio fyodor gabby gabriel gabriela gabrielle gail gamal garry garth gary gavin gene geoffrey georg george georges gerald geraldine
    gerard gerardus gerhard gerry gertrude giacomo gian gianni gilbert gilda giles gillian gina ginger gioacchino gioachino giorgio giovanni
    giuseppe gladys glen glenn gloria golda gordie gordon grace gracie graham greg gregg gregor gregory greta gretchen grover guglielmo gunter
    gus gustav gustave gutzon guy gwen haile hakeem hal halle hank hannah hannibal hans harlan harmon harold harper harriet harrison harry harvey
    hayden heather hector hedda heidi heinrich helen helmut henri henrik henry herb herbert hercule herman hermann hernando herve hideki
    hieronymus hilary hillary homer honore horace horatio hosni howard howie hubert huey hugh hugo hume humphrey ian ida iggy igor ike imelda
    immanuel indira ingmar ingrid inigo ira irene irving irwin isaac isabel isabelle isak itzhak ivan ivana izaak jack jackie jaclyn jacob
    jacqueline jacques jaime jake jakob james jamie jan jane janet janice janis jared jascha jason jasper jawaharlal jay jayne jean jeane
    jeanette jeanne jeannette jeb jeff jeffrey jenna jennie jennifer jenny jeremy jerome jerry jerzy jesse jessica jhumpa jill jim jimi jimmie
    jimmy joan joanna joanne jock jodie joe joel joey johan johann johannes john johnnie johnny jomo jon jonas jonathan joni jorge jose josef
    joseph josephine josh josiah joyce juan judd judi judith judy jules julia julian julianne julie juliette julius justin kamala karen karl kate
    katharine katherine kathleen kathryn kathy katie katy keanu keenan keith kelly kemal ken kendrick kenneth kenny kerri kevin kiefer kieran kim
    kirk kirsten kit klaus knute kobe kofi konrad konstantin kris kristen kristi kristin kurt kyle kylie lamont lana lance langston larry lars
    laura lauren laurence laurent laurie lawrence lea leah lech lee leif leland len lena lenny leo leon leona leonard leonardo leonid leontyne
    leopold les lesley leslie lester levi lew lewis liam lilian lillian lilly linda lindsey linus lionel lisa liv liz liza lizzie lloyd lois loni
    lorenz lorenzo loretta lori lorne lorraine lou louis louisa louise luc luci luciano lucille lucy ludwig luigi luis lukas luke luther lyle
    lynda lyndon lynn lynne madeleine mae maggie mahatma mahmoud malcolm mandy manfred manny manuel mao marc marcel marcia marco marcus margaret
    margo margot maria marianne marie mariel marilyn mario marion marjorie mark markus marla marlon marsha marshall martha martin martina marty
    marvin mary mathew matt matthew maureen maurice maury max maximilian maya medgar meg megan meghan mel melanie melinda melissa melvil melvin
    menachem meredith meriwether meryl meyer mia michael michel michele michelle mick mickey micky miguel mike mikhail miles miley millard milo
    milton mimi minnie miranda miriam mitch mitt mohandas molly monica morgan moses moshe muammar muhammad nadia nancy naomi nat natalie natasha
    nate nathan nathanael nathaniel neal ned neil nell nellie nelson neville niall niccolo nicholas nick nicki nicola nicolas nicolaus nicole
    nicolette niels nigel nikita nikki nikola nikolai nina noah noam noel nolan nora norbert norm norma norman octavia octavio ogden oleg oliver
    olivia olof olympia omar oral orrin orson orville oscar oskar otto owen paavo pablo paloma pam pamela pat patrice patricia patrick patsy
    patti patty paul paula pearl pedro peggy percy perry pete peter phil philip philippe phoebe phyllis pia pierce pierre piet pieter placido
    polly pontius priscilla pyotr quincy rabbie rachel rafael rainer raisa rajiv ralph ramsey randall randolph randy raoul raquel raul ravi ray
    raymond rebecca reese reggie rene renee rex rhonda ric ricardo richard richie rick rickey ricky ringo rita roald rob robbie robby robert
    roberta roberto robin robyn rocky rod rodney roger roland romain ron ronald ronnie rosa rosalind rosalynn rosemary rosie ross roxanne roy
    rube ruben ruby rudi rudolf rudolph rudy rudyard rupert russ russell ruta ruth rutherford ryan sabrina saddam sadie sal sally salman salvador
    salvatore sam samantha sammy samuel sandra sanjay sara sarah sargent sasha saul scarlett scott scottie sean sebastian selma serena sergei
    sergey sergio seth seymour shannon shari sharon shaun shawn sheila shel shelby shelley sheryl shirley sid sidney sigmund sigourney simon
    simone sinclair smokey sofia solomon somerset sonia sonja sonny sophia sophie spencer spike spiro stacey stacy stan stanley stefan stefanie
    steffi stella stephanie stephen stephenie steve steven stevie stieg stonewall strom stu stuart sue sully sundar susan suzanne svetlana
    swoosie syd sylvester sylvia tammy tanya tatiana taylor ted teddy tennessee tenzing teresa teri terrell terrence terry thaddeus theda
    theodore thomas thor thornton thurgood tiger tim timothy tina tippi toby tom tommy toni tony tori tracey tracy travis trent trevor trey
    tricia troy truman ty tycho tyler tyra ulysses uma umberto upton uri ursula usain vaclav val valentina valerie vance vanessa vasco venus
    veronica vic vicki victor victoria vidkun vijay vin vince vincent vincente virgil virginia vitus vivian vladimir wallace wallis wally walt
    walter warren washington waylon wayne wendell wendy werner wes wesley whitney whoopi wilbur wilhelm will willa willem william willie willy
    wilma wilt winnie winslow winston wolfgang woodrow woody wyatt xavier yakov yasser yevgeny yitzhak yoko yul yuri yvonne zach zachary zane
    zebulon ziggy zoe zora zubin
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
