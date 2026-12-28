// how to say words that the local voice gets wrong, written in the phonemes that it uses. it passes along anything with a stress mark in it as-is.
// capital letters are vowels: A as in "say", I as in "my", O as in "go", W as in "how", Y as in "boy". multiple words are joined by underscores.
// words in lowercase are also replaced when they're capitalized
const PRONUNCIATIONS = `
A_Cappella=ˌɑ_kəpˈɛlə Aaliyah=ɑlˈiə Ababa=ˈæbəbə ABBA=ˈæbə Abbas=əbˈɑs Abbott=ˈæbət Abby=ˈæbi Abdel=ˈɑbdɛl Abdul=æbdˈul Abe=ˈAb Abelard=ˈæbəlˌɑɹd Abram=ˈAbɹəm
Abrams=ˈAbɹəmz Absalom=ˈæbsələm Absolut=ˈæbsəlˌut Abu=ˈɑbu Abzug=ˈæbzʊɡ academies=əkˈædəmiz acai=ˌɑsɑˈi Achebe=ɑʧˈAbA Acheson=ˈæʧəsən Achille=əʃˈil
Ackroyd=ˈækɹˌYd acorns=ˈAkɔɹnz Acura=ˈækjəɹə Addams=ˈædəmz Adele=ədˈɛl Adenauer=ˈædᵊnˌWəɹ Adidas=ədˈidəs Adirondack=ˌædəɹˈɑndæk Adirondacks=ˌædəɹˈɑndæks
Adlai=ˈædlA Adolf=ˈAdɑlf Adolph=ˈAdɔlf Adrien=ˈAdɹiən Adrienne=ˌAdɹiˈɛn adversaries=ˈædvəɹsˌɛɹiz advertisement=ˌædvəɹtˈIzmənt Advil=ˈædvˌɪl Aegean=ɪʤˈiən
Aeneas=ənˈiəs Aerosmith=ˈɛɹOsmˌɪθ Aeschylus=ˈɛskələs affect=əfˈɛkt affects=əfˈɛkts Affleck=ˈæflɛk agar=ˈAɡəɹ Agassi=ˈæɡəsi Agatha=ˈæɡəθə Agee=ˈAʤi
Agnes=ˈæɡnəs Agnew=ˈæɡnu Aguilera=ˌɑɡəlˈɛɹə Ahab=ˈAhˌæb Ahmed=ˈɑmɛd Aida=Iˈidə Aikman=ˈAkmən Aires=ˈIɹˌAz Akhenaten=ˌɑkənˈɑtᵊn Alanis=əlˈænəs Alba=ˈælbə
Albee=ˈɔlbi Alberto=ælbˈɛɹtO Alcoa=ˈælkOə Aldous=ˈɔldəs Aleichem=əlˈAkəm Alejandro=ˌɑləhˈɑndɹO Alexandre=ˌæləɡzˈɑndɹə Alexei=əlˈɛksA Alfonso=ælfˈɑnzO
Alfredo=ælfɹˈAdO aliens=ˈAliənz Alison=ˈæləsən Alistair=ˈælɪstˌɛɹ Alito=əlˈitO Allahabad=ˈæləhəbˌɑd Alleghenies=ˌæləɡˈAniz Allegheny=ˌæləɡˈAni Allende=ɑjˈɛndA
Allison=ˈæləsən Almodovar=ˌælmədˈOvɑɹ Alois=ˈælOˌɪs Aloysius=ˌæləwˈɪʃəs Alphonse=ælfˈɑnz Altair=ɑltˈɛɹ Althea=ælθˈiə Alvarez=ˈælvəɹˌɛz Alzheimer=ˈælzhˌIməɹ
Amadeus=ˌɑmədˈAəs Amanda=əmˈændə ambassadors=æmbˈæsədəɹz Ambrose=ˈæmbɹˌOz Ameche=əmˈiʧi Amelie=ˌæməlˈi Amerigo=əmˈɛɹɪɡˌO Amiens=ˌɑmjˈæn Amin=ɑmˈin
Amistad=ˈæmɪstˌæd Amityville=ˈæmɪtivˌɪl Amman=ɑmˈɑn Amor=əmˈɔɹ Amore=ɑmˈɔɹA amphibian=æmfˈɪbiən amphibians=æmfˈɪbiənz amphibious=æmfˈɪbiəs
amphitheater=ˈæmfəθˌiəTəɹ amphitheatre=ˈæmfəθˌiəTəɹ Amundsen=ˈɑmənsən Anais=ˌænəˈis Anatoly=ˌænətˈOli anchovies=ænʧˈOviz Andalusian=ˌændəlˈuʒən Andre=ˈɑndɹA
Andrea=ˈændɹiə Andreas=ɑndɹˈAəs Andropov=ændɹˈOpɔf Angela=ˈænʤələ Angeles=ˈænʤələs Angelo=ˈænʤəlO Angelou=ˈænʤəlˌO Anheuser=ˈænhˌYzəɹ Anna=ˈænə
Annabel=ˈænəbˌɛl Annalise=ˈænəlˌis Annenberg=ˈænənbˌɜɹɡ annexing=ənˈɛksɪŋ antibacterial=ˌæntibæktˈɪɹiəl antibodies=ˈæntɪbˌɑdiz Antoine=ɑntwˈɑn Antoni=ˈæntəni
Antonio=æntˈOniˌO Anwar=ˈænwɑɹ Anya=ˈɑnjə Apaches=əpˈæʧiz Apgar=ˈæpɡəɹ Appetit=ˌæpətˈi apprenticed=əpɹˈɛntəst Aqaba=ˈɑkəbə Aquinas=əkwˈInəs Aquino=əkˈinO
Aquitaine=ˈækwətˌAn Aral=ˈɛɹəl Aramaic=ˌɛɹəmˈAɪk Aramis=ˈɛɹəmɪs Arcaro=ɑɹkˈɑɹO archangel=ˌɑɹkˈAnʤəl Ardennes=ɑɹdˈɛn Ares=ˈɛɹiz Aretha=əɹˈiθə
Argentine=ˈɑɹʤəntˌin aria=ˈɑɹiə Ariana=ˌɑɹiˈɑnə Aristide=ˌɑɹɪstˈid Arles=ˈɑɹl Armani=ɑɹmˈɑni Arnaz=ɑɹnˈɛz Arnold=ˈɑɹnəld arriving=əɹˈIvɪŋ Arsenio=ɑɹsˈɛniˌO
Artie=ˈɑɹti Asbury=ˈæzbˌɛɹi Asheville=ˈæʃvˌɪl Asimov=ˈæzəmˌɔf Aslan=ˈæzlˌæn Assange=əsˈɑnʒ Aston=ˈæstən Astor=ˈæstəɹ Astrid=ˈæstɹɪd Atacama=ˌætəkˈɑmə
Atari=ətˈɑɹi Athos=ˈæθˌOs Atkins=ˈætkɪnz Atkinson=ˈætkənsən attache=ˌæTəʃˈA Attenborough=ˈætᵊnbəɹˌO Attlee=ˈætli Atwood=ˈætwˌʊd Auel=ˈWəl Auerbach=ˈWəɹbˌɑk
augmented=ɔɡmˈɛntᵻd Auguste=ɔɡˈust Aurelius=ɔɹˈiliəs Auschwitz=ˈWʃwˌɪts Aussie=ˈɔsi Austen=ˈɔstɪn autobahn=ˈɔTəbˌɑn autographed=ˈɔtəɡɹˌæft
autoimmune=ˌɔTOɪmjˈun aux=ˈO Ava=ˈAvə Avant-Garde=ˌævˌɑnt_ɡˈɑɹd Avedon=ˈævɛdɑn Avery=ˈAvəɹi Avicii=əvˈiʧi Avila=ˈɑvələ Aviv=əvˈiv avocado=ˌævəkˈɑdO Avoy=ˈævY
awhile=əwˈIl axolotl=ˈæksəlˌɑTᵊl Ayesha=Iˈiʃə Aykroyd=ˈækɹYd Aysap=ˈAsˌæp azaleas=əzˈAljəz Baal=bˈAl baccarat=bˌɑkəɹˈɑ Bacchus=bˈækəs Bacharach=bˈækəɹˌæk
Backstreet=bˈækstɹˌit Baden=bˈɑdᵊn Baez=bˈIˌɛz Bahia=bəhˈiə Baja=bˈɑhɑ Balfour=bˈælfɔɹ ballets=bælˈAz Ballou=bəlˈu Balthazar=bˈælθəzəɹ Balzac=bˈɔlzæk
Bara=bˈɛɹə Barack=bəɹˈɑk Bardot=bɑɹdˈO Barkley=bˈɑɹkli Barnabas=bˈɑɹnəbəs barons=bˈɛɹənz Barrie=bˈɛɹi Barris=bˈɛɹɪs Barry=bˈɛɹi Bartholomew=bɑɹθˈɑləmjˌu
Bartok=bˈɑɹtɑk Bartolomeo=bˌɑɹTələmˈAO Baruch=bəɹˈuk Bastille=bæstˈil Batista=bətˈistə battalions=bətˈæljənz Battlestar=bˈæTᵊlstˌɑɹ Baudouin=bOdwˈæn
Bayard=bˈAəɹd Bayeux=bIjˈu Bayh=bˈI bayonet=bˌAənˈɛt Bayreuth=bIɹˈYt Bea=bˈi Beal=bˈil Beaujolais=bˌOʒəlˈA Beauvoir=bOvwˈɑɹ Bechdel=bˈɛkdᵊl Beckham=bˈɛkəm
becomes=bəkˈʌmz Bede=bˈid Beef_Bourguignon=bˌif_bˌʊɹɡinjˈOn Beethoven=bˈAtˌOvən beignet=bɛnjˈA Beijing=bAʤˈɪŋ Belafonte=bˌɛləfˈɑnti Belichick=bˈɛləʧˌɪk
beliefs=bəlˈifs Bendix=bˈɛndɪks Bengal=bɛŋɡˈɔl Benin=bənˈin bequeathed=bəkwˈiðd beret=bəɹˈA berets=bəɹˈAz Berlioz=bˈɛɹliˌOz Berlusconi=bˌɛɹluskˈOni
Bernice=bəɹnˈis Bernini=bəɹnˈini Bertolt=bˈɜɹtOlt Bertolucci=bˌɛɹtəlˈuʧi Betelgeuse=bˈiTᵊlʤˌus Beth=bˈɛθ Bethlehem=bˈɛθləhˌɛm Bewitched=bɪwˈɪʧt
Beyonce=biˈɑnsA Bezos=bˈAzOs Bhutto=bˈutO Bialystock=biˈælɪstˌɑk Bianca=biˈɑŋkə bicycles=bˈIsɪkəlz Biel=bˈil Bienvenue=bjˌɛnvənˈu Bifrost=bˈIfɹɔst
Binoche=bənˈOʃ Bizet=bizˈA Bjork=bjˈɔɹk Bjorn=bjˈɔɹn Blackbeard=blˈækbɪɹd Blanchett=blˈænʧət blase=blɑzˈA Bluey=blˈui Blythe=blˈIθ Boccaccio=bOkˈɑʧiˌO
Bogie=bˈOɡi Bogota=bˌOɡətˈɑ boheme=bOˈɛm Bohr=bˈɔɹ Bois=bwˈɑ Boitano=bYtˈɑnO Bojangles=bOʤˈæŋɡəlz Boleyn=bʊlˈɪn Bolger=bˈOlʤəɹ Bolivar=bˈɑləvɑɹ
Bologna=bəlˈOnjə Bolshoi=bOlʃˈY Bon_Appetit=bˌOn_ˌæpətˈi bonobo=bənˈObO Book_of_Job=bˌʊk_əv_ʤˈOb Borges=bˈɔɹhɛs Boris=bˈɔɹɪs borrowing=bˈɑɹOɪŋ Bosch=bˈɑʃ
Bosporus=bˈɑspəɹəs Botticelli=bˌɑTəʧˈɛli boudoir=bˈudwˌɑɹ bougie=bˈuʒi bouillon=bˈuljɑn bouquets=bukˈAz Boutros=bˈutɹOs bovines=bˈOvˌInz Bowdoin=bˈOdᵊn
Bowie=bˈOi Bradshaw=bɹˈædʃˌɔ Brahe=bɹˈɑhi Brandeis=bɹˈændIs Braugher=bɹˈWəɹ Braun=bɹˈɔn breathed=bɹˈiðd Bremen=bɹˈɛmən Brian=bɹˈIən Bride=bɹˈId
Brideshead=bɹˈIdzhˌɛd Brien=bɹˈIən brigades=bɹɪɡˈAdz Brigham=bɹˈɪɡəm Brigitte=bɹəʒˈit Britney=bɹˈɪtni Brontosaurus=bɹˌɑntəsˈɔɹəs Brosnahan=bɹˈɑznəhˌæn
Brosnan=bɹˈɑznən Brownell=bɹWnˈɛl Brubeck=bɹˈubɛk Bruegel=bɹˈuɡᵊl brulee=bɹulˈA Bryson=bɹˈIsən Buchanan=bjukˈænən Budweiser=bˈʌdwˌIzəɹ Buena=bwˈAnə
Buendia=bwɛndˈiə Buenos=bwˌAnəs Buffett=bˈʌfət Buick=bjˈuɪk Bukowski=bukˈWski Bulger=bˈʌlɡəɹ Burgess=bˈɜɹʤəs Burgoyne=bɜɹɡˈYn Burrell=bəɹˈɛl Burroughs=bˈɜɹOz
Buscemi=busˈɛmi Busch=bˈʊʃ Busey=bjˈusi Butkus=bˈʌtkɪs Byron=bˈIɹən C'est=sˈA C'est_La_Vie=sˌA_lɑ_vˈi cabinets=kˈæbənəts Caddyshack=kˈædiʃˌæk Cadiz=kədˈɪz
cafes=kæfˈAz Caicos=kˈAkOs Cairo=kˈIɹO Caitlin=kˈAtlɪn Calabasas=kˌæləbˈæsəs Calais=kælˈA Caleb=kˈAləb Calhoun=kælhˈun caliph=kˈæləf Callahan=kˈæləhˌæn
Calle=kˈɑjA Caltech=kˈæltˌɛk Calvert=kˈælvəɹt Camaro=kəmˈɛɹO cameos=kˈæmiˌOz Camila=kəmˈilə Camille=kəmˈil Camus=kɑmˈu Candide=kɑndˈid canines=kˈAnˌInz
Canis=kˈAnəs canisters=kˈænəstəɹz Canseco=kˌænsˈɛkO Canton=kˈæntən Capek=ʧˈɑpɛk capita=kˈæpɪtə Capitoline=kˈæpəTəlˌIn capo=kˈɑpO Capone=kəpˈOn carats=kˈɛɹəts
Caravaggio=kˌɛɹəvˈɑʤiˌO Carell=kəɹˈɛl caricatures=kˈɛɹəkəʧəɹz Carlos=kˈɑɹlOs Carmen=kˈɑɹmən Carnarvon=kəɹnˈɑɹvən carnivores=kˈɑɹnəvˌɔɹz Caro=kˈɑɹO
Carolinian=kˌɛɹəlˈɪniən Carolyn=kˈɛɹəlɪn Caron=kəɹˈɑn Carpe_Diem=kˌɑɹpA_dˈiəm Carr=kˈɑɹ Carradine=kˈɛɹədˌin Carre=kɑɹˈA Carrey=kˈɛɹi Carroll=kˈɛɹəl
Cartagena=kˌɑɹtəhˈAnə Carthy=kˈɑɹθi Cartney=kˈɑɹtni Casablanca=kˌæsəblˈæŋkə Casals=kəsˈɑlz Casbah=kˈæzbɑ Cassavetes=kˌæsəvˈitiz Cassio=kˈæsiˌO Cassis=kæsˈis
Catherine=kˈæθɹɪn Catskill=kˈætskˌɪl Cauthen=kˈɔθən caveat=kˈæviˌɑt Cayman=kˈAmən Ceausescu=ʧWʃˈɛsku Cecilia=səsˈiljə celebratory=sˈɛləbɹətˌɔɹi
celebrities=səlˈɛbɹɪtiz celebs=səlˈɛbz Celie=sˈili Celine=səlˈin Cellini=ʧəlˈini Celtics=sˈɛltɪks Cera=sˈɛɹə ceremonies=sˈɛɹəmˌOniz Cersei=sˈɜɹsi
Cervantes=səɹvˈɑntAz cerveza=səɹvˈAsə Cesar=sˈizəɹ Cesare=ʧˈAzəɹA cetera=sˈɛtəɹə Chabon=ʃˈAbɑn Chachi=ʧˈɑʧi Chadwick=ʧˈædwɪk Chagall=ʃəɡˈɑl Chaim=hˈIəm
Chalamet=ʃˈæləmˌA chamomile=kˈæməmˌil Chamonix=ʃˌæmənˈi Champaign=ʃæmpˈAn Champlain=ʃæmplˈAn Chan=ʧˈæn Chandon=ʃɑndˈOn Chanel=ʃənˈɛl Chaney=ʧˈAni
Chantilly=ʃæntˈɪli Chao=ʧˈW chaos=kˈAˌɑs Chapin=ʧˈApən Charbonneau=ʃˈɑɹbənˌO chariots=ʧˈɛɹiəts Charlaine=ʃɑɹlˈAn Charlene=ʃɑɹlˈin Charlize=ʃɑɹlˈiz
Charlton=ʧˈɑɹltᵊn Chartres=ʃˈɑɹtɹə Chartreuse=ʃɑɹtɹˈuz Chastain=ʧæstˈAn chastised=ʧæstˈIzd ChatGPT=ʧˌæt_ʤˌi_pˌi_tˈi Chatham=ʧˈætəm Chaucer=ʧˈɔsəɹ
Chavez=ʧˈɑvɛz Che=ʧˈA Cheadle=ʧˈidᵊl Chekhov=ʧˈɛkɔf Cheney=ʧˈAni Chennai=ʧˈɛnI Chenoweth=ʧˈɛnəwəθ Cherbourg=ʃˈɛɹbˌʊɹɡ Cheri=ʃəɹˈi Cherie=ʃəɹˈi Cheryl=ʃˈɛɹəl
Cheyenne=ʃIˈæn Chiffre=ʃˈifɹə Chipotle=ʧəpˈOtlA Chirac=ʃɪɹˈɑk Chiron=kˈIɹən Chisholm=ʧˈɪzəm Chloe=klˈOi Chopin=ʃˈOpæn Chou=ʤˈO Chretien=kɹAtjˈæn
Christensen=kɹˈɪstənsən Christiaan=kɹˈɪsʧən Christiane=kɹˌɪstiˈɑn Chu=ʧˈu Ciccone=ʧɪkˈOni cigars=sɪɡˈɑɹz Cimarron=sˈɪməɹˌɑn Cimino=ʧəmˈinO Cio=ʧˈO
Circe=sˈɜɹsi Cisneros=sɪsnˈɛɹOs citrine=sɪtɹˈin Ciudad=sjudˈɑd Claes=klˈɔs Clapton=klˈæptən Clarice=klˈɛɹɪs Claudette=klɔdˈɛt Claudine=klɔdˈin Clavell=kləvˈɛl
Clellan=klˈɛlən Clemenceau=klˌɛmənsˈO Cliburn=klˈIbəɹn cliche=kliʃˈA cliches=kliʃˈAz Clicquot=klikˈO Clintock=klˈɪntək Clouseau=kluzˈO Clure=klˈʊɹ
Coachella=kOʧˈɛlə Coelho=kwˈɛlO Coen=kˈOən Coeur=kˈɜɹ cogito=kˈOɡɪtˌO coif=kwˈɑf Colette=kəlˈɛt Colin=kˈɑlən Colleen=kɑlˈin Colman=kˈOlmən Colson=kˈOlsən
Comaneci=kˌOmənˈiʧ comets=kˈɑməts comin=kˈʌmən commandant=kˈɑməndˌɑnt comme=kˈʌm comments=kˈɑmɛnts companies=kˈʌmpəniz competed=kəmpˈitɪd
Compostela=kˌɑmpəstˈɛlə Comstock=kˈɑmstˌɑk Conan=kˈOnən Conaughey=kˈɑnəhˌA Concepcion=kənsˌɛpsiˈOn concerti=kənʧˈɛɹti concierge=kˌɑnsiˈɛɹʒ
Condoleezza=kˌɑndəlˈizə condors=kˈɑndˌɔɹz conducts=kəndˈʌkts Conehead=kˈOnhɛd Coneheads=kˈOnhɛdz Confucius=kənfjˈuʃəs Connally=kˈɑnəli Connell=kˈɑnəl
Connelly=kˈɑnəli Connick=kˈɑnɪk Connolly=kˈɑnəli Connor=kˈɑnəɹ Connors=kˈɑnəɹz Conrad=kˈɑnɹæd Constantin=kˈɑnstəntən Consuelo=kənswˈAlO Coogan=kˈuɡən
Copeland=kˈOplənd Copernicus=kəpˈɜɹnəkəs Copland=kˈOplənd Coppola=kˈOpələ Corbett=kˈɔɹbɪt Corbusier=kˌɔɹbusjˈA Cordell=kˌɔɹdˈɛl Cordoba=kˈɔɹdəbə
coriander=kˌɔɹiˈændəɹ Corleone=kˌɔɹliˈOni Cormac=kˈɔɹmək Cormick=kˈɔɹmɪk Cornell=kɔɹnˈɛl Cornwallis=kɔɹnwˈɔləs Cortez=kɔɹtˈɛz Cosby=kˈɔzbi Cosell=kOsˈɛl
Costa=kˈOstə Costanza=kəstˈænzə countrymen=kˈʌntɹimən Coup_de_Grace=kˌu_də_ɡɹˈɑs Coupland=kˈOplənd Couric=kˈɔɹɪk Courteney=kˈɔɹtni Cousteau=kˌustˈO
Cousy=kˈuzi covalent=kˌOvˈAlənt Cowell=kˈWᵊl Cowher=kˈWəɹ coyotes=kIˈOTiz Crae=kɹˈA Crea=kɹˈA Creighton=kɹˈAtən creme=kɹˈɛm Crenshaw=kɹˈɛnʃˌɔ
Crepe_Suzette=kɹˌAp_suzˈɛt Cristiano=kɹˌɪstiˈɑnO Cristina=kɹɪstˈinə Croce=kɹˈOʧi Crohn=kɹˈOn croissant=kɹəsˈɑnt croissants=kɹəsˈɑnts Croix=kɹˈY
Cruella=kɹuˈɛlə Crusoe=kɹˈusO Cruz=kɹˈuz crwth=kɹˈuθ Cthulhu=kəθˈulu Cuaron=kwɑɹˈOn Cuauhtemoc=kwWtˈAmək Cuellar=kwˈAɑɹ Cuervo=kwˈɛɹvO cul-de-sac=kˌʌl_də_sˈæk
Culloch=kˈʌlək Cullough=kˈʌlə cumin=kjˈumən Cunningham=kˈʌnɪŋhˌæm Cuomo=kwˈOmO Curacao=kjˈʊɹəsˌW cursed=kˈɜɹst Curtis=kˈɜɹtəs Cusack=kjˈusæk Custis=kˈʌstɪs
Cuyahoga=kˌIəhˈOɡə Cyndi=sˈɪndi Cyrano=sˈɪɹənO Cyril=sˈɪɹəl D'Amato=dəmˈɑTO D'Artagnan=dɑɹtˈænjən D'Or=dˈɔɹ Daenerys=dənˈɛɹəs Daguerre=dəɡˈɛɹ Dalai=dˈɑlI
Dali=dˈɑli Damian=dˈAmiən Damien=dˈAmiən Dana=dˈAnə dandelions=dˈændəlˌIənz Danielle=dænjˈɛl Dantes=dɑntˈɛs Danube=dˈænjub Danzig=dˈænzɪɡ Darin=dˈɛɹən
Darius=dəɹˈIəs Darrin=dˈɛɹɪn Darryl=dˈɛɹəl Darwin=dˈɑɹwən Dashiell=dˈæʃᵊl Davidson=dˈAvɪdsən Dazs=dˈɑs debonair=dˌɛbənˈɛɹ Debussy=dˌɛbjəsˈi debuts=dˈAbjuz
Deckard=dˈɛkəɹd defies=dɪfˈIz Degas=dəɡˈɑ Deion=dˈiɑn Deirdre=dˈɪɹdɹə deities=dˈiətiz Deja_Vu=dˌAʒɑ_vˈu Delacroix=dˌɛləkɹwˈɑ Delano=dˈɛlənˌO Delany=dəlˈAni
deleted=dɪlˈitəd Delia=dˈiljə Delillo=dəlˈɪlO Demille=dəmˈɪl Denali=dənˈɑli Denis=dˈɛnəs Denise=dənˈis Dennehy=dˈɛnəhi Denzel=dɛnzˈɛl Depardieu=dəpˌɑɹdjˈu
Depeche=dəpˈɛʃ depleted=dɪplˈitɪd Derby=dˈɜɹbi Derek=dˈɛɹɪk des=dˈA Des_Moines=dəmˈYn Desantis=dəsˈæntəs Deschanel=dˌAʃənˈɛl Desi=dˈɛzi Deux=dˈu deux=dˈu
Devereux=dˈɛvəɹˌO devices=dəvˈIsᵻz devised=dəvˈIzd Devito=dəvˈitO Dewar=dˈuəɹ Dewhurst=dˈɛwəɹst Dhabi=dˈɑbi Dia_De=dˌiə_dˌA Diablo=dˌIˈæblO
Diaghilev=diˈɑɡəlˌɛf Diahann=dIˈæn Diane=dIˈæn Diaz=dˈiɑz dictatorship=dɪktˈAtəɹʃˌɪp Diderot=dˌidəɹˈO Didrikson=dˈidɹɪksən Diedrich=dˈidɹɪk Diego=diˈAɡO
diem=dˈiɛm Dien_Bien_Phu=djˌɛn_bjˌɛn_fˈu Dietrich=dˈitɹɪk dieu=djˈɜ Dijon=diʒˈɑn Dina=dˈinə Dinah=dˈInə dino=dˈInO Dionne=diˈɑn Dior=diˈɔɹ Dios=diˈOs
diphthong=dˈɪfθˌɔŋ disciples=dɪsˈIpəlz disguise=dɪsɡˈIz disguised=dɪsɡˈIzd disguises=dɪsɡˈIzɪz Disraeli=dɪzɹˈAli divorcee=dəvˌɔɹsˈA Django=ʤˈæŋɡO
Djokovic=ʤˈOkəvˌɪʧ Dniester=nˈistəɹ Dodsworth=dˈɑdswəɹθ Doerr=dˈɔɹ doge=dˈOʤ Dolores=dəlˈɔɹəs Domenico=dəmˈɛnɪkˌO Domesday=dˈumzdˌA Domingo=dəmˈɪŋɡO
Dominic=dˈɑmənɪk Donahue=dˈɑnəhjˌu Donald=dˈɑnᵊld Donelson=dˈɑnəlsən Donne=dˈʌn Donnell=dˈɑnəl Donovan=dˈɑnəvən donut=dˈOnʌt donuts=dˈOnʌts
Doonesbury=dˈunzbˌɛɹi Dormand=dˈɔɹmənd Dorothea=dˌɔɹəθˈiə Dos_Equis=dˌOs_ˈɛkɪs Dos_Passos=dˌOs_pˈæsOs Dostoevsky=dˌɑstəjˈɛfski Dostoyevsky=dˌɑstəjˈɛfski
Doug=dˈʌɡ Douglas=dˈʌɡləs Douglass=dˈʌɡləs Dowd=dˈWd Downton=dˈWntᵊn drawing=dɹˈɔiŋ Dre=dɹˈA Drescher=dɹˈɛʃəɹ Dreyfus=dɹˈIfəs Drysdale=dɹˈIzdˌAl Duane=dwˈAn
Duarte=dwˈɑɹtA Dubcek=dˈubʧɛk Dubois=dubwˈɑ Duce=dˈuʧA Duchamp=duʃˈɑm Dukakis=dəkˈɑkəs Dulles=dˈʌləs Dumbledore=dˈʌmbəldˌɔɹ Duncan=dˈʌŋkən Dunham=dˈʌnəm
Dunkirk=dˈʌnkəɹk Dunne=dˈʌn Dupin=dupˈæn Duquesne=dukˈAn Duran=dəɹˈæn Dusseldorf=dˈusəldˌɔɹf Dutton=dˈʌtᵊn Duval=duvˈɑl Dwayne=dwˈAn Dwyane=dwˈAn Dyan=dIˈæn
Dylan=dˈɪlən E_Pluribus_Unum=ˌi_plˌʊɹəbəs_ˈunəm Earnshaw=ˈɜɹnʃˌɔ Eau_de=ˌO_də Ebenezer=ˌɛbənˈizəɹ Edinburgh=ˈɛdənbˌɜɹə Edouard=ˌɛdwˈɑɹd Eduard=ˈɛdwəɹd
Eero=ˈɛɹO Efron=ˈɛfɹɑn Eichmann=ˈIkmən Eid=ˈid Eiffel=ˈIfᵊl Eileen=Ilˈin Eilish=ˈIlɪʃ Eisen=ˈIzən Eisenberg=ˈIzənbˌɜɹɡ Eisenstein=ˈIzənstˌIn elan=Alˈɑn
elbows=ˈɛlbˌOz Eleanor=ˈɛlənˌɔɹ Elena=əlˈAnə Elia=ˈiliə Elias=əlˈIəs Elie=ˈɛli Elihu=ˈɛləhjˌu Elinor=ˈɛlənˌɔɹ Eliot=ˈɛliət Elise=əlˈis Elisha=əlˈIʃə
Eliza=ɪlˈIzə Elkhart=ˈɛlkhˌɑɹt Ellerbee=ˈɛləɹbi Elliott=ˈɛliət Ellis=ˈɛləs Ellroy=ˈɛlɹˌY Elmore=ˈɛlmɔɹ Eloi=ˈilˌY Eloise=ˈɛləwˌiz Elon=ˈilˌɑn eloped=əlˈOpt
Elroy=ɪlɹˈY Elvira=ɛlvˈIɹə Emanuel=əmˈænjuəl embalmed=ɛmbˈɑmd embassies=ˈɛmbəsiz embedded=ɪmbˈɛdᵻd Emeril=ˈɛməɹᵊl Emerson=ˈɛməɹsən Emil=Amˈil Emile=Amˈil
Emilio=əmˈiliˌO Emily=ˈɛməli Eminem=ˌɛmənˈɛm Emmanuel=əmˈænjuəl Emmett=ˈɛmət Emmitt=ˈɛmɪt Engelbert=ˈɛŋɡɪlbəɹt Engels=ˈɛŋɡᵊlz Enlai=ɛnlˈI ennui=ɑnwˈi
Enrico=ɛnɹˈikO Enrique=ɛnɹˈikA Enroe=ˈɛnɹO Enron=ˈɛnɹɑn Entire=ˈɛntIəɹ entree=ˈɑntɹA envoys=ˈɛnvYz epee=ˈApˌA Ephron=ˈɛfɹən eponymous=əpˈɑnəməs
Equifax=ˈɛkwɪfˌæks equinox=ˈikwənˌɑks eras=ˈɛɹəz Erdogan=ˈɛɹdəwˌɑn Erich=ˈɛɹɪk Erik=ˈɛɹɪk Erika=ˈɛɹɪkə Erikson=ˈɛɹɪksən Erle=ˈɛɹlə Errol=ˈɛɹəl
Erskine=ˈɜɹskˌIn Escobar=ˈɛskəbˌɑɹ Esme=ˈɛzmA Esmeralda=ˌɛzməɹˈɑldə Espanol=ˌɛspənjˈOl Estevez=ˈɛstəvˌɛz Estrada=ɛstɹˈɑdə Ethan=ˈiθən Etheridge=ˈɛθəɹˌɪʤ
Etienne=ˌAtiˈɛn evacuated=ɪvˈækjəwˌAtɪd Evan=ˈɛvən Evangelista=əvˌænʤəlˈistə Evel=ˈivᵊl Evelyn=ˈɛvəlɪn Evers=ˈɛvəɹz Evian=ˌAviˈɑn Evita=ɛvˈitə Ewan=jˈuən
exporter=ɛkspˈɔɹTəɹ exporters=ɛkspˈɔɹTəɹz exquisite=ɛkskwˈɪzət Exupery=ɛɡzˌupəɹˈi Exxon=ˈɛksɑn eyewitness=ˈIwˌɪtnəs Eyre=ˈɛɹ Faberge=fˌæbəɹʒˈA Fagin=fˈAɡən
Faisal=fˈIsəl Falstaff=fˈɔlstæf Falwell=fˈɔlwˌɛl Faneuil=fˈænjəl Faris=fˈɛɹɪs Farrakhan=fˈɛɹəkˌɑn Faso=fˈɑsO Fauci=fˈWʧi Faulkner=fˈɔknəɹ faux=fˈO Favre=fˈɑɹv
Favreau=fˈævɹO Faye=fˈA Feingold=fˈIŋɡOld Feinstein=fˈInstˌIn Felipe=fəlˈipA Felix=fˈilɪks Ferde=fˈɜɹdi Fergie=fˈɜɹɡi Fermi=fˈɛɹmi Fernandez=fəɹnˈændɛz
Ferrer=fəɹˈɛɹ feted=fˈAtᵻd fiance=fˌiˌɑnsˈA fiancee=fˌiˌɑnsˈA Fiat=fˈiɑt Fibonacci=fˌibənˈɑʧi Fiedler=fˈidləɹ Fiennes=fˈInz Figaro=fˈɪɡəɹˌO
figuratively=fˈɪɡjəɹəTɪvli fillets=fˈɪləts Film_Noir=fˌɪlm_nwˈɑɹ filmmaker=fˈɪlmˌAkəɹ financiers=fˌɪnənsˈɪɹz Finnegans=fˈɪnəɡənz Fischer=fˈɪʃəɹ
Fitzgerald=fˌɪtsʤˈɛɹəld Fitzhugh=fˈɪtshju Fitzwilliam=fˌɪtswˈɪljəm fjord=fjˈɔɹd fjords=fjˈɔɹdz Flaubert=flObˈɛɹ Fledermaus=flˈɛdəɹmWs Fleischer=flˈIʃəɹ
Fleischman=flˈIʃmən fleur-de-lis=flˌɜɹ_də_lˈi foie_gras=fwˌɑ_ɡɹˈɑ Folles=fˈɔl Fontainebleau=fˈɑntᵊnblˌO Fonteyn=fɑntˈAn foothills=fˈʊthˌɪlz forensic=fəɹˈɛnsɪk
foresaw=fˌɔɹsˈɔ foreseeable=fɔɹsˈiəbᵊl Forrest=fˈɔɹəst Forrester=fˈɔɹəstəɹ Forsythe=fˈɔɹsIð Foucault=fukˈO Foxworthy=fˈɑkswˌɜɹði Frampton=fɹˈæmptən
Francais=fɹɑnsˈA Francaise=fɹɑnsˈɛz Francesca=fɹænʧˈɛskə Francesco=fɹænʧˈɛskO Francois=fɹɑnswˈɑ Francoise=fɹɑnswˈɑz Franz=fɹˈɑnz Frazier=fɹˈAʒəɹ Freud=fɹˈYd
Friedrich=fɹˈidɹɪk Frisch=fɹˈɪʃ frites=fɹˈits Fuchs=fjˈuks Fuego=fwˈAɡO Fugees=fˈuʤiz Fuji=fˈuʤi Fujimori=fˌuʤimˈɔɹi Fujita=fuʤˈitə fungi=fˈʌnʤˌI
Fyodor=fjˈOdəɹ Gabor=ɡəbˈɔɹ Gabriela=ɡˌæbɹiˈɛlə Gabrielle=ɡˌæbɹiˈɛl Gadot=ɡədˈɑt Gaea=ʤˈiə Galapagos=ɡəlˈɑpəɡəs Galifianakis=ɡˌæləfənˈækəs Gallagher=ɡˈæləɡəɹ
Gallaudet=ɡˌælədˈɛt Galliano=ɡˌæliˈɑnO Gamal=ɡəmˈɑl Gandalf=ɡˈændˌɔlf Gandhi=ɡˈɑndi Gangnam=ɡˈæŋnəm Garcia=ɡɑɹsˈiə Gargantua=ɡɑɹɡˈænʧuə gaseous=ɡˈæsiəs
Gatlin=ɡˈætlɪn Gatsby=ɡˈætsbi Gauguin=ɡOɡˈæn Gauss=ɡˈWs Gawain=ɡəwˈAn Geddes=ɡˈɛdəs Geena=ʤˈinə Gehrig=ɡˈɛɹɪɡ Geiger=ɡˈIɡəɹ Gellar=ɡˈɛləɹ Geller=ɡˈɛləɹ
Genevieve=ʤˈɛnəvˌiv Genghis=ʤˈɛŋɡɪs Geoffrey=ʤˈɛfɹi geologists=ʤiˈɑləʤɪsts Georg=ɡAˈɔɹɡ Gephardt=ɡˈɛphˌɑɹt Gerald=ʤˈɛɹəld Gerber=ɡˈɜɹbəɹ Gere=ɡˈɪɹ
Gerhard=ɡˈɜɹhˌɑɹd Gershwin=ɡˈɜɹʃwɪn Gertrude=ɡˈɜɹtɹud Gervais=ʤəɹvˈAz Gessler=ɡˈɛsələɹ Ghibli=ʤˈɪbli Ghirardelli=ɡˌɪɹəɹdˈɛli Giacomo=ʤˈɑkəmO Giada=ʤɑdˈA
Giamatti=ʤiəmˈɑTi Gian=ʤˈɑn Giannis=jˈɑnɪs gibbous=ɡˈɪbəs Gibbs=ɡˈɪbz Gideon=ɡˈɪdiən Gielgud=ɡˈilɡˌʊd Gigi=ʤˈiʤi Gila=hˈilə Gilead=ɡˈɪliəd Gill=ɡˈɪl
Gilles=ʒˈil Gillespie=ɡəlˈɛspi Gillette=ʤəlˈɛt Gillian=ʤˈɪliən Gillis=ɡˈɪlɪs Gina=ʤˈinə Gingrich=ɡˈɪŋɡɹɪʧ Ginsberg=ɡˈɪnzbəɹɡ Ginsburg=ɡˈɪnzbəɹɡ Ginza=ɡˈɪnzə
Giorgio=ʤˈɔɹʤiO Giotto=ʤˈɔtO Giovanni=ʤOvˈɑni Gipper=ɡˈɪpəɹ Giselle=ʤəzˈɛl Giudice=ʤˈudɪʧA Giuliani=ʤˌuliˈɑni Giuseppe=ʤəsˈɛpi Givenchy=ʒˌivɑnʃˈi
Giverny=ʒˌivɛɹnˈi gnawing=nˈɔiŋ gnocchi=njˈɔki Godard=ɡOdˈɑɹ Godot=ɡədˈO Goethe=ɡˈɜɹtə Gogh=ɡˈO Gogol=ɡˈOɡᵊl Golan=ɡˈOlɑn Golightly=ɡOlˈItli Gomez=ɡˈOmɛz
Goneril=ɡˈɑnəɹəl Gonzales=ɡɑnzˈɑləs Goodwin=ɡˈʊdwɪn googol=ɡˈuɡˌɔl Gorbachev=ɡˈɔɹbəʧˌɔf Gothenburg=ɡˈOtənbəɹɡ Gould=ɡˈuld Gounod=ɡunˈO Govern=ɡˈʌvəɹn
Grand_Prix=ɡɹˌɑn_pɹˈi grandeur=ɡɹˈænʤəɹ Grantham=ɡɹˈænθəm Graw=ɡɹˈɔ Greensboro=ɡɹˈinzbˌɜɹO Greenwich=ɡɹˈɛnɪʧ Gregor=ɡɹˈɛɡəɹ Grisham=ɡɹˈɪʃəm Groening=ɡɹˈAnɪŋ
Grohl=ɡɹˈOl Gromyko=ɡɹəmˈikO Gruyere=ɡɹujˈɛɹ Guadalupe=ɡwˌɑdəlˈup Guangzhou=ɡwˌɑŋʤˈO Guantanamo=ɡwɑntˈɑnəmˌO Gucci=ɡˈuʧi Guell=ɡwˈɛl guerilla=ɡəɹˈɪlə
Guernica=ɡwˈɛɹnɪkə Guerre=ɡˈɛɹ Guevara=ɡəvˈɑɹə Guggenheim=ɡˈuɡənhˌIm Guglielmo=ɡulˈjɛlmO Guildenstern=ɡˈɪldənstˌɜɹn Guillermo=ɡijˈɛɹmO Guinness=ɡˈɪnəs
Guire=ɡwˈIəɹ Guiteau=ɡətˈO gurus=ɡˈuɹuz Gustaf=ɡˈustɑf Gustav=ɡˈustɑv Gustave=ɡˈustɑv Gwyneth=ɡwˈɪnəθ Gyllenhaal=ʤˈɪlənhˌɔl Gynt=ɡˈɪnt Haakon=hˈɔkən
habeas=hˈAbiəs Haber=hˈɑbəɹ Hadid=hədˈid Hagen=hˈAɡən Hagia=hˈɑʤiə Hakeem=hɑkˈim Hale=hˈAl Halen=hˈAlən Haley=hˈAli halfback=hˈæfbˌæk Halle=hˈæli Haman=hˈAmən
Hamid=həmˈid Hamlisch=hˈæmlɪʃ Hamm=hˈæm Hammarskjold=hˈæməɹʃˌOld handwritten=hˈændɹˌɪtən Hannah=hˈænə Hanoi=hənˈY Hansen=hˈænsən Hara=hˈɛɹə
Harrelson=hˈɛɹəlsən Harriet=hˈɛɹiət Harrington=hˈɛɹɪŋtən Hashanah=həʃˈɑnə Hassan=həsˈɑn Hatfield=hˈætfˌild Hathaway=hˈæθəwˌA Hauptmann=hˈWptmən haute=ˈOt
Havre=hˈɑvɹə Haydn=hˈIdᵊn headlined=hˈɛdlˌInd Hearst=hˈɜɹst Hegel=hˈAɡᵊl Heidi=hˈIdi Heifetz=hˈIfəts Heigl=hˈIɡəl Heineken=hˈInəkən Heinrich=hˈInɹɪk
Heinz=hˈInz Heisenberg=hˈIzᵊnbˌɜɹɡ Heisman=hˈIzmən Helene=həlˈin Hellraiser=hˈɛlɹˌAzəɹ Henrietta=hˌɛnɹiˈɛtə Hephaestus=həfˈɛstəs Hera=hˈɛɹə
Heracles=hˈɛɹəklˌiz heralded=hˈɛɹəldɪd Hercule=ɛɹkjˈul Hercules=hˈɜɹkjəlˌiz Hermes=hˈɜɹmiz Hermione=həɹmˈIəni Hermon=hˈɜɹmən Hernandez=həɹnˈændɛz
heroes=hˈɪɹOz heroines=hˈɛɹəwənz Herschel=hˈɜɹʃᵊl Herzegovina=hˌɛɹtsəɡOvˈinə Herzog=hˈɜɹtsɑɡ Hesiod=hˈisiəd Heyerdahl=hˈIəɹdˌɑl Heywood=hˈAwˌʊd
Hiaasen=hˈIəsən hieroglyphics=hˌIɹOɡlˈɪfɪks Hieronymus=hɪɹˈɑnəməs hijab=hɪʤˈɑb Hilary=hˈɪləɹi Hilfiger=hˈɪlfIɡəɹ Hillel=hɪlˈɛl Hilo=hˈilO Himalayas=hˌɪməlˈAəz
Hingis=hˈɪŋɡəs Hippolyta=həpˈɑlɪTə Hiram=hˈIɹəm Hirsch=hˈɜɹʃ hirsute=həɹsˈut Holbein=hˈOlbIn Holi=hˈOli Holstein=hˈOlstIn homicides=hˈɑməsˌIdz
Hoosiers=hˈuʒəɹz Horatio=həɹˈAʃiˌO Hormel=hɔɹmˈɛl hors_d'oeuvre=ˌɔɹ_dˈɜɹv hors_d'oeuvres=ˌɔɹ_dˈɜɹvz Hosseini=hOsˈAni Houlihan=hˈuləhən Housman=hˈWsmən
Houston=hjˈustən Howell=hˈWəl Hozier=hˈOziəɹ Hugh=hjˈu Humboldt=hˈʌmbˌOlt Humphries=hˈʌmfəɹiz Hussein=husˈAn Huxley=hˈʌksli Huxtable=hˈʌkstəbəl
hypothermia=hˌIpəθˈɜɹmiə Hyundai=hˈʌndA Iago=iˈɑɡO Ian=ˈiən Ibiza=ɪbˈiθə Ibrahim=ˌɪbɹəhˈim Ibsen=ˈɪbsən Iditarod=IdˈɪTəɹˌɑd Idris=ˈɪdɹɪs Iglesias=ɪɡlˈAsiəs
Iguazu=ˌiɡwəzˈu Ike=ˈIk Ikea=Ikˈiə Ile=ˈil Ilya=ˈɪljə imagines=ˌɪmˈæʤənz imam=ɪmˈɑm IMDb=ˌI_ˌɛm_dˌi_bˈi Immanuel=ɪmˈænjuəl Indira=ɪndˈɪɹə Indonesia=ˌɪndənˈiʒə
indoor=ˈɪndˌɔɹ industries=ˈɪndəstɹiz influencer=ˈɪnfluənsəɹ Ingls=ˈɪŋɡᵊlz Ingrid=ˈɪŋɡɹɪd Inigo=ˈɪnɪɡˌO inlets=ˈɪnlˌɛts Innsbruck=ˈɪnzbɹʊk
Instagram=ˈɪnstəɡɹˌæm interned=ɪntˈɜɹnd interpreting=ɪntˈɜɹpɹəTɪŋ inverse=ˌɪnvˈɜɹs inversely=ˌɪnvˈɜɹsli INXS=ˌɪnəksˈɛs Ionesco=jənˈɛskO Ipanema=ˌipənˈAmə
Iraqi=ɪɹˈɑki Irene=Iɹˈin Irina=ɪɹˈinə Isabel=ˈɪzəbˌɛl Isabela=ˌɪzəbˈɛlə Isabelle=ˈɪzəbˌɛl Isadora=ˌɪzədˈɔɹə Isaiah=IzˈAə Isak=ˈIzək Isla=ˈIlə Islamic=ɪzlˈɑmɪk
Ismail=ˈɪsmAˌɛl Isolde=ɪsˈOldə Issa=ˈisə Isuzu=ɪsˈuzu Itasca=Itˈæskə Itza=ˈitsə Ivanhoe=ˈIvənhˌO Iwo_Jima=ˌiwO_ʤˈimə Izaak=ˈIzək Jacobi=jɑkˈObi
Jacobson=ʤˈAkəbsən Jacques=ʒˈɑk Jahan=ʤəhˈɑn Jaime=hˈImA Jakob=jˈɑkəb jalapeno=hˌɑləpˈAnjO jalapenos=hˌɑləpˈAnjOz Jamal=ʤəmˈɑl Jameson=ʤˈAmsən Jamie=ʤˈAmi
Janeiro=ʒənˈɛɹO Janis=ʤˈænəs Janos=jˈɑnOʃ Jatte=ʒˈɑt Javert=ʒəvˈɛɹ Javier=hˌɑviˈɛɹ Jaya=ʤˈIə Jean-Luc=ʒˌɑn_lˈuk Jeanne=ʤˈin Jeannette=ʤənˈɛt Jemima=ʤɛmˈimə
Jennette=ʤənˈɛt Jeong=ʤˈʌŋ Jerez=hɛɹˈɛz Jermaine=ʤəɹmˈAn Jerome=ʤəɹˈOm Jerzy=jˈɛɹʒi Jesuit=ʤˈɛʒəwət Jesuits=ʤˈɛʒəwəts Jesus=ʤˈizəs Jeter=ʤˈitəɹ Jimi=ʤˈɪmi
Joachim=wˈɑkim Joad=ʤˈOd Joan=ʤˈOn Joanie=ʤˈOnˌi Joanna=ʤOˈænə Joaquin=wɑkˈin Joel=ʤˈOəl Johan=jˈOhɑn Johann=jˈOhɑn Johannes=jOhˈɑnəs Johansson=ʤOhˈænsən
joie_de_vivre=ʒwˌɑ_də_vˈivɹə Jolie=ʒOlˈi Jonze=ʤˈOnz Jorge=hˈɔɹhA Jorgensen=ʤˈɔɹɡɪnsən Jose=hOzˈA Josef=ʤˈOsəf Josephine=ʤˈOsəfˌin Josephus=ʤOsˈifəs
Josiah=ʤOsˈIə Juan=wˈɑn Juana=wˈɑnə Juanita=wɑnˈiTə Juarez=wˈɑɹɛz Judea=ʤudˈiə Juilliard=ʤˈuliˌɑɹd Jules=ʤˈulz Julia=ʤˈuljə Julian=ʤˈuljən Julie=ʤˈuli
Julien=ʤˈuliən Juliette=ʤuliˈɛt Julio=hˈuliO Julius=ʤˈuljəs Jung=jˈʊŋ Jurgis=jˈʊɹɡɪs Justine=ʤəstˈin Kaczynski=kəzˈɪnski Kagan=kˈAɡən Kahlo=kˈɑlO
Kahlua=kəlˈuə Kamehameha=kəmˌAəmˈAə Kanye=kˈɑnjA Karamazov=kˌɛɹəmˈɑzɔf Karan=kˈɛɹən Kardashian=kɑɹdˈæʃiən Karen=kˈɛɹən Karenina=kəɹˈɛnɪnə Karolyi=kəɹˈOli
Kasparov=kˈæspəɹˌɔf Katey=kˈATi Katharine=kˈæθɹɪn Katherine=kˈæθɹɪn Kathie=kˈæθi Kathy=kˈæθi Katie=kˈATi Katmandu=kˌætmændˈu Katniss=kˈætnəs Kauai=kˈWI
Kawhi=kəwˈI kayaks=kˈIˌæks Kaye=kˈA Kazan=kəzˈæn Kazuo=kɑzˈuO Keanu=kiˈɑnu Keeffe=kˈif Kefauver=kˈifˌɔvəɹ Keir=kˈɪɹ Keira=kˈɪɹə Keitel=kItˈɛl Kellen=kˈɛlən
Kelsey=kˈɛlsi Kemal=kəmˈɑl Kenan=kˈinən Kennebunkport=kˌɛnəbˈʌŋkpˌɔɹt Kenobi=kənˈObˌi Kerouac=kˈɛɹuˌæk Kerr=kˈɜɹ Kerrey=kˈɛɹi Kerry=kˈɛɹi Kesey=kˈizi
Kesha=kˈɛʃə Ketanji=kətˈɑnʤi Keyes=kˈiz Khaled=kˈɑlɪd Khalid=kəlˈid Khalifa=kəlˈifə Khayyam=kIˈæm Khomeini=hOmˈAni Khrushchev=kɹˈusʧɔf Kieran=kˈɪɹən
Kierkegaard=kˈɪɹkəɡˌɑɹd Kiev=kˈiɛv Kinley=kˈɪnli Kinnear=kɪnˈɪɹ Kiribati=kˌɪɹəbˈɑs Kirkpatrick=kəɹkpˈætɹɪk Klaus=klˈWs Klein=klˈIn kleine=klˈInə
Klinger=klˈɪŋəɹ Knightley=nˈItli Knox=nˈɑks Kobe=kˈObi Koch=kˈOk Kochel=kˈɜɹʃəl Koenig=kˈAnɪɡ Kojak=kˈOʤˌæk Kosciuszko=kˌɑsiˈʌskO Koufax=kˈOfæks
Kraken=kɹˈɑkən Krasinski=kɹəsˈɪnski Kravitz=kɹˈævɪts Kresge=kɹˈɛsɡi Kris=kɹˈɪs Kristen=kɹˈɪstən Kristofferson=kɹˌɪstˈɔfəɹsən Kroger=kɹˈOɡəɹ Kublai=kˈublI
Kudrow=kˈudɹO Kuiper=kˈIpəɹ Kukla=kˈʌklə Kundera=kˈʊndəɹə Kung=kˈʌŋ Kuralt=kəɹˈɔlt Kwame=kwˈɑmA Kyrie=kˈIɹi Kyushu=kiˈuʃu L'Engle=lˈɛŋɡᵊl L'Oreal=lˌɔɹiˈæl
La_Boheme=lɑ_bOˈɛm Lachey=ləʃˈA Lachlan=lˈɑklən Lacroix=ləkɹˈY Laertes=lAˈɛɹtiz Lafitte=ləfˈɪt Lagasse=ləɡˈɑsi Lagos=lˈAɡɑs Laissez_Faire=lˌɛsA_fˈɛɹ lait=lˈA
Lamar=ləmˈɑɹ Lamarr=ləmˈɑɹ Lambeau=læmbˈO Lamont=ləmˈɑnt Lamour=ləmˈʊɹ Lange=lˈæŋ Langella=lænʤˈɛlə Lanier=lənˈɪɹ Lansbury=lˈænzbɛɹi lapis=lˈæpəs
Larsson=lˈɑɹsən Las=lˌɑs Lasorda=ləsˈɔɹdə Lauer=lˈWəɹ Laughton=lˈɔtən Laurentiis=lɔɹˈɛntɪs Lausanne=lOzˈæn Lavin=ləvˈin Lavoisier=ləvwˈɑziˌA
lawgiver=lˈɔɡˌɪvəɹ Lazarus=lˈæzəɹəs Lazenby=lˈæzɪnbi lazuli=lˈæzəli Le_Havre=lə_hˈɑvɹə Leah=lˈiə Leahy=lˈAhi Lebowski=ləbˈWski LeBron=ləbɹˈɑn Lebron=ləbɹˈɑn
Lech=lˈɛk Ledecky=lədˈɛki Lehane=ləhˈAn Lehman=lˈAmən Leia=lˈAə Leiber=lˈibəɹ Leibniz=lˈIbnɪts Leibovitz=lˈibəvˌɪts Leicester=lˈɛstəɹ Leif=lˈif Leigh=lˈi
Leland=lˈilənd Lemieux=ləmjˈu Lena=lˈinə Lenore=lənˈɔɹ Leonard=lˈɛnəɹd Leonidas=liˈɑnədəs Leopold=lˈiəpˌOld Leroux=ləɹˈu Les=lˈɛs Les_Mis=lˌA_mˈiz
Les_Miserables=lˌA_mˌizəɹˈɑb Les_Miz=lˌA_mˈiz Leslie=lˈɛsli Lesotho=ləsˈutu Levine=ləvˈin Lewis=lˈuəs liaison=liˈAzɑn Liaisons=liˈAzɑnz Libre=lˈibɹə
Liev=lˈiɛv Lima_Bean=lˈImə_bˌin Lima_Beans=lˈImə_bˌinz limbs=lˈɪmz Lina=lˈinə Lind=lˈɪnd Lindbergh=lˈɪndbəɹɡ Lindblad=lˈɪndblæd Lindgren=lˈɪndɡɹɛn
Lindsay=lˈɪnzi linemen=lˈInmən lingua=lˈɪŋɡwə Linklater=lˈɪŋklˌATəɹ Linnaeus=lɪnˈiəs Liotta=liˈOTə Lipa=lˈipə Liu=lˈu Livvy=lˈɪvi Llewellyn=luˈɛlən Loa=lˈOə
Loeb=lˈOb Loewe=lˈO Lohan=lˈOhən Loire=lwˈɑɹ Lois=lˈOəs Loki=lˈOki Lombardo=lɑmbˈɑɹdO Lombardy=lˈɑmbəɹdi Lopez=lˈOpɛz Lorca=lˈɔɹkə Lorelei=lˈɔɹəlˌI
Lorenz=lˈɔɹɛnz Loretta=ləɹˈɛTə Los=lˌɔs Louboutin=lˌubutˈæn Louganis=lˌuɡˈAnɪs Lough=lˈɑk Louisa=luˈizə Louisville=lˈuivˌɪl Lourdes=lˈʊɹdz Loyola=lYˈOlə
Lucas=lˈukəs Lucci=lˈuʧi Luciano=lˌuʧiˈɑnO Lucien=lˈuʃən Lucille=lusˈil Ludacris=lˈudəkɹɪs Luis=luˈis Luisa=luˈisə Lurleen=lɜɹlˈin Lynyrd=lˈɪnəɹd Lyon=liˈOn
Lyonne=liˈOn Lyons=lˈIənz Lysistrata=lˌɪsəstɹˈɑTə Maasai=mɑsˈI Macarena=mˌɑkəɹˈAnə Macbeth=mækbˈɛθ Macchio=mˈɑʧiO Macdonald=məkdˈɑnəld Machu=mˈɑʧu
Macintosh=mˈækəntˌɔʃ Mackenzie=məkˈɛnzi Mackinac=mˈækənˌɔ MacMurray=məkmˈɜɹi Macomber=məkˈOmbəɹ Macpherson=məkfˈɜɹsən macrame=mˈækɹəmˌA Maddow=mˈædO
Madeleine=mˈædəlɪn Madeline=mˈædəlɪn Mademoiselle=mˌædəmwəzˈɛl Madre=mˈɑdɹA Mae=mˈA Maeve=mˈAv Magdalene=mˈæɡdəlˌin Magellanic=mˌæʤəlˈænɪk Maggiore=məʤˈɔɹi
Maginot=mˈæʒənˌO Mahabharata=məhˌɑbˈɑɹəTə Mahershala=məhˈɜɹʃələ Mahesh=məhˈɛʃ Mahon=mˈæn Maisel=mˈAzᵊl Majorca=məjˈɔɹkə Malala=məlˈɑlə Malfoy=mˈælfY
Malia=məlˈiə Mallon=mˈælən Malone=məlˈOn Malvinas=mɑlvˈinəs Mancha=mˈɑnʧə Mandela=mændˈɛlə mandolin=mˌændəlˈɪn Manet=mænˈA Mankiewicz=mˈæŋkəwɪts
Manuel=mɑnwˈɛl Mapplethorpe=mˈæpəlθɔɹp maraschino=mˌɛɹəskˈinO Marat=məɹˈɑ Marchand=mɑɹʃˈɑn Marche=mˈɑɹʃ Mardi_Gras=mˈɑɹdi_ɡɹˌɑ Margot=mˈɑɹɡO
Margrethe=mɑɡɹˈAtə Maria=məɹˈiə Maricopa=mˌɛɹəkˈOpə Marie=məɹˈi Mariel=mˈɛɹiəl Maris=mˈɛɹəs Marisa=məɹˈɪsə marjoram=mˈɑɹʤəɹəm Marlowe=mˈɑɹlO
Marquis_de_Sade=mɑɹkˌi_də_sˈɑd Marrakech=mˌɛɹəkˈɛʃ Marsalis=mɑɹsˈæləs Marseillaise=mˌɑɹsAˈɛz Marseille=mɑɹsˈA Martina=mɑɹtˈinə Martinez=mɑɹtˈinɛz
Masons=mˈAsənz massacring=mˈæsəkəɹɪŋ Mateo=mətˈAO Mathew=mˈæθju Mathias=məθˈIəs Mattel=mətˈɛl Matteo=mətˈAO Matthau=mˈæθW Matthias=məθˈIəs matured=məʧˈʊɹd
maturing=məʧˈʊɹɪŋ Maugham=mˈɔm Mauna=mˈWnə Maurier=mˈɔɹiˌA Mausoleum=mˌɔsəlˈiəm Mavericks=mˈævəɹɪks Maxine=mæksˈin Maytag=mˈAtˌæɡ McAfee=mˈækəfˌi
McElroy=mˈækəlɹˌY McEnroe=mˈækənɹˌO McEntire=mˈækəntˌIəɹ McGee=məɡˈi McInerney=mˌækənˈɜɹni McIntosh=mˈækəntˌɑʃ McIntyre=mˈækəntˌIəɹ Medellin=mˌɛdəjˈin
Medgar=mˈɛdɡəɹ Medici=mˈɛdəʧi Megan=mˈAɡən Meghan=mˈɛɡən Mehmed=mˈɛmɛd mein=mˈIn Meir=mAˈɪɹ Meitner=mˈItnəɹ Melies=mɛljˈɛs Melina=mɛlˈinə Melrose=mˈɛlɹˌOz
Melvyn=mˈɛlvɪn Menachem=mənˈɑkəm Mendeleev=mˌɛndəlˈAəf Mendes=mˈɛndɛz Menendez=mənˈɛndɛz Mengele=mˈɛŋɡələ Menuhin=mˈɛnjuən Mercedes=məɹsˈAdiz
Mercedes-Benz=məɹsˌAdiz_bˈɛnz Mercutio=məɹkjˈuʃiˌO Meriwether=mˈɛɹiwˌɛðəɹ Merlot=məɹlˈO Meryl=mˈɛɹəl mesquite=məskˈit Messerschmitt=mˈɛsəɹʃmˌɪt
metacarpals=mˌɛtəkˈɑɹpəlz Meyer=mˈIəɹ Meyers=mˈIəɹz mezzo=mˈɛtsO Miata=miˈɑTə mic=mˈIk Michel=mɪʃˈɛl Michele=mɪʃˈɛl Michelle=mɪʃˈɛl Michener=mˈɪʧnəɹ
Michonne=mɪʃˈOn Middlemarch=mˈɪdᵊlmˌɑɹʧ Mies=mˈis mignon=mɪnjˈɑn Miguel=mɪɡˈɛl Mikael=mɪkˈAl Mikhail=mɪkˈAl Mikkelsen=mˈɪkᵊlsən Mildred=mˈɪldɹəd Millan=mˈɪlən
Millay=mɪlˈA Milne=mˈɪln Milosevic=məlˈOsəvˌɪʧ Minaj=mənˈɑʒ Mindanao=mˌɪndənˈW Minnehaha=mˌɪnihˈɑhɑ Mira=mˈɪɹə Misfits=mˈɪsfˌɪts Mitsubishi=mˌɪtsˌubˈiʃi
Mjolnir=mjˈOlnɪɹ Moana=mOˈɑnə Mobile,_Alabama=mObˈil_ˌæləbˈæmə Modelo=mOdˈAlO Modigliani=mOdˌiljˈɑni Moe=mˈO Moet=mOˈɛt Mohamed=mOhˈɑməd Mohammed=mOhˈɑməd
Mohs=mˈOz Moira=mˈYɹə mojito=mOhˈitO molecules=mˈɑləkjˌulz Moliere=mOljˈɛɹ Molina=məlˈinə monarchs=mˈɑnˌɑɹks Monet=mOnˈA Mons=mˈɑnz monsieur=məsjˈɜ
Montague=mˈɑntəɡjˌu Montalban=mˌɑntəlbˈɑn Monticello=mˌɑntəʧˈɛlO Montmorency=mˌɑntməɹˈɛnsi Montreux=mɑntɹˈɜ Moran=məɹˈæn Moreau=məɹˈO Moreno=məɹˈAnO
Morgana=mɔɹɡˈænə Moriarty=mˌɔɹiˈɑɹTi Moritz=mɔɹˈɪts Morte=mˈɔɹt Mortensen=mˈɔɹtɪnsən Moscow=mˈɑskW Moses=mˈOzəs Moshe=mˈOʃə Mosley=mˈOzli Mosul=mˈOsul
moths=mˈɔθs mouths=mˈWðz mp3=ˌɛm_pˌi_θɹˈi mr=mˈɪstəɹ mrs=mˈɪsᵻz Mubarak=mubˈɑɹək Mugabe=muɡˈɑbi Muir=mjˈʊɹ Mulan=mulˈɑn Mulaney=məlˈAni Mulder=mˈOldəɹ
Muldowney=mˈʌldWni Mulholland=mˌʌlhˈɑlənd Munchausen=mˈʌnʧˌWzən Munro=mənɹˈO Murad=mjʊɹˈɑd Murtaugh=mˈɜɹtɔ Murtry=mˈɜɹtɹi Musee=mjuzˈA Museo=muzˈAO
Musetta=mjuzˈɛTə Mussorgsky=məsˈɔɹɡski Mustafa=mˈustəfə Myanmar=mjˈɑnmɑɹ Myerson=mˈIɹsən Myspace=mˈIspˌAs Myung=mjˈʌŋ Nabokov=nəbˈOkəf Nadal=nədˈɑl
Nadia=nˈɑdiə Nahum=nˈAəm Nally=nˈæli Namara=nəmˈɛɹə Namath=nˈAməθ Nanette=nənˈɛt Nantes=nˈɑnt Naomi=nAˈOmi Napoleonic=nəpˌOliˈɑnɪk Napolitano=nəpˌɑlətˈɑnO
narrowest=nˈɛɹOəst narwhal=nˈɑɹwᵊl Nas=nˈɑz Natalie=nˈæTəli Nathalie=nˈæTəli Nathan=nˈAθən Nathanael=nˈæθənˌAl Nathaniel=nəθˈænjəl Nazca=nˈɑzkə Neal=nˈil
Neeson=nˈisən Nehru=nˈAɹˌu Neil=nˈil Neill=nˈil Nemean=nˈimiən Nemo=nˈimO nene=nˈAnA Nepal=nəpˈɔl nepo=nˈɛpO Neuschwanstein=nYʃvˈɑnstIn Neville=nˈɛvəl
Newhart=nˈuhɑɹt Nguyen=wˈɪn Niagara=nIˈæɡɹə Nice,_France=nˈis_fɹˈæns Nicholas=nˈɪkələs Nichols=nˈɪkᵊlz Nicholson=nˈɪkəlsən Nicklaus=nˈɪkləs Nicolai=nˈɪkəlˌI
Nicolas=nˈɪkələs Nicolaus=nˈɪkəlˌWs Nielsen=nˈilsən Niemeyer=nˈimIəɹ Nietzsche=nˈiʧə Nigel=nˈIʤəl Nightingale=nˈItᵊnɡˌAl Nijinsky=nəʤˈɪnski Nikolai=nˈɪkəlˌI
Nikon=nˈIkɑn Nissan=nˈisɑn nitrous=nˈItɹəs Noguchi=nOɡˈuʧi Noriega=nˌɔɹiˈAɡə Northanger=nɔɹθˈæŋəɹ Notre_Dame=nˌOTəɹ_dˈAm Nunavut=nˈunəvˌut Nureyev=nˈʊɹAˌɛv
nursed=nˈɜɹst nymphs=nˈɪmfs Oakley=ˈOkli Oaxaca=wəhˈɑkə Oberlin=ˈObəɹlɪn Obispo=əbˈɪspO obstacle=ˈɑbstəkᵊl obstacles=ˈɑbstəkᵊlz obverse=ˈɑbvəɹs Ocasio=OkˈɑsiO
occupies=ˈɑkjəpˌIz ochre=ˈOkəɹ Octavia=ɑktˈAviə Octavian=ɑktˈAviən Octavius=ɑktˈAviəs octopi=ˈɑktəpˌI Odysseus=Odˈɪsiəs offices=ˈɔfəsᵻz Offred=ˈɔfɹˈɛd
offshore=ˈɔfʃˌɔɹ okapi=Okˈɑpi Okeechobee=OkˌiʧˈObi Olajuwon=əlˈIʤəwˌɑn Olivia=əlˈɪviə Olivier=əlˈɪviˌA Onassis=Onˈæsəs Onegin=OnjˈAɡɪn onetime=wˈʌntˌIm
OpenAI=ˈOpən_ˌA_ˈI Ophelia=Ofˈiljə ophthalmoscope=ɑpθˈælməskˌOp opposites=ˈɑpəzəts ordaining=ɔɹdˈAnɪŋ Orellana=ˌɔɹɛljˈɑnə origins=ˈɔɹəʤənz Orion=OɹˈIən
Orozco=ɔɹˈOskO Orville=ˈɔɹvɪl Orwell=ˈɔɹwɛl Osama=Osˈɑmə Osborne=ˈɑzbɔɹn Oswalt=ˈɑswəlt Othello=əθˈɛlO Otis=ˈOTəs Ouija=wˈiʤə outcomes=ˈWtkˌʌmz
outdoor=ˈWtdˌɔɹ outfits=ˈWtfˌɪts overcomes=ˌOvəɹkˈʌmz Oyelowo=ˌOjəlˈOwO Ozzie=ˈɑzˌi Paderewski=pˌɑdəɹˈɛfski Padma=pˈɑdmə Padre=pˈɑdɹA paella=pIˈAə
Pagliacci=pɑljˈɑʧi Pago=pˈɑŋO Pahlavi=pˈɑləvi Palais=pəlˈA palazzo=pəlˈɑtsO Palin=pˈAlən Pamela=pˈæmələ paneer=pənˈɪɹ paparazzi=pˌɑpəɹˈɑtsi
Papier_Mache=pˌApəɹ_məʃˈA Papillon=pˌɑpijˈOn Paradiso=pˌɛɹədˈizO parkour=pɑɹkˈʊɹ Parnassus=pˌɑɹnˈæsəs Parnell=pˈɑɹnəl Pascal=pæskˈæl Paso=pˈæsO Passos=pˈæsOs
Pasteur=pæstˈɜɹ Patchett=pˈæʧət Patek=pətˈɛk Patel=pətˈɛl Patinkin=pətˈɪŋkɪn Patrice=pətɹˈis Pattinson=pˈætɪnsən Pauline=pɔlˈin Pele=pˈAlA Pembroke=pˈɛmbɹˌOk
Pena=pˈAnjə Pepe=pˈɛpA Pepin=pˈɛpən Pepys=pˈips Per_Diem=pɜɹ_dˈiəm Percival=pˈɜɹsəvəl Pere=pˈɛɹ Perez=pˈɛɹɛz Perignon=pˌɛɹɪnjˈOn periods=pˈɪɹiədz Peron=pəɹˈOn
Perot=pəɹˈO Perrier=pˈɛɹiˌA Persephone=pəɹsˈɛfəni Peshawar=pəʃˈɑwəɹ Petain=pAtˈæn Petruchio=pətɹˈukiˌO Peugeot=pjˈuʒO Pfeiffer=fˈIfəɹ Pfizer=fˈIzəɹ
Pharoah=fˈɛɹO phenom=fˈinˌɑm Philharmonic=fˌɪlhˌɑɹmˈɑnɪk Philippe=fɪlˈip Phillis=fˈɪləs philosophic=fˌɪləsˈɑfɪk Phineas=fˈɪniəs Phnom_Penh=pənˌɑm_pˈɛn
Phoebe=fˈibi photographs=fˈOtəɡɹˌæfs Phyllis=fˈɪləs Piaf=piˈɑf Piaget=pjɑʒˈA piazza=piˈɑtsə Piccadilly=pˈɪkədˌɪli Picchu=pˈiʧu picturesque=pˈɪkʧəɹəsk
Pierce=pˈɪɹs Pierre=piˈɛɹ Pierrepont=pˈɪɹpɑnt Pieta=piˌAtˈɑ Pieter=pˈiTəɹ Pietro=piˈɛtɹO Pilate=pˈIlət Pilates=pəlˈɑtiz Pinellas=pInˈɛləs Pinochet=pˈinOʃˌA
pinot=pˈinO Pinot_Noir=pˌinO_nwˈɑɹ Pinzon=pɪnzˈɑn piranha=pəɹˈɑnə piranhas=pəɹˈɑnəz pirouette=pˌɪɹuˈɛt Pisa=pˈizə Pixar=pˈɪksɑɹ Planck=plˈæŋk
platelets=plˈAtləts Poirot=pwɑɹˈO Poitier=pwˈɑtiˌA policies=pˈɑləsiz Polk=pˈOk Pompeii=pɑmpˈA Pontchartrain=pˈɑnʧəɹtɹˌAn Popocatepetl=pˌOpəkˈætəpˌɛTᵊl
porcupines=pˈɔɹkjəpˌInz Potemkin=pətˈɛmkən Povich=pˈOvɪʧ Pradesh=pɹədˈɛʃ precede=pɹəsˈid precedes=pɹəsˈidz prefers=pɹəfˈɜɹz Prego=pɹˈAɡO premieres=pɹəmˈɪɹz
presides=pɹɪzˈIdz Presley=pɹˈɛsli Previn=pɹˈɛvən prima=pɹˈimə Princip=pɹˈɪntsɪp Principe=pɹˈɪnsɪpA prix=pɹˈi proceeds=pɹəsˈidz processes=pɹˈɑsˌɛsᵻz
Prokofiev=pɹəkˈOfiˌɛf protege=pɹˈOTəʒˌA protesters=pɹˈOtˌɛstəɹz Proulx=pɹˈu provolone=pɹˌOvəlˈOni prowess=pɹˈWəs Prudhoe=pɹˈʌdhˌO Prudhomme=pɹˈʌdhəm
Puccini=puʧˈini Puckett=pˈʌkɪt Puebla=pwˈɛblə Puente=pwˈɛntA Puerto=pwˈɛɹTO Pugh=pjˈu Puig=pwˈiɡ Punta=pˈuntə Putin=pˈutᵊn Pyongyang=pjˈʌŋjˈæŋ
Pythagoras=pəθˈæɡəɹəs Pythagorean=pəθˌæɡəɹˈiən Qantas=kwˈɑntəs Qatar=kˈɑtɑɹ Quasimodo=kwˌɑzimˈOdO quatrain=kwˈɑtɹAn Quayle=kwˈAl que=kˈA Queen=kwˈin
Quentin=kwˈɛntɪn queried=kwˈɪɹid queries=kwˈɪɹiz quetzal=kɛtsˈɑl Quetzalcoatl=kˌɛtsəlkwˈɑTᵊl Quezon=kˈAzɑn quinoa=kˈinwɑ quintuplets=kwˈɪntˌʌpləts
Quixote=kihˈOTi Rabelais=ɹˈæbəlˌA Rabin=ɹɑbˈin raced=ɹˈAst Rachael=ɹˈAʧəl Rachmaninoff=ɹɑkmˈænənˌɔf racquet=ɹˈækɪt Radley=ɹˈædli Rae=ɹˈA Rafael=ɹˌɑfiˈɛl
Rainier=ɹənˈɪɹ Rajiv=ɹɑʤˈiv Ralph=ɹˈælf Rami=ɹˈɑmi Ramon=ɹəmˈOn Randolph=ɹˈændɑlf Rania=ɹˈɑnjə Raoul=ɹɑˈul Raphael=ɹˈæfiəl Rapunzel=ɹəpˈʌnzᵊl Raquel=ɹəkˈɛl
Rashad=ɹəʃˈɑd Rashid=ɹəʃˈid Raskolnikov=ɹæskˈOlnɪkˌɔf Rasputin=ɹæspjˈutᵊn ratios=ɹˈAʃiˌOz Reagan=ɹˈAɡən reasons=ɹˈizənz Reba=ɹˈibə receipts=ɹəsˈits
recipes=ɹˈɛsəpiz recluse=ɹɪklˈus redeye=ɹˈɛdI redheaded=ɹˈɛdhˌɛdɪd reduces=ɹədˈusᵻz Reese=ɹˈis Regan=ɹˈiɡən Reggie=ɹˈɛʤi Reginald=ɹˈɛʤənəld Regis=ɹˈiʤəs
Rehnquist=ɹˈɛnkwˌɪst Reid=ɹˈid Reilly=ɹˈIli Reiner=ɹˈInəɹ Reinhardt=ɹˈInhˌɑɹt Reinhold=ɹˈInhOlt relayed=ɹˈilˌAd remedies=ɹˈɛmədiz Rene=ɹənˈA Renee=ɹənˈA
researcher=ɹˈisəɹʧəɹ researchers=ɹˈisəɹʧəɹz restaurants=ɹˈɛstəɹənts restrooms=ɹˈɛstɹˌumz retailers=ɹˈitˌAləɹz Reuther=ɹˈuθəɹ revered=ɹɪvˈɪɹd Reyes=ɹˈAəs
Reykjavik=ɹˈAkjəvˌɪk Reynard=ɹˈAnəɹd Reynolds=ɹˈɛnəldz Rhys=ɹˈis Ricci=ɹˈiʧi Richter=ɹˈɪktəɹ Rideau=ɹɪdˈO Rihanna=ɹiˈænə Rijksmuseum=ɹˈIksmjuzˌiəm
Rilke=ɹˈɪlkə Ringling=ɹˈɪŋlɪŋ Ringwald=ɹˈɪŋwɔld Riordan=ɹˈIɹdᵊn Ripa=ɹˈipə risque=ɹɪskˈA Rivera=ɹəvˈɛɹə Rizza=ɹˈɪzə Rizzoli=ɹɪtsˈOli Rizzuto=ɹəzˈutO
Roberta=ɹəbˈɜɹTə Roberto=ɹəbˈɛɹTO Robespierre=ɹˈObzpjˌɛɹ Robinson=ɹˈɑbənsən Roche=ɹˈOʃ Rochelle=ɹOʃˈɛl Rochester=ɹˈɑʧˌɛstəɹ Rodgers=ɹˈɑʤəɹz
Rodriguez=ɹɑdɹˈiɡɛz Rogaine=ɹOɡˈAn Rogen=ɹˈOɡən Roget=ɹOʒˈA Romero=ɹOmˈɛɹO Ronald=ɹˈɑnəld Ronaldo=ɹənˈɑldO roommate=ɹˈumˌAt Roosevelt=ɹˈOzəvˌɛlt
Rorschach=ɹˈɔɹʃɑk Roseanne=ɹˌOzˈæn Rosencrantz=ɹˈOzənkɹˌænts Rosetta=ɹOzˈɛTə Rossellini=ɹˌɔsəlˈini Rothko=ɹˈɑθkO Rothschilds=ɹˈɔθʧˌIldz Rouen=ɹuˈɑn
Rourke=ɹˈɔɹk Rowan=ɹˈOən Rowling=ɹˈOlɪŋ Royale=ɹYˈæl rubies=ɹˈubiz Rudyard=ɹˈʌdjəɹd Ruffalo=ɹˈʌfəlˌO Rufus=ɹˈufəs Ruiz=ɹuˈiz RuPaul=ɹupˈɔl Russell=ɹˈʌsəl
Russo=ɹˈusO Ruy=ɹuˈi Sacajawea=sˌækəʤəwˈiə Sacha=sˈɑʃə Sacre_Bleu=sˌɑkɹə_blˈu Saddam=sədˈɑm Sade=sˈɑd sadhu=sˈɑdu Saens=sˈɑns Safire=sˈæfˌIəɹ Sagan=sˈAɡən
Saint-Saens=sˌæn_sˈɑns Saint_Pierre=sˌAnt_piˈɛɹ Sajak=sˈæʤæk Sakharov=sˈɑkəɹˌɔf Salazar=sˈæləzɑɹ Salinger=sˈælɪnʤəɹ Salk=sˈɔlk Sallie=sˈæli
Salvatore=sˌælvətˈɔɹA Samhain=sˈWɪn Samuel=sˈæmjuəl Samuelson=sˈæmjuəlsən Sanchez=sˈænʧɛz Sanger=sˈæŋəɹ Santeria=sˌæntəɹˈiə Santorum=sæntˈɔɹəm Sara=sˈɛɹə
satyr=sˈATəɹ Sauron=sˈWɹɑn saute=sɔtˈA sauteed=sɔtˈAd Sauvignon=sˌOvinjˈOn Savalas=səvˈɑləs Savion=sˈAviən scavenging=skˈævənʤɪŋ scenario=sənˈɛɹiO
Scheele=ʃˈAlə Scheherazade=ʃəhˌɛɹəzˈɑd Scheider=ʃˈIdəɹ Schick=ʃˈɪk Schiffer=ʃˈɪfəɹ Schindler=ʃˈɪndləɹ Schiphol=skˈɪpəl Schlesinger=ʃlˈɛsɪnʤəɹ Schmidt=ʃmˈɪt
Schoen=ʃˈOn Schoenberg=ʃˈɜɹnbəɹɡ Schreiber=ʃɹˈIbəɹ Schrodinger=ʃɹˈOdɪŋəɹ Schroeder=ʃɹˈOdəɹ Schuller=ʃˈuləɹ Schultz=ʃˈʊlts Schulz=ʃˈʊlts Schumacher=ʃˈumɑkəɹ
Schumann=ʃˈumɑn Schumer=ʃˈuməɹ Schuster=ʃˈustəɹ Schuyler=skˈIləɹ Schuylkill=skˈukᵊl Schwab=ʃwˈɑb Schwartz=ʃwˈɔɹts Schwarzschild=ʃwˈɔɹtsʧˌIld Schwimmer=ʃwˈɪməɹ
Schwinn=ʃwˈɪn Scorsese=skɔɹsˈAzi Seagal=səɡˈɑl SEALs=sˈiᵊlz Seamus=ʃˈAməs Sean=ʃˈɔn Sebastian=səbˈæsʧən secret=sˈikɹət secreted=səkɹˈitɪd secrets=sˈikɹəts
Sedgwick=sˈɛʤwɪk Segel=sˈiɡəl Seger=sˈiɡəɹ Seine=sˈɛn Seinfeld=sˈInfˌɛld Seles=sˈɛləs Selina=səlˈinə senor=sAnjˈɔɹ seppuku=səpˈuku sequoia=səkwˈYə
Sergei=səɹɡˈA Sergey=sɜɹɡˈA servicemen=sˈɜɹvəsmɛn services=sˈɜɹvəsᵻz Sethe=sˈɛθə Seurat=səɹˈɑ Seuss=sˈus Sevastopol=səvˈæstəpˌOl Seychelles=sAʃˈɛl
Seyfried=sˈIfɹɛd Sforza=sfˈɔɹtsə Shaffer=ʃˈæfəɹ Shakur=ʃəkˈʊɹ Shalhoub=ʃəlˈub shaman=ʃˈɑmən Shamir=ʃɑmˈɪɹ Shania=ʃənˈIə Shaolin=ʃˌWlˈɪn Shapiro=ʃəpˈɪɹO
Shawshank=ʃˈɔʃæŋk Shea=ʃˈA Sheryl=ʃˈɛɹəl Shevardnadze=ʃˌɛvəɹdnˈɑdzi Shostakovich=ʃˌɑstəkˈOvɪʧ Siegel=sˈiɡᵊl Sigmund=sˈɪɡmənd Sigourney=sɪɡˈɔɹni Sikes=sˈIks
Silas=sˈIləs Silesia=sIlˈiʒə Simon=sˈImən Simone=səmˈOn Sinatra=sənˈɑtɹə Sinead=ʃənˈAd Sinhalese=sˌɪnəlˈiz Sinise=sənˈis Siobhan=ʃəvˈɔn Sizza=sˈɪzə
skewered=skjˈuəɹd Skynyrd=skˈɪnəɹd Slobodan=slˈObədˌɑn Slough=slˈW Slovenes=slˌOvˈinz Smaug=smˈWɡ Smythe=smˈIθ Sobieski=sˌObiˈɛski soiree=swɑɹˈA Soleil=sOlˈA
solely=sˈOlli solstice=sˈɑlstəs solvents=sˈɔlvənts Solzhenitsyn=sˌOlʒənˈitsɪn Somerset=sˈʌməɹsˌɛt Sonja=sˈOnjə sonnet=sˈɑnət sonnets=sˈɑnəts Sonya=sˈOnjə
soothsayer=sˌuθsˈAəɹ Sophia=sOfˈiə Sotheby=sˈʌðəbi Sotomayor=sˌOTOmIˈɔɹ souffle=suflˈA Sousa=sˈuzə Soweto=səwˈATO Spacek=spˈAsɛk Spiros=spˈɪɹOs Stacy=stˈAsi
Stallone=stəlˈOn Stamos=stˈAmOz Staten=stˈætᵊn Stefani=stəfˈɑni Stefano=stˈɛfənO Steiger=stˈIɡəɹ Steinbrenner=stˈInbɹˌɛnəɹ Steinem=stˈInəm Stengel=stˈɛŋɡəl
Stephanopoulos=stˌɛfənˈɑpələs Stephen=stˈivən Stephenie=stˈɛfəni Steven=stˈivən Stieglitz=stˈiɡlɪts Strasbourg=stɹˈɑsbˌʊɹɡ strategies=stɹˈætəʤiz
Stromboli=stɹˌɑmbˈOli strontium=stɹˈɑnʧiəm Stuyvesant=stˈIvəsənt submachine=sˌʌbməʃˈin subsidies=sˈʌbsədiz Suez=suˈɛz suicides=sˈuəsˌIdz Suleiman=sˈulAmˌɑn
Sullivan=sˈʌləvən Sumerian=sumˈɛɹiən Summa=sˈumə Sundance=sˈʌndæns Sununu=sənˈunu superseded=sˌupəɹsˈidᵻd Suriname=sˈʊɹənˌɑm Susannah=sˌusˈænə Susie=sˈuzi
Sutherland=sˈʌðəɹlənd Suzanne=suzˈæn Swigert=swˈɪɡəɹt swimsuits=swˈɪmsˌuts Sybil=sˈɪbɪl Syfy=sˈIfˌI synonyms=sˈɪnənˌɪms Syracuse=sˈɪɹəkjˌus
taekwondo=tˈIkwˈɑndO Tagalog=təɡˈɑləɡ Tahoe=tˈɑhO Taika=tˈIkə Taiwan=tˌIwˈɑn Taj_Mahal=tˌɑʒ_məhˈɑl Takei=təkˈA Talladega=tˌælədˈAɡə Tallchief=tˈɔlʧˌif
Tallulah=tˌælˈulə Tamerlane=tˈæməɹlˌAn Tannhauser=tˈænhˌWzəɹ Tanqueray=tˈæŋkəɹˌA Tanzanian=tˌænzənˈiən Taoism=dˈWˌɪzəm Taos=tˈWs Targaryen=tɑɹɡˈɛɹiən
targets=tˈɑɹɡəts tarot=tˈɛɹO Tatiana=tˌɑtiˈɑnə Tatooine=tˌætuˈin Tatum=tˈAtəm Tchaikovsky=ʧIkˈɔfski teammate=tˈimˌAt Teheran=tˌɛɹˈɑn Tehran=tˌɛɹˈɑn
Teigen=tˈIɡən Tel_Aviv=tˌɛl_əvˈiv temperamental=tˌɛmpɹəmˈɛntəl temporarily=tˌɛmpəɹˈɛɹəli Tenochtitlan=tənˌɑʧtitlˈɑn Teri=tˈɛɹi tete=tˈAt
Tete-a-Tete=tˌAt_ə_tˈAt Tetons=tˈitˌɑnz Tevye=tˈɛvjə Texaco=tˈɛksəkO Thames=tˈɛmz Thant=θˈɑnt thawing=θˈɔiŋ Thayer=θˈAəɹ Theda=θˈidə Thelma=θˈɛlmə
Theranos=θˈɛɹənˌOs thereby=ðˈɛɹbˌI theremin=θˈɛɹəmˌɪn Theresa=təɹˈisə Therese=təɹˈɛs Theron=θˈɛɹən Theroux=θəɹˈu Theseus=θˈisiəs Thierry=tjɛɹˈi Thomas=tˈɑməs
Thomson=tˈɑmsən Thoreau=θəɹˈO thoroughbreds=θˈɜɹəbɹˌɛdz thyme=tˈIm Tian=tjˈɛn Tiananmen=tjˈɛnənmˌɛn Tianjin=tjˈɛnʤˈɪn Tibetans=təbˈɛtᵊnz Tierra=tiˈɛɹə
Tiffany=tˈɪfəni Tijuana=tˌiəwˈɑnə Timothee=tˈɪməθi Tippecanoe=tˌɪpikənˈu Titania=tətˈAniə titans=tˈItᵊnz Tobruk=tˈObɹʊk tofu=tˈOfu Toklas=tˈOkləs
Tolkien=tˈOlkin Tolstoy=tˈOlstY Tomas=tOmˈɑs Tomei=təmˈA Tonys=tˈOniz Toole=tˈul Topeka=təpˈikə Torrijos=tɔɹˈihOs tortillas=tˌɔɹtˈiəz tortoise=tˈɔɹTəs
touche=tuʃˈA Tourette=tʊɹˈɛt Tours=tˈʊɹz Toussaint=tusˈæn Toyota=tYˈOTə Trafalgar=tɹəfˈælɡəɹ transferring=tɹænsfˈɜɹɪŋ travelers=tɹˈævələɹz Travis=tɹˈævəs
Trebek=tɹəbˈɛk triage=tɹˈiɑʒ Tribeca=tɹIbˈɛkə Trieste=tɹˈist Triomphe=tɹiˈOmf triumphs=tɹˈIəmfs Trixie=tɹˈɪksi Troilus=tɹˈYləs trois=tɹwˈɑ Trollope=tɹˈɑləp
trousseau=tɹusˈO Trudeau=tɹudˈO Truffaut=tɹufˈO trustees=tɹˌʌstˈiz Trygve=tɹˈɪɡvə tuba=tˈubə Tucci=tˈuʧi Tuchman=tˈʌkmən Tuileries=twˈiləɹiz Tulane=tulˈAn
Tull=tˈʌl Tulum=tulˈum Tupac=tˈupɑk Turandot=tˈʊɹəndˌɑt Tutankhamun=tˌutənkɑmˈun Tuvalu=tˈuvəlˌu tuxedos=təksˈidˌOz Tybalt=tˈɪbəlt Tycho=tˈIkO typed=tˈIpt
Tyrion=tˈɪɹiən Tzu=tsˈu Udall=jˈudˌɔl Uday=udˈI Ueberroth=jˈubəɹˌɔθ Uffizi=ufˈitsi Uganda=juɡˈændə Uhura=uhˈʊɹə Ulysses=julˈɪsiz Umberto=əmbˈɛɹTO
umlaut=ˈʊmlWt uncles=ˈʌŋkəlz Unger=ˈʌŋɡəɹ Unitas=junˈItəs unum=ˈunəm Updike=ˈʌpdˌIk Uris=jˈʊɹəs Uruguay=jˈʊɹəɡwˌI Ustinov=jˈustənˌɔf Vadim=vɑdˈim
Valens=vˈælənz Valenzuela=vˌælənzwˈAlə Valerie=vˈæləɹi Valjean=vælʒˈɑn Valparaiso=vˌælpəɹˈIzO Van_Gogh=væn_ɡˈO Vaughan=vˈɔn Vaughn=vˈɔn vegan=vˈiɡən
Velazquez=vəlˈɑskɛz Verdi=vˈɛɹdi Vere=vˈɪɹ Vergara=vəɹɡˈɑɹə Verizon=vəɹˈIzən Vermeer=vəɹmˈɪɹ Versace=vəɹsˈɑʧi Versailles=vəɹsˈI Vespucci=vɛspˈuʧi
vibrato=vəbɹˈɑtO Vicente=visˈɛntA vicuna=vIkˈunə Vidal=vədˈɑl Vidalia=vədˈAljə Vienna=viˈɛnə Viennese=vˌiənˈiz Vientiane=vjˌɛntjˈɑn Viet=viˈɛt Viggo=vˈiɡO
Viktor=vˈɪktəɹ Vincennes=vɪnsˈɛnz Vincent=vˈɪnsənt Vincente=vɪnsˈɛnti violas=viˈOləz Violeta=vˌiəlˈɛTə Violetta=vˌiəlˈɛTə violins=vIəlˈɪnz
Vis-a-Vis=vˌiz_ə_vˈi Viscount=vˈɪskWnt Vita=vˈitə vitae=vˈiTI Vitale=vətˈæli Vito=vˈitO Vitus=vˈITəs Viva=vˈivə Vivaldi=vɪvˈɑldi Vivien=vˈɪviən Vlad=vlˈæd
Voight=vˈYt voila=vwɑlˈɑ Volkswagen=vˈOlkswˌæɡən voltaic=vOltˈAɪk voted=vˈOTᵻd vous=vˈu Vuitton=vuitˈɑn Wadsworth=wˈɑdzwəɹθ Walesa=vəlˈɛnsə Walkure=vˈælkəɹi
Walla=wˈɑlə Wallach=wˈɔlək wallets=wˈɑləts Wallis=wˈɑləs wanting=wˈɑntɪŋ Wasatch=wˈɑsæʧ Wassily=vəsˈɪli Waugh=wˈɔ Weasley=wˈizli Weill=vˈIl Weinberg=wˈInbəɹɡ
Weinberger=wˈInbəɹɡəɹ Weinstein=wˈInstˌIn Weisz=vˈIs welcomes=wˈɛlkəmz Wenceslas=wˈɛnsəslɔs Wendell=wˈɛndᵊl Wernher=vˈɛɹnəɹ Wes=wˈɛs Whitaker=wˈɪTəkəɹ
Whittaker=wˈɪtəkəɹ Wickham=wˈɪkəm Wiesel=vizˈɛl Wiesenthal=vˈizᵊntˌɑl Wil=wˈɪl Wilbur=wˈɪlbəɹ Wilder=wˈIldəɹ Wilfred=wˈɪlfɹɪd Wilkerson=wˈɪlkəɹsən
Wilkie=wˈɪlki Wiltshire=wˈɪltʃəɹ Winslow=wˈɪnzlO Wiseguy=wˈIzɡˌI Wittgenstein=vˈɪtɡənʃtˌIn Wodehouse=wˈʊdhWs Wolfgang=wˈʊlfɡˌæŋ Wollstonecraft=wˈʊlstənkɹˌæft
Wolsey=wˈʊlzi Woodhull=wˈʊdhˌʌl Woodrow=wˈʊdɹO Worcester=wˈʊstəɹ Worcestershire=wˈʊstəɹʃəɹ wormwood=wˈɜɹmwˌʊd worsted=wˈʊstəd Wyatt=wˈIət Wyman=wˈImən
Xander=zˈændəɹ Xavier=zˈAvjəɹ Xerxes=zˈɜɹksiz Xhosa=kˈOsə Xiaoping=ʃˌWpˈɪŋ Yakov=jˈɑkəf Yamaguchi=jˌɑməɡˈuʧi Yangtze=jˈæŋksi Yankovic=jˈæŋkəvˌɪk Yeager=jˈAɡəɹ
Yearwood=jˈɪɹwʊd Yeats=jˈAts Yehudi=jəhˈudi Yeoh=jˈO Yevgeny=jɛvɡˈAni Yitzhak=jˈɪtsɑk Yom_Kippur=jˌɔm_kɪpˈʊɹ Yosemite=jOsˈɛməTi Ypres=ˈipɹə Yucatan=jˌukətˈæn
Yves=ˈiv Zaccheus=zækˈiəs Zach=zˈæk Zacharias=zˌækəɹˈIəs Zachary=zˈækəɹi Zahn=zˈæn Zaire=zɑˈɪɹ Zebulon=zˈɛbjələn Zedong=dzədˈɔŋ Zelensky=zəlˈɛnski
Zelenskyy=zəlˈɛnski Zellweger=zˈɛlwˌɛɡəɹ Zenger=zˈɛŋəɹ Zeno=zˈinO Zhang=ʤˈɑŋ Zhao=ʤˈW Zheng=ʤˈʌŋ Zhivago=ʒəvˈɑɡO Zhou=ʤˈO Zoe=zˈOi Zoey=zˈOi Zooey=zˈOi
zoological=zˌOəlˈɑʤəkᵊl Zsa=ʒˈɑ Joneses=ʤˈOnzᵻz ANZAC=ˈænzˌæk MIG=mˈɪɡ NSAID=ˈɛnsˌAd PAC=pˈæk
ASCAP=ˈæskˌæp ASEAN=ˈɑsiˌɑn BOGOF=bˈɑɡˌɔf DOS=dˈɑs EBITDA=ˈibɪtdˌɑ FICO=fˈIkO FSBO=fˈɪzbO GIF=ʤˈɪf GIGO=ɡˈIɡO IROC=ˈIɹˌɑk LORAN=lˈɔɹˌæn
NAIRU=nˈIɹu NASDAQ=nˈæzdˌæk PIIGS=pˈɪɡz PRI=pɹˈi SABENA=səbˈAnə SCIF=skˈɪf TANSTAAFL=tˈænstˌæfəl TARDIS=tˈɑɹdɪs VRBO=vˈɜɹbO WYSIWYG=wˈɪziwˌɪɡ
Appalachians=ˌæpəlˈAʧiənz Archibald=ˈɑɹʧəbˌɔld BoJack=bˈOʤˌæk Cabello=kəbˈAjO Chevrolet=ʃˌɛvɹəlˈA Dionysus=dˌIənˈIsəs Dolittle=dˈulˌɪtəl Gaiman=ɡˈAmən
GEICO=ɡˈIkO Gonzalez=ɡɑnzˈɑlɛz Huygens=hˈIɡənz JoJo=ʤˈOʤˌO Kubrick=kˈubɹɪk LinkedIn=lˌɪŋktˈɪn MacDowell=məkdˈWəl MacFarlane=məkfˈɑɹlən MacLeod=məklˈWd
Matthew=mˈæθju minutes=mˈɪnəts MoMA=mˈOmə Momoa=mOmˈOə NOAA=nˈOə Peloponnesian=pˌɛləpənˈiʒən Pelosi=pəlˈOsi PETA=pˈitə Saoirse=sˈɜɹʃə singin=sˈɪŋɪn
Pomare=pˈOmɑɹˌA SoFi=sˈOfˌI Tanganyika=tˌæŋɡənjˈikə Usain=jusˈAn Weeknd=wˈikˌɛnd Yohannes=jOhˈɑnɛs Zendaya=zɛndˈAə
Aloha_Oe=əlˈOhɑ_ˈOˌA bin_Laden=bˌɪn_lˈɑdən CABG=kˈæbɪʤ CNET=sˈinˌɛt Colbert=kOlbˈɛɹ Colbert_Report=kOlbˈɛɹ_ɹəpˈɔɹ DeGeneres=dəʤˈɛnəɹəs
Faerie_Queene=fˈɛɹi_kwˈin iMovie=ˈImˌuvi iPad=ˈIpˌæd iPads=ˈIpˌædz laissez=lˌɛzA MeToo=mˌitˈu Mussolini=mˌusəlˈini Oglethorpe=ˈOɡəlθˌɔɹp
Oprah=ˈOpɹə Porthos=pɔɹtˈOs Proust=pɹˈust Putnam=pˈʌtnəm Ramirez=ɹəmˈɪɹɛz Saget=sˈæɡət Shia_LaBeouf=ʃˈIə_ləbˈʌf WiFi=wˈIfˌI Wii=wˈi Zuckerberg=zˈʌkəɹbˌɜɹɡ
Annan=ˈænæn Dershowitz=dˈɜɹʃəwɪts Durante=dəɹˈænti Durocher=dəɹˈOʃəɹ Hanson=hˈænsən Iacocca=ˌIəkˈOkə Kowalski=kəwˈɔlski Kylie=kˈIli
Latifah=lətˈifə LeVar=ləvˈɑɹ Macaulay=məkˈɔli MacGregor=məɡɹˈɛɡəɹ MacNeil=məknˈil Padua=pˈæduə Rimbaud=ɹæmbˈO
noobs=nˈubz resumay=ɹˈɛzəmˌA Sault_Ste._Marie=sˈu_sˈAnt_məɹˈi
Abagnale=ˈæbəɡnˌAl Achilles=əkˈɪliz Adichie=ɑdˈiʧiˌA Amis=ˈAmɪs Anouilh=ɑnˈui Antetokounmpo=ˌɑdɛdOkˈunbO Apatow=ˈæpətˌW Ariana_Grande=ˌɑɹiˈɑnə_ɡɹˈɑndA
Armisen=ˈɑɹmɪsən Astin=ˈæstɪn Atreides=ətɹˈAədiz Aubrey=ˈɔbɹi Auli'i=ˌWlˈii Ayn=ˈIn Baratheon=bɑɹˈæθiɑn Bardem=bɑɹdˈɛm Bareilles=bəɹˈɛlɪs
Barrymore=bˈɛɹimˌɔɹ Baryshnikov=bəɹˈɪʃnɪkˌɔf Bassett=bˈæsət Baumbach=bˈWmbˌɑk Benigni=bənˈinji Benoit_Blanc=bɛnwˈɑ_blˈɑŋk Bernanke=bəɹnˈæŋki
Bierce=bˈɪɹs Bierstadt=bˈɪɹstˌɑt Bocelli=bOʧˈɛli Bogdanovich=bɑɡdˈɑnəvɪʧ Bolkonsky=bɑlkˈɑnski Bonet=bOnˈA Bono=bˈɑnO Braque=bɹˈɑk Bronte=bɹˈɑnti
Brooke=bɹˈʊk Buble=bublˈA Buchan=bˈʌkən Burnett=bəɹnˈɛt Byatt=bˈIət Cannavale=kˌænəvˈɑli Capote=kəpˈOTi Carvey=kˈɑɹvi Cassatt=kəsˈæt Caviezel=kəvˈizəl
Chayefsky=ʧIˈɛfski Chazelle=ʃəzˈɛl Chevalier=ʃəvˌɑljˈA Chigurh=ʃɪɡˈɜɹ Chimamanda=ʧˌɪməmˈɑndə Chiwetel=ʧˈuətˌɛl Chlumsky=klˈʌmski Cillian=kˈɪliən
Clegane=klɪɡˈAn Cobain=kObˈAn Coetzee=kˈʊtsi Corden=kˈɔɹdən Cortes=kɔɹtˈɛs Cotillard=kˌOtijˈɑɹ Cravalho=kɹəvˈæljO Crichton=kɹˈItən Crosby=kɹˈɔzbi
Czolgosz=ʧˈɔlɡɔʃ Dafoe=dəfˈO Daly=dˈAli Dashwood=dˈæʃwˌʊd Dedalus=dˈɛdələs Delevingne=dˌɛləvˈin DeLonge=dəlˈɔŋ DeLuise=dəlʊˈis Deneuve=dənˈɜv
DeWitt=dəwˈɪt DiCaprio=dikˈæpɹiO Dinesen=dˈinəsən Dodgson=dˈɑʤsən Dreyfuss=dɹˈIfəs Duchovny=dukˈʌvni Dufresne=dufɹˈAn Dujardin=duʒɑɹdˈæn Durant=dəɹˈænt
Duvall=duvˈɑl DuVernay=duvəɹnˈA Dvorak=dvˈɔɹʒˌɑk Dwyer=dwˈIəɹ Ebert=ˈibəɹt Edebiri=ədˈɛbəɹi Ejiofor=ˈɛʤiOfɔɹ Elwes=ˈɛlwɪs Ernaux=ɛɹnˈO
Eugenides=juʤˈɪnədiz Euler=ˈYləɹ Evanovich=ivˈænəvɪʧ Feynman=fˈInmən Fieri=fiˈɛɹi Fierstein=fˈIəɹstˌin Fosse=fˈɔsi Gabaldon=ɡˈæbəldˌOn
Garfield=ɡˈɑɹfˌild Garfunkel=ɡˈɑɹfʌŋkᵊl Garvey=ɡˈɑɹvi Gaudi=ɡWdˈi Georges=ʒˈɔɹʒ Ghiberti=ɡibˈɛɹti Giacometti=ʤˌɑkəmˈɛti Gordon-Levitt=ɡˈɔɹdən_lˈɛvɪt
Gorsuch=ɡˈɔɹsəʧ Gosling=ɡˈɑslɪŋ Grahame=ɡɹˈæm Greta=ɡɹˈɛtə Gronkowski=ɡɹɑŋkˈWski Hamill=hˈæməl Hayao=hɑjˈWO Hayek=hˈIɛk Hedren=hˈɛdɹən
Heinlein=hˈInlˌIn Hernan=ɛɹnˈɑn Hesse=hˈɛsə Heughan=hjˈuən Hidalgo=ɪdˈɑlɡO Hochul=hˈOkəl Hodgson=hˈɑʤsən Hough=hˈʌf Huang=hwˈɑŋ Huerta=wˈɛɹtə
Huston=hjˈustən Huy=hwˈi Ichiro=ˈiʧiɹO Ilyich=ɪljˈiʧ Inouye=ɪnˈOwA Isaacson=ˈIzəksən Ishiguro=ˌɪʃɪɡˈʊɹO Jabbar=ʤəbˈɑɹ Jarrett=ʤˈɛɹət Jinping=ʤɪnpˈɪŋ
Jovovich=jˈOvəvɪʧ Kaluuya=kəlˈujə Kandinsky=kændˈɪnski Kapoor=kəpˈʊɹ Keaton=kˈitən Kelce=kˈɛlsi Keoghan=kiˈOɡən Keough=kˈiO Keselowski=kˌɛzəlˈWski
Klum=klˈum Kondo=kˈɑndO Kotb=kˈɑtbi Krakauer=kɹˈækWəɹ Kunis=kˈunɪs L'Ouverture=luvɛɹtˈuɹ LaRusso=ləɹˈusO Lavigne=ləvˈin Le_Guin=lə_ɡwˈɪn
LeBlanc=ləblˈæŋk Leeuwenhoek=lˈAvənhˌʊk Legolas=lˈɛɡəlˌɑs Leguizamo=lɛɡwizˈɑmO Lemaitre=ləmˈɛtɹə Leto=lˈɛtO Levy=lˈivi Lewinsky=ləwˈɪnski Lochte=lˈɑkti
Lorre=lˈɔɹi Louverture=luvɛɹtˈuɹ Lowry=lˈWɹi LuPone=lupˈOn Macfadyen=məkfˈædiən MacGruber=məɡɹˈubəɹ MacKinnon=məkˈɪnən MacLachlan=məklˈɑklən
MacLaine=məklˈAn MacLeish=məklˈiʃ MacManus=məkmˈænəs MacMillan=məkmˈɪlən MacPhail=məkfˈAl Macron=mækɹˈOn Malek=mˈælɪk Malkovich=mˈælkəvɪʧ
Marquez=mˈɑɹkɛs Mbappe=ɛmbɑpˈA McGonagall=məɡˈɑnəɡəl Mendelssohn=mˈɛndəlsən Mendez=mˈɛndɛz Milla=mˈilə Mitterrand=mˌitəɹˈɑn Miyamoto=mˌijəmˈOtO
Miyazaki=mˌijəzˈɑki Morisot=mˌɔɹizˈO Morricone=mˌɔɹɪkˈOni Mowry=mˈWɹi Munch=mˈʊŋk Nevsky=nˈɛfski Ng=ˈɛŋ Nicot=nikˈO Niro=nˈɪɹO Nyong'o=njˈɔŋO
Ochoa=OʧˈOə Ohtani=Otˈɑni Ondaatje=ɑndˈɑʧi Oppenheimer=ˈɑpənhˌIməɹ Ovechkin=Ovˈɛʧkɪn Pacquiao=pˈækiˌW Palahniuk=pˈɔlənɪk Pamuk=pɑmˈʊk Paolini=pWlˈini
Paquin=pˈækwɪn Pavarotti=pˌɑvəɹˈɑti Perrault=pɛɹˈO Pesci=pˈɛʃi Pompidou=pˌɑmpidˈu Prufrock=pɹˈufɹˌɑk Pujols=pˈuhʌls Pulisic=pəlˈɪsɪk Pulitzer=pˈʊlɪtsəɹ
Puzo=pˈuzO Pynchon=pˈɪnʧən Pyotr=pjˈOtəɹ Rapinoe=ɹəpˈinO Ratched=ɹˈæʧəd Ravel=ɹəvˈɛl Reichs=ɹˈIks Reznor=ɹˈɛznɔɹ Rian=ɹˈIən
Rimsky-Korsakov=ɹˌɪmski_kˈɔɹsəkˌɔf Rodin=ɹOdˈæn Saban=sˈAbən Sachar=sˈækəɹ Sackhoff=sˈækhˌɔf Saldana=sɑldˈænjə Salieri=sˌɑliˈɛɹi Sancho=sˈænʧO
Santeuil=sɑntˈɜj Schenck=ʃˈɛŋk Scherzinger=ʃˈɜɹzɪŋəɹ Schliemann=ʃlˈimən Schopenhauer=ʃˈOpənhˌWəɹ Schweitzer=ʃwˈItsəɹ Scieszka=ʃˈɛskə Seacrest=sˈikɹˌɛst
Sedaris=sɪdˈɛɹɪs Selleck=sˈɛlɪk Serkis=sˈɜɹkɪs Shepard=ʃˈɛpəɹd Shohei=ʃˈOhA Shyamalan=ʃˈɑməlˌɑn Sibelius=sɪbˈAliəs Silverstein=sˈɪlvəɹstˌin
Spicoli=spɪkˈOli Stoppard=stˈɑpəɹd Strahan=stɹˈAhæn Streisand=stɹˈIsˌænd Strindberg=stɹˈɪndbɜɹɡ Sudeikis=sʊdˈAkɪs Swiatek=ʃvjˈɔntɛk Tartt=tˈɑɹt
Thalberg=θˈɔlbɜɹɡ Thrombey=θɹˈɑmbi Thunberg=tˈunbɜɹɡ Tobey=tˈObi Tombaugh=tˈɑmbˌɔ Turgenev=tʊɹɡˈɛnjɛf Tussaud=tusˈO Villeneuve=vˌilənˈɜv
Vronsky=vɹˈɑnski Wagner=vˈɑɡnəɹ Waititi=wˈItiti Wambach=wˈɑmbˌɑk Wasserstein=wˈɑsəɹstˌin Wiig=wˈiɡ Wilde=wˈIld Wouk=wˈOk Xi=ʃˈi Yousafzai=jˌuzəfsˈI
Zemeckis=zəmˈɛkɪs
Abramovich=ˌɑbɹəmˈOvɪʧ Aghdashloo=ɑɡdˈɑʃlu Aguinaldo=ˌɑɡinˈɑldO Albarn=ˈɔlbɑɹn Aldean=ældˈin Alekhine=ˈælɪkin Alexievich=ˌælɛksijˈɛvɪʧ
Anagonye=ˌænəɡˈɑnjA Anquetil=ɑŋktˈil Arcimboldo=ˌɑɹʧɪmbˈɔldO Ardern=ɑɹdˈɜɹn Aronofsky=ˌæɹənˈɔfski Ayoade=ˌIOˈɑdi Bachelet=bɑʧɛlˈɛt Baderinwa=bˈɑdɹɪnwɑ
Bagehot=bˈæʤət Beaumarchais=bˌOmɑɹʃˈA Bechet=bəʃˈA Berenstain=bˈɛɹənstˌAn Birbiglia=bəɹbˈɪɡliə Blagojevich=bləɡˈYəvɪʧ Bledel=blədˈɛl Bleriot=blˈɛɹiO
Bonheur=bɔnˈɜɹ Boreanaz=bˌɔɹiˈɑnəs Borgnine=bˈɔɹɡnIn Bourke-White=bˈɜɹk_wˈIt Boyega=bOjˈAɡə Brockovich=bɹˈɑkəvɪʧ Brunelleschi=bɹˌunəlˈɛski
Bukele=bukˈAlA Bulgakov=bʊlɡˈɑkɔf Bunuel=bunjˈɛl Buonarrotti=bwˌɔnəɹˈɔti Bure=bʊɹˈA Buttigieg=bˈutɪʤəʤ Bysshe=bˈɪʃ Caillat=kælˈA Cey=sˈA Chabert=ʃəbˈɛɹ
Chandrasekhar=ʧˌʌndɹəsˈAkəɹ Chbosky=ʃəbˈɑski Chidi=ʧˈidi Chihuly=ʧɪhˈuli Chiklis=ʧˈɪklɪs Comey=kˈOmi Congreve=kˈɑŋɡɹiv Corenswet=kˈɔɹənswˌɛt
Cruyff=kɹˈYf Cudi=kˈʌdi Cukor=kjˈukɔɹ Dalgliesh=dˈælɡliʃ Danticat=dɑntikˈɑ Daudet=dOdˈA DeChambeau=dəʃæmbˈO Derulo=dəɹˈulO Dessalines=dɛsəlˈin
Divac=dˈivɑts Djimon=ʤˈImən Doncic=dˈɑnʧɪʧ Doohan=dˈuən Draisaitl=dɹˈIzˌItᵊl Dudamel=dudəmˈɛl Eadweard=ˈɛdwəɹd Ederle=ˈAdəɹli Edwidge=ɛdwˈiʤ
Eisenstaedt=ˈIzənstˌæt Embiid=ɛmbˈid Eruzione=ɪɹˌuziˈOni Escoffier=ˌɛskɔfjˈA Esiason=əsˈIəsən Eyck=ˈIk Fagerbakke=fˈAɡəɹbɑki Farage=fˈæɹɑʒ
Farmiga=fɑɹmˈiɡə Foer=fˈɔɹ Fokine=fˈOkin Fresnel=fɹˈAnɛl Gabourey=ɡæbˈuɹˌA Gein=ɡˈin Gentileschi=ʤˌɛntɪlˈɛski Gericault=ʒˌɛɹikˈO Giambi=ʤiˈɑmbi
Gillibrand=ʤˈɪlɪbɹænd Gilot=ʒilˈO Gomulka=ɡəmˈʊlkə Grofe=ɡɹˈOfA Guterres=ɡutˈɛɹɛʃ Gygax=ɡˈIɡæks Hargitay=hˈɑɹɡɪtˌA Hasan=hˈʌsən Headey=hˈidi
Henie=hˈɛni Herjavec=həɹʤˈɑvɛk Hijuelos=iwˈɛlOs Hindemith=hˈɪndəmɪt Hiroshige=hˌɪɹOʃˈiɡA Hounsou=ˈunsu Hus=hˈus Hynde=hˈInd Iamaleava=iˌɑmɑlˈAɑvɑ
Iguodala=ɪɡwədˈɑlə Imbruglia=ɪmbɹˈuliə Inarritu=injˈɑɹitu Ionescu=jOnˈɛsku Ivanisevic=ˌivɑnˈiʃəvɪʧ Jan_Steen=jˈɑn_stˈAn Jhabvala=ʤæbvˈɑlə Jobim=ʒObˈim
Kahanamoku=kɑhˌɑnɑmˈOku Kahneman=kˈɑnəmən Kamakawiwo'ole=kəmˌɑkəvˌivOˈOlA Kazantzakis=kˌæzæntzˈɑkɪs Keeshan=kˈiʃən Khabibulin=hˌæbibˈulɪn
Khachaturian=kˌɑʧətʊɹˈiən Kiedis=kˈidɪs Kieslowski=kjɛʃlˈɔfski Kinte=kˈɪntA Klobuchar=klˈObəʃɑɹ Knausgaard=knˈWsɡɑɹd Knopfler=nˈɑfləɹ Koechner=kˈɛknəɹ
Koepka=kˈɛpkə Krzysztof=kɹˈɪʃtɔf Kunta=kˈuntɑ LaLanne=ləlˈAn Lauda=lˈWdə Lehar=lˈAhɑɹ Leoncavallo=lˌAOnkəvˈɑlO Leutze=lˈYtsə Lourd=lˈɔɹd
Lubezki=lubˈɛski Luhrmann=lˈʊɹmən Maathai=mɑðˈI Makeba=məkˈAbə Malevich=məlˈAvɪʧ Mallarme=mˌælɑɹmˈA Mamdani=məmdˈɑni Mariduena=mˌɑɹidwˈɛnjə
Mariska=məɹˈɪʃkə Marjane=mɑɹʒˈɑn Maslany=mæslˈæni Maupassant=mˌOpəsˈɑn McGoohan=məɡˈuən McVie=məkvˈi Mifune=mifˈunɛ Minhaj=mˈɪnhɑʒ Mishima=mɪʃˈimə
Mochrie=mˈɑkɹi Monae=mOnˈA Montgolfier=mˌɑnɡɔlfjˈA Moranis=məɹˈænɪs Muybridge=mˈIbɹɪʤ Naipaul=nˈIpɔl Najimy=nəʤˈɪmi Navalny=nəvˈɑlni
Nedoroscik=nˌɛdəɹˈɑzɪk Nezet-Seguin=nɛzˈA_sAɡˈʌn Noether=nˈɜɹtə Novoselic=nˌOvəsˈɛlɪʧ Nowitzki=nOvˈɪtski Ntozake=ˌɛntOzˈɑki Nwodim=wˈOdɪm Nyad=nˈIˌæd
Obergefell=ˈObəɹɡəfɛl Ocasek=Okˈæsɪk Olympe=Olˈæmp Olyphant=ˈɑlɪfənt Omidyar=ˈOmɪdiˌɑɹ Pachelbel=pˈɑkəlbˌɛl Panettiere=pˌænətiˈɛɹ Peckinpah=pˈɛkɪnpˌɑ
Pichai=pɪʧˈI Pieneman=pˈinəmɑn Pinchot=pˈɪnʃO Pirsig=pˈɜɹsɪɡ Pogacar=pOɡˈɑʧɑɹ Poincare=pwˌɑnkɑɹˈA Poiret=pwɑɹˈA Porzingis=pɔɹzˈɪŋɡɪs Prepon=pɹˈipɑn
Prigozhin=pɹɪɡˈOʒɪn Psaki=sˈɑki Purkyne=pˈʊɹkɪnjɛ Raimi=ɹˈAmi Rajskub=ɹˈIskəb Ramanujan=ɹˌɑmənˈuʤən Richthofen=ɹˈɪkthˌOfən Rochambeau=ɹˌOʃæmbˈO
Roethlisberger=ɹˈɑθlɪsbˌɜɹɡəɹ Romijn=ɹOmˈAn Ruscha=ɹuʃˈA Sapkowski=sɑpkˈɔfski Saramago=sˌɑɹəmˈɑɡu Satie=sɑtˈi Satrapi=sˌɑtɹɑpˈi Schickele=ʃˈɪkəli
Schiele=ʃˈilə Scioscia=sˈOʃə Scottoline=skˌɑTəlˈini Semmelweis=zˈɛmᵊlvIs Shange=ʃˈɔŋɡA Sheinbaum=ʃˈAnbˌWm Shohreh=ʃˈɔɹA Sidibe=sɪdˈibˌA
Sienkiewicz=ʃɛŋkjˈɛvɪʧ Sinema=sˈɪnəmə Siqueiros=sikˈAɹOs Soyinka=ʃOjˈɪŋkə Spyri=ʃpˈiɹi Srinivasa=sɹˌinivˈɑsə Staubach=stˈɔbɑk Sunak=sˈunæk
Sweelinck=svˈAlɪŋk Szpilman=ʃpˈilmɑn Szyslak=sˈɪzlæk Tadej=tɑdˈA Talleyrand=tˌælAɹˈɑn Taurasi=təɹɑsˈi Theismann=θˈIzmən Thenardier=tənˈɑɹdiˌA
Thile=θˈili Tiant=tiˈɑnt Tkachuk=kəʧˈʌk Tokarczuk=tOkˈɑɹʧʊk Toshiro=tOʃˈiɹO Tudyk=tjˈudɪk Turturro=təɹtˈʊɹO Urlacher=ˈɜɹlækəɹ Ussher=ˈʌʃəɹ
Verghese=vəɹɡˈis Verlaine=vɛɹlˈɛn Viorst=viˈɔɹst Vlade=vlˈɑdA Watteau=wɑtˈO Webern=vˈAbəɹn Wembanyama=wˌɛmbənjˈɑmə Wimsey=wˈɪmzi Wladyslaw=vwɑdˈɪswɑf
Wojtyla=vYtˈiwɑ Wole=wˈOlA Wuornos=wˈɜɹnɑs Xolo=ʃˈOlO Yannick=jænˈik Zelezny=ʒˈɛlɛzni Zevon=zˈivɑn Ziering=zˈɪɹɪŋ Zizka=ʒˈɪʃkɑ Zworykin=zwˈɔɹɪkɪn
`;

