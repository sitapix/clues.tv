// other names for the same thing, for the judge that doesn't need an AI. names only match when they're the entire answer.
// almost everything in here is the answer to a real clue. only add things that the judge can't already figure out by itself:
// it knows about first names, typos, initials with three letters or more, and "the Webbys"

const toGroups = (text: string) =>
    text
        .trim()
        .split("\n")
        .filter(line => line.trim())
        .map(line => line.split("|").map(name => name.trim()));

const toDirections = (text: string) =>
    text
        .trim()
        .split("\n")
        .map(line => {
            const [answers = "", responses = ""] = line.split(">");
            return { answers: answers.split("|").map(name => name.trim()), responses: responses.split("|").map(name => name.trim()) };
        });

// it doesn't matter which one of these they say
export const ALIASES = toGroups(`
    myanmar | burma
    mumbai | bombay
    kolkata | calcutta
    chennai | madras
    beijing | peking
    yangon | rangoon
    ho chi minh city | saigon
    kyiv | kiev
    netherlands | holland
    czech republic | czechia
    eswatini | swaziland
    cape verde | cabo verde
    east timor | timor leste
    turkey | turkiye
    ivory coast | cote divoire
    vatican city | vatican | holy see
    great britain | britain | united kingdom
    north korea | dprk
    falkland islands | falklands | malvinas
    bosnia | bosnia and herzegovina
    trinidad | trinidad and tobago
    antigua | antigua and barbuda
    sao tome | sao tome and principe
    democratic republic of the congo | drc | dr congo
    united arab emirates | emirates
    china | peoples republic of china | prc
    denali | mount mckinley
    uluru | ayers rock
    easter island | rapa nui
    sea of cortez | gulf of california
    st martin | st maarten
    rio de janeiro | rio
    rockies | rocky mountains
    great wall of china | great wall
    las vegas | vegas
    philadelphia | philly
    new orleans | nola
    new york city | big apple | new york new york
    everest | mount everest
    nile | nile river | river nile
    sahara | sahara desert
    gobi | gobi desert
    andes | andes mountains
    alps | alps mountains
    himalayas | himalaya mountains
    appalachians | appalachian mountains
    strait of gibraltar | straits of gibraltar
    bermuda triangle | devils triangle
    hagia sophia | ayasofya
    willis tower | sears tower
    hoover dam | boulder dam
    big ben | elizabeth tower
    western wall | wailing wall
    graumans chinese theatre | manns chinese theatre | tcl chinese theatre | chinese theatre
    statue of liberty | lady liberty
    metropolitan museum of art | metropolitan museum | the met museum
    transamerica pyramid | transamerica building
    leaning tower of pisa | tower of pisa
    arc de triomphe | arch of triumph
    golden gate bridge | golden gate
    guggenheim museum | guggenheim
    kennedy space center | cape canaveral | cape kennedy
    international space station | space station | iss
    west point | us military academy | united states military academy
    annapolis | us naval academy | naval academy
    pentagon | department of defense | defense department

    world war 1 | first world war | great war
    world war 2 | second world war
    civil war | american civil war | us civil war | war between the states
    american revolution | revolutionary war | american revolutionary war | war of independence | american war of independence
    persian gulf war | gulf war | desert storm | operation desert storm
    korean war | korean conflict
    french and indian war | seven years war
    black death | bubonic plague | black plague
    bull run | manassas | first manassas | first bull run
    antietam | sharpsburg
    bunker hill | breeds hill
    18th amendment | 18th | prohibition amendment
    september 11 | september 11 2001 | 9 11
    independence day | fourth of july | july 4 | july 4th
    valentines day | valentines | st valentines day | february 14 | february 14th
    christmas | christmas day
    mardi gras | fat tuesday
    yom kippur | day of atonement
    17th century | 1600s
    18th century | 1700s
    19th century | 1800s
    20th century | 1900s
    1920s | roaring twenties | roaring 20s

    ping pong | table tennis
    tic tac toe | noughts and crosses
    checkers | draughts
    merry go round | carousel
    hip hop | rap
    rock and roll | rock n roll
    rhythm and blues | r and b | rnb
    disc jockey | dj | deejay
    master of ceremonies | mc | emcee

    buffalo | bison | american bison | american buffalo
    reindeer | caribou
    wildebeest | gnu
    killer whale | orca
    cougar | puma | mountain lion
    groundhog | woodchuck
    firefly | lightning bug
    blowfish | fugu | pufferfish | puffer fish
    donkey | ass | burro
    rabbit | bunny
    rooster | cock
    pig | hog | swine
    cattle | cows
    snake | serpent
    rhinoceros | rhino
    hippopotamus | hippo
    chimpanzee | chimp
    crocodile | croc
    alligator | gator
    orangutan | orang
    koala | koala bear
    panda | giant panda | panda bear
    ladybug | ladybird
    daddy longlegs | harvestman
    manta ray | manta
    praying mantis | mantis
    german shepherd | alsatian
    dachshund | wiener dog | weiner dog | sausage dog
    labrador retriever | labrador
    tyrannosaurus rex | t rex | tyrannosaurus
    bald eagle | american bald eagle | american eagle

    corn | maize
    eggplant | aubergine
    zucchini | courgette
    cilantro | coriander
    chickpeas | garbanzo beans | garbanzos
    peanuts | goobers
    green onion | scallion | spring onion
    shrimp | prawns
    ketchup | catsup | tomato ketchup
    soda | soda pop | soft drink
    coca cola | coke
    pepsi | pepsi cola
    mcdonalds | mickey ds
    jello | gelatin
    hamburger | burger
    mayonnaise | mayo
    macaroni and cheese | mac and cheese | mac n cheese
    peanut butter and jelly | pb and j | pbj | pb j
    orange juice | oj
    bologna | baloney
    hot dog | frankfurter | wiener
    hoagie | submarine sandwich | hero sandwich | sub sandwich
    cocoa | cacao
    prune | dried plum
    molasses | treacle
    hors doeuvres | appetizers

    monosodium glutamate | msg
    baking soda | sodium bicarbonate | bicarbonate of soda
    salt | table salt | sodium chloride | nacl
    water | h2o
    carbon dioxide | co2
    nitrous oxide | laughing gas
    aspartame | nutrasweet
    dna | deoxyribonucleic acid
    rna | ribonucleic acid
    tnt | trinitrotoluene
    vitamin c | ascorbic acid
    aspirin | acetylsalicylic acid
    acetaminophen | tylenol | paracetamol
    adrenaline | epinephrine
    big dipper | ursa major | great bear
    little dipper | ursa minor | little bear
    north star | polaris | pole star
    northern lights | aurora borealis
    southern lights | aurora australis
    milky way | milky way galaxy
    tsunami | tidal wave
    tornado | twister
    earthquake | quake
    celsius | centigrade
    pi | 3 14
    isosceles | isosceles triangle
    right triangle | right angled triangle | right angle triangle

    tuberculosis | tb
    influenza | flu
    chicken pox | varicella
    whooping cough | pertussis
    german measles | rubella
    tetanus | lockjaw
    rabies | hydrophobia
    hypertension | high blood pressure
    nearsightedness | myopia | shortsightedness
    farsightedness | hyperopia | longsightedness
    mononucleosis | mono
    als | lou gehrigs disease | amyotrophic lateral sclerosis
    leprosy | hansens disease
    heart attack | myocardial infarction
    patella | kneecap
    clavicle | collarbone
    scapula | shoulder blade
    sternum | breastbone
    mandible | jawbone | jaw | lower jaw
    femur | thigh bone | thighbone
    coccyx | tailbone
    humerus | funny bone
    trachea | windpipe
    larynx | voice box
    eardrum | tympanic membrane
    uterus | womb
    navel | belly button
    stomach | tummy | belly
    abdominals | abs
    red blood cells | erythrocytes
    white blood cells | leukocytes
    colon | large intestine
    electrocardiogram | ekg | ecg
    c section | caesarean section | caesarean

    veterinarian | vet
    doctor | physician | doc
    lawyer | attorney
    flight attendant | stewardess
    police officer | policeman | cop | police
    firefighter | fireman
    mailman | postman | mail carrier | letter carrier
    goalie | goalkeeper
    umpire | ump
    prime minister | pm
    advertisement | ad | ads | advertising
    telephone | phone
    cell phone | mobile phone | cellular phone
    airplane | plane | aeroplane
    helicopter | chopper
    automobile | car
    motorcycle | motorbike
    bicycle | bike
    limousine | limo
    taxi | cab | taxicab
    truck | lorry
    elevator | lift
    refrigerator | fridge | icebox
    television | telly
    photograph | photo
    gymnasium | gym
    laboratory | lab
    mathematics | math | maths
    examination | exam
    memorandum | memo
    tuxedo | tux
    brassiere | bra
    pants | trousers
    pajamas | pjs
    eyeglasses | glasses | spectacles
    necktie | tie
    sofa | couch
    garbage | trash | rubbish
    diaper | nappy
    stroller | pram | baby carriage
    faucet | tap
    sidewalk | pavement
    saxophone | sax
    violin | fiddle
    piano | pianoforte
    kettledrum | timpani
    harmonica | mouth organ
    microphone | mic
    phonograph | gramophone | record player
    submarine | u boat
    ufo | unidentified flying object | flying saucer
    personal computer | pc
    world wide web | www | web
    email | electronic mail
    recreational vehicle | rv
    horsepower | hp
    kilogram | kilo | kg
    marijuana | mary jane | cannabis | pot | weed
    czar | tsar
    seppuku | hara kiri | harikari

    satan | devil | lucifer
    communion | eucharist
    ave maria | hail mary
    lords prayer | our father
    song of solomon | song of songs
    revelation | revelations | book of revelation
    mormons | latter day saints | lds
    quakers | society of friends
    st nicholas | santa claus | santa | st nick
    loch ness monster | nessie
    bigfoot | sasquatch
    abominable snowman | yeti
    superman | clark kent
    batman | bruce wayne
    james bond | 007
    captain kirk | james t kirk | james kirk
    obi wan kenobi | ben kenobi
    r2 d2 | artoo detoo
    frankenstein | frankensteins monster
    winnie the pooh | pooh | pooh bear

    john f kennedy | jack kennedy
    dwight d eisenhower | dwight eisenhower | ike
    martin luther king | dr king
    abraham lincoln | honest abe
    jacqueline kennedy | jackie kennedy | jackie o | jackie onassis | jacqueline kennedy onassis
    princess diana | princess di | lady di | lady diana | diana princess of wales
    richard the lionhearted | richard the lionheart | richard i
    ivan the terrible | ivan iv
    catherine the great | catherine ii
    vlad the impaler | vlad dracula
    ramses ii | rameses ii | ramses the great
    khufu | cheops
    tutankhamen | tutankhamun | king tut | tut
    napoleon | napoleon bonaparte | bonaparte
    mao zedong | mao tse tung | mao | chairman mao
    muammar gaddafi | gaddafi | qaddafi | gadhafi | kadafi | muammar qaddafi
    osama bin laden | bin laden | usama bin laden
    che guevara | che
    mahatma gandhi | mohandas gandhi | gandhi
    augustus | octavian | augustus caesar
    muhammad ali | cassius clay
    kareem abdul jabbar | lew alcindor
    shaquille oneal | shaq
    lebron james | lebron
    kobe bryant | kobe
    julius erving | dr j
    babe ruth | george herman ruth
    magic johnson | earvin magic johnson | earvin johnson
    jennifer lopez | j lo | jlo
    sean combs | puff daddy | p diddy | diddy | sean puffy combs
    snoop dogg | snoop | snoop doggy dogg
    eminem | marshall mathers | slim shady
    lady gaga | gaga
    notorious big | biggie | biggie smalls | christopher wallace
    tupac shakur | tupac | 2pac
    red hot chili peppers | chili peppers | rhcp
    led zeppelin | zeppelin
    new kids on the block | nkotb
    creedence clearwater revival | creedence | ccr
    nsync | n sync
    beatles | fab four
    mark twain | samuel clemens | samuel langhorne clemens
    dr seuss | theodor geisel | theodor seuss geisel
    isak dinesen | karen blixen
    stephen king | richard bachman
    george eliot | mary ann evans
    william shakespeare | shakespeare | bard of avon
    charles dickens | boz
    fyodor dostoyevsky | dostoyevsky

    alice in wonderland | alices adventures in wonderland
    huckleberry finn | huck finn
    remembrance of things past | in search of lost time
    hunchback of notre dame | quasimodo
    dr jekyll and mr hyde | jekyll and hyde | the strange case of dr jekyll and mr hyde
    dr strangelove | dr strangelove or how i learned to stop worrying and love the bomb
    2001 a space odyssey | 2001
    et | et the extra terrestrial | extra terrestrial
    star wars | a new hope | star wars a new hope
    empire strikes back | star wars the empire strikes back
    raiders of the lost ark | indiana jones and the raiders of the lost ark
    harry potter and the sorcerers stone | harry potter and the philosophers stone | the sorcerers stone
    lord of the rings | lotr
    one flew over the cuckoos nest | cuckoos nest
    monty python and the holy grail | holy grail
    law and order svu | law and order special victims unit | svu
    fresh prince of bel air | fresh prince
    mister rogers neighborhood | mister rogers
    teenage mutant ninja turtles | ninja turtles | tmnt
    super mario brothers | super mario bros | super mario
    dungeons and dragons | d and d | dnd

    federal express | fedex
    us postal service | postal service | usps | post office | us post office
    chevrolet | chevy
    volkswagen | vw
    volkswagen beetle | vw beetle | vw bug | volkswagen bug
    chevrolet corvette | corvette | vette | chevy corvette
    cadillac | caddy
    lamborghini | lambo
    mercedes benz | mercedes | benz
    harley davidson | harley
    rolls royce | rolls
    abercrombie and fitch | abercrombie
    bed bath and beyond | bed bath
    dunkin donuts | dunkin
    reeses | reeses peanut butter cups
    encyclopedia britannica | encyclopaedia britannica | britannica
    sports illustrated | si
    museum of modern art | moma
    mtv | music television
    cdc | centers for disease control
    naacp | national association for the advancement of colored people
    peta | people for the ethical treatment of animals
    ku klux klan | kkk | klan
    girl scouts | girl scouts of america
    boy scouts | boy scouts of america
    nazis | nazi party
    supreme court | scotus
    house of representatives | house
    republican party | republicans | republican | gop
    democratic party | democrats | democratic
    air force | usaf
    marines | marine corps
    manchester united | man united | man u
    harlem globetrotters | globetrotters
    university of pennsylvania | upenn
    penn state | pennsylvania state university | penn state university
    ole miss | university of mississippi
    usc | university of southern california | southern cal
    lsu | louisiana state | louisiana state university
    university of california berkeley | uc berkeley | berkeley | cal berkeley
    university of virginia | uva
    university of north carolina | unc

    1 bill | dollar bill | one dollar bill
    100 | 100 dollars | 100 bill
    12 | dozen
    50 | 50 percent
    tibia | shinbone | shin bone | shin
    cranium | skull
    thorax | chest
    fallopian tubes | oviducts
    calcaneus | heel bone
    eustachian tube | auditory tube
    stroke | cerebrovascular accident
    polio | poliomyelitis | infantile paralysis
    hives | urticaria
    rhinoplasty | nose job
    autopsy | postmortem | post mortem
    halitosis | bad breath
    alopecia | baldness | hair loss
    tinnitus | ringing in the ears
    hiccups | singultus
    athletes foot | tinea pedis
    nosebleed | epistaxis | bloody nose
    kidney stones | renal calculi
    sepsis | blood poisoning
    manic depression | bipolar disorder
    sweat | perspiration
    sweating | perspiration
    stuttering | stammering
    birth control | contraception
    conjoined twins | siamese twins
    earwax | cerumen
    tendon | sinew
    amnesia | memory loss
    indigestion | dyspepsia | upset stomach
    methane | marsh gas | ch4
    ethanol | ethyl alcohol | grain alcohol
    deuterium | heavy hydrogen
    hydrogen peroxide | h2o2
    calcium carbonate | caco3
    lactose | milk sugar
    fructose | fruit sugar
    glucose | dextrose
    pyrite | fools gold | iron pyrite
    pvc | polyvinyl chloride
    halite | rock salt
    anthracite | hard coal
    riboflavin | vitamin b2
    climate change | global warming
    higgs boson | god particle
    sirius | dog star
    neurons | nerve cells
    echidna | spiny anteater
    wolverine | skunk bear
    crayfish | crawfish | crawdad
    ermine | stoat
    elk | wapiti
    tadpole | polliwog | pollywog
    starfish | sea star
    termites | white ants
    borzoi | russian wolfhound
    avocado | alligator pear
    macadamia nut | queensland nut
    potatoes | spuds | taters
    peanut | goober pea
    tofu | bean curd | soybean curd
    pancakes | hotcakes | flapjacks
    cotton candy | candy floss | spun sugar
    potato chips | crisps
    soda water | club soda | seltzer | seltzer water
    soybean | soy
    buddha | siddhartha gautama | gautama buddha | siddhartha
    jesus | jesus christ | christ
    prince charles | king charles iii | charles iii
    taiwan | republic of china
    manchester united | manu
    chocolate chip cookie | toll house cookie
    cassava | manioc | yuca
    egg white | albumen
    foie gras | goose liver
    parmesan | parmigiano | parmigiano reggiano
    beer | brewski
    cadaver | corpse | dead body
    cemetery | graveyard
    jail | prison | hoosegow
    railroad | railway
    transcontinental railroad | transcontinental railway
    motorway | freeway
    streetcar | tram | trolley
    airship | dirigible
    dead end | cul de sac
    skillet | frying pan
    chalkboard | blackboard
    seesaw | teeter totter
    slot machine | one armed bandit
    polygraph | lie detector
    microwave | microwave oven
    spittoon | cuspidor
    tuxedo | dinner jacket
    wig | peruke | periwig
    luggage | baggage
    handkerchief | hankie | hanky
    dentures | false teeth
    faucet | spigot
    drapes | curtains
    parka | anorak
    underwear | undies
    six shooter | six gun
    wedding dress | wedding gown
    movie | film | motion picture
    synthesizer | synth
    blog | weblog
    light bulb | electric lamp
    atomic bomb | a bomb | nuclear bomb | atom bomb
    nuclear weapons | nukes | atomic weapons
    autumn | fall
    teacher | educator | schoolteacher
    bullfighter | matador | toreador
    tightrope walker | funambulist
    emt | emergency medical technician
    milliner | hatmaker | hat maker
    sommelier | wine steward
    flutist | flautist
    ballerina | ballet dancer
    journalist | reporter
    sailor | mariner | seafarer
    sleight of hand | legerdemain | prestidigitation
    gibberish | gobbledygook
    paper folding | origami
    pen name | nom de plume | pseudonym
    love letter | billet doux
    shorthand | stenography
    skydiving | parachuting
    long jump | broad jump
    science fiction | sci fi
    marriage | matrimony
    greed | avarice
    courage | bravery
    fear of heights | acrophobia
    fear of strangers | xenophobia
    fear of open spaces | agoraphobia
    let the buyer beware | caveat emptor | buyer beware
    i think therefore i am | cogito ergo sum
    i came i saw i conquered | veni vidi vici
    o come all ye faithful | adeste fideles
    twas the night before christmas | a visit from st nicholas
    whistlers mother | arrangement in grey and black
    daylight saving time | daylight savings time | daylight savings
    american indians | native americans
    latter day saints | mormon church | church of jesus christ of latter day saints
    eucharist | holy communion | lords supper
    rosh hashanah | jewish new year
    synagogue | shul | temple
    taoism | daoism
    voodoo | vodou
    ten commandments | decalogue
    judgment day | last judgment
    halloween | all hallows eve
    memorial day | decoration day
    epiphany | three kings day
    pentecost | whitsunday | whit sunday
    torah | pentateuch
    golgotha | calvary
    sea of galilee | lake tiberias
    freemasons | masons
    jesuits | society of jesus
    virgin mary | st mary | mother mary
    three wise men | magi | three kings
    italy | italia
    dhaka | dacca
    gdansk | danzig
    nanjing | nanking
    qingdao | tsingtao
    szechuan | sichuan
    strasbourg | strassburg
    mallorca | majorca
    dardanelles | hellespont
    anatolia | asia minor
    cape canaveral | canaveral
    antarctic ocean | southern ocean
    french riviera | cote dazur
    k2 | mount godwin austen
    black forest | schwarzwald
    rio grande | rio bravo
    iberian peninsula | iberia
    houses of parliament | palace of westminster | westminster palace
    white house | 1600 pennsylvania avenue
    london eye | millennium wheel
    st pauls cathedral | st pauls
    colosseum | coliseum | flavian amphitheater
    faroe islands | faeroes | faroes
    hapsburgs | habsburgs
    byzantine empire | eastern roman empire
    east germany | german democratic republic | gdr
    marshall plan | european recovery program
    custers last stand | battle of the little bighorn | little bighorn | little big horn
    boer war | south african war
    d day | normandy invasion | invasion of normandy | operation overlord
    president of the united states | potus | us president | american president
    secret agent | spy
    silk road | silk route
    iran contra affair | iran contra scandal | iran contra
    warren commission | warren report
    gunfight at the ok corral | shootout at the ok corral
    indianapolis 500 | indy 500
    french open | roland garros
    horse racing | horse races
    washington commanders | washington redskins | washington football team
    pan american games | pan am games
    the ed sullivan show | toast of the town
    snl | saturday night live
    royal canadian mounted police | mounties | rcmp
    us dollar | american dollar
    pound sterling | british pound | pound
    flo jo | florence griffith joyner
    unabomber | ted kaczynski
    boston strangler | albert desalvo
    red baron | manfred von richthofen
    birdman of alcatraz | robert stroud
    lawrence of arabia | te lawrence
    typhoid mary | mary mallon
    duchess of windsor | wallis simpson
    billy the kid | william bonney | henry mccarty
    sundance kid | harry longabaugh
    blackbeard | edward teach
    wild bill hickok | james butler hickok
    the red eminence | cardinal richelieu | richelieu
    son of sam | david berkowitz
    papa doc | francois duvalier
    baby doc | jean claude duvalier
    muddy waters | mckinley morganfield
    posh spice | victoria beckham
    ginger spice | geri halliwell
    kemal ataturk | ataturk | mustafa kemal
    charles lindbergh | lucky lindy
    louis xiv | the sun king
    prince andrew | duke of york
    prince philip | duke of edinburgh
    prince albert | prince consort
    robert f kennedy | bobby kennedy | rfk
    edward kennedy | ted kennedy | teddy kennedy
    jacqueline kennedy | jacqueline onassis | jacqueline bouvier
    pope john paul ii | john paul ii | karol wojtyla
    zhou enlai | chou en lai
    mikhail baryshnikov | misha baryshnikov
    canute | cnut
    haile selassie | ras tafari
    ringo starr | richard starkey
    voltaire | francois marie arouet
    moliere | jean baptiste poquelin
    george orwell | eric blair | eric arthur blair
    lewis carroll | charles dodgson | charles lutwidge dodgson
    o henry | william sydney porter
    saki | hh munro
    ed mcbain | evan hunter
    agatha christie | mary westmacott
    charlotte bronte | currer bell
    anne bronte | acton bell
    marilyn monroe | norma jean baker | norma jeane mortenson
    malcolm x | malcolm little
    genghis khan | temujin | chinggis khan
    el greco | domenikos theotokopoulos
    marie curie | marie sklodowska curie
    judas | judas iscariot
    hillary clinton | hillary rodham | hillary rodham clinton
    darth vader | anakin skywalker
    voldemort | lord voldemort | tom riddle
    spider man | peter parker
    iron man | tony stark
    incredible hulk | bruce banner | hulk
    two face | harvey dent
    zorro | don diego de la vega
    simon templar | the saint
    wile e coyote | the coyote
    tarzan | lord greystoke
    goblet | chalice
    shazam | billy batson
    artful dodger | jack dawkins
    british petroleum | bp
    aol | america online
    ibm | international business machines
    national geographic | nat geo
    new york times | ny times
    victoria and albert museum | v and a
    johnson and johnson | j and j
    inxs | in excess
    gone with the wind | gwtw
    absolutely fabulous | ab fab
    king james bible | kjv | king james version
    pi | 3 14 | 3 14159 | 3 1416
    blackjack | vingt et un
    sideburns | muttonchops | mutton chops
    buttocks | derriere | butt
    marathon | 26 2 miles
    prisoner of war | pow
    psi | pounds per square inch
`);

