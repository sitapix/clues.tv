import { TriviaClueDecision } from "clues-shared";

import { cleanText, getEditDistance } from "./text-utils.js";

// what people really call every college that's likely to come up, so "Mizzou", "Texas AM" and "U of M" all count.
// it's put together from wikipedia's list of colloquial names, the names that redirect to each school there, and the ones the NCAA goes by
//
// each line is one school, starting with its full name. these are already figured out from that, so they don't need to be listed:
// - "university of michigan" is also "michigan", "michigan university", "u of michigan", "michigan u" and "umichigan"
// - "duke university" and "vassar college" are also "duke" and "vassar", and it's fine to mix up "college" and "university"
// - "ohio state university" is also "ohio state" and "ohio st"
// - "A&M", "A and M", "A M" and "AM" are all the same, and so are states and their abbreviations
//
// there are two kinds of names that need more care:
// - "~" is for a name that's also something else, like a city or a branch of the military. when that's the answer, it only means the school if the clue is about one
// - "?" is for a name that people would expect to be a different school. it's worth asking them which one they mean
//
// two letters are never enough to be sure, so they always work like a "~" name.
//
// what comes after the "+" can follow any of the names, i.e. "the Michigan Wolverines" or "UT Austin"
const SCHOOL_LIST = `
    abilene christian university | acu + wildcats
    adelphi university
    air force academy | united states air force academy | us air force academy | usafa | ~air force + falcons
    alabama a&m university | aamu + bulldogs
    alabama state university | bama state | asu + hornets
    alcorn state university | ~alcorn + braves
    american university | au + eagles
    amherst college + mammoths
    appalachian state university | app state | ~appalachian + mountaineers
    arizona state university | asu + sun devils, tempe
    arkansas state university | ~a state | asu + red wolves
    auburn university | au + tigers
    austin college | ?austin
    austin peay state university | ~austin peay | apsu + governors
    babson college
    ball state university | bsu | ball u + cardinals
    bard college
    barnard college
    bates college
    baylor university | bu + bears
    berklee college of music | berklee | berklee school of music | berklee music school | berklee college
    bethune cookman university | bethune cookman college + wildcats
    binghamton university | suny binghamton | state university of new york at binghamton + bearcats
    bob jones university | bju
    boise state university | bsu + broncos
    boston college | bc | ?boston + eagles
    boston university | bu | ?boston + terriers
    bowdoin college
    bowling green state university | ~bowling green | bowling green university | bgsu + falcons
    bradley university + braves
    brandeis university
    brigham young university | byu | ~the y + cougars, provo, utah
    brooklyn college | cuny brooklyn
    brown university + bears
    bryn mawr college
    bryant university
    bucknell university + bison
    butler university + bulldogs
    california institute of technology | caltech | california tech | ~cit | caltech university
    california polytechnic state university | cal poly | california polytechnic | cal poly slo | cal poly san luis obispo + mustangs
    california state university | cal state | csu
    california state university fresno | fresno state | fresno state university | cal state fresno | csu fresno + bulldogs
    california state university fullerton | cal state fullerton | csu fullerton | csuf + titans
    california state university long beach | long beach state | cal state long beach | csu long beach | csulb
    california state university northridge | cal state northridge | csu northridge | csun + matadors
    california state university sacramento | sacramento state | sac state | cal state sacramento | csus | sac state university + hornets
    carleton college
    carnegie mellon university | cmu | carnegie tech | carnegie institute of technology + tartans
    case western reserve university | case western | case western reserve | ~case | cwru | case western university + spartans
    central michigan university | cmu + chippewas
    ~citadel | ~the citadel | citadel college | citadel military college | military college of south carolina + bulldogs
    city university of new york | cuny
    city college of new york | ccny | ~city college | cuny city college | city college new york
    claremont mckenna college | claremont mckenna | ~cmc
    clark university
    clemson university | cu + tigers
    cleveland state university | csu + vikings
    coast guard academy | united states coast guard academy | us coast guard academy | uscga | ~coast guard
    coastal carolina university | ccu + chanticleers
    colby college
    colgate university + raiders
    college of charleston | cofc + cougars
    college of new jersey | tcnj | trenton state | trenton state college
    college of the holy cross | ~holy cross | holy cross college | holy cross university + crusaders
    college of william and mary | ~william and mary | william and mary college | william and mary university | university of william and mary | wm | w and m + tribe, williamsburg
    colorado college | ?colorado
    colorado school of mines | school of mines | ~mines
    colorado state university | csu | co state | colorado a&m + rams, fort collins
    columbia university | cu + lions, new york
    connecticut college | conn college | ~conn | ?connecticut
    cooper union | the cooper union | cooper institute
    cornell university | cu + big red, ithaca
    creighton university + bluejays
    culinary institute of america | ~cia
    dartmouth college + big green
    davidson college + wildcats
    delaware state university | desu + hornets
    depaul university | de paul university | ~de paul + blue demons
    drake university | du + bulldogs
    drexel university + dragons
    duke university | du + blue devils, durham
    duquesne university + dukes
    east carolina university | ecu + pirates
    east tennessee state university | etsu + buccaneers
    eastern illinois university | eiu + panthers
    eastern kentucky university | eku + colonels
    eastern michigan university | ~emu + eagles
    eastern washington university | ewu + eagles
    elon university | elon college + phoenix
    embry riddle aeronautical university | embry riddle | embry riddle university | erau
    emerson college
    emory university + eagles
    eureka college
    evergreen state college | ~evergreen | ~evergreen state
    fashion institute of technology | ~fit | suny fit
    fisk university
    florida a&m university | famu + rattlers
    florida atlantic university | fau + owls
    florida international university | fiu + panthers
    florida state university | fsu + seminoles, noles, tallahassee
    fordham university + rams
    franklin and marshall college | franklin and marshall | f and m
    franklin pierce university
    furman university + paladins
    gallaudet university | gu + bison
    george mason university | ~mason | gmu + patriots
    george washington university | gw | gwu | g w + colonials, revolutionaries
    georgetown university | gtown | gu + hoyas
    georgia institute of technology | georgia tech | georgia tech university | gt | gatech + yellow jackets, atlanta
    georgia southern university | gsu + eagles
    georgia state university | gsu + panthers, atlanta
    gettysburg college
    gonzaga university | ~zags | gu + bulldogs, zags
    grambling state university | ~grambling | grambling university | gsu + tigers
    grand canyon university | gcu
    grinnell college
    hamilton college
    hampton university | hampton institute | hu + pirates
    harvard university | harvard college + crimson
    harvey mudd college | ~mudd
    haverford college
    hofstra university | hofstra + pride
    howard university | hu + bison
    hunter college | cuny hunter
    idaho state university | isu + bengals
    illinois institute of technology | illinois tech | iit
    illinois state university | isu + redbirds
    indiana university | iu | iu bloomington | university of indiana | ~indiana + hoosiers, bloomington
    indiana state university | isu + sycamores
    iona university | iona college + gaels
    iowa state university | isu + cyclones, ames
    ithaca college
    jackson state university | jsu + tigers
    jacksonville state university | jax state | jsu + gamecocks
    jacksonville university | ju + dolphins
    james madison university | jmu | ~madison + dukes
    john jay college of criminal justice | ~john jay | john jay college | cuny john jay
    johns hopkins university | ~johns hopkins | ~john hopkins | john hopkins university | ~johns hopkin | ~hopkins | jhu | university of johns hopkins + blue jays, baltimore
    juilliard school | juilliard | the juilliard school | juilliard school of music | juilliard academy | juilliard university | juilliard college
    kansas state university | k state | ksu + wildcats
    kennesaw state university | ksu + owls
    kent state university | ~kent | ksu + golden flashes
    kenyon college
    la salle university | ~lasalle + explorers
    lafayette college + leopards
    lawrence university
    lehigh university + mountain hawks
    liberty university + flames
    london school of economics | lse | london school of economics and political science
    long island university | liu
    louisiana state university | lsu | ?louisiana | ?university of louisiana + tigers, bayou bengals, baton rouge
    louisiana tech university | la tech + bulldogs
    loyola marymount university | lmu | ?loyola + lions
    loyola university chicago | loyola chicago | ~loyola | loyola university | loyola of chicago + ramblers
    loyola university maryland | loyola maryland | ~loyola | loyola university | loyola college + greyhounds
    loyola university new orleans | loyola new orleans | ~loyola | loyola university
    macalester college
    manhattan university | manhattan college + jaspers
    marist university | marist college + red foxes
    marquette university | mu + golden eagles
    marshall university + thundering herd
    massachusetts institute of technology | mit | mass tech | massachusetts tech | massachusetts institute of tech
    mcgill university
    mcneese state university | ~mcneese + cowboys
    merchant marine academy | united states merchant marine academy | us merchant marine academy | usmma | ~kings point
    miami university | miami of ohio | miami ohio | miami university of ohio | university of miami ohio | miami oh | ?miami | mu + redhawks
    michigan state university | msu + spartans, east lansing
    michigan technological university | michigan tech | mtu + huskies
    middle tennessee state university | ~middle tennessee | mtsu + blue raiders
    middlebury college | ~midd
    mills college
    mississippi state university | msu + bulldogs
    missouri state university | msu + bears
    montana state university | msu + bobcats, bozeman
    morehead state university | msu + eagles
    morehouse college
    morgan state university | msu + bears
    moscow state university | lomonosov moscow state university | moscow university | university of moscow | lomonosov university
    mount holyoke college | ~holyoke | holyoke college | mount holyoke university
    murray state university | msu + racers
    naval academy | united states naval academy | us naval academy | usna | annapolis naval academy | ~navy | ~annapolis + midshipmen, annapolis
    new jersey institute of technology | njit | new jersey tech + highlanders
    new mexico state university | nmsu + aggies
    ~new school | ~the new school | new school for social research | new school university
    new york university | nyu | university of new york | ?new york + violets
    nicholls state university | ~nicholls + colonels
    norfolk state university | nsu + spartans
    north carolina a&t state university | north carolina a&t | nc a&t | north carolina a&t university | ~a&t + aggies
    north carolina central university | nccu + eagles
    north carolina state university | nc state | ncsu | nc state university + wolfpack, raleigh
    north dakota state university | ndsu + bison
    northeastern university | ~neu | nu + huskies
    northern arizona university | nau + lumberjacks
    northern illinois university | niu + huskies
    northern kentucky university | nku + norse
    northwestern university | nu + wildcats
    oakland university | ou + golden grizzlies
    oberlin college
    occidental college | ~oxy | oxy college
    ohio state university | osu | the osu | tosu + buckeyes, columbus
    ohio university | ou + bobcats, athens
    oklahoma state university | osu | okstate + cowboys, stillwater
    old dominion university | odu + monarchs
    oral roberts university | oru + golden eagles
    oregon state university | osu | orstate + beavers, corvallis
    pennsylvania state university | penn state | penn state university | psu | university of penn state + nittany lions, university park
    pepperdine university + waves
    pitzer college
    pomona college
    portland state university | psu + vikings
    prairie view a&m university | ~prairie view | pvamu + panthers
    princeton university + tigers
    providence college | pc + friars
    purdue university + boilermakers, west lafayette
    queens college | cuny queens
    quinnipiac university | quinnipiac college + bobcats
    radcliffe college
    reed college
    rensselaer polytechnic institute | rpi | rensselaer | rensselaer polytechnic
    rhode island school of design | risd
    rhodes college
    rice university | rice institute + owls
    rochester institute of technology | rit | rochester tech + tigers
    rollins college
    rutgers university | rutgers college | ru | rutgers state university | state university of new jersey | university of new jersey + scarlet knights, new brunswick
    saint johns college | ~saint johns
    saint johns university | ~saint johns + red storm
    saint josephs university | ~saint josephs | saint joes + hawks
    saint louis university | ~slu + billikens
    saint marys college | ~saint marys + gaels
    saint olaf college | ~saint olaf
    sam houston state university | ~sam houston | shsu | sam houston university + bearkats
    samford university + bulldogs
    san diego state university | sdsu + aztecs
    san francisco state university | sf state | sfsu | sf state university + gators
    san jose state university | sjsu | san jose university + spartans
    santa clara university | scu + broncos
    sarah lawrence college
    savannah college of art and design | scad
    scripps college
    seattle university + redhawks
    seton hall university | shu + pirates
    skidmore college
    smith college
    south carolina state university | sc state | scsu + bulldogs
    south dakota state university | sdsu + jackrabbits
    southern illinois university | siu | siu carbondale + salukis, carbondale
    southern methodist university | smu + mustangs, dallas
    southern university | subr + jaguars
    spelman college
    stanford university | leland stanford junior university | leland stanford university + cardinal
    state university of new york | suny | new york state university
    stephen f austin state university | ~stephen f austin | sfa | stephen f austin university + lumberjacks
    stetson university + hatters
    stony brook university | suny stony brook + seawolves
    swarthmore college | ~swat
    sweet briar college | ~sweetbriar
    syracuse university | ~cuse | su + orange, orangemen
    temple university | tu + owls
    tennessee state university | tsu + tigers
    tennessee technological university | tennessee tech | ttu + golden eagles
    texas a&m university | a&m | a&m university | tamu | tamu college station | ta&m | agricultural and mechanical college of texas | university of texas a&m + aggies, college station
    texas christian university | tcu + horned frogs, fort worth
    texas southern university | tsu + tigers
    texas state university | txst | southwest texas state | southwest texas state university + bobcats
    texas tech university | texas technological university | texas technological college | ttu | university of texas tech + red raiders, lubbock
    towson university | towson state + tigers
    transylvania university | transy
    trinity college | trinity college hartford | ~trinity + bantams, connecticut, hartford
    trinity university | ~trinity + san antonio, texas
    trinity college dublin | ~trinity | trinity college | trinity dublin | dublin university | university of dublin | tcd + ireland
    troy university | troy state | troy state university | troy state college + trojans
    tufts university | tu + jumbos
    tulane university | tu + green wave, new orleans
    tuskegee university | tuskegee institute | tuskegee college + golden tigers
    union college
    university at albany | suny albany | ~albany | university of albany | albany university + great danes
    university at buffalo | suny buffalo | ~buffalo | university of buffalo | buffalo university | ub | buffalo state university of new york | buffalo suny + bulls
    university of akron + zips
    university of alabama | bama | ua | univ of bama + crimson tide, tuscaloosa
    university of alabama at birmingham | uab | alabama birmingham | ua birmingham + blazers
    university of alaska | ua
    university of arizona | u of a | ua + wildcats, tucson
    university of arkansas | u of a | ua | uark + razorbacks, fayetteville
    university of arkansas at little rock | ualr | arkansas little rock | ua little rock | ~little rock + trojans
    university of baltimore
    university of bologna
    university of california | uc | uc system | california university | ~california
    university of california berkeley | uc berkeley | ~berkeley | ~cal | cal berkeley | california berkeley | berkeley university | university of berkeley | ucb | university of california | ~california | uc + golden bears, berkeley
    university of california davis | uc davis | ucd | california davis | ?university of california | cal davis + aggies
    university of california irvine | uc irvine | uci | california irvine | ?university of california | cal irvine + anteaters
    university of california los angeles | ucla | uc los angeles | california los angeles | ?university of california + bruins
    university of california riverside | uc riverside | ucr | california riverside | ?university of california
    university of california san diego | uc san diego | ucsd | california san diego | ?university of california + tritons
    university of california santa barbara | uc santa barbara | ucsb | california santa barbara | ?university of california + gauchos
    university of california santa cruz | uc santa cruz | ucsc | california santa cruz | ?university of california + banana slugs
    university of cambridge | cambridge uni + england
    university of central florida | ucf | ~central florida + knights, orlando
    university of chicago | u of c | uchicago + maroons
    university of cincinnati | uc | cincy | ~cinci + bearcats
    university of colorado | cu | cu boulder | uc boulder | colorado boulder | ~boulder + buffaloes, buffs, boulder
    university of colorado colorado springs | uccs | ~colorado springs
    university of connecticut | uconn | ~conn | conn u | u conn | university of conn + huskies, storrs
    university of dallas | ud
    university of dayton | ud + flyers
    university of delaware | ud | udel + blue hens, fightin blue hens
    university of delhi | du
    university of denver | du + pioneers
    university of edinburgh
    university of evansville + purple aces
    university of florida | uf + gators, gainesville
    university of georgia | uga + bulldogs, dawgs, athens
    university of hawaii | uh | uh manoa | university of hawaii at manoa | hawaii manoa + rainbow warriors, warriors
    university of heidelberg | ~heidelberg | ruprecht karl university of heidelberg
    university of houston | u of h | uh + cougars
    university of idaho | u of i | ui + vandals, moscow
    university of illinois | u of i | uiuc | illinois urbana champaign | illinois champaign urbana | ui | ~illini | ~urbana champaign | ~champaign urbana | university of illinois at urbana champaign + fighting illini, illini, urbana champaign, champaign urbana, urbana, champaign
    university of illinois chicago | uic | illinois chicago + flames
    university of iowa | u of i | ui + hawkeyes, iowa city
    university of kansas | ku + jayhawks, lawrence
    university of kentucky | uk | uky + wildcats, lexington
    university of london
    university of louisiana at lafayette | louisiana lafayette | ul lafayette | ull | ul | university of louisiana | ~louisiana | southwestern louisiana | university of southwestern louisiana + ragin cajuns, lafayette
    university of louisiana at monroe | louisiana monroe | ul monroe | ulm + warhawks
    university of louisville | u of l | ul + cardinals
    university of maine | umaine | um + black bears, orono
    university of maryland | umd | um + terrapins, terps, college park
    university of maryland baltimore county | umbc | maryland baltimore county + retrievers
    university of massachusetts | umass | u mass | umass amherst | massachusetts amherst | umass at amherst + minutemen, amherst
    university of massachusetts lowell | umass lowell | massachusetts lowell
    university of memphis | u of m | memphis state | memphis state university + tigers
    university of miami | um | ~the u | miami university | miami of florida + hurricanes, canes, florida, fl, coral gables
    university of michigan | u of m | um | umich | u mich + wolverines, ann arbor
    university of minnesota | u of m | umn | um | uminn | the u + golden gophers, gophers, twin cities, minneapolis
    university of mississippi | ole miss | ole mississippi | old miss | um | umiss + rebels, oxford
    university of missouri | mizzou | mu | um | university of mizzou + tigers, columbia
    university of missouri kansas city | umkc | missouri kansas city | ~kansas city
    university of montana | u of m | um + grizzlies, missoula
    university of nebraska | unl | nu + cornhuskers, huskers, lincoln
    university of nebraska omaha | ~uno | nebraska omaha | ~omaha | omaha university | university of omaha + mavericks
    university of nevada | unr | nevada reno | university of reno | nevada university at reno + wolf pack, wolfpack, reno
    university of nevada las vegas | unlv | nevada las vegas | university of las vegas | las vegas university | un las vegas + rebels, runnin rebels
    university of new hampshire | unh + wildcats, durham
    university of new haven | unh + chargers
    university of new mexico | unm + lobos, albuquerque
    university of north carolina | unc | ~carolina | ~chapel hill | unc chapel hill | university of chapel hill + tar heels, chapel hill
    university of north carolina at asheville | unc asheville | north carolina asheville | unca
    university of north carolina at charlotte | unc charlotte | north carolina charlotte | uncc | ~charlotte | university of charlotte + 49ers
    university of north carolina at greensboro | unc greensboro | north carolina greensboro | uncg
    university of north carolina at wilmington | unc wilmington | north carolina wilmington | uncw
    university of north dakota | ~und | nd + fighting hawks, fighting sioux, grand forks
    university of north texas | unt | north texas state + mean green
    university of northern iowa | ~uni + panthers
    university of notre dame | nd | ~notre dame + fighting irish, irish
    university of oklahoma | ou + sooners, norman
    university of oregon | u of o | uo + ducks, eugene
    university of oxford | oxford uni | ~oxon + england
    university of paris | ~sorbonne | la sorbonne | sorbonne university | paris sorbonne | sorbonne paris | university of sorbonne | university of the sorbonne
    university of pennsylvania | ~penn | upenn | u penn | penn university | university of penn + quakers, philadelphia
    university of phoenix
    university of pittsburgh | ~pitt | upitt | pitt university | university of pitt + panthers
    university of portland + pilots
    university of puget sound | ~ups + loggers
    university of rhode island | uri + rams
    university of richmond + spiders
    university of rochester | u of r + yellowjackets
    university of rome | ~sapienza | sapienza university of rome | ~la sapienza
    university of saint andrews | ~saint andrews
    university of san diego | usd + toreros
    university of san francisco | usf + dons
    university of south alabama | ~usa | ~south alabama + jaguars
    university of south carolina | usc | sc | ~carolina | usc columbia | uofsc | uscar + gamecocks, columbia
    university of south dakota | usd + coyotes
    university of south florida | usf | ~south florida + bulls, tampa
    university of southern california | usc | southern cal | so cal | sc | ~southern california | usc los angeles + trojans, los angeles
    university of southern mississippi | southern miss | southern mississippi | usm + golden eagles
    university of sydney
    university of tennessee | ut | ut knoxville | utenn + volunteers, vols, knoxville
    university of tennessee at chattanooga | utc | ut chattanooga | tennessee chattanooga | ~chattanooga + mocs
    university of texas | ut + longhorns, austin
    university of texas at arlington | ~uta | ut arlington | texas arlington
    university of texas at dallas | utd | ut dallas | texas dallas
    university of texas at el paso | utep | ut el paso | texas el paso | texas western | texas western college + miners
    university of texas at san antonio | utsa | ut san antonio | texas san antonio + roadrunners
    university of the district of columbia | udc
    university of the pacific | ~pacific | uop + tigers
    university of the south | sewanee | sewanee the university of the south | sewanee university
    university of tokyo | todai
    university of toledo | ut + rockets
    university of toronto | u of t
    university of tulsa | tu + golden hurricane
    university of utah | ~the u | ut | u of u + utes, runnin utes, salt lake city
    university of vermont | uvm | vt | uvm burlington + catamounts, burlington
    university of virginia | uva + cavaliers, wahoos, charlottesville
    university of washington | uw | udub | u dub | uw seattle | washington university | uwash + huskies, seattle
    university of wisconsin | uw | uw madison | wisconsin madison | ~madison + badgers, madison
    university of wisconsin green bay | uw green bay | wisconsin green bay | ~green bay | uwgb
    university of wisconsin milwaukee | uw milwaukee | wisconsin milwaukee | ~milwaukee | uwm + panthers
    university of wyoming | uw | uwyo + cowboys, laramie
    ursinus college
    utah state university | usu | ut state + aggies
    valparaiso university | valpo + crusaders, beacons
    vanderbilt university | vandy | vu + commodores, nashville
    vassar college
    villanova university | ~nova | vu + wildcats
    virginia commonwealth university | vcu + rams
    virginia military institute | vmi + keydets
    virginia polytechnic institute and state university | virginia tech | vt | vpi | virginia polytechnic institute | virginia polytechnic | virginia polytech | virginia tech university | university of virginia tech | va poly + hokies, blacksburg
    wake forest university | ~wake | wfu + demon deacons, deacons
    washington and lee university | washington and lee | w and l
    washington state university | wazzu | wsu | ~washington state | wazzou | ~wazoo + cougars, pullman
    washington university in saint louis | washington university | wash u | washu | wustl | washington university saint louis | washington saint louis | wash u saint louis
    wayne state university | wsu + warriors
    weber state university | wsu + wildcats
    wellesley college
    wesleyan university | ?wesleyan college + cardinals, connecticut
    west point | united states military academy | us military academy | military academy | military academy at west point | us military academy at west point | united states military academy at west point | army west point | west point academy | west point military academy | usma | ~army + black knights, cadets
    west virginia university | wvu + mountaineers, morgantown
    western carolina university | wcu + catamounts
    western kentucky university | wku + hilltoppers
    western michigan university | wmu + broncos, kalamazoo
    wheaton college
    whittier college + poets
    wichita state university | wsu + shockers
    williams college + ephs
    wright state university | wsu + raiders
    xavier university + musketeers
    yale university | yale college + bulldogs, elis
    yeshiva university
    youngstown state university | ysu + penguins
`;