// these mean something else unless they're capitalized
const CAPITALIZED_WORDS = new Set(["Bono", "CABG", "Cio", "DOS", "Georges", "Levy", "Munch", "Nas", "Ng", "PAC", "PRI", "Ravel", "Xi"]);

export const LOCAL_VOICE_PRONUNCIATIONS = new Map<string, string>();
const NAMES = new Set<string>();
const phrases: string[] = [];

for (const entry of PRONUNCIATIONS.trim().split(/\s+/)) {
    const [name = "", phonemes = ""] = entry.split("=");
    const word = name.replaceAll("_", " ");

    LOCAL_VOICE_PRONUNCIATIONS.set(word, phonemes.replaceAll("_", " "));

    if (word !== word.toLowerCase()) {
        NAMES.add(word);
    }

    if (!CAPITALIZED_WORDS.has(word)) {
        LOCAL_VOICE_PRONUNCIATIONS.set(word.toLowerCase(), phonemes.replaceAll("_", " "));
    }

    if (/[^A-Za-z']/.test(word)) {
        phrases.push(word.replaceAll(".", "\\."));
    }
}

const PHRASE_PATTERN = new RegExp(`(?<![\\w'-])(?:${phrases.sort((a, b) => b.length - a.length).join("|")})(?![\\w-])`, "gi");

function findPronunciation(word: string) {
    return LOCAL_VOICE_PRONUNCIATIONS.get(word) ?? (/^[A-Z][a-z']|^[A-Z']{4,}$/.test(word) ? LOCAL_VOICE_PRONUNCIATIONS.get(word.toLowerCase()) : undefined);
}

// "Sean's" and "the Kardashians"
function addS(phonemes: string) {
    if (/[szʃʒʧʤ]$/.test(phonemes)) {
        return `${phonemes}ᵻz`;
    }

    return phonemes + (/[ptkfθ]$/.test(phonemes) ? "s" : "z");
}

// words that are spelled the same, but pronounced differently depending on what they mean. the voice only knows one way to say each of these
const HOMOGRAPHS: [RegExp, string][] = [
    // the boxer and the trumpeter both said it like Lewis
    [/(?<=\b(?:saint|Joe)\)? )louis\b|\blouis(?=\)? (?:Armstrong|Gates|Stevenson)\b)/gi, "lˈuəs"],
    [
        /\bJean(?=\)?[ -](?:Amery|Anouilh|Antoine|Arp|Baptiste|Bedel|Bertrand|Christophe|Claude|Cocteau|de|Dominique|Dujardin|Francois|Georges|Jacques|La Fontaine?|Lafitte|Leon|Lorrain|Louis|Marie|Metzinger|Michel|Nicot|Nouvel|Paul|Pierre|Renoir|Santeuil|Sibelius|Valjean)\b)/gi,
        "ʒˈɑn"
    ],

    // a first name can be in parentheses in an answer, as in "(Celeste) Ng"
    [/(?<=\bCeleste\)? )Ng\b/gi, "ˈɪŋ"],
    [/(?<=\bKim\)? )Ng\b/gi, "ˈæŋ"],
    [/\bRalph(?=\)? Fiennes\b)/gi, "ɹˈAf"],
    [/\bBette(?=\)? Davis\b)/gi, "bˈɛti"],
    [/\bColin(?=\)? Powell\b)/gi, "kˈOlɪn"],
    [/\bAntonin(?=\)? Dvorak\b)/gi, "ˈɑntənˌin"],
    [/\bCesar(?=\)? Chavez\b)/gi, "sˈɛsɑɹ"],
    [/\bJaime(?= (?:& Cersei|Lannister)\b)/gi, "ʤˈAmi"],
    [/\bJan(?=\)? (?:Bruegh?el|Hus|Purkyne|Sweelinck|van Eyck|Vermeer|Willem|Zelezny|Zizka)\b)/gi, "jˈɑn"],
    [/\bIan(?=\)? Ziering\b)/gi, "ˈIən"],
    [/\bKirsten(?=\)? Gillibrand\b)|\bKyrsten(?=\)? Sinema\b)/gi, "kˈɪɹstən"],
    [/\bJoel(?=\)? Embiid\b)/gi, "ʤOˈɛl"],
    [/\bEgo(?=\)? Nwodim\b)/gi, "ˈɛɡO"],

    // these can also be a drink or a verb, as in "he gouges a hole"
    [/(?<=\bPaul\)? )Mescal\b/gi, "mˈɛskəl"],
    [/(?<=\bde )Gouges\b/gi, "ɡˈuʒ"],

    // the knife is named after Jim Bowie, who said it differently from David Bowie
    [/(?<=\b(?:Jim|James)\)? )Bowie\b|\bBowie(?= (?:knives|knife|State)\b)/gi, "bˈui"],
    [/(?<=\b(?:Honus|Jack|Maud|Robert)\)? )Wagner\b|\bWagner(?= Company\b)/gi, "wˈæɡnəɹ"],
    [/(?<=\b(?:Sonny|Chaz|Mary|[Pp]ro)\)? )Bono\b/g, "bˈOnO"],
    [/(?<=\bJohn\)? )Munch\b|\bMunch(?= on\b)/g, "mˈʌnʧ"],
    [/(?<!\b[Dd]e )\bSade\b/g, "ʃɑdˈA"],
    [/(?<=\b(?:von|Ferdinand) )Braun\b/gi, "bɹˈWn"],

    // W.E.B. Du Bois didn't say his name the French way, and neither does the town in Wyoming, but Blanche DuBois does
    [/(?<!\bBlanche )\bDu Bois\b/g, "dubˈYs"],
    [/(?<=\bw\.? ?e\.? ?b\.?\)? )du ?bois\b|\bdubois(?=,? wyo)/gi, "dubˈYs"],

    // "live TV" and "Saturday Night Live", but "where they live"
    [
        /\blive(?=[- ](?:action|album|animals?|audience|bait|birth|broadcast|concert|crowd|drama|event|feed|aid|global|lobsters?|llamas?|music|nation|network|on (?:air|stage|tv|television)|performance|play|radio|recording|remake|show|stream|studio|television|tv|version|video|wire|young)s?\b)/gi,
        "lˈIv"
    ],
    [
        /(?<=\b(?:night|happens|kimmel|tonight|real|first|performed|performing|plays|played|recorded|sang|sung|went|goes|go|going|a|an|the|of|with|during|before) )live\b(?! (?:in|with|by|up|on)\b)/gi,
        "lˈIv"
    ],
    [/\blive\b/gi, "lˈɪv"],
    [
        /(?<!\b(?:the|their|our|your|his|her|my|its|of|nine|two|three|other|private|past|many|whose|people's|save|saved|lost|million|thousand|\d+) )\blives(?= (?:in|on|at|with|near|under|alone|next|up|by|here|there|happily)\b)/gi,
        "lˈɪvz"
    ],

    [/^\W*lead\W*$/i, "lˈɛd"],
    [
        /\blead(?=[- ](?:acid|acetate|balloon|based|belly|bullets?|chamber|crystal|mines?|oxide|paint|pencils?|pipes?|poisoning|shot|sulfide|zeppelin)\b)/gi,
        "lˈɛd"
    ],
    [
        /(?<=\b(?:molten|containing|contains|contain|unleaded|tin|zinc|copper|silver|iron|mercury|uranium|turn|turning|of|into)(?: (?:and|&|or))? )lead(?=[,.;:)?!]|$| (?:in|into|to|from|and|&|or) )/gi,
        "lˈɛd"
    ],

    [/\bwind(?= (?:up|down|its way|their way|through|around)\b)|(?<=\bto )wind(?= (?:the|a|your)\b)/gi, "wˈInd"],
    [
        /(?<!\b(?:high|strong|trade|solar|the|of|mph|violent|calm|prevailing) )\bwinds(?= (?:up|its way|their way|through|around|along|down|past|\d))/gi,
        "wˈIndz"
    ],
    [/\bwinding\b/gi, "wˈIndɪŋ"],
    [/\bwound(?= (?:up|down|tight|tightly|around|through|its way|his way|her way)\b)/gi, "wˈWnd"],

    [
        /\btear(?= (?:down|up|apart|off|into|open|away|out|it|them|this|through|your|in (?:your|the|a|his|her)(?! eyes?\b))\b)|(?<=\b(?:wear (?:and|&)|labrum|muscle|ligament|acl|meniscus|cuff) )tear\b/gi,
        "tˈɛɹ"
    ],
    [/\btears(?= (?:up|down|apart|off|into|open|through|it)\b)/gi, "tˈɛɹz"],
    [/\btearing\b(?! up\b)/gi, "tˈɛɹɪŋ"],

    [
        /\bbow(?= (?:out|down|before|to|wow|and stern|& stern|or stern|of (?:a|the|his|her) (?:ship|boat|vessel|titanic))\b)|(?<=\b(?:takes?|took|taking|deep|final) (?:a )?)bow\b(?! (?:and|&|tie))/gi,
        "bˈW"
    ],
    [/\bbows(?= (?:out|down|before|to)\b)/gi, "bˈWz"],

    // the instrument, not the fish
    [
        /\bbass(?=[- ](?:baritone|clarinet|clef|drums?|fiddle|guitar(?:ist)?s?|line|notes?|part|player|riff|sax|saxophone|singer|solo|voice)\b)|(?<=\b(?:double|electric|upright|super|slap|played|playing|plays|on|tenor|tenor (?:and|&|to)|treble (?:and|&|or)|drums?(?:,| and| &)|that) )bass\b(?! (?:pro|lake|strait|fish))/gi,
        "bˈAs"
    ],

    // "to read" is the present, "had read" is the past
    [
        /(?<=\b(?:was|were|is|are|be|been|being|has|have|had|having|well|widely|he|she|once|headline|sign|note|telegram|inscription|message|label|poem) )read\b(?! (?:the letters|to me)\b)/gi,
        "ɹˈɛd"
    ],
    [/\bread(?=,? (?:aloud )?by\b(?! the light))/gi, "ɹˈɛd"],

    [/(?<=\b(?:to a|a|very|so|too|is|are|was|were|as|lies|came|come|up|be|get|gets|got) )close\b(?! (?:your|the|its|his|her)\b)/gi, "klˈOs"],
    [/(?<=\b(?:come|comes|came|coming|drew|draws|draw|bring|brings|brought) to a )klˈOs/g, "klˈOz"],
    [
        /(?<=\b(?:to|will|would|must|can|could|didn't|don't|did) )close\b(?! (?:friends?|proximity|range|to|contact|quarters|encounters?)\b)|\bclose(?= (?:your|the|its|his|her|out|down|up shop|parenthesis)\b)/gi,
        "klˈOz"
    ],

    [/(?<=\b(?:swam|he|she|they|who|and|&|plane|ship|sub|submarine) )dove(?= (?:in|into|to|for|off|down|from|under)\b)/gi, "dˈOv"],

    // "the use of", but "to use"
    [
        /\buse(?= of\b)|(?<=\b(?:in|the|no|its|their|first|for|drug|daily|personal|household|commercial|much|common|public|private|land|water|good|made) )use(?=[,.;:)?!]|$| (?:in|as|by|for|on)\b)/gi,
        "jˈus"
    ],
    [
        /(?<=\b(?:he|she|it|they|we|i|you|who|there|that|people|kids|folks) )used(?= to (?!describe|make|mean|refer|name|call|create|indicate|treat|measure|great|good|a |the |his |her ))/gi,
        "jˈust"
    ],

    // "Ari Shapiro presents the clue"
    [
        /(?<!\b(?:the|christmas|birthday|wedding|of|his|her|their|with|wrapped|open|opening|bring|brings) )\bpresents(?= (?:the|a|an|this|these|his|her|its|us|you|as|itself|at)\b)/gi,
        "pɹəzˈɛnts"
    ],
    [/\bpresenting\b/gi, "pɹəzˈɛntɪŋ"],
    [/\bpresented\b/gi, "pɹəzˈɛntᵻd"],

    [/(?<=\b(?:the|its|media|video|online|alcohol|fat|water|carbon|adult|of|sugar) )content\b/gi, "kˈɑntˌɛnt"],
    [/\bcontents\b/gi, "kˈɑntˌɛnts"],
    [/\bbook of job\b/gi, "bˌʊk əv ʤˈOb"],
    [/\bproduce(?= and to produce\b)/gi, "pɹˈOdˌus"],
    [/\brefuse(?= and to refuse\b)/gi, "ɹˈɛfjˌus"],
    [/^Job$/, "ʤˈOb"]
];