// these only work in one direction. "gas" is enough for gasoline, but gasoline isn't a state of matter
export const SHORTCUTS = toDirections(`
    gasoline > gas | petrol
    dwayne johnson > the rock
    ford mustang > mustang
    vietnam war > vietnam
    san francisco 49ers | 49ers > niners | forty niners
    montreal canadiens | canadiens > habs
    department of agriculture > usda
    department of transportation > dot
    department of defense | defense department | pentagon > dod
    department of homeland security | homeland security > dhs
    theodore roosevelt > tr
    george w bush > dubya
    st peters basilica > st peters
    empire state building > empire state
    big toe > hallux
    superman > man of steel
    batman > caped crusader
    sherlock holmes > holmes
    mister spock > spock
    captain kirk > kirk
    jk rowling > rowling
    jrr tolkien > tolkien
    prohibition > 18th amendment
    bruce springsteen > the boss
    william shakespeare | shakespeare > the bard
    rock and roll > rock
    soda | soda pop | soft drink > pop
    tuberculosis > consumption
    microphone > mike
    vice president > veep
    kangaroo > roo
    university of pennsylvania > penn
    fahrenheit > f
    carbon monoxide > co
    petroleum > oil | crude oil
    french fries > fries
    budweiser > bud
    blackjack > 21
    twitter > x
    facebook > meta
    mercury > quicksilver
    submarine > sub
    submarine sandwich > sub | hero
    flashlight > torch
    apartment > flat
    condominium > condo
    dormitory > dorm
    professional > pro
    referee > ref
    quarterback > qb
    quadriceps > quads
    umbrella > brolly
    sunglasses > shades
    sneakers > tennis shoes
    world wide web > internet
    atm > cash machine
    fbi > feds
    irs > internal revenue
    heroin > smack
    black death | bubonic plague | black plague > plague
    plague > black death | bubonic plague | black plague
    mary i | mary tudor > bloody mary | mary tudor | mary i
    elizabeth ii > queen elizabeth
    elizabeth i > queen elizabeth
    new york > new york state | new york city | nyc | big apple
    new york city > new york
    south korea > korea
    washington state > washington
    dominican republic > dominican
    papua new guinea > new guinea | png
    san francisco > frisco
    kuala lumpur > kl
    metropolitan museum of art | metropolitan museum > met
    absent without leave > awol
    driving under the influence > dui | dwi
    michael jackson > mj
    rolling stones > stones
    star trek the next generation > next generation | tng
    tablespoon > tbsp
    kilometer > km
    centimeter > cm
    university of texas > ut
    university of california berkeley > cal
    super mario brothers > mario
    alaska > ak
    arizona > az | ariz
    arkansas > ar | ark
    california > ca | cali | calif
    colorado > colo
    connecticut > ct | conn
    delaware > del
    florida > fl | fla
    georgia > ga
    idaho > id
    illinois > il | ill
    indiana > ind
    iowa > ia
    kansas > ks | kan
    kentucky > ky
    maryland > md
    massachusetts > ma | mass
    michigan > mi | mich
    minnesota > mn | minn
    mississippi > ms | miss
    missouri > mo
    montana > mt | mont
    nebraska > neb
    nevada > nv | nev
    oklahoma > ok | okla
    oregon > ore
    pennsylvania > pa | penn
    tennessee > tn | tenn
    texas > tx | tex
    utah > ut
    vermont > vt
    virginia > va
    washington > wa | washington state
    wisconsin > wi | wis
    wyoming > wy
    nova scotia > ns
    kiwi fruit > kiwi | chinese gooseberry
    ibuprofen > advil | motrin
    cocaine > coke
    boston > beantown
    new orleans > the big easy | the crescent city
    detroit > motor city | motown
    chicago > windy city
    paris > city of light
    rome > eternal city
    philadelphia > city of brotherly love | phila
    denver > mile high city
    nashville > music city
    pittsburgh > steel city
    san francisco > san fran
    los angeles > city of angels
    las vegas > sin city
    washington dc > district of columbia | the district
    japan > nippon
    germany > deutschland
    greece > hellas
    switzerland > swiss confederation
    vietnam war > nam
    mediterranean sea | mediterranean > the med
    atlantic ocean | atlantic > the pond
    babe ruth > the bambino | the sultan of swat
    louis armstrong > satchmo
    frank sinatra > ol blue eyes
    richard nixon | nixon | richard m nixon > tricky dick
    calvin coolidge | coolidge > silent cal
    martin van buren > old kinderhook
    george patton | patton > old blood and guts
    duke of wellington | wellington > iron duke
    otto von bismarck | bismarck > iron chancellor
    margaret thatcher | thatcher > iron lady
    florence nightingale | nightingale > lady with the lamp
    elizabeth i | queen elizabeth i > virgin queen | good queen bess
    joe louis > brown bomber
    joe dimaggio > joltin joe
    ty cobb > georgia peach
    willie mays > say hey kid
    pete rose > charlie hustle
    jack nicklaus > golden bear
    joe namath > broadway joe
    aretha franklin > queen of soul
    benny goodman > king of swing
    james brown > godfather of soul
    william tecumseh sherman > general sherman
    arnold schwarzenegger > governator
    napoleon | napoleon bonaparte > little corporal
    abraham lincoln | lincoln > the great emancipator
    wright brothers > orville and wilbur wright | wilbur and orville wright
    coen brothers > joel and ethan coen
    bonnie and clyde > bonnie parker and clyde barrow
    colonel sanders > harland sanders
    simon and garfunkel > paul simon and art garfunkel
    chicago cubs | cubs > cubbies
    ibm > big blue
    7 up > uncola
    model t > tin lizzie
    prison | jail > the big house | the slammer
    wolf > canis lupus
    lion > panthera leo | king of beasts
    corn > zea mays
    gold > aurum
    silver > argentum
    baby > infant | newborn
    moon > luna
    restaurant > eatery
    mother > mom | mum | mommy
    father > dad | daddy
    grandmother > grandma | granny
    grandfather > grandpa | granddad
    child > kid
    dog > doggie | pooch
    cat > kitty | feline
`);