interface School {
    // the ones that are also something else, or that it shares with a school that's better known
    commonNames: Set<string>;
    vagueNames: Set<string>;
}

// these only count as part of a name, i.e. "nc state". "nc" by itself isn't a school
const STATE_ABBREVIATIONS: Record<string, string> = {
    al: "alabama",
    ala: "alabama",
    ariz: "arizona",
    ark: "arkansas",
    az: "arizona",
    calif: "california",
    colo: "colorado",
    ct: "connecticut",
    del: "delaware",
    fl: "florida",
    fla: "florida",
    ga: "georgia",
    ia: "iowa",
    id: "idaho",
    ill: "illinois",
    ind: "indiana",
    kan: "kansas",
    ks: "kansas",
    ky: "kentucky",
    la: "louisiana",
    mass: "massachusetts",
    md: "maryland",
    mi: "michigan",
    mich: "michigan",
    minn: "minnesota",
    miss: "mississippi",
    mn: "minnesota",
    mo: "missouri",
    mont: "montana",
    ms: "mississippi",
    nc: "north carolina",
    nd: "north dakota",
    neb: "nebraska",
    nev: "nevada",
    nj: "new jersey",
    nm: "new mexico",
    nv: "nevada",
    ny: "new york",
    oh: "ohio",
    ok: "oklahoma",
    okla: "oklahoma",
    ore: "oregon",
    pa: "pennsylvania",
    penn: "pennsylvania",
    sc: "south carolina",
    sd: "south dakota",
    tenn: "tennessee",
    tex: "texas",
    tn: "tennessee",
    tx: "texas",
    va: "virginia",
    wash: "washington",
    wis: "wisconsin",
    wisc: "wisconsin",
    wv: "west virginia",
    wyo: "wyoming"
};

