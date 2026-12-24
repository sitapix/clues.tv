// how to say words that the local voice gets wrong, written in the phonemes that it uses. it passes along anything with a stress mark in it as-is.
// capital letters are vowels: A as in "say", I as in "my", O as in "go", W as in "how", Y as in "boy". multiple words are joined by underscores.
// words in lowercase are also replaced when they're capitalized
const PRONUNCIATIONS = `
Aaliyah=ɑlˈiə Abbott=ˈæbət Abe=ˈAb Absalom=ˈæbsələm Abu=ˈɑbu Ababa=ˈæbəbə Achebe=ɑʧˈAbA Addams=ˈædəmz Adele=ədˈɛl Adidas=ədˈidəs Adlai=ˈædlA Adrien=ˈAdɹiən
Aegean=ɪʤˈiən Aeneas=ənˈiəs Aeschylus=ˈɛskələs Affleck=ˈæflɛk Agassi=ˈæɡəsi Agatha=ˈæɡəθə Agnes=ˈæɡnəs Agnew=ˈæɡnu Ahab=ˈAhˌæb Ahmed=ˈɑmɛd Aida=Iˈidə
Aires=ˈIɹˌAz Akhenaten=ˌɑkənˈɑtᵊn Alba=ˈælbə Albee=ˈɔlbi Aldous=ˈɔldəs Alexei=əlˈɛksA Alfonso=ælfˈɑnzO Alison=ˈæləsən Allison=ˈæləsən Alito=əlˈitO Allegheny=ˌæləɡˈAni
Allende=ɑjˈɛndA Aloysius=ˌæləwˈɪʃəs Althea=ælθˈiə Alzheimer=ˈælzhˌIməɹ Amadeus=ˌɑmədˈAəs Amanda=əmˈændə Amiens=ˌɑmjˈæn Amin=ɑmˈin Amman=ɑmˈɑn Amor=əmˈɔɹ
Amundsen=ˈɑmənsən Anais=ˌænəˈis Andre=ˈɑndɹA Andreas=ɑndɹˈAəs Andropov=ændɹˈOpɔf Angela=ˈænʤələ Angeles=ˈænʤələs Angelo=ˈænʤəlO Angelou=ˈænʤəlˌO Anheuser=ˈænhˌYzəɹ
Anna=ˈænə Annabel=ˈænəbˌɛl Annalise=ˈænəlˌis Antoine=ɑntwˈɑn Antonio=æntˈOniˌO Antoni=ˈæntəni Anya=ˈɑnjə Aqaba=ˈɑkəbə Aquinas=əkwˈInəs Aramaic=ˌɛɹəmˈAɪk Aretha=əɹˈiθə
Ardennes=ɑɹdˈɛn Ares=ˈɛɹiz Argentine=ˈɑɹʤəntˌin Ariana=ˌɑɹiˈɑnə Aristide=ˌɑɹɪstˈid Arles=ˈɑɹl Armani=ɑɹmˈɑni Arnaz=ɑɹnˈɛz Arnold=ˈɑɹnəld Asimov=ˈæzəmˌɔf Aslan=ˈæzlˌæn
Assange=əsˈɑnʒ Astor=ˈæstəɹ Astrid=ˈæstɹɪd Atacama=ˌætəkˈɑmə Atari=ətˈɑɹi Athos=ˈæθˌOs Attenborough=ˈætᵊnbəɹˌO Atwood=ˈætwˌʊd Auschwitz=ˈWʃwˌɪts Auguste=ɔɡˈust Aurelius=ɔɹˈiliəs
Ava=ˈAvə Avery=ˈAvəɹi Avicii=əvˈiʧi Avila=ˈɑvələ Aviv=əvˈiv Ayesha=Iˈiʃə Aysap=ˈAsˌæp Baal=bˈAl Bacchus=bˈækəs Baden=bˈɑdᵊn Baja=bˈɑhɑ Balfour=bˈælfɔɹ Balzac=bˈɔlzæk
Barack=bəɹˈɑk Barry=bˈɛɹi Barrie=bˈɛɹi Bartok=bˈɑɹtɑk Batista=bətˈistə Bayard=bˈAəɹd Bayeux=bIjˈu Bayreuth=bIɹˈYt Bea=bˈi Bechdel=bˈɛkdᵊl Beckham=bˈɛkəm Bede=bˈid Beethoven=bˈAtˌOvən
Beijing=bAʤˈɪŋ Belichick=bˈɛləʧˌɪk Bengal=bɛŋɡˈɔl Benin=bənˈin Berlioz=bˈɛɹliˌOz Bernice=bəɹnˈis Betelgeuse=bˈiTᵊlʤˌus Beth=bˈɛθ Bethlehem=bˈɛθləhˌɛm Beyonce=biˈɑnsA Bezos=bˈAzOs
Bianca=biˈɑŋkə Bienvenue=bjˌɛnvənˈu Bizet=bizˈA Bjork=bjˈɔɹk Bjorn=bjˈɔɹn Blackbeard=blˈækbɪɹd Blanchett=blˈænʧət Blythe=blˈIθ Bogota=bˌOɡətˈɑ Bohr=bˈɔɹ Bois=bwˈɑ Bologna=bəlˈOnjə
Bosch=bˈɑʃ Botticelli=bˌɑTəʧˈɛli Bowdoin=bˈOdᵊn Bowie=bˈOi Boutros=bˈutɹOs Brahe=bɹˈɑhi Brandeis=bɹˈændIs Braun=bɹˈɔn Brigham=bɹˈɪɡəm Britney=bɹˈɪtni Brosnan=bɹˈɑznən Brosnahan=bɹˈɑznəhˌæn
Bruegel=bɹˈuɡᵊl Brubeck=bɹˈubɛk Buchanan=bjukˈænən Budweiser=bˈʌdwˌIzəɹ Buenos=bwˌAnəs Buffett=bˈʌfət Buick=bjˈuɪk Burgess=bˈɜɹʤəs Burroughs=bˈɜɹOz Busch=bˈʊʃ Buscemi=busˈɛmi
Byron=bˈIɹən Cadiz=kədˈɪz Caicos=kˈAkOs Cairo=kˈIɹO Caitlin=kˈAtlɪn Calais=kælˈA Caleb=kˈAləb Calhoun=kælhˈun Camila=kəmˈilə Camus=kɑmˈu Capone=kəpˈOn Carlos=kˈɑɹlOs Carmen=kˈɑɹmən
Carnarvon=kəɹnˈɑɹvən Caro=kˈɑɹO Carr=kˈɑɹ Carre=kɑɹˈA Carrey=kˈɛɹi Carroll=kˈɛɹəl Casablanca=kˌæsəblˈæŋkə Casbah=kˈæzbɑ Catherine=kˈæθɹɪn Caravaggio=kˌɛɹəvˈɑʤiˌO Cecilia=səsˈiljə
Celie=sˈili Celine=səlˈin Celtics=sˈɛltɪks Cera=sˈɛɹə Cersei=sˈɜɹsi Cervantes=səɹvˈɑntAz Cesar=sˈizəɹ Cesare=ʧˈAzəɹA Chabon=ʃˈAbɑn Chagall=ʃəɡˈɑl Chaim=hˈIəm Chalamet=ʃˈæləmˌA
Champlain=ʃæmplˈAn Chan=ʧˈæn Chanel=ʃənˈɛl Chao=ʧˈW Charlize=ʃɑɹlˈiz Charlaine=ʃɑɹlˈAn Charlton=ʧˈɑɹltᵊn Chartres=ʃˈɑɹtɹə Chastain=ʧæstˈAn ChatGPT=ʧˌæt_ʤˌi_pˌi_tˈi Chaucer=ʧˈɔsəɹ
Chavez=ʃˈɑvɛz Che=ʧˈA Cheadle=ʧˈidᵊl Chekhov=ʧˈɛkɔf Cheney=ʧˈAni Chennai=ʧˈɛnI Cheryl=ʃˈɛɹəl Cheyenne=ʃIˈæn Chiffre=ʃˈifɹə Chipotle=ʧəpˈOtlA Chiron=kˈIɹən Chisholm=ʧˈɪzəm
Chloe=klˈOi Chopin=ʃˈOpæn Chou=ʤˈO Chretien=kɹAtjˈæn Christiaan=kɹˈɪsʧən Chu=ʧˈu Cio=ʧˈO Circe=sˈɜɹsi Cisneros=sɪsnˈɛɹOs Ciudad=sjudˈɑd Claes=klˈɔs Clarice=klˈɛɹɪs Clouseau=kluzˈO
Clemenceau=klˌɛmənsˈO Clicquot=klikˈO Coachella=kOʧˈɛlə Coelho=kwˈɛlO Coen=kˈOən Coeur=kˈɜɹ Colette=kəlˈɛt Colin=kˈɑlən Colman=kˈOlmən Colson=kˈOlsən Conan=kˈOnən Confucius=kənfjˈuʃəs
Connelly=kˈɑnəli Connolly=kˈɑnəli Connor=kˈɑnəɹ Connors=kˈɑnəɹz Conrad=kˈɑnɹæd Consuelo=kənswˈAlO Copeland=kˈOplənd Copland=kˈOplənd Coppola=kˈOpələ Corbusier=kˌɔɹbusjˈA Corleone=kˌɔɹliˈOni
Cormac=kˈɔɹmək Costa=kˈOstə Costanza=kəstˈænzə Coupland=kˈOplənd Courteney=kˈɔɹtni Cowell=kˈWᵊl Crohn=kɹˈOn Croix=kɹˈY Crusoe=kɹˈusO Cruz=kɹˈuz Cruella=kɹuˈɛlə Cuaron=kwɑɹˈOn
Cuervo=kwˈɛɹvO Cuomo=kwˈOmO Curacao=kjˈʊɹəsˌW Curtis=kˈɜɹtəs Cusack=kjˈusæk Cuyahoga=kˌIəhˈOɡə Cyndi=sˈɪndi Cyrano=sˈɪɹənO Daenerys=dənˈɛɹəs Daguerre=dəɡˈɛɹ Dalai=dˈɑlI
Dali=dˈɑli Damien=dˈAmiən Dana=dˈAnə Danielle=dænjˈɛl Darin=dˈɛɹən Darius=dəɹˈIəs Darwin=dˈɑɹwən Dashiell=dˈæʃᵊl Dazs=dˈɑs Debussy=dˌɛbjəsˈi Degas=dəɡˈɑ Deion=dˈiɑn Deirdre=dˈɪɹdɹə
Delacroix=dˌɛləkɹwˈɑ Delano=dˈɛlənˌO Delillo=dəlˈɪlO Demille=dəmˈɪl Denali=dənˈɑli Denis=dˈɛnəs Denise=dənˈis Denzel=dɛnzˈɛl Derby=dˈɜɹbi Derek=dˈɛɹɪk Desantis=dəsˈæntəs Deschanel=dˌAʃənˈɛl
Desi=dˈɛzi Des_Moines=dəmˈYn Deux=dˈu Devito=dəvˈitO Diaz=dˈiɑz Diderot=dˌidəɹˈO Diego=diˈAɡO Dien_Bien_Phu=djˌɛn_bjˌɛn_fˈu Dietrich=dˈitɹɪk Dijon=diʒˈɑn Dina=dˈinə Dinah=dˈInə
Dionne=diˈɑn Dior=diˈɔɹ Django=ʤˈæŋɡO Djokovic=ʤˈOkəvˌɪʧ Doerr=dˈɔɹ Dolores=dəlˈɔɹəs Domesday=dˈumzdˌA Domingo=dəmˈɪŋɡO Donald=dˈɑnᵊld Donne=dˈʌn Dostoevsky=dˌɑstəjˈɛfski Doug=dˈʌɡ
Douglas=dˈʌɡləs Douglass=dˈʌɡləs Dre=dɹˈA Dreyfus=dɹˈIfəs Duane=dwˈAn Duarte=dwˈɑɹtA Duce=dˈuʧA Duchamp=duʃˈɑm Dukakis=dəkˈɑkəs Dulles=dˈʌləs Duncan=dˈʌŋkən Dunne=dˈʌn Dupin=dupˈæn
Dutton=dˈʌtᵊn Dwayne=dwˈAn Dwyane=dwˈAn Ebenezer=ˌɛbənˈizəɹ Edouard=ˌɛdwˈɑɹd Eid=ˈid Eiffel=ˈIfᵊl Eileen=Ilˈin Eilish=ˈIlɪʃ Eisen=ˈIzən Eisenberg=ˈIzənbˌɜɹɡ Eisenstein=ˈIzənstˌIn
Eleanor=ˈɛlənˌɔɹ Elena=əlˈAnə Elias=əlˈIəs Elie=ˈɛli Elinor=ˈɛlənˌɔɹ Eliot=ˈɛliət Elliott=ˈɛliət Elise=əlˈis Elisha=əlˈIʃə Ellis=ˈɛləs Eloi=ˈilˌY Eloise=ˈɛləwˌiz Elon=ˈilˌɑn Emeril=ˈɛməɹᵊl
Emerson=ˈɛməɹsən Emile=Amˈil Emily=ˈɛməli Eminem=ˌɛmənˈɛm Emmanuel=əmˈænjuəl Emanuel=əmˈænjuəl Emmett=ˈɛmət Engels=ˈɛŋɡᵊlz Enlai=ɛnlˈI Enrico=ɛnɹˈikO Enrique=ɛnɹˈikA Ephron=ˈɛfɹən
Erdogan=ˈɛɹdəwˌɑn Erich=ˈɛɹɪk Erik=ˈɛɹɪk Errol=ˈɛɹəl Esme=ˈɛzmA Estevez=ˈɛstəvˌɛz Ethan=ˈiθən Evan=ˈɛvən Evelyn=ˈɛvəlɪn Evers=ˈɛvəɹz Evita=ɛvˈitə Ewan=jˈuən Exupery=ɛɡzˌupəɹˈi
Eyre=ˈɛɹ Faberge=fˌæbəɹʒˈA Fagin=fˈAɡən Falstaff=fˈɔlstæf Faneuil=fˈænjəl Faulkner=fˈɔknəɹ Fauci=fˈWʧi Faye=fˈA Feinstein=fˈInstˌIn Felipe=fəlˈipA Felix=fˈilɪks Fergie=fˈɜɹɡi Fermi=fˈɛɹmi
Fiat=fˈiɑt Fibonacci=fˌibənˈɑʧi Fiennes=fˈInz Fischer=fˈɪʃəɹ Fitzgerald=fˌɪtsʤˈɛɹəld Fitzwilliam=fˌɪtswˈɪljəm Flaubert=flObˈɛɹ Fonteyn=fɑntˈAn Forrest=fˈɔɹəst Foucault=fukˈO Francais=fɹɑnsˈA
Francois=fɹɑnswˈɑ Francoise=fɹɑnswˈɑz Franz=fɹˈɑnz Frazier=fɹˈAʒəɹ Freud=fɹˈYd Friedrich=fɹˈidɹɪk Fuego=fwˈAɡO Fugees=fˈuʤiz Fuji=fˈuʤi Fyodor=fjˈOdəɹ Gabor=ɡəbˈɔɹ Gabrielle=ɡˌæbɹiˈɛl
Gadot=ɡədˈɑt Galapagos=ɡəlˈɑpəɡəs Galifianakis=ɡˌæləfənˈækəs Gallaudet=ɡˌælədˈɛt Gandalf=ɡˈændˌɔlf Gandhi=ɡˈɑndi Gangnam=ɡˈæŋnəm Garcia=ɡɑɹsˈiə Gatsby=ɡˈætsbi Gauguin=ɡOɡˈæn Gauss=ɡˈWs
Gawain=ɡəwˈAn Geena=ʤˈinə Geiger=ɡˈIɡəɹ Gellar=ɡˈɛləɹ Genevieve=ʤˈɛnəvˌiv Genghis=ʤˈɛŋɡɪs Geoffrey=ʤˈɛfɹi Georg=ɡAˈɔɹɡ Gerald=ʤˈɛɹəld Gerber=ɡˈɜɹbəɹ Gere=ɡˈɪɹ Gershwin=ɡˈɜɹʃwɪn
Gervais=ʤəɹvˈAz Ghibli=ʤˈɪbli Ghirardelli=ɡˌɪɹəɹdˈɛli Giada=ʤɑdˈA Giamatti=ʤiəmˈɑTi Giannis=jˈɑnɪs Gideon=ɡˈɪdiən Gigi=ʤˈiʤi Gila=hˈilə Gilead=ɡˈɪliəd Gillette=ʤəlˈɛt
Gillespie=ɡəlˈɛspi Gillian=ʤˈɪliən Gina=ʤˈinə Ginsberg=ɡˈɪnzbəɹɡ Ginsburg=ɡˈɪnzbəɹɡ Ginza=ɡˈɪnzə Giorgio=ʤˈɔɹʤiO Giotto=ʤˈɔtO Giovanni=ʤOvˈɑni Giselle=ʤəzˈɛl Giudice=ʤˈudɪʧA
Giuliani=ʤˌuliˈɑni Giuseppe=ʤəsˈɛpi Giverny=ʒˌivɛɹnˈi Godard=ɡOdˈɑɹ Godot=ɡədˈO Goethe=ɡˈɜɹtə Gogh=ɡˈO Golan=ɡˈOlɑn Golightly=ɡOlˈItli Gomez=ɡˈOmɛz Goneril=ɡˈɑnəɹəl Gorbachev=ɡˈɔɹbəʧˌɔf
Gould=ɡˈuld Gounod=ɡunˈO Grisham=ɡɹˈɪʃəm Grohl=ɡɹˈOl Groening=ɡɹˈAnɪŋ Gruyere=ɡɹujˈɛɹ Guadalupe=ɡwˌɑdəlˈup Guantanamo=ɡwɑntˈɑnəmˌO Gucci=ɡˈuʧi Guell=ɡwˈɛl Guevara=ɡəvˈɑɹə
Guggenheim=ɡˈuɡənhˌIm Guillermo=ɡijˈɛɹmO Gustav=ɡˈustɑv Gustave=ɡˈustɑv Gwyneth=ɡwˈɪnəθ Gyllenhaal=ʤˈɪlənhˌɔl Gynt=ɡˈɪnt Haber=hˈɑbəɹ Hadid=hədˈid Haley=hˈAli Halle=hˈæli Halen=hˈAlən
Hamm=hˈæm Hannah=hˈænə Hansen=hˈænsən Harriet=hˈɛɹiət Harrelson=hˈɛɹəlsən Hassan=həsˈɑn Hathaway=hˈæθəwˌA Havre=hˈɑvɹə Haydn=hˈIdᵊn Hearst=hˈɜɹst Hegel=hˈAɡᵊl Heidi=hˈIdi Heinrich=hˈInɹɪk
Heinz=hˈInz Hera=hˈɛɹə Heracles=hˈɛɹəklˌiz Hercule=ɛɹkjˈul Hermes=hˈɜɹmiz Hermione=həɹmˈIəni Herschel=hˈɜɹʃᵊl Herzog=hˈɜɹtsɑɡ Hilary=hˈɪləɹi Himalayas=hˌɪməlˈAəz Hippolyta=həpˈɑlɪTə Hiram=hˈIɹəm
Holbein=hˈOlbIn Holi=hˈOli Hosseini=hOsˈAni Houlihan=hˈuləhən Housman=hˈWsmən Houston=hjˈustən Hozier=hˈOziəɹ Hugh=hjˈu Hussein=husˈAn Hyundai=hˈʌndA Iago=iˈɑɡO Ian=ˈiən Ibiza=ɪbˈiθə
Ibsen=ˈɪbsən Idris=ˈɪdɹɪs Iglesias=ɪɡlˈAsiəs Iguazu=ˌiɡwəzˈu Ike=ˈIk Ikea=Ikˈiə Immanuel=ɪmˈænjuəl Indonesia=ˌɪndənˈiʒə Inigo=ˈɪnɪɡˌO Ionesco=jənˈɛskO Iraqi=ɪɹˈɑki Irene=Iɹˈin Isabel=ˈɪzəbˌɛl
Isabela=ˌɪzəbˈɛlə Isaiah=IzˈAə Isla=ˈIlə Issa=ˈisə Itasca=Itˈæskə Iwo_Jima=ˌiwO_ʤˈimə Izaak=ˈIzək Jacobson=ʤˈAkəbsən Jacques=ʒˈɑk Jaime=hˈImA Jamie=ʤˈAmi Janeiro=ʒənˈɛɹO Janis=ʤˈænəs
Javert=ʒəvˈɛɹ Javier=hˌɑviˈɛɹ Jean-Luc=ʒˌɑn_lˈuk Jeanne=ʤˈin Jennette=ʤənˈɛt Jeannette=ʤənˈɛt Jesus=ʤˈizəs Jeong=ʤˈʌŋ Jimi=ʤˈɪmi Joachim=wˈɑkim Joan=ʤˈOn Joanna=ʤOˈænə Joaquin=wɑkˈin Joel=ʤˈOəl Johan=jˈOhɑn Johann=jˈOhɑn Johannes=jOhˈɑnəs Johansson=ʤOhˈænsən Jolie=ʒOlˈi Jorge=hˈɔɹhA Jose=hOzˈA Josef=ʤˈOsəf Josiah=ʤOsˈIə Juan=wˈɑn Juarez=wˈɑɹɛz Juilliard=ʤˈuliˌɑɹd
Jules=ʤˈulz Julia=ʤˈuljə Julian=ʤˈuljən Julie=ʤˈuli Julio=hˈuliO Julius=ʤˈuljəs Jung=jˈʊŋ Jurgis=jˈʊɹɡɪs Kahlo=kˈɑlO Kamehameha=kəmˌAəmˈAə Kardashian=kɑɹdˈæʃiən Karen=kˈɛɹən Karenina=kəɹˈɛnɪnə
Kasparov=kˈæspəɹˌɔf Kathie=kˈæθi Katherine=kˈæθɹɪn Katharine=kˈæθɹɪn Kathy=kˈæθi Katie=kˈATi Katniss=kˈætnəs Kauai=kˈWI Kawhi=kəwˈI Kazan=kəzˈæn Keanu=kiˈɑnu Keira=kˈɪɹə Keir=kˈɪɹ
Kemal=kəmˈɑl Kenan=kˈinən Kerouac=kˈɛɹuˌæk Kerr=kˈɜɹ Kesey=kˈizi Kesha=kˈɛʃə Ketanji=kətˈɑnʤi Keyes=kˈiz Khaled=kˈɑlɪd Khalid=kəlˈid Khrushchev=kɹˈusʧɔf Kierkegaard=kˈɪɹkəɡˌɑɹd Kiev=kˈiɛv
Kieran=kˈɪɹən Klaus=klˈWs Klein=klˈIn Kobe=kˈObi Koch=kˈOk Koenig=kˈAnɪɡ Kosciuszko=kˌɑsiˈʌskO Kraken=kɹˈɑkən Kris=kɹˈɪs Kroger=kɹˈOɡəɹ Kudrow=kˈudɹO Kuiper=kˈIpəɹ Kundera=kˈʊndəɹə
Kyrie=kˈIɹi Kyushu=kiˈuʃu Lachey=ləʃˈA Lacroix=ləkɹˈY Laertes=lAˈɛɹtiz Lagasse=ləɡˈɑsi Lagos=lˈAɡɑs Lange=lˈæŋ Lansbury=lˈænzbɛɹi Laurentiis=lɔɹˈɛntɪs Lausanne=lOzˈæn Lavoisier=ləvwˈɑziˌA
Lazarus=lˈæzəɹəs Leah=lˈiə LeBron=ləbɹˈɑn Lebron=ləbɹˈɑn Lebowski=ləbˈWski Ledecky=lədˈɛki Lehane=ləhˈAn Lehman=lˈAmən Leia=lˈAə Leibniz=lˈIbnɪts Leibovitz=lˈibəvˌɪts Leif=lˈif Leigh=lˈi Lena=lˈinə
Lenore=lənˈɔɹ Leonard=lˈɛnəɹd Leopold=lˈiəpˌOld Leroux=ləɹˈu Leslie=lˈɛsli Lewis=lˈuəs Libre=lˈibɹə Liev=lˈiɛv Lindbergh=lˈɪndbəɹɡ Lindsay=lˈɪnzi Linklater=lˈɪŋklˌATəɹ Lipa=lˈipə Liotta=liˈOTə
Liu=lˈu Livvy=lˈɪvi Loeb=lˈOb Loire=lwˈɑɹ Lois=lˈOəs Lombardy=lˈɑmbəɹdi Lopez=lˈOpɛz Lorca=lˈɔɹkə Lorenz=lˈɔɹɛnz Loretta=ləɹˈɛTə Los=lˌɔs Las=lˌɑs Louboutin=lˌubutˈæn Lourdes=lˈʊɹdz Lucas=lˈukəs Lucci=lˈuʧi Lucille=lusˈil
Ludacris=lˈudəkɹɪs Luis=luˈis Lynyrd=lˈɪnəɹd Lyon=liˈOn Lyonne=liˈOn L'Oreal=lˌɔɹiˈæl L'Engle=lˈɛŋɡᵊl Maasai=mɑsˈI Macbeth=mækbˈɛθ Macchio=mˈɑkiˌO Macomber=məkˈOmbəɹ Madeleine=mˈædəlɪn Madeline=mˈædəlɪn
Madre=mˈɑdɹA Mae=mˈA Maggiore=məʤˈɔɹi Maginot=mˈæʒənˌO Maisel=mˈAzᵊl Malala=məlˈɑlə Malfoy=mˈælfY Malia=məlˈiə Mallon=mˈælən Malone=məlˈOn Manet=mænˈA Manuel=mɑnwˈɛl Marat=məɹˈɑ
Margot=mˈɑɹɡO Maria=məɹˈiə Marie=məɹˈi Marisa=məɹˈɪsə Marseille=mɑɹsˈA Marsalis=mɑɹsˈæləs Martinez=mɑɹtˈinɛz Mateo=mətˈAO Mathew=mˈæθju Matteo=mətˈAO Matthau=mˈæθW Mattel=mətˈɛl Maugham=mˈɔm
Mauna=mˈWnə Mausoleum=mˌɔsəlˈiəm Medici=mˈɛdəʧi Medellin=mˌɛdəjˈin Megan=mˈAɡən Meghan=mˈɛɡən Meir=mAˈɪɹ Meitner=mˈItnəɹ Melies=mɛljˈɛs Mendeleev=mˌɛndəlˈAəf Mendes=mˈɛndɛz Mengele=mˈɛŋɡələ
Menendez=mənˈɛndɛz Mercedes=məɹsˈAdiz Mercedes-Benz=məɹsˌAdiz_bˈɛnz Meriwether=mˈɛɹiwˌɛðəɹ Meryl=mˈɛɹəl Meyer=mˈIəɹ Meyers=mˈIəɹz Miata=miˈɑTə Michel=mɪʃˈɛl Michele=mɪʃˈɛl Michelle=mɪʃˈɛl Michonne=mɪʃˈOn
Miguel=mɪɡˈɛl Mikael=mɪkˈAl Mikhail=mɪkˈAl Milne=mˈɪln Minaj=mənˈɑʒ Mjolnir=mjˈOlnɪɹ Moana=mOˈɑnə Moe=mˈO Moet=mOˈɛt Mohammed=mOhˈɑməd Mohs=mˈOz Moira=mˈYɹə Moliere=mOljˈɛɹ Monet=mOnˈA
Montague=mˈɑntəɡjˌu Montreux=mɑntɹˈɜ Moran=məɹˈæn Moreau=məɹˈO Moscow=mˈɑskW Moses=mˈOzəs Mosley=mˈOzli Muir=mjˈʊɹ Mulan=mulˈɑn Mulaney=məlˈAni Mulder=mˈOldəɹ Munchausen=mˈʌnʧˌWzən
Murad=mjʊɹˈɑd Musetta=mjuzˈɛTə Myanmar=mjˈɑnmɑɹ Nabokov=nəbˈOkəf Nadal=nədˈɑl Nadia=nˈɑdiə Namath=nˈAməθ Nantes=nˈɑnt Naomi=nAˈOmi Napoleonic=nəpˌOliˈɑnɪk Nas=nˈɑz Natalie=nˈæTəli Nathalie=nˈæTəli
Nathan=nˈAθən Nathaniel=nəθˈænjəl Nemo=nˈimO Neuschwanstein=nYʃvˈɑnstIn Neville=nˈɛvəl Newhart=nˈuhɑɹt Nguyen=wˈɪn Niagara=nIˈæɡɹə Nicholas=nˈɪkələs Nicholson=nˈɪkəlsən Nichols=nˈɪkᵊlz
Nicklaus=nˈɪkləs Nicolas=nˈɪkələs Nicolai=nˈɪkəlˌI Nietzsche=nˈiʧə Nightingale=nˈItᵊnɡˌAl Nijinsky=nəʤˈɪnski Nikolai=nˈɪkəlˌI Nissan=nˈisɑn Nureyev=nˈʊɹAˌɛv Oakley=ˈOkli Oaxaca=wəhˈɑkə Odysseus=Odˈɪsiəs
Offred=ˈɔfɹˈɛd Olivia=əlˈɪviə Olivier=əlˈɪviˌA Onassis=Onˈæsəs Onegin=OnjˈAɡɪn Ophelia=Ofˈiljə Orion=OɹˈIən Orwell=ˈɔɹwɛl Osama=Osˈɑmə Osborne=ˈɑzbɔɹn Othello=əθˈɛlO Otis=ˈOTəs
Oyelowo=ˌOjəlˈOwO Padma=pˈɑdmə Padre=pˈɑdɹA Palin=pˈAlən Pamela=pˈæmələ Papillon=pˌɑpijˈOn Pascal=pæskˈæl Paso=pˈæsO Pasteur=pæstˈɜɹ Patinkin=pətˈɪŋkɪn Patek=pətˈɛk Pele=pˈAlA Pepys=pˈips
Percival=pˈɜɹsəvəl Perez=pˈɛɹɛz Perot=pəɹˈO Persephone=pəɹsˈɛfəni Petruchio=pətɹˈukiˌO Peugeot=pjˈuʒO Pfeiffer=fˈIfəɹ Philippe=fɪlˈip Phillis=fˈɪləs Phineas=fˈɪniəs Phnom_Penh=pənˌɑm_pˈɛn Phoebe=fˈibi
Phyllis=fˈɪləs Picchu=pˈiʧu Pierre=piˈɛɹ Pierrepont=pˈɪɹpɑnt Pieter=pˈiTəɹ Pilate=pˈIlət Pisa=pˈizə Piaget=pjɑʒˈA Pierce=pˈɪɹs Pixar=pˈɪksɑɹ Poirot=pwɑɹˈO Poitier=pwˈɑtiˌA Polk=pˈOk
Pompeii=pɑmpˈA Popocatepetl=pˌOpəkˈætəpˌɛTᵊl Presley=pɹˈɛsli Princip=pɹˈɪntsɪp Principe=pɹˈɪnsɪpA Prokofiev=pɹəkˈOfiˌɛf Proulx=pɹˈu Puccini=puʧˈini Puebla=pwˈɛblə Puente=pwˈɛntA
Puerto=pwˈɛɹTO Pugh=pjˈu Punta=pˈuntə Putin=pˈutᵊn Pyongyang=pjˈʌŋjˈæŋ Pythagoras=pəθˈæɡəɹəs Qantas=kwˈɑntəs Qatar=kˈɑtɑɹ Quayle=kwˈAl Quezon=kˈAzɑn Quixote=kihˈOTi Rachael=ɹˈAʧəl
Rafael=ɹˌɑfiˈɛl Ralph=ɹˈælf Rami=ɹˈɑmi Raphael=ɹˈæfiəl Rapunzel=ɹəpˈʌnzᵊl Rasputin=ɹæspjˈutᵊn Regan=ɹˈiɡən Reagan=ɹˈAɡən Reese=ɹˈis Reggie=ɹˈɛʤi Reid=ɹˈid Reilly=ɹˈIli Reiner=ɹˈInəɹ
Renee=ɹənˈA Rene=ɹənˈA Reyes=ɹˈAəs Reynolds=ɹˈɛnəldz Rhys=ɹˈis Ricci=ɹˈiʧi Richter=ɹˈɪktəɹ Rihanna=ɹiˈɑnə Rideau=ɹɪdˈO Riordan=ɹˈIɹdᵊn Rivera=ɹəvˈɛɹə Rizza=ɹˈɪzə Roberta=ɹəbˈɜɹTə Roberto=ɹəbˈɛɹTO
Roche=ɹˈOʃ Rochester=ɹˈɑʧˌɛstəɹ Rodgers=ɹˈɑʤəɹz Rodriguez=ɹɑdɹˈiɡɛz Roget=ɹOʒˈA Rogen=ɹˈOɡən Romero=ɹOmˈɛɹO Ronald=ɹˈɑnəld Ronaldo=ɹənˈɑldO Roosevelt=ɹˈOzəvˌɛlt Rorschach=ɹˈɔɹʃɑk Rothko=ɹˈɑθkO
Rouen=ɹuˈɑn Rourke=ɹˈɔɹk Rowling=ɹˈOlɪŋ Royale=ɹYˈæl Rudyard=ɹˈʌdjəɹd Ruffalo=ɹˈʌfəlˌO Rufus=ɹˈufəs RuPaul=ɹupˈɔl Russell=ɹˈʌsəl Russo=ɹˈusO Ruy=ɹuˈi Sacha=sˈɑʃə Saddam=sədˈɑm Sagan=sˈAɡən
Salinger=sˈælɪnʤəɹ Salk=sˈɔlk Sallie=sˈæli Samhain=sˈWɪn Samuel=sˈæmjuəl Sara=sˈɛɹə Saens=sˈɑns Sauron=sˈWɹɑn Schindler=ʃˈɪndləɹ Schiphol=skˈɪpəl Schlesinger=ʃlˈɛsɪnʤəɹ Schoenberg=ʃˈɜɹnbəɹɡ
Schroeder=ʃɹˈOdəɹ Schrodinger=ʃɹˈOdɪŋəɹ Schultz=ʃˈʊlts Schulz=ʃˈʊlts Schumann=ʃˈumɑn Schumer=ʃˈuməɹ Schuyler=skˈIləɹ Schuylkill=skˈukᵊl Schwab=ʃwˈɑb Schwartz=ʃwˈɔɹts Schwarzschild=ʃwˈɔɹtsʧˌIld
Sean=ʃˈɔn Sebastian=səbˈæsʧən Seine=sˈɛn Seinfeld=sˈInfˌɛld Seles=sˈɛləs Selina=səlˈinə Sethe=sˈɛθə Seurat=səɹˈɑ Seuss=sˈus Sevastopol=səvˈæstəpˌOl Seyfried=sˈIfɹɪd Shakur=ʃəkˈʊɹ Shalhoub=ʃəlˈub
Shania=ʃənˈIə Shea=ʃˈA Shawshank=ʃˈɔʃæŋk Sheryl=ʃˈɛɹəl Siegel=sˈiɡᵊl Sikes=sˈIks Simon=sˈImən Sinead=ʃənˈAd Siobhan=ʃəvˈɔn Sizza=sˈɪzə Skynyrd=skˈɪnəɹd Slough=slˈW Smaug=smˈWɡ Smythe=smˈIθ
Solzhenitsyn=sˌOlʒənˈitsɪn Sonja=sˈOnjə Sonya=sˈOnjə Sophia=sOfˈiə Sotheby=sˈʌðəbi Sotomayor=sˌOTOmIˈɔɹ Sousa=sˈuzə Soweto=səwˈATO Spiros=spˈɪɹOs Staten=stˈætᵊn Stefani=stəfˈɑni Steinem=stˈInəm
Stephen=stˈivən Steven=stˈivən Stephenie=stˈɛfəni Stieglitz=stˈiɡlɪts Strasbourg=stɹˈɑsbˌʊɹɡ Stuyvesant=stˈIvəsənt Suez=suˈɛz Sullivan=sˈʌləvən Sundance=sˈʌndæns Suriname=sˈʊɹənˌɑm Susie=sˈuzi Suzanne=suzˈæn
Sutherland=sˈʌðəɹlənd Syfy=sˈIfˌI Syracuse=sˈɪɹəkjˌus Tahoe=tˈɑhO Taika=tˈIkə Takei=təkˈA Taos=tˈWs Tatiana=tˌɑtiˈɑnə Tchaikovsky=ʧIkˈɔfski Tehran=tˌɛɹˈɑn Teigen=tˈIɡən Tevye=tˈɛvjə Thames=tˈɛmz
Theresa=təɹˈisə Therese=təɹˈɛs Theron=θˈɛɹən Thomas=tˈɑməs Thomson=tˈɑmsən Thoreau=θəɹˈO Tianjin=tjˈɛnʤˈɪn Tiananmen=tjˈɛnənmˌɛn Tiffany=tˈɪfəni Timothee=tˈɪməθi Titania=tətˈAniə Tolkien=tˈOlkin Tolstoy=tˈOlstY
Tomei=təmˈA Topeka=təpˈikə Tourette=tʊɹˈɛt Toussaint=tusˈæn Tours=tˈʊɹz Toyota=tYˈOTə Travis=tɹˈævəs Trebek=tɹəbˈɛk Tribeca=tɹIbˈɛkə Triomphe=tɹiˈOmf Trollope=tɹˈɑləp Trudeau=tɹudˈO Truffaut=tɹufˈO
Tucci=tˈuʧi Tuileries=twˈiləɹiz Tupac=tˈupɑk Turandot=tˈʊɹəndˌɑt Tutankhamun=tˌutənkɑmˈun Tybalt=tˈɪbəlt Tycho=tˈIkO Tyrion=tˈɪɹiən Uganda=juɡˈændə Uhura=uhˈʊɹə Ulysses=julˈɪsiz Umberto=əmbˈɛɹTO
Uruguay=jˈʊɹəɡwˌI Vaughan=vˈɔn Vaughn=vˈɔn Velazquez=vəlˈɑskɛz Verdi=vˈɛɹdi Verizon=vəɹˈIzən Vermeer=vəɹmˈɪɹ Versace=vəɹsˈɑʧi Versailles=vəɹsˈI Vidal=vədˈɑl Vienna=viˈɛnə Viennese=vˌiənˈiz
Viktor=vˈɪktəɹ Vincent=vˈɪnsənt Vito=vˈitO Viva=vˈivə Vivaldi=vɪvˈɑldi Voight=vˈYt Volkswagen=vˈOlkswˌæɡən Vuitton=vuitˈɑn Vlad=vlˈæd Wadsworth=wˈɑdzwəɹθ Walesa=vəlˈɛnsə Walla=wˈɑlə Wallis=wˈɑləs Waugh=wˈɔ
Weasley=wˈizli Wes=wˈɛs Wendell=wˈɛndᵊl Whitaker=wˈɪTəkəɹ Wiesel=vizˈɛl Wilbur=wˈɪlbəɹ Wilkerson=wˈɪlkəɹsən Wiltshire=wˈɪltʃəɹ Wittgenstein=vˈɪtɡənʃtˌIn Wodehouse=wˈʊdhWs Wolsey=wˈʊlzi
Woodrow=wˈʊdɹO Wyatt=wˈIət Xander=zˈændəɹ Xavier=zˈAvjəɹ Xerxes=zˈɜɹksiz Xhosa=kˈOsə Yangtze=jˈæŋksi Yankovic=jˈæŋkəvˌɪk Yeager=jˈAɡəɹ Yeats=jˈAts Yeoh=jˈO Yitzhak=jˈɪtsɑk Yosemite=jOsˈɛməTi
Yucatan=jˌukətˈæn Yves=ˈiv Zaccheus=zækˈiəs Zach=zˈæk Zachary=zˈækəɹi Zaire=zɑˈɪɹ Zedong=dzədˈɔŋ Zelensky=zəlˈɛnski Zelenskyy=zəlˈɛnski Zhang=ʤˈɑŋ Zhao=ʤˈW Zhivago=ʒəvˈɑɡO Zhou=ʤˈO Zoe=zˈOi Zoey=zˈOi
Zooey=zˈOi Zsa=ʒˈɑ
Abby=ˈæbi Appetit=ˌæpətˈi Aykroyd=ˈækɹYd Barkley=bˈɑɹkli Bastille=bæstˈil Bialystock=biˈælɪstˌɑk Bifrost=bˈIfɹɔst Binoche=bənˈOʃ Bosporus=bˈɑspəɹəs Brien=bɹˈIən Brian=bɹˈIən Camille=kəmˈil Capitoline=kˈæpəTəlˌIn
Carolyn=kˈɛɹəlɪn Connell=kˈɑnəl Conaughey=kˈɑnəhˌA Donnell=dˈɑnəl Dowd=dˈWd Enroe=ˈɛnɹO Entire=ˈɛntIəɹ Escobar=ˈɛskəbˌɑɹ Gregor=ɡɹˈɛɡəɹ Guinness=ɡˈɪnəs Guire=ɡwˈIəɹ Hara=hˈɛɹə Keeffe=kˈif Kellen=kˈɛlən
Carthy=kˈɑɹθi Cartney=kˈɑɹtni Clellan=klˈɛlən Clintock=klˈɪntək Clure=klˈʊɹ Cormick=kˈɔɹmɪk Cullough=kˈʌlə Culloch=kˈʌlək Kinley=kˈɪnli Kellen=kˈɛlən Lachlan=lˈɑklən Mahon=mˈæn Millan=mˈɪlən Murtry=mˈɜɹtɹi Namara=nəmˈɛɹə
Nally=nˈæli Neal=nˈil Neil=nˈil Neill=nˈil Queen=kwˈin Ingls=ˈɪŋɡᵊlz Toole=tˈul Bride=bɹˈId Rae=ɹˈA Crea=kɹˈA Crae=kɹˈA Graw=ɡɹˈɔ Gill=ɡˈɪl Beal=bˈil Dormand=dˈɔɹmənd Govern=ɡˈʌvəɹn Hale=hˈAl Avoy=ˈævY
Danube=dˈænjub Edinburgh=ˈɛdənbˌɜɹə Greenwich=ɡɹˈɛnɪʧ Hanoi=hənˈY Holstein=hˈOlstIn Leicester=lˈɛstəɹ Louisville=lˈuivˌɪl Majorca=məjˈɔɹkə Nepal=nəpˈɔl Nunavut=nˈunəvˌut Reykjavik=ɹˈAkjəvˌɪk Rosetta=ɹOzˈɛTə
Taj_Mahal=tˌɑʒ_məhˈɑl Tel_Aviv=tˌɛl_əvˈiv Tijuana=tˌiəwˈɑnə Worcester=wˈʊstəɹ Worcestershire=wˈʊstəɹʃəɹ Ypres=ˈipɹə Yom_Kippur=jˌɔm_kɪpˈʊɹ
Mardi_Gras=mˈɑɹdi_ɡɹˌɑ Grand_Prix=ɡɹˌɑn_pɹˈi Les_Mis=lˌA_mˈiz Les_Miserables=lˌA_mˌizəɹˈɑb Les_Miz=lˌA_mˈiz Van_Gogh=væn_ɡˈO Notre_Dame=nˌOTəɹ_dˈAm Coup_de_Grace=kˌu_də_ɡɹˈɑs
Marquis_de_Sade=mɑɹkˌi_də_sˈɑd La_Boheme=lɑ_bOˈɛm Sacre_Bleu=sˌɑkɹə_blˈu Crepe_Suzette=kɹˌAp_suzˈɛt Saint_Pierre=sˌAnt_piˈɛɹ Le_Havre=lə_hˈɑvɹə Eau_de=ˌO_də C'est_La_Vie=sˌA_lɑ_vˈi
Bon_Appetit=bˌOn_ˌæpətˈi Laissez_Faire=lˌɛsA_fˈɛɹ Papier_Mache=pˌApəɹ_məʃˈA Tete-a-Tete=tˌAt_ə_tˈAt A_Cappella=ˌɑ_kəpˈɛlə Carpe_Diem=kˌɑɹpA_dˈiəm E_Pluribus_Unum=ˌi_plˌʊɹəbəs_ˈunəm Per_Diem=pɜɹ_dˈiəm
Avant-Garde=ˌævˌɑnt_ɡˈɑɹd Deja_Vu=dˌAʒɑ_vˈu Pinot_Noir=pˌinO_nwˈɑɹ Film_Noir=fˌɪlm_nwˈɑɹ Vis-a-Vis=vˌiz_ə_vˈi Dia_De=dˌiə_dˌA Saint-Saens=sˌæn_sˈɑns IMDb=ˌI_ˌɛm_dˌi_bˈi OpenAI=ˈOpən_ˌA_ˈI
Beef_Bourguignon=bˌif_bˌʊɹɡinjˈOn Lima_Bean=lˈImə_bˌin Lima_Beans=lˈImə_bˌinz Book_of_Job=bˌʊk_əv_ʤˈOb Nice,_France=nˈis_fɹˈæns Mobile,_Alabama=mObˈil_ˌæləbˈæmə
attache=ˌæTəʃˈA autobahn=ˈɔTəbˌɑn avocado=ˌævəkˈɑdO aria=ˈɑɹiə acai=ˌɑsɑˈi axolotl=ˈæksəlˌɑTᵊl ballets=bælˈAz bayonet=bˌAənˈɛt becomes=bəkˈʌmz beignet=bɛnjˈA beliefs=bəlˈifs beret=bəɹˈA berets=bəɹˈAz blase=blɑzˈA
bonobo=bənˈObO boudoir=bˈudwˌɑɹ bougie=bˈuʒi bovines=bˈOvˌInz cameos=kˈæmiˌOz carats=kˈɛɹəts comets=kˈɑməts comments=kˈɑmɛnts concerti=kənʧˈɛɹti countrymen=kˈʌntɹimən coyotes=kIˈOTiz comin=kˈʌmən
celebratory=sˈɛləbɹətˌɔɹi cogito=kˈOɡɪtˌO comme=kˈʌm crwth=kɹˈuθ deux=dˈu devices=dəvˈIsᵻz devised=dəvˈIzd dino=dˈInO dieu=djˈɜ doge=dˈOʤ donut=dˈOnʌt donuts=dˈOnʌts elan=Alˈɑn embedded=ɪmbˈɛdᵻd entree=ˈɑntɹA
epee=ˈApˌA equinox=ˈikwənˌɑks faux=fˈO fiance=fˌiˌɑnsˈA fiancee=fˌiˌɑnsˈA fjord=fjˈɔɹd fjords=fjˈɔɹdz fungi=fˈʌnʤˌI gibbous=ɡˈɪbəs gnocchi=njˈɔki googol=ɡˈuɡˌɔl haute=ˈOt hijab=hɪʤˈɑb
imam=ɪmˈɑm influencer=ˈɪnfluənsəɹ inlets=ˈɪnlˌɛts jalapeno=hˌɑləpˈAnjO jalapenos=hˌɑləpˈAnjOz lapis=lˈæpəs lazuli=lˈæzəli limbs=lˈɪmz linemen=lˈInmən macrame=mˈækɹəmˌA mojito=mOhˈitO monsieur=məsjˈɜ molecules=mˈɑləkjˌulz
obstacle=ˈɑbstəkᵊl obstacles=ˈɑbstəkᵊlz occupies=ˈɑkjəpˌIz offices=ˈɔfəsᵻz obverse=ˈɑbvəɹs ochre=ˈOkəɹ okapi=Okˈɑpi opposites=ˈɑpəzəts paella=pIˈAə paneer=pənˈɪɹ periods=pˈɪɹiədz piazza=piˈɑtsə
pinot=pˈinO policies=pˈɑləsiz precedes=pɹəsˈidz precede=pɹəsˈid prix=pɹˈi processes=pɹˈɑsˌɛsᵻz protege=pɹˈOTəʒˌA quetzal=kɛtsˈɑl quinoa=kˈinwɑ quatrain=kwˈɑtɹAn reduces=ɹədˈusᵻz rubies=ɹˈubiz sadhu=sˈɑdu saute=sɔtˈA
sauteed=sɔtˈAd scenario=sənˈɛɹiO secret=sˈikɹət secrets=sˈikɹəts senor=sAnjˈɔɹ services=sˈɜɹvəsᵻz shaman=ʃˈɑmən solstice=sˈɑlstəs sonnet=sˈɑnət sonnets=sˈɑnəts souffle=suflˈA tete=tˈAt thyme=tˈIm titans=tˈItᵊnz
touche=tuʃˈA triage=tɹˈiɑʒ triumphs=tɹˈIəmfs trois=tɹwˈɑ trousseau=tɹusˈO tuba=tˈubə vibrato=vəbɹˈɑtO vitae=vˈiTI voila=vwɑlˈɑ voted=vˈOTᵻd wallets=wˈɑləts welcomes=wˈɛlkəmz worsted=wˈʊstəd kleine=klˈInə
overcomes=ˌOvəɹkˈʌmz mic=mˈIk ennui=ɑnwˈi eponymous=əpˈɑnəməs fleur-de-lis=flˌɜɹ_də_lˈi foie_gras=fwˌɑ_ɡɹˈɑ hors_d'oeuvre=ˌɔɹ_dˈɜɹv hors_d'oeuvres=ˌɔɹ_dˈɜɹvz cul-de-sac=kˌʌl_də_sˈæk tortoise=tˈɔɹTəs
narwhal=nˈɑɹwᵊl nitrous=nˈItɹəs mezzo=mˈɛtsO umlaut=ˈʊmlWt voltaic=vOltˈAɪk joie_de_vivre=ʒwˌɑ_də_vˈivɹə nepo=nˈɛpO palazzo=pəlˈɑtsO parkour=pɑɹkˈʊɹ satyr=sˈATəɹ seppuku=səpˈuku theremin=θˈɛɹəmˌɪn agar=ˈAɡəɹ
brulee=bɹulˈA creme=kɹˈɛm INXS=ˌɪnəksˈɛs mr=mˈɪstəɹ mrs=mˈɪsᵻz mp3=ˌɛm_pˌi_θɹˈi Kerry=kˈɛɹi McAfee=mˈækəfˌi McElroy=mˈækəlɹˌY McEnroe=mˈækənɹˌO McEntire=mˈækəntˌIəɹ McGee=məɡˈi McInerney=mˌækənˈɜɹni McIntosh=mˈækəntˌɑʃ McIntyre=mˈækəntˌIəɹ
ABBA=ˈæbə Abrams=ˈAbɹəmz Alanis=əlˈænəs Alvarez=ˈælvəɹˌɛz Apaches=əpˈæʧiz Aquino=əkˈinO Bacharach=bˈækəɹˌæk Bluey=blˈui Bolivar=bˈɑləvɑɹ Braugher=bɹˈWəɹ Cowher=kˈWəɹ Cthulhu=kəθˈulu D'Amato=dəmˈɑTO
D'Artagnan=dɑɹtˈænjən Deckard=dˈɛkəɹd Disraeli=dɪzɹˈAli Dos_Equis=dˌOs_ˈɛkɪs Dos_Passos=dˌOs_pˈæsOs Dunham=dˈʌnəm Duran=dəɹˈæn Emilio=əmˈiliˌO Espanol=ˌɛspənjˈOl Gian=ʤˈɑn Grantham=ɡɹˈænθəm Guerre=ɡˈɛɹ
Guiteau=ɡətˈO Hauptmann=hˈWptmən Jakob=jˈɑkəb Jonze=ʤˈOnz Josephus=ʤOsˈifəs Karan=kˈɛɹən Kung=kˈʌŋ Kwame=kwˈɑmA Lech=lˈɛk Les=lˈɛs Lorelei=lˈɔɹəlˌI Lyons=lˈIənz MacMurray=məkmˈɜɹi Maddow=mˈædO
Mahershala=məhˈɜɹʃələ Mehmed=mˈɛmɛd Mildred=mˈɪldɹəd Modelo=mOdˈAlO Moshe=mˈOʃə Napolitano=nəpˌɑlətˈɑnO Nazca=nˈɑzkə Nemean=nˈimiən Ocasio=OkˈɑsiO Palais=pəlˈA Patchett=pˈæʧət Pepe=pˈɛpA Perignon=pˌɛɹɪnjˈOn
Pharoah=fˈɛɹO Pietro=piˈɛtɹO Quetzalcoatl=kˌɛtsəlkwˈɑTᵊl Rachmaninoff=ɹɑkmˈænənˌɔf Rashid=ɹəʃˈid Reba=ɹˈibə Rijksmuseum=ɹˈIksmjuzˌiəm Rilke=ɹˈɪlkə Scheider=ʃˈIdəɹ SEALs=sˈiᵊlz Sedgwick=sˈɛʤwɪk Shaolin=ʃˌWlˈɪn
Stefano=stˈɛfənO Targaryen=tɑɹɡˈɛɹiən Tatooine=tˌætuˈin Theranos=θˈɛɹənˌOs Tomas=tOmˈɑs Tull=tˈʌl Tulum=tulˈum Uffizi=ufˈitsi Viggo=vˈiɡO Weisz=vˈIs Wickham=wˈɪkəm Wil=wˈɪl Wollstonecraft=wˈʊlstənkɹˌæft
Yevgeny=jɛvɡˈAni Zheng=ʤˈʌŋ C'est=sˈA D'Or=dˈɔɹ
aux=ˈO chaos=kˈAˌɑs des=dˈA lawgiver=lˈɔɡˌɪvəɹ maturing=məʧˈʊɹɪŋ onetime=wˈʌntˌIm phenom=fˈinˌɑm piranha=pəɹˈɑnə piranhas=pəɹˈɑnəz que=kˈA
`;