// not quite the same thing, or not anymore. it depends on what the clue is looking for, so give them another chance to say it
export const RELATED = toGroups(`
    istanbul | constantinople | byzantium
    thailand | siam
    iran | persia
    sri lanka | ceylon
    ethiopia | abyssinia
    zimbabwe | rhodesia
    taiwan | formosa
    belize | british honduras
    tokyo | edo
    st petersburg | leningrad | petrograd
    volgograd | stalingrad
    soviet union | russia | ussr
    england | great britain | united kingdom
    soccer | football
    st paul | saul
    turtle | tortoise
    hurricane | typhoon | cyclone
    inuit | eskimo
    zeus | jupiter | jove
    hera | juno
    poseidon | neptune
    ares | mars
    aphrodite | venus
    hermes | mercury
    athena | minerva
    artemis | diana
    hephaestus | vulcan
    dionysus | bacchus
    eros | cupid
    hades | pluto
    demeter | ceres
    cronus | saturn
    odysseus | ulysses
    heracles | hercules
    odin | woden
`);

// clues that only have a last name for an answer. their first name can't be wrong, but it takes knowing what it is
export const FULL_NAMES = toGroups(`
    lincoln | abraham lincoln
    eisenhower | dwight eisenhower | dwight d eisenhower | ike
    nixon | richard nixon
    jefferson | thomas jefferson
    grant | ulysses s grant | ulysses grant
    truman | harry truman | harry s truman
    reagan | ronald reagan
    kennedy | john f kennedy | john kennedy
    clinton | bill clinton
    cleveland | grover cleveland
    madison | james madison
    wilson | woodrow wilson
    mckinley | william mckinley
    garfield | james garfield | james a garfield
    taft | william howard taft
    hoover | herbert hoover
    harding | warren g harding | warren harding
    coolidge | calvin coolidge
    buchanan | james buchanan
    monroe | james monroe
    hamilton | alexander hamilton
    franklin | benjamin franklin | ben franklin
    columbus | christopher columbus
    beethoven | ludwig van beethoven
    mozart | wolfgang amadeus mozart | wolfgang mozart
    bach | johann sebastian bach | js bach
    handel | george frideric handel | george handel
    haydn | joseph haydn | franz joseph haydn
    tchaikovsky | pyotr ilyich tchaikovsky | peter ilyich tchaikovsky | pyotr tchaikovsky | peter tchaikovsky
    wagner | richard wagner
    chopin | frederic chopin
    schubert | franz schubert
    liszt | franz liszt
    brahms | johannes brahms
    verdi | giuseppe verdi
    puccini | giacomo puccini
    rossini | gioachino rossini
    vivaldi | antonio vivaldi
    stravinsky | igor stravinsky
    picasso | pablo picasso
    van gogh | vincent van gogh
    monet | claude monet
    manet | edouard manet
    gauguin | paul gauguin
    rodin | auguste rodin
    goya | francisco goya
    matisse | henri matisse
    cezanne | paul cezanne
    degas | edgar degas
    dali | salvador dali
    toulouse lautrec | henri de toulouse lautrec
    whistler | james whistler | james mcneill whistler
    bismarck | otto von bismarck
    stalin | joseph stalin
    lenin | vladimir lenin
    trotsky | leon trotsky
    khrushchev | nikita khrushchev
    gorbachev | mikhail gorbachev
    putin | vladimir putin
    mussolini | benito mussolini
    hitler | adolf hitler
    churchill | winston churchill
    thatcher | margaret thatcher
    franco | francisco franco
    castro | fidel castro
    bolivar | simon bolivar
    garibaldi | giuseppe garibaldi
    disraeli | benjamin disraeli
    nehru | jawaharlal nehru
    robespierre | maximilien robespierre
    machiavelli | niccolo machiavelli
    custer | george custer | george armstrong custer
    sherman | william tecumseh sherman | william t sherman
    patton | george patton | george s patton
    macarthur | douglas macarthur
    einstein | albert einstein
    newton | isaac newton
    darwin | charles darwin
    edison | thomas edison | thomas alva edison
    tesla | nikola tesla
    freud | sigmund freud
    pasteur | louis pasteur
    copernicus | nicolaus copernicus
    kepler | johannes kepler
    gutenberg | johannes gutenberg
    marconi | guglielmo marconi
    nobel | alfred nobel
    pulitzer | joseph pulitzer
    nietzsche | friedrich nietzsche
    descartes | rene descartes
    kant | immanuel kant
    marx | karl marx
    magellan | ferdinand magellan
    pizarro | francisco pizarro
    cortes | hernando cortes | hernan cortes
    balboa | vasco nunez de balboa
    lindbergh | charles lindbergh
    hemingway | ernest hemingway
    faulkner | william faulkner
    steinbeck | john steinbeck
    dickens | charles dickens
    tolstoy | leo tolstoy
    chekhov | anton chekhov
    ibsen | henrik ibsen
    cervantes | miguel de cervantes
    chaucer | geoffrey chaucer
    milton | john milton
    keats | john keats
    byron | lord byron
    kipling | rudyard kipling
    longfellow | henry wadsworth longfellow
    tennyson | alfred lord tennyson | alfred tennyson
    thoreau | henry david thoreau
    poe | edgar allan poe
    frost | robert frost
    shaw | george bernard shaw
    houdini | harry houdini
    disney | walt disney
    elvis | elvis presley
    poirot | hercule poirot
    spock | mister spock
`);