const WORDS: Record<string, string> = {
    ...STATE_ABBREVIATIONS,
    u: "university",
    uni: "university",
    univ: "university",
    coll: "college",
    inst: "institute",
    mt: "mount"
};
const DIRECTIONS: Record<string, string> = { n: "north", no: "north", s: "south", so: "south", e: "east", w: "west" };

// nobody gets these wrong in a way that matters, i.e. "University of Texas Austin"
const LITTLE_WORDS = new Set(["the", "of", "and", "at", "in"]);

function getNameWords(name: string) {
    return cleanText(name)
        .replace(/\ba (?:and |n )?m\b/g, "am")
        .replace(/\ba (?:and |n )t\b/g, "aandt")
        .replace(/\buof/g, "u ")
        .split(" ")
        .filter(word => word && !LITTLE_WORDS.has(word));
}

// every way to look up a name. spaces never matter, so "cal tech" and "ole miss" can be typed as one word
function getNameKeys(words: string[]) {
    const fullWords = words.map((word, i) => {
        if (word === "st") {
            // "Arizona St. University", but "Washington University in St. Louis"
            const isLast = i === words.length - 1;
            return i > 0 && (isLast || /^u/.test(words[i + 1] ?? "")) ? "state" : "saint";
        }

        return (i === 0 && DIRECTIONS[word]) || WORDS[word] || word;
    });

    return new Set([words.join(""), ...(words.length > 1 ? [fullWords.join("").replaceAll(" ", "")] : [])]);
}