// these are pronounced differently as a verb, i.e. "a world record" and "to record"
const VERBS = {
    alternate: "ˈɔltəɹnˌAt",
    compact: "kəmpˈækt",
    conduct: "kəndˈʌkt",
    conflict: "kənflˈɪkt",
    contract: "kəntɹˈækt",
    convert: "kənvˈɜɹt",
    convict: "kənvˈɪkt",
    defect: "dəfˈɛkt",
    deliberate: "dəlˈɪbəɹˌAt",
    desert: "dəzˈɜɹt",
    duplicate: "dˈupləkˌAt",
    estimate: "ˈɛstəmˌAt",
    excuse: "ɪkskjˈuz",
    graduate: "ɡɹˈæʤuˌAt",
    house: "hˈWz",
    insult: "ɪnsˈʌlt",
    intern: "ɪntˈɜɹn",
    moderate: "mˈɑdəɹˌAt",
    object: "əbʤˈɛkt",
    perfect: "pəɹfˈɛkt",
    permit: "pəɹmˈɪt",
    present: "pɹəzˈɛnt",
    progress: "pɹəɡɹˈɛs",
    project: "pɹəʤˈɛkt",
    protest: "pɹətˈɛst",
    rebel: "ɹəbˈɛl",
    record: "ɹəkˈɔɹd",
    reject: "ɹəʤˈɛkt",
    separate: "sˈɛpəɹˌAt",
    subject: "səbʤˈɛkt",
    suspect: "səspˈɛkt",
    transport: "tɹænspˈɔɹt"
};