// a nickname is enough for a team. there might be more than one team with it, but the clue is only about one of them
export const TEAM_CITIES = [
    "anaheim arizona atlanta baltimore boston brooklyn buffalo calgary california carolina charlotte chicago cincinnati cleveland colorado columbus",
    "dallas denver detroit edmonton florida hartford houston indiana indianapolis jacksonville memphis miami milwaukee minnesota montreal nashville",
    "oakland orlando ottawa philadelphia phoenix pittsburgh portland sacramento seattle tennessee texas toronto utah vancouver washington winnipeg"
]
    .flatMap(cities => cities.split(" "))
    .concat(
        "golden state|green bay|kansas city|la|las vegas|los angeles|new england|new jersey|new orleans|new york|oklahoma city|san antonio|san diego|san francisco|san jose|st louis|tampa bay|vegas".split(
            "|"
        )
    );

export const TEAM_NICKNAMES = new Set([
    ...`
    49ers angels astros athletics avalanche bears bengals bills blackhawks blazers braves brewers broncos browns bruins bucks
    buccaneers bulls canadiens canucks capitals cardinals cavaliers celtics chargers chiefs clippers colts commanders cowboys coyotes
    cubs devils diamondbacks dodgers dolphins ducks eagles falcons flames flyers giants grizzlies guardians hawks heat hornets
    hurricanes indians islanders jaguars jazz jets kings knicks kraken lakers lightning lions magic mariners marlins mavericks mets
    nationals nets nuggets oilers orioles pacers packers padres panthers patriots pelicans penguins phillies pirates pistons predators
    raiders rams rangers raptors ravens rays redskins reds rockets rockies royals sabres saints seahawks senators sharks spurs steelers
    stars suns supersonics texans thunder tigers timberwolves titans twins vikings warriors wild wizards yankees
`
        .trim()
        .split(/\s+/),
    "blue jackets",
    "blue jays",
    "maple leafs",
    "red sox",
    "red wings",
    "trail blazers",
    "white sox"
]);