// the names that don't have to be listed, because every school like it has them
function getUsualNames(fullName: string) {
    const place = fullName.match(/^(?:university|college) of (?:the )?(.+)$/)?.[1];
    const name = place ?? fullName.match(/^(.+) (?:university|college)$/)?.[1];

    if (!name) {
        return { usualNames: [], plainName: undefined };
    }

    // nobody would say "Ohio" for Ohio State, so what's left is still clearly a school
    const isState = /\b(?:state|a&m|tech)$/.test(name);
    const usualNames = [`${name} university`, `${name} college`, `university of ${name}`, `u ${name}`, ...(isState ? [name] : [])];
    return { usualNames, plainName: isState ? undefined : name };
}

const SCHOOLS_BY_NAME = new Map<string, Set<School>>();
const SCHOOLS_BY_ENDING = new Map<string, Set<School>>();

function addSchool(schools: Map<string, Set<School>>, key: string, school: School) {
    schools.set(key, (schools.get(key) ?? new Set()).add(school));
}

function addSchools() {
    const entries = SCHOOL_LIST.trim()
        .split("\n")
        .map(line => {
            const [names = "", endings = ""] = line.split(" + ");
            const school: School = { commonNames: new Set(), vagueNames: new Set() };
            return { school, names: names.split("|").map(name => name.trim()), endings: endings.split(",").filter(ending => ending.trim()) };
        });

    for (const { school, names, endings } of entries) {
        for (const name of names) {
            for (const key of getNameKeys(getNameWords(name.replace(/^[~?]/, "")))) {
                addSchool(SCHOOLS_BY_NAME, key, school);

                if (name.startsWith("?")) {
                    school.vagueNames.add(key);
                } else if (name.startsWith("~") || key.length <= 2) {
                    school.commonNames.add(key);
                }
            }
        }

        for (const ending of endings) {
            addSchool(SCHOOLS_BY_ENDING, getNameWords(ending).join(""), school);
        }
    }

    // if another school is really called that, it's theirs. i.e. Boston University isn't another name for Boston College
    const listedNames = new Set([...SCHOOLS_BY_NAME].filter(([key, schools]) => [...schools].some(school => !school.vagueNames.has(key))).map(([key]) => key));

    for (const { school, names } of entries) {
        const { usualNames, plainName } = getUsualNames(names[0]?.replace(/^~/, "") ?? "");

        for (const name of [...usualNames, ...(plainName ? [plainName] : [])]) {
            for (const key of getNameKeys(getNameWords(name))) {
                if (listedNames.has(key)) {
                    continue;
                }

                addSchool(SCHOOLS_BY_NAME, key, school);

                if (name === plainName) {
                    school.commonNames.add(key);
                }
            }
        }
    }
}