// the same word can have both readings in one answer. the notes in brackets tell us which comes first
const PRONUNCIATION_GUIDES: Record<string, Record<string, string>> = {
    alternate: { "ALL-tur-nut": "ˈɔltəɹnət", "ALL-ter-nit": "ˈɔltəɹnət", "ALL-tur-nate": VERBS.alternate, "ALL-ter-nate": VERBS.alternate },
    appropriate: { "uh-PRO-pree-ut": "əpɹˈOpɹiət", "uh-PRO-pree-ate": "əpɹˈOpɹiˌAt" },
    august: { "aw-GUST": "ɔɡˈʌst", "AW-gust": "ˈɔɡəst" },
    bass: { bass: "bˈæs", base: "bˈAs" },
    bow: { BOH: "bˈO", BOW: "bˈW" },
    buffet: { "BUF-fit": "bˈʌfət", "buf-FAY": "bəfˈA" },
    close: { clohs: "klˈOs", clohz: "klˈOz" },
    combine: { "CAHM-bine": "kˈɑmbˌIn", "cum-BINE": "kəmbˈIn" },
    conduct: { "kun-DUKT": VERBS.conduct, "KAHN-dukt": "kˈɑndʌkt" },
    contract: { "KAHN-tract": "kˈɑntɹˌækt", "kin-TRACT": VERBS.contract },
    defect: { "DEE-fekt": "dˈifɛkt", "di-FEKT": VERBS.defect },
    desert: { "DES-ert": "dˈɛzəɹt", "de-SERT": VERBS.desert },
    does: { DOHZ: "dˈOz", DUHZ: "dˈʌz" },
    dove: { DOHV: "dˈOv", DUV: "dˈʌv" },
    entrance: { "IN-trunce": "ˈɛntɹəns", "in-TRANCE": "ɪntɹˈæns" },
    excuse: { "ek-SKYOOZ": VERBS.excuse, "ek-SKYOOS": "ɪkskjˈus" },
    incense: { "ins-ENSE": "ɪnsˈɛns", "IN-sense": "ˈɪnsɛns" },
    lead: { led: "lˈɛd", leed: "lˈid" },
    minute: { "MIN-it": "mˈɪnət", "MIN-ut": "mˈɪnət", "my-NUTE": "mInˈut", "my-NOOT": "mInˈut" },
    mobile: { "MO-byle": "mˈObˌIl", "mo-BEEL": "mObˈil" },
    moped: { MOPED: "mˈOpt", "MO-ped": "mˈOpˌɛd" },
    nice: { NYSE: "nˈIs", NEESE: "nˈis" },
    pasty: { "PACE-tee": "pˈAsti", "PASS-tee": "pˈæsti" },
    pate: { PATE: "pˈAt", "pa-TAY": "pɑtˈA" },
    perfect: { "PER-fikt": "pˈɜɹfɪkt", "per-FEKT": VERBS.perfect },
    permit: { "per-MIT": VERBS.permit, "PER-mit": "pˈɜɹmɪt" },
    polish: { "PAHL-ish": "pˈɑlɪʃ", "PAW-lish": "pˈɔlɪʃ", "paw-lish": "pˈɔlɪʃ", "POLE-ish": "pˈOlɪʃ", "POH-lish": "pˈOlɪʃ", "poh-lish": "pˈOlɪʃ" },
    primer: { "PRIHM-er": "pɹˈɪməɹ", "PRIM-er": "pɹˈɪməɹ", "PRY-mer": "pɹˈIməɹ" },
    produce: { "pruh-DEUCE": "pɹədˈus", "PRO-deuce": "pɹˈOdˌus" },
    project: { "PRAH-jekt": "pɹˈɑʤɛkt", "proh-JEKT": VERBS.project },
    reading: { "REED-ing": "ɹˈidɪŋ", "REDD-ing": "ɹˈɛdɪŋ" },
    rebel: { "re-BEL": VERBS.rebel, "REB-el": "ɹˈɛbəl" },
    recreation: { "REE-cree-A-shun": "ɹˌikɹiˈAʃən", "rek-ree-A-shun": "ɹˌɛkɹiˈAʃən" },
    refuse: { "re-FUSE": "ɹɪfjˈuz", "REF-use": "ɹˈɛfjˌus" },
    resume: { "ree-ZOOM": "ɹɪzˈum", "REHZ-oo-may": "ɹˈɛzəmˌA" },
    sewer: { "SOH-whir": "sˈOəɹ", "SOO-whir": "sˈuəɹ" },
    shower: { "SHO-er": "ʃˈOəɹ", "SHAU-er": "ʃˈWəɹ" },
    sow: { soh: "sˈO", SOH: "sˈO", sow: "sˈW", SAU: "sˈW" },
    tangier: { "TANG-ee-er": "tˈæŋiəɹ", "tan-JEER": "tænʤˈɪɹ" },
    tijuana: { "tee-WAHN-ah": "tˌiwˈɑnə" },
    wind: { wind: "wˈɪnd", wined: "wˈInd" },
    wound: { woond: "wˈund", wownd: "wˈWnd" }
};