// these mean something else unless they're capitalized
const CAPITALIZED_WORDS = new Set(["Cio", "Nas"]);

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
        /(?<=\b(?:to|will|would|must|can|could|didn't|don't|did) )close\b(?! (?:friends?|proximity|range|to|contact|quarters|encounters?)\b)|\bclose(?= (?:your|the|its|his|her|out|down|up shop)\b)/gi,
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
    [/^Job$/, "ʤˈOb"]
];

// these are pronounced differently as a verb, i.e. "a world record" and "to record"
const VERBS: Record<string, string> = {
    alternate: "ˈɔltəɹnˌAt",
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

const VERB_PATTERN = new RegExp(
    `(?<=\\b(?:to|will|would|could|can|can't|may|might|must|should|didn't|don't|doesn't|couldn't|wouldn't) )(${Object.keys(VERBS).join("|")})\\b(?!-| (?:highs?|lows?|levels?|numbers?|day|time|labels?|companies|management|players?|states?|matter|arrest)\\b)`,
    "g"
);

function speakHomographs(text: string) {
    text = text.replace(VERB_PATTERN, verb => VERBS[verb] ?? verb);

    for (const [pattern, phonemes] of HOMOGRAPHS) {
        text = text.replace(pattern, phonemes);
    }

    return text;
}

export function speakPronunciations(text: string) {
    text = speakHomographs(text);
    text = text.replace(PHRASE_PATTERN, phrase => LOCAL_VOICE_PRONUNCIATIONS.get(phrase.toLowerCase()) ?? phrase);

    // "McGregor" is said like "muh Gregor", and "McDonald" like "muck Donald"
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
    text = text.replace(/(?<=[ˈˌ][^\s-]*)-(?=[\p{L}\d])|(?<=[\p{L}\d])-(?=[^\s-]*[ˈˌ])/gu, " ");
    text = text.replace(/([ˈˌ][^\s'/]*)'s(?!\p{L})/gu, (_, phonemes: string) => addS(phonemes));
    return text.replace(/([ˈˌ]\p{L}+)(?:'(?!\p{L})|\/)/gu, (match, phonemes: string) => (match.endsWith("/") ? `${phonemes} ` : phonemes));
}