addSchools();

// the key that we found each school with, so we know what kind of name it was
type SchoolName = Map<School, string>;

// "the Michigan Wolverines" is just "Michigan", but it can't be "the Michigan Buckeyes"
function findSchools(name: string): SchoolName {
    const words = getNameWords(name);
    const keys = new Map<School, string>();

    for (const key of getNameKeys(words)) {
        for (const school of SCHOOLS_BY_NAME.get(key) ?? []) {
            // the clearest name wins
            if (!keys.has(school) || school.vagueNames.has(keys.get(school) ?? "")) {
                keys.set(school, key);
            }
        }
    }

    for (let i = words.length - 1; i > 0 && !keys.size; i--) {
        const schools = SCHOOLS_BY_ENDING.get(words.slice(i).join(""));
        if (!schools) {
            continue;
        }

        for (const key of getNameKeys(words.slice(0, i))) {
            for (const school of SCHOOLS_BY_NAME.get(key) ?? []) {
                if (schools.has(school)) {
                    keys.set(school, key);
                }
            }
        }
    }

    return keys;
}

const MIN_TYPO_LENGTH = 5;
const MIN_LONG_TYPO_LENGTH = 12;

// whichever schools have the closest name to this, if it's only off by a letter
function findMisspelledSchools(name: string) {
    const schools = new Set<School>();

    for (const key of getNameKeys(getNameWords(name))) {
        if (key.length < MIN_TYPO_LENGTH) {
            continue;
        }

        const maxDistance = key.length >= MIN_LONG_TYPO_LENGTH ? 2 : 1;
        let closestDistance = Infinity;

        for (const [otherKey, otherSchools] of SCHOOLS_BY_NAME) {
            if (otherKey.length <= MIN_TYPO_LENGTH || Math.abs(otherKey.length - key.length) > maxDistance) {
                continue;
            }

            const distance = getEditDistance(key, otherKey);
            if (distance > maxDistance || distance > closestDistance) {
                continue;
            }

            if (distance < closestDistance) {
                schools.clear();
                closestDistance = distance;
            }

            for (const school of otherSchools) {
                schools.add(school);
            }
        }
    }

    return schools;
}