function speakPronunciationGuides(text: string) {
    // "lead [led/leed]" and "August [AW-gust]/august [aw-GUST]" are two ways of writing a pair
    return text.replace(/\b([a-z]+) \[([a-z.-]+(?:\/[a-z.-]+)?)\](\/(?=[a-z]+ \[))?/gi, (match, word: string, guides: string, next?: string) => {
        const readings = PRONUNCIATION_GUIDES[word.toLowerCase()];
        if (!readings) {
            return match;
        }

        // the initials pass can turn a syllable like "MIT" into "M.I.T"
        const sounds = guides
            .replaceAll(".", "")
            .split("/")
            .map(guide => readings[guide]);
        return sounds.every(sound => typeof sound === "string") ? sounds.join(" and ") + (next ? " and " : "") : match;
    });
}

const VERB_PATTERN = new RegExp(
    `(?<=\\b(?:to|will|would|could|can|can't|may|might|must|should|didn't|don't|doesn't|couldn't|wouldn't) )(${Object.keys(VERBS).join("|")})\\b(?!-| (?:highs?|lows?|levels?|numbers?|day|time|labels?|companies|management|players?|states?|matter|arrest)\\b)`,
    "g"
);

function speakHomographs(text: string) {
    text = text.replace(VERB_PATTERN, verb => VERBS[verb as keyof typeof VERBS] ?? verb);

    for (const [pattern, phonemes] of HOMOGRAPHS) {
        text = text.replace(pattern, phonemes);
    }

    return text;
}

export function speakPronunciations(text: string) {
    if (text.includes("[")) {
        text = speakPronunciationGuides(text);
    }
    text = speakHomographs(text);
    text = text.replace(PHRASE_PATTERN, phrase => LOCAL_VOICE_PRONUNCIATIONS.get(phrase.toLowerCase()) ?? phrase);

    // "McGregor" is said like "muh Gregor", and "McDonald" like "muck Donald"
    text = text.replace(/(?<=\w)-(?=Mc[A-Z])/g, " ");
    text = text.replace(
        /\b[Mm]c([A-Za-z][a-z]{2,})/g,
        (match, name: string) => findPronunciation(match) ?? `${/^(?:[gkq]|c(?![ei]))/i.test(name) ? "mə" : "mək"} ${name}`
    );
    text = text.replace(/\bO'(?=[A-Z][a-z])|\bo'(?=(?:brien|connor|connell|donnell|hara|keeffe|neal|neill|reilly|toole)\b)/g, "ˌO ");

    // "SpaceX" and "MythBusters"
    text = text.replace(/\b(?!Mac|Van|Fitz)([A-Z][a-z]{2,})(?=[A-Z][a-z]{2})/g, "$1 ");
    text = text.replace(/\b(Space|Sirius)(?=X)/g, "$1 ");

    text = text.replace(/(?<![\p{L}ˈˌ.])(?<!\p{L}')[A-Za-z]+(?:'[A-Za-z]+)*(?![\p{L}ˈˌ]|\.[A-Z])/gu, match => {
        if (match === "les") {
            return "lˈA";
        }

        const exact = findPronunciation(match);
        if (exact) {
            return exact;
        }

        // only names can be plural, because "touches" isn't more than one "touche"
        const [, possessor, plural = ""] = match.match(/^(.+)'s$|^([A-Z].+[^s])s$/) ?? [];
        const phonemes = possessor ? findPronunciation(possessor) : NAMES.has(plural) && LOCAL_VOICE_PRONUNCIATIONS.get(plural);
        return phonemes ? addS(phonemes) : match;
    });

    // phonemes can't be attached to a word that's written normally, or that word would be taken for phonemes too. "live-action" and "Thomas' book"
    text = text.replace(/(?<=[ˈˌ][^\s/-]*)[/-](?=[\p{L}\d])|(?<=[\p{L}\d])[/-](?=[^\s/-]*[ˈˌ])/gu, " ");
    text = text.replace(/([ˈˌ][^\s'/]*)'s(?!\p{L})/gu, (_, phonemes: string) => addS(phonemes));
    return text.replace(/([ˈˌ]\p{L}+)(?:'(?!\p{L})|\/)/gu, (match, phonemes: string) => (match.endsWith("/") ? `${phonemes} ` : phonemes));
}