// each of these is right by itself, i.e. "NYU (or CCNY)"
function findAlternativeSchools(answer: string) {
    const alternatives = answer
        .replace(/[()]|\b\d of\b/g, " ")
        .split(/\bor\b|\//)
        .map(findAnswerSchools);
    return { schools: new Set(alternatives.flatMap(({ schools }) => [...schools])), isPlain: alternatives.some(({ isPlain }) => isPlain) };
}

// "(University of) Michigan", "USC (the University of Southern California)" and "Miami (of Ohio)" are all only one school
function findAnswerSchools(answer: string) {
    const main = answer.replace(/\([^)]*\)/g, " ");
    const asides = [...answer.matchAll(/\(([^)]*)\)/g)].map(([_, aside = ""]) => aside);
    const names = [main, ...(asides.length ? [answer.replace(/[()]/g, " "), ...asides] : [])].map(findSchools).filter(keys => keys.size);

    const isSure = (school: School, keys: SchoolName) => {
        const key = keys.get(school);
        return key !== undefined && !school.vagueNames.has(key);
    };

    const schools = new Set(names.flatMap(keys => [...keys.keys()]).filter(school => names.every(keys => keys.has(school))));
    const sureSchools = [...schools].filter(school => names.some(name => isSure(school, name)));

    // "Michigan" could be the state too, but "University of Michigan" can't be anything else
    const isPlain = names.every(keys => [...keys].every(([school, key]) => school.commonNames.has(key) || school.vagueNames.has(key)));
    return { schools: new Set(sureSchools), isPlain };
}

// is the clue about colleges at all?
const SCHOOL_TALK =
    /\b(?:universit(?:ys?|ies)|colleg(?:e|es|iate)|schools?|campus(?:es)?|ivy|ivies|alma maters?|students?|alum(?:ni|nus|na|s)?|mascots?|ncaa|big (?:ten|12|east|sky)|pac (?:10|12)|sec|acc|final four|march madness|heisman|(?:rose|orange|sugar|cotton|fiesta) bowl|quarterbacks?|football|basketball|tuition|professors?|graduates?|graduated|degrees?|fraternity|sorority|frat|freshm[ae]n|sophomores?|undergrads?|undergraduates?|academy|cadets?|midshipmen|fight song)\b/;

// is the answer supposed to be a college?
const SCHOOL_CATEGORY = /\b(?:universit(?:y|ies)|colleges?|collegiate|campus(?:es)?|ivy league|ivies|alma maters?|ncaa)\b/;
// "this public university" and "this state school", but not "this state is home to a university" or "this state's first college"
const WANTS_SCHOOL =
    /\b(?:this|these|which|what|whose|his|her|their) (?:(?!(?:a|an|and|are|at|by|citys|for|from|has|have|in|includes?|is|of|on|states|that|the|to|towns|was|were|where|with)\b)\w+ ){0,5}?(?:(?:universitys|universities|colleges|schools|academys|institutes)\b|(?:university|college|school|campus|institute|institution|academy|alma mater)\b(?! (?:town|city|president|student|professor|coach|founder|dean|graduate|alum|team|football|basketball)))/;
const WANTS_SOMETHING_ELSE =
    /\b(?:this|these|which|what|whose|his|her|their|us|home) (?:\w+ ){0,3}?(?:states?|cit(?:y|ies)|capitals?|towns?|countr(?:y|ies)|count(?:y|ies)|colon(?:y|ies)|commonwealth|rivers?|m[ae]n|wom[ae]n|presidents?|authors?|actors?|founders?|generals?|branch|name|last name|surname|color|title|nobleman|grain|team name|nickname|mascot)\b|\b(?:he|she|who)\b/;

// i.e. "STATE THE COLLEGE" and "COLLEGE TOWNS", where the answer isn't the college
const PLACE_CATEGORY = /\b(?:states?|cit(?:y|ies)|towns?|countr(?:y|ies)|places?|geography|where|map)\b/;

// "Dover is home to this state university" could be asking for Delaware State, even if the answer only says "Delaware"
const SAYS_STATE = /\bstate (?:university|college|school)/;

// "NYU (or CCNY)"
const ALTERNATIVES = /\bor\b|\/|\b\d of\b/;

interface SchoolCheck {
    question: string;
    category: string;
    answer: string;
    // different ways to read what they said
    responses: string[];
    canAskAgain: boolean;
}

// undefined if it's not for us to say
export function checkSchool({ question, category, answer, responses, canAskAgain }: SchoolCheck): TriviaClueDecision | undefined {
    const { Correct, Incorrect, NeedsMoreDetail } = TriviaClueDecision;

    const hasAlternatives = ALTERNATIVES.test(answer);
    const { schools: answerSchools, isPlain } = hasAlternatives ? findAlternativeSchools(answer) : findAnswerSchools(answer);
    if (!answerSchools.size) {
        return undefined;
    }

    const cleanQuestion = cleanText(question);
    const cleanCategory = cleanText(category);

    const wantsSchool = WANTS_SCHOOL.test(cleanQuestion);
    const wantsSomethingElse = !wantsSchool && WANTS_SOMETHING_ELSE.test(cleanQuestion);
    const isSchool = !isPlain || wantsSchool || (!wantsSomethingElse && SCHOOL_CATEGORY.test(cleanCategory) && !PLACE_CATEGORY.test(cleanCategory));

    if (!isSchool && (wantsSomethingElse || !(SCHOOL_TALK.test(cleanQuestion) || SCHOOL_TALK.test(cleanCategory)))) {
        return undefined;
    }

    // it doesn't count if the clue already said it, i.e. "These are the initials of the University of Southern California"
    const names = responses.filter(response => response && !` ${cleanQuestion} `.includes(` ${response.replace(/^the /, "")} `));
    const answerWords = new Set(getNameWords(answer));

    for (const name of names) {
        const keys = findSchools(name);
        if (!keys.size) {
            continue;
        }

        const sameSchools = [...answerSchools].filter(school => keys.has(school));
        if (sameSchools.length) {
            const isVague = sameSchools.every(school => school.vagueNames.has(keys.get(school) ?? ""));
            return isVague && canAskAgain ? NeedsMoreDetail : Correct;
        }

        // they could've meant the city, or the state. or one of the other answers
        if (!isSchool || hasAlternatives) {
            return undefined;
        }

        const nameWords = getNameWords(name);
        if (isPlain && SAYS_STATE.test(cleanQuestion) && nameWords.every(word => answerWords.has(word) || ["state", "university"].includes(word))) {
            return undefined;
        }

        // "Florida" might be as far as they got with "Florida State", but "Florida State" is never "Florida"
        const isPartial = nameWords.every(word => answerWords.has(word)) && !/\b(?:university|college)\b/.test(name);
        return isPartial && canAskAgain ? NeedsMoreDetail : Incorrect;
    }

    const isTypo = names.some(name => {
        const schools = findMisspelledSchools(name);
        return [...answerSchools].some(school => schools.has(school));
    });
    return isTypo ? Correct : undefined;
}
