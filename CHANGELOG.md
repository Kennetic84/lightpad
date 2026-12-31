# Changelog

## Lightpad-appen – 31. dec. 2026
- **Video (as is)**: trinnet i midten af Frame er nu **4 ×** i stedet for 5 ×. Den midterste video fylder præcis bagvæggen, så kanten af kopierne ved siden af ikke længere ses på bagvæggen eller projektoren. Sorte sider i ældre 4:3-klip skæres væk, og det meste af resten skæres af i bunden, så hoveder bliver i billedet

## 1.21.0 – 31. dec. 2026
- **LP Screen Off**: ny knap **Strength** til en fader. Helt oppe er fuldt billede, helt nede er sort. Virker sammen med All off, og gamle opsætninger ser ud som før

## 1.20.0 – 30. dec. 2026
- **LP Screen Off**: nyt valg i Strip, **Bottom of 1920 x 1416**, til en komposition med projektorens billede øverst og LED-væggen nedenunder. Knapperne slukker kun væggen, og projektorens billede bliver aldrig rørt. De gamle valg virker som før

## Lightpad-appen – 30. dec. 2026
- Efter F5 tager Lightpad selv sit NDI-navn tilbage, så billedet i Resolume ikke bliver væk, fordi kilden kom til at hedde "Lightpad 2". Prøvet i browser med et optaget navn
- Et andet program på broen kan starte et hentet klip på et bestemt tidspunkt (bruges til midnat)
- Kun én video ad gangen kl. 12: når et andet program starter midnatsklippet, holder Lightpads egen midnatsmusik og lyden fra et YouTube-klip sig væk
- **Video (as is)**: skyderen Frame har fået et trin i midten, **5 ×**: den samme video fem gange side om side hen over hele billedet. På væggens format (1440 × 216) fylder fem 4:3-billeder bredden helt ud, og sorte kanter i videoen skæres væk. Fit er under 45 %, 5 × er 45-75 %, Fill er over 75 %

## Lightpad-appen – 28. dec. 2026
- **Use Resolume's BPM** er nu en knap, der bliver slået til: Lightpad bruger altid Resolumes BPM på både PC og iPad, og Tap, ×2, ½, mikrofon og iPad kan ikke flytte den. Der står RESOLUME ved tallet. Kræver bro 1.8.3
- **BlingBling** følger LED-væggens 13 moduler, når formatet er væggens (20:3): alle former har samme størrelse og sidder præcist i modulerne. Repeat går i fem trin: 1, 2, 3, 6 og 9 rækker. Stroke er lige så tynd i bunden og 2,5 gange så tyk i toppen
- Nyt på Play-siden: **Sound** (hvor meget lyden gør) og **Fall** (hvor langsomt det falder igen) for fadere med ♪ tændt. Følger med mellem iPad og PC og kan styres med MIDI
- Fadere hopper ikke længere, når iPad og PC har hvert sit lag valgt: faderne hører nu til laget, ikke til skærmen
- Ændres noget på begge enheder i samme øjeblik, ender de altid ens
- **Play from here** slukker selv for NDI på den enhed. NDI fra en iPad fik fingrene til at hakke, og det er PC'en, der sender billedet. Det kan stadig tændes i hånden
- **Latch** slipper nu på begge enheder, når den slås fra på den ene. Før kunne punkter blive hængende
- Ændringer, der går tilbage til det, der var før (fx Latch til, fra, til), når nu altid frem til den anden enhed
- Fingre springer ikke længere på PC'en, når en anden finger løftes, og de glider blødt, selv om Wi-Fi leverer ujævnt
- Auto på PC'en flytter ikke længere rundt på iPad'ens fingre
- **Auto-hastigheden** følger med begge veje mellem iPad og PC
- **Owl grid** følger LED-væggens 13 moduler, når formatet er væggens (20:3, fx 2880 × 432). Repeat går i fem trin: en stor ugle i midten + én pr. modul, én pr. modul, 3, 6 og 9 rækker. Andre formater er som før

## 1.19.0 – 29. dec. 2026
- Ny effekt **LP Screen Off**: slukker venstre side, bagvæggen, højre side eller det hele, hver med sin egen knap. Lavet til flash-knapper fra lyspult eller MIDI. Fader selv blødt ned og op
- Prøv plugins: LP Screen Off er med

## 1.18.0 – 29. dec. 2026
- Ny effekt **LP Glide Out**: klippet står på bagvæggen, og dets yderste pixels glider langsomt ud ad sideskærmene som en scanner. Speed, Edge depth, Softness, Fade out, Push on hit. Kan også vise spejlede kopier på siderne. Passer selv til både væggens format og kompositionen på 1920 × 1200, hvor projektorens del ikke bliver rørt
- Prøv plugins: LP Glide Out er med

## 1.17.0 – 28. dec. 2026
- LP Strings, Mountains: ny fader **Variation** (sidst). Typen af musik bestemmer bevægelsen: hvert kick løfter et nyt sted, clap og stabs giver smalle toppe, bas giver brede bakker, hihats giver tynde spidser, og en pause uden kick bliver til lange, rolige bølger. 0 = præcis som før
- LP Wall Chase: nye fadere **Sound opens** (musikken styrer, hvor mange brikker der er tændt) og **Open on hit** (flere åbner på slaget). Begge er 0 fra start, så gamle klip ser ud som før
- LP Wall Chase: "Offset" vises nu som **Phase**, og de 16 trin vises kun, når Beat pattern står på Custom (steps). Gemte klip beholder deres indstillinger
- LP Room Mask: **Exact number**. I Random modules og Random squares er Size et præcist antal, også mens de skifter plads. Slået fra som standard
- LP Mask Shapes: **Fit to** (Whole room / Back wall). Med Back wall får firkanten samme format som bagvæggen. Whole room er som før
- Prøv plugins: alle de nye knapper er med

## 1.16.0 – 28. dec. 2026
- LP Room Mask: ny fader **Phase** (sidst). 0 = hele rummet bevæger sig ens, præcis som før. Skruer man op, får hvert af de 13 moduler sit eget sted i bevægelsen, og slagene falder på hver sin kvarte del af slaget, så det kører forskudt, men stadig i takt. Virker på alle tolv masker
- Prøv plugins: Phase er med på LP Room Mask

## 1.15.0 – 26. dec. 2026
- LP Wall Chase: ny fader **Offset** (sidst). Brikkerne skifter efter hinanden i stedet for på én gang, men stadig i takt, på kvarte slag. 0 = præcis som før
- LP Wall Chase: "Chase pattern" vises nu som **Pattern chase**, så navnet kan læses på dashboardet. Gemte klip beholder deres indstilling
- Prøv plugins: Offset er med på LP Wall Chase

## 1.14.0 – 26. dec. 2026
- **Nedbrud ved deckskift rettet i alle plugins:** Resolume kunne spørge et plugin om dets parametre, netop som det blev lukket. Et lukket plugin bliver nu liggende i hukommelsen lidt endnu (`ffgl/patch-sdk.sh`)
- Ny effekt **LP Room Mask**: viser et klip kun i bestemte dele af rummet, med tolv masker, bevægelse begge veje og åbning på lyd eller slag
- LP Strings: **Speed** står stille på 50 % og løber hver sin vej under og over, yderst dobbelt så hurtigt som før. **Gemte klip skal regnes om:** ny = 0,5 + 0,5 × √((0,06 + 3 × gammel²) / 6,1). **Mountains** er samlet om midten (ny **Middle focus**, 0 = som før). **Bundle** er et stramt bundt, der åbner sig på bassen; **Kick sensitivity** bestemmer, hvor kraftig den skal være
- LP Room EQ: **Opacity** øverst skruer hele klippet ned til ingenting. **Silence wait / fade / level**: fuldt tændt, så længe der er lyd, og blødt slukket efter fx 1,5 sekunds stilhed (0 = aldrig, som før)
- LP Mask Shapes: **Fit the room** giver formerne billedets bredde, så en firkant fylder hele rummet. 0 = som før
- Prøv plugins: LP Room Mask er med

## Hjemmesiden – 26. dec. 2026
- Plugin-siden (resolume.html) og **Try the plugins** (try.html) er nu på engelsk. Den danske guide ligger på resolume-da.html, med link begge veje

## 1.13.1 – 26. dec. 2026
- LP Fireworks: halerne er bløde kurver uden knæk og prikker, og de sorte huller midt i skuddene er væk
- LP Countdown og Lightpads New Year: fine gnister i alle opløsninger (de blev firkantede på store skærme), og ingen huller i skuddene. På væggen ser det ud som før

## 1.13.0 – 26. dec. 2026
- LP Wire Room: **Line glide**. Linjerne glider blødt gennem rummet, ens eller tilfældigt, med længde, tempo og et blødt skub på slaget. Slukket som standard, så gemte klip er uændrede

## 1.12.0 – 26. dec. 2026
- Ny effekt **LP Fire 2**: ild regnet ud som strømmende luft, med hvirvler, røg, gløder og varmedis. Kan brænde på billedet eller fra gulvet, og tegnes som tynde kanter. LP Fire er uændret
- LP Strings, **Mountains**: linjerne er ikke længere en fast tegning. Hvert punkt følger sin egen tone, stilhed giver flade linjer, og høj musik giver høje, takkede toppe. Musikken deles i 96 bånd i stedet for 24
- Prøv plugins: LP Fire 2 er med, og LP Strings kan prøves med høj, svag og ingen musik

## 1.11.0 – 26. dec. 2026
- Ny kilde **LP Strings**: tynde lysende strenge gennem hele rummet. Form: Silk, Mountains, Waves, Bundle, Diamonds, Rings. Hopper til musikken på fjedre, med **Echo** bagud gennem strengene og **Beat wave** fra bagvæggen og ud
- Ny kilde **LP Room EQ**: equalizer til væggens 4 + 5 + 4 moduler med 1, 2, 3, 4, 6 eller 8 frekvenser pr. søjle og syv udseender
- Ny effekt **LP Line Draw**: tegner klippet med linjer, der løfter sig, hvor det er lyst
- Ny effekt **LP Grunge**: korn, ridser, slidte pletter og flossede kanter, så billedet ikke er for pænt
- Prøv plugins: alle fire er med. Siden har ingen lyd, så musikken er efterlignet på tempoet

## 1.10.22 – 25. dec. 2026
- LP Wire Room: linjerne ind i rummet bliver tyndere og mørkere med dybden og forsvinder samme sted som dybdelinjerne (**Depth fade** styrer det). Ny **Beam count**: One eller Two
- LP Mask Shapes: **Bands** hopper ikke længere mellem lys og mørk, når en form kommer eller går
- LP Wall Chase: øverste halvdel af **Fade** er blødere og ens ind og ud
- LP Fire og LP Fireworks: klarere navne – **Shape - Movement**, **Ignite easily** og (Fire) **Fire strength**. Gemte klip beholder deres værdier

## 1.10.21 – 25. dec. 2026
- LP Wall Chase: **Edge feather** er nu en del af faden. En tændt brik er helt fyldt ud, så væggen ikke får et mørkt gitter. Når den går ud, slukker siderne først, og naboer går blødt over i hinanden

## 1.10.20 – 25. dec. 2026
- LP Mask Shapes, Wall Chase, Flow Field og Kick Rider: **Rate** går nu fra langsom til hurtig, så **2 bars** ligger først. Gemte klip beholder deres hastighed

## 1.10.19 – 25. dec. 2026
- LP Flow Field: **Smooth hits** ligger nu lige før **Hit amount**. **Motion** er fjernet, for den kunne kun ses, når slagene var skruet næsten helt ned

## 1.10.18 – 25. dec. 2026
- LP Flow Field: ny **Smooth hits** – fader fra ryk på hvert slag (0, som før) til en jævn strøm
- LP Column Glitch: ny **Edge line** – skru den lyse stribe langs søjlernes kanter ned eller op (0 = væk, midten = som før)
- LP Strobe: ny **Frequency** – 0,1–20 blink pr. sekund uafhængigt af beatet (0 = følger beatet som før). Tydeligere navne på skærmen: **Column count**, **Strength** (før Flash) og **Flash length** (før Decay); gemte opsætninger er uændrede
- Prøv plugins: fejlbeskeden om LP Flow Field ved start er væk, og LP Wire Rooms linjer følger **Line thickness** som i plugin'et

## 1.10.17 – 25. dec. 2026
- LP Arc Turn: fire nye valg i **Turn by**. *Follow lines (angle)*: buen lægger sig i samme vinkel som linjen under den – lodret på en lodret linje, skråt på en skrå. *Follow movement*: buen peger den vej, billedet bevæger sig. *Spin where picture*: buen drejer kun rundt, hvor der er lys i billedet (Threshold). *Spin on edges*: kun på kanterne (Edge threshold). Hvor der ikke er noget, bliver buen stående
- LP Arc Turn og LP Flow Field: ny **Motion** – *Flowing* (flydende som før) eller *Steps on hit* (hakker i takt)

## 1.10.16 – 25. dec. 2026
- Ny kilde **LP Kick Rider** (Tron-/arcade-look): lysende linjer kører ligeud og knækker 90 grader på hvert slag eller kick. Camera (Arcade = hele væggen er banen, From above, Tilted, Chase), 1-3 linjer, Speed, Trail length, Wall height, Line thickness, Glow, Grid, Zoom, farver, Turn on, Rate, Follow
- LP Wire Room: **Line thickness** går nu fra helt usynlig (0) til meget tykkere (1). Mellem 0,2 og 0,8 er den som før

## 1.10.15 – 24. dec. 2026
- Ny effekt **LP Area Copy** (lille StageFlow): kopierer et område, fx bagvæggen, over i et andet, fx projektoren, skaleret – med fader, to kopier (A og B), Stretch/Fit/Fill og bløde kanter. Også på Prøv plugins
- Ny kilde **LP Flow Field**: op til 65.000 partikler i et flow-felt med glødende spor (TouchDesigner/Mutek-look). På slaget: burst, gather, swirl eller scatter. Particles, Speed, Field size/change, Curl, Point size, Trails, farve
- Ny kilde **LP Wall Chase**: væggens søjler, bagvæggen (fra / én slice / fem slices) eller de enkelte kabinetter (Squares, 1,2 × 1,2 m) fader ind og ud på slaget eller kicket. How many on, Chase pattern (random, chase, mirror, ping-pong, alle), Fade, Edge feather, Shape (fuld, cirkel, diamant, ramme, kryds, mix), beat-mønstre
- Prøv plugins: Wall Chase er med

## 1.10.14 – 24. dec. 2026
- LP Strobe, LP Column Glitch, LP Beams og LP Mask Shapes: ny **Wall layout** – *4 + 5 + 4 modules* rammer LED-væggens 13 modulsøjler præcist (4 med et moduls mellemrum, et halvt mellemrum, 5 tæt i midten, og spejlvendt). Før ramte søjlerne et halvt modul forkert i midten. Standard er *Even columns*, så gamle opsætninger er uændrede
- Prøv plugins: samme valg i browseren
- Bagvæggen i LP Wire Room passer på væggens 5 midtermoduler med kanterne 0,375 og 0,625

## 1.10.13 – 23. dec. 2026
- LP Wire Room: **Layout** Back wall + side columns (rummet på bagvæggen, væggene fortsætter på sidesøjlerne), bagvæggens kanter, sidernes længde, **Show the back wall**, **Endless depth**. Grid lines 0 = kun rummets kanter (intet kryds)
- Rettet: LP Beams fik Resolume til at crashe (to parametre hed "Pattern"). Beat-mønstret hedder nu **Beat pattern** / **Beat pattern length** i alle tre plugins
- LP Countdown: tæller nu til **nytår** (1. januar 00:00) som standard – før talte den til næste midnat hver dag. Nyt: **Count down to**, **Clock offset hours** og **Check: show the PC's clock**
- LP Countdown: **Show** – skift mellem nedtælling og klokken, eller vis klokken og skift selv til nedtælling de sidste 10 min / 1 min
- LP Fire: mindre hvidt – flammerne går til orange/gul, og ny fader **White-hot core** bestemmer hvor hvide de hedeste dele bliver. Klippet og flammerne blandes blødt (screen), så de ikke brænder ud til hvidt
- LP Wire Room: **Clip amount** – fader klippet op og ned i alle blend-modes, også Clip on the walls
- Windows-plugins bygges nu med statisk runtime (afhænger ikke af msvcp140.dll)

## 1.10.12 – 23. dec. 2026
- Resolume-fanen: **Mønster**-menu på hvert spor i sequenceren – 2 og 4, 1 og 3, hvert slag, alle 1'ere, 1'eren hver 2. takt, 3-3-2, off-beat, sidste slag pr. 8, fill i sidste takt, alle, ryd. Følger antal steps (8/16/32) og step-længden
- Instagram-link på alle sider
- LP Strobe, LP Beams og LP Column Glitch: **Pattern** (2 & 4, 1 & 3, hvert slag, 1'ere, hver 2. takt, 3-3-2, sidste slag, fill, eget mønster med Step 1–16) og **Pattern length** (8 / 16 / 16 halve slag). Virker både på BPM og kick

## 1.10.11 – 23. dec. 2026
- Nyt Resolume-plugin: **LP Countdown** (kilde) – Lightpads nytårs-nedtælling til midnat med fyrværkeri og ugle-fyrværkeri, samme shader som i appen (genereret af ffgl/tools/gen_newyear.mjs), bogstaver i Barlow Condensed (ffgl/tools/make_font.py). Tekst-størrelse og -placering, guld/palette, 1–3 linjer, fyrværkeri, spor, ugle-stil, ur-justering ±60 s og test-kørsler

## 1.10.10 – 23. dec. 2026
- LP Arc Turn: ny **Light by** (klippets lysstyrke / kun kanterne / altid) – på kant-indstillingen lyser kun omridsene, flader forbliver slukkede. Op til 48 buer i højden (flere tusinde). Kantsøgning virker også med små buer. **Edge threshold** og **Image**
- LP Arc Wall: **Image**-fader (klippet nedenunder)
- Prøv plugins: testmønster med linjer på beatet, **Lightpad-visuals som input** (vælg effekt og palette), **gem scener** i browseren og **del en scene som link**

## 1.10.9 – 23. dec. 2026
- Ny side: **Prøv plugins** (try.html) – alle ti Resolume-plugins kører i browseren, også på telefonen: vælg plugin, billede (tre testklip, kameraet eller egen video), tap tempoet og skru på de samme fadere som i Resolume. Det er de samme shaders som i plugins'ene

## 1.10.8 – 23. dec. 2026
- Nyt Resolume-plugin: **LP Arc Turn** – få store buer på omdrejningspunkter der lyser fra én kant og drejer roligt: efter klippets kanter (tegner omrids), lysstyrke, eller mønstre på beatet (spin, ripple, flip på hvert slag). Windows og Mac

## 1.10.7 – 23. dec. 2026
- Nyt Resolume-plugin: **LP Arc Wall** – viser klippet på en væg af lysende buer som en fysisk installation: layout (cirkler, forskudte rækker, bølger, ringe), buer pr. cirkel, cirkelstørrelse/overlap, mellemrum, tykkelse, tærskel og kontrast, farve fra klip eller tint, hvid kerne, vægglød og synlige slukkede buer. Plugin-siden har fået billeder af alle ni

## 1.10.6 – 22. dec. 2026
- Nyt Resolume-plugin: **LP Motion Mask** – viser kun det der bevæger sig (sammenligner med sidste billede). Sensitivity, noise filter, grow, trail, softness, ignore light changes, visning af selve masken, sort eller gennemsigtig baggrund. Testværten flytter nu en firkant i billedet, så bevægelses-effekter også testes

## 1.10.5 – 21. dec. 2026
- Nyt Resolume-plugin: **LP Wire Room** – rum af gitterlinjer i perspektiv med pulser på BPM/kick, reveal, beam (envelope på position), skakternet i to farver, farveskift på slag, rejse ind/ud, glød, dybde-fade, flytbart centrum og fire måder at blande med klippet. Windows og Mac. Virker på Resolume 7.21 (ingen Wire)

## 1.10.4 – 21. dec. 2026
- Nyt Resolume-plugin: **LP Mask Shapes** (kilde) – linjer, kryds, firkant, diamant, cirkel, X og stjerne der skydes ud fra midten på BPM eller kick. Shape-slider der morpher (trappe-envelope = én form ad gangen), Auto shape, tykkelse, feather, vinkel, retning (ud/ind/ud og tilbage/skiftevis), stil (streg/fill/bands), ease, fade, søjle-tilstand, centrum, transparent baggrund, invert. Windows og Mac

## 1.10.3 – 20. dec. 2026
- Bro 1.8.2: holder ikke længere forbindelsen til Resolume åben – den lukkes efter et par sekunder uden ændringer (undtagen mens sequenceren kører), og opdateringer hentes med en forbindelse der lukkes med det samme. En åben forbindelse kunne forhindre Resolume i at lukke

## 1.10.2 – 20. dec. 2026
- Resolume-plugins: **LP Strobe, LP Beams og LP Column Glitch startede ikke** efter kick-opdateringen (Resolume sætter en standardværdi på lyd-parameteren, og plugin'et sagde nej – så droppede Resolume effekten). Rettet. Alle fem plugins køres nu i en lille Resolume-lignende testvært, før de bygges, så den slags fanges fremover

## 1.10.1 – 20. dec. 2026
- Resolume-fanen: fadere og til/fra sendes nu over Resolumes websocket (som Resolumes egen web-app gør) – før kunne fanen læse effekterne men ikke ændre dem. Bro 1.8.1, kræver Node.js 22 eller nyere

## 1.10.0 – 20. dec. 2026
- **Ny fane: Resolume** – styr effekterne i Resolume fra Lightpad/iPad: til/fra og styrke for hver effekt på kompositionen, lagene og det klip der spiller på hvert lag, alle parametre (fadere, valg, farver), og lagenes blend mode (Add, Subtract …). Siden bygger sig selv ud fra din komposition og opdaterer sig, når du ændrer den
- **Sequencer** i Resolume-fanen: læg en effekt (til/fra) eller en fader på med ▦, klik de trin hvor den skal slå til (4–32 trin, 1 takt … ¼ slag pr. trin) og tryk Run. Den kører i broen på PC'en på Lightpads BPM, så den holder takten selv om iPad'en går i dvale. Stop sætter alt tilbage som det var
- *Use Resolume's BPM* / *Send Lightpad's BPM to Resolume*
- Kræver bro 1.8.0 (ny fil `bridge/resolume.js`) og Resolumes webserver slået til: Preferences → Webserver → Enable Webserver & REST API
- Resolume-plugins: Strobe, Beams og Column Glitch kan følge kicket i lyden (*Follow*: BPM / Kick / Kick med BPM i breaks)

## 1.9.4 – 20. dec. 2026
- **Resolume plugins**: ny side *resolume.html* (link under Extra og på download-siden) med fem FFGL-effekter til Resolume – LP Fire, LP Fireworks, LP Strobe, LP Beams og LP Column Glitch – samt installation og guide til hver fader. Kildekode i `ffgl/src`, bygges automatisk af GitHub Actions til `ffgl/dist`

## 1.9.3 – 19. dec. 2026
- YouTube-klip starter altid med Trails på 0 (også midnat-cue med video). *Video (as is)* har Trails på 0 som standard

## 1.9.2 – 19. dec. 2026
- Midnight cue: alle hentede klip kan nu vælges – også dem hentet før 1.9.0 eller uden lyd. Mangler et klip lyd, henter broen lydsporet af sig selv i baggrunden (billedet ligger der allerede)

## 1.9.1 – 19. dec. 2026
- YouTube-lyd spiller kun mens klippet faktisk er på et lag der er tændt (live, i Prep eller mens det fader ud). Vælg et andet look/en anden scene og lyden fader væk på et halvt sekund; kommer klippet tilbage, kommer lyden igen i takt. Undtagelse: midnat-cue i *Sound only*

## 1.9.0 – 19. dec. 2026
- **Midnight cue**: i New Year-arket vælger du en sang/et klip, der starter præcis 00:00:00 – *Sound only* eller *Video + sound* på et valgt lag. *Start the song at* springer en intro over, *Start it … seconds before 00:00* får et drop til at lande på midnat. Indlæses af sig selv 90 s før, startes på millisekundet. *Test* kører en generalprøve, *Stop music* stopper. Kun PC'en der laver billedet spiller lyden
- YouTube med lyd: billede (op til 1080p) og lyd hentes nu som to filer og spilles synkront – samme billedkvalitet som uden lyd, ingen ffmpeg nødvendig
- New Year: **Text ↕**-faderen flytter teksten op/ned, skyderen i arket venstre/højre – begge har et "klæbrigt" midterområde, så midten er nem at ramme
- New Year: Size går meget mindre i bunden (øverste halvdel uændret)
- Bridge 1.7.0

## 1.8.13 – 19. dec. 2026
- YouTube: knappen *📁 Open folder* åbner mappen med de hentede klip (lightpad-main\\media-cache) i Stifinder på PC'en, og 📁 ved hvert klip viser lige den fil. Bridge 1.6.5

## 1.8.12 – 19. dec. 2026
- New Year: rettet at effekten kunne blive sort/ikke dukke op på Windows – shaderens løkker bygges nu som rigtige løkker, så Direct3D ikke skal folde alt ud (det tog minutter)
- YouTube: ny afkrydsning *With sound* – klippet hentes med lyd og spiller ud af PC'ens lydkort (ikke over NDI). Med ffmpeg i fuld kvalitet, ellers den lille 360p-udgave med lyd. Slå lyden fra/til mens det spiller. Nyt klip stopper det forrige
- Bridge 1.6.4

## 1.8.11 – 19. dec. 2026
- New Year: Shine er fjernet (glansen kører nu fast og blødt). Flow-faderen hedder nu **Text ← →** og flytter teksten til venstre/højre
- New Year: ny skyder *Text up ↕ down* i effektens ark flytter teksten op/ned. Ringene ved nedtællingen følger teksten

## 1.8.10 – 19. dec. 2026
- Rettet: browseren kunne fryse når New Year blev startet. Al fyrværkeri-kode køres nu gennem én løkke (før stod den kopieret seks steder i shaderen, som Windows-grafikdriveren var meget længe om at bygge)
- En effekt der ikke er bygget færdig endnu, bygges nu i baggrunden i stedet for midt i et billede – den dukker op et øjeblik efter i stedet for at fryse alt

## 1.8.9 – 19. dec. 2026
- New Year: *Firework trails* har meget større rækkevidde – i top bliver striberne lange, kraftige og bredere, hænger længere i luften og bøjer ned som pilegrene. Raketternes hale er også længere
- Striberne bliver ikke længere klippet over hvor tyngdekraften bøjer dem

## 1.8.8 – 19. dec. 2026
- New Year: ny indstilling *Fingers on this layer* – vælg *Ignore touch*, så laget ikke skyder fyrværkeri hvor du rører (fx mens du spiller en anden effekt oveni under nedtællingen). Gemmes på laget

## 1.8.7 – 19. dec. 2026
- Burst → owl fader ud som rigtigt fyrværkeri: hver gnist flimrer blødt, synker lidt, går fra guld til gløder og brænder ud på sit eget tidspunkt
- Fyrværkeri bliver ikke længere klippet af, når næste skud i samme bane går op (også skud fra fingrene) – det gamle får lov at brænde færdigt

## 1.8.6 – 19. dec. 2026
- Burst → owl: de tynde streger mellem vingespidserne er væk – uglen består nu kun af gnister, og striberne bag dem slukker når de lander

## 1.8.5 – 19. dec. 2026
- Burst → owl: ingen streger lægges oven på billedet mens uglen dannes – også linjerne der peger ind mod midten bygges nu kun af gnister der flyver ud

## 1.8.4 – 19. dec. 2026
- Burst → owl: som rigtigt logo-fyrværkeri – alle gnister skydes ud med samme fart og bremser op, til de står på deres plads i uglen. Ingen gnister bevæger sig baglæns længere. En kort rund sprængladning brænder ud mens uglen dannes

## 1.8.3 – 19. dec. 2026
- New Year: uglen er nu rigtigt fyrværkeri af gnister. Vælg stil når du trykker på effekten igen:
  - **Burst → owl**: springer ud som en rund bombe, og de samme gnister flyver videre ud og danner uglen
  - **Peony owl**: gnisterne flyver ud og lander præcis på uglens streger, hver med sin stribe
  - **Gold rain owl**: uglen i guldgnister der drypper ned med lange guldhaler
  - **Mix**: hvert ugle-skud vælger tilfældigt en af de tre

## 1.8.2 – 16. dec. 2026
- New Year: Owl logo helt i bund = ingen ugler overhovedet
- New Year: lettere at tegne – uglens streger regnes kun ud hvor der flyver gnister, og kun inden for uglens kasse

## 1.8.1 – 16. dec. 2026
- New Year: **HAPPY NEW YEAR kan stå over hinanden** – tryk på effekten igen og vælg *På én linje*, *HAPPY / NEW YEAR* eller *Ét ord per linje* (gemmes på laget, følger scener og iPad)
- New Year: **Trails virker kun på fyrværkeriet** – teksten bliver aldrig udtværet. Fyrværkeriet har trails fra start (55 %), raketterne stiger op med en gnistrende hale før de springer, også salutten ved midnat
- New Year: ny fader **Owl logo** (Speed): 0 = normalt fyrværkeri, op = flere og flere af skuddene springer ud som Odeology-uglen, 100 % = kun ugler

## 1.8.0 – 15. dec. 2026
- Ny fane **Event** med **New Year countdown**: nedtælling til midnat på computerens ur (store guldtal med glans, de sidste 10 sekunder slår ind med en ring), kl. 00.00 hvidt blitz, salut af guld-fyrværkeri i hele bredden og derefter skiftevis *2027* og *HAPPY NEW YEAR* med fyrværkeri der bliver ved. Tryk = fyrværkeri hvor du rører. Size = tekststørrelse, Heat = guld → paletfarver, Flow = glans, Density = fyrværkeri og glimmer
- Generalprøve: tryk på effekten igen og vælg et klokkeslæt (fx 23:59:30). Gemmes aldrig – *Real time* eller genindlæsning sætter den tilbage på det rigtige ur, og laget viser *REHEARSAL* imens. Følger med til output-vinduet og fra iPad til PC
- En effekt kan have sine egne standard-fadere (New Year starter uden Trails, så tallene ikke smitter af på hinanden)

## 1.7.10 – 12. dec. 2026
- Åbnes Lightpad fra PC'ens IP (iPad, hjemmeskærm-ikon) uden gemte indstillinger, forbinder den selv til broen og står på *Play from here*

## 1.7.9 – 12. dec. 2026
- Ridgelines: bevæger sig roligt op og ned på uret i stedet for at hoppe på BPM. Ny fader **Bounce** (Speed): ned = intet beat, op = hopper med musikken (blødt anslag)

## 1.7.8 – 12. dec. 2026
- Clouds, Smoke og Smoke beams: Heat-faderen er nu **Dark** (op = mere mørke/kontrast, ned = fyldigere; midt = som før). Farverne bliver hvor de var
- Ingen hård linje når en ny finger lander: nærmeste finger blendes blødt (påvirker alle effekter, der lyser op om fingeren)
- Bridge 1.6.3: tydeligere fejlbesked fra yt-dlp

## 1.1 – 3. dec. 2026
- NDI direkte fra bridgen (valgfrit modul `grandi`, `install-ndi.bat`): BGRA-frames fra GPU med async readback, frame-drop i stedet for forsinkelse, LED-blok-tilstand
- Hurtigere WebSocket-modtagelse til store frames

## 1.0 – første version (nat til 3. dec. 2026)
- WebGL2-motor: 6 lag (ADD/SCREEN/MAX/MASK), trails, spejl (sider, top/bund, quad, kaleido), soft-knee mod clipping
- 62 effekter i 6 kategorier inkl. rigtig væske-simulering, 65.000 GPU-partikler og billede/video-lag
- LOW/MID/HIGH-paletter (20 + egne + farver fra billede) med overgangstid
- Multitouch med fade-envelope, latch, HOLD-lag, bump-pads, Auto (virtuelle fingre), gestus-loop i takt, 8 scener med crossfade
- Tempo: tap, sync, ½, ×2, nudge, pult (DMX) eller mikrofon-beat
- Ekstra pixel-grupper: LED-barer/tape/paneler, der hver sampler deres eget område af billedet
- LED-grid-sampling (async GPU-readback), pixel-patch (RGB/GRB/RGBW…, slange/kolonner, gamma), 3 farvefixtures med 10 profiler, DMX-monitor
- Bridge (Node, ingen afhængigheder): webserver, Art-Net + sACN ud, pult-kontrol ind (14 kanaler), ArtPoll-svar, Stream Terminated ved lukning
- `?output`-visning til OBS Browser Source → NDI; tablet → PC fjernbetjening
- MIDI-learn, lyd → fader, backup/gendan, offline-cache, wake lock, GPU-reset-genstart
- Tests: `node tests/run.js` (pakker/patch) + Playwright e2e i `tests/e2e`

- Techno-effekterne reagerer nu på fingrene: egne ringe/blobs/hex-bølger hvor du rører, lasere sigter på fingeren, barer skubbes op, glitch/truchet/speed går vilde lokalt, prikker får en linse. Hold = kraftigere.

- Ny Laser-fane: Scanner Sweep, Target Pulse (●■▲), Laser Burst, Tunnel Spiral, Waveform Runner og BlingBling (●■▲⬢ + Random) med celle-fase.
- Ny Odeology-fane: uglen som laserlinjer (tegnes, puls, eksplosion, grid, scan, glitch).
- Ugler hvor du trykker: Ugle-tryk, Ugle-vokser, Ugle-krymper, Ugle-ripple.
- Ny Grid-fane til mapping af lamper: Chase, Slange, Bølge, Ringe, Random med Kolonner/Rækker/Mængde/Fase/Fade.
- Grid: felter kant i kant, Rækker flyttet ved siden af Kolonner. Auto overtager de punkter, Latch holder.
- Odeology: alle ugle-effekter laver en ny ugle der, hvor du rører (ingen hop); én ugle kører i midten uden fingre.
- Fadere glider, og Speed/Flow-drejning integreres løbende → ingen hop, når man skruer (fx Tunnel).
- ♪-knap pr. lag: lyd styrer kun det lags lys eller én af dets fadere.
- Auto: gamle punkter bliver ved med at bevæge sig, mens de fader ud, når du rører igen.
- Auto starter præcis der, hvor fingeren slap, og driver roligt derfra (intet hop).
- Puls-effekter: Drej og Vækst på hver sin fader; ubrugte fadere bliver grå.
- Lyd flyttet ud på faderne: tryk på faderens navn (eller højreklik) → ♪, pr. lag, faderen er loftet. ♪-lagknappen og globalt lydmål er fjernet.
- Fadere pr. lag: Size/Heat/Flow/Speed/Density gemmes på hvert lag; Master og Trails fælles.
- Fadere en effekt ikke bruger, gråes automatisk ud. Effekter uden brug af Speed får Speed som 'Puls' (hvor hårdt beatet slår igennem).
- Lyd-tempo: mikrofonen nulstiller ikke længere beatet ved hver lyd (tale fik billedet til at hoppe); tempo tages kun fra et stabilt beat, og fasen skubbes blødt.
- Rain/Chase/EQ/Ping-pong: hver finger lyser sit eget område op (ikke midt imellem). Rain kan blive meget tættere.
- Scener: lagets fadere sættes med det samme (ingen sidelæns ryk ved sceneskift).
- ♪-knap under hver fader (i stedet for højreklik) + blå streg der viser lyden.
- Ny "Rundt"-knap: kanterne hænger sammen, fingre nær en kant tegnes også i den modsatte side. Auto preller af kanten i stedet for at sætte sig fast.

## English
- The whole app, bridge messages, start scripts and README are now in English.
- Wrap no longer draws lines across the screen on effects that join fingers (Polygon, Chain, Tunnel …) – those just skip Wrap's ghost fingers.
- With Latch on and nothing lit, a new effect starts right away from the middle; a new effect also starts fresh (its own time and fader values).
- Smoke (Density) and Fire (Flow) get a **Gravity** fader: up = rises as before, down = drifts/bursts out in every direction.
- Cells: Size is now the cell size and Density the edge between cells.
- Turning Latch off also stops Auto and clears its points.
- Shockwave: Speed is now **Rate** (a wave every 8 / 4 / 2 / 1 beat, default every 2), and each finger keeps its own timing – its wave snaps to the nearest ⅛ of the Rate from when you touched. Kick gets the same (Rate 4 beats … ¼ beat).
- Stepped faders show their beat value instead of 0–100 (Rate, Growth).
- Every effect remembers its own faders from last time; ↺ (top right of the faders) resets the selected effect to its defaults.
- Lightning: new **Hold** fader – up = each bolt strikes on the beat, freezes and fades (Speed = how often); down = crawling bolts as before.
- New **Strobe (hard)**: no safety limit, 1–25 Hz (**Frequency**), alternates High and Mid colour; turn one colour down to strobe the other against black.
- Bounce and Ping-pong: every finger starts in its own time from when you touched.
- Breathe: Size (glow around the fingers ↔ whole picture), Strength (how deep it breathes), Rate. Steps: Density is now Amount.
- **Trails per layer** (and ♪ on Trails): every layer has its own trails; only Master is shared now.
- Rain: Density is now Amount.
- Wrap is sideways only; top and bottom bounce.
- Fluid: Speed reaches much slower (down to under 1 % of normal – almost frozen); the top is now ¼ of the old top speed.
- Dark techno in the Techno tab: Dark beam, Pulse in the dark, Static, Industrial, Smoke beams – mostly black, white light (Heat tints it towards the palette), hard on the kick, fingers join in.
- Techno: Ridgelines, Machine, Eye, Squares (Fill = from edges only to filled squares).
- Hex pulse: Flow is now Size (how far a wave travels), Speed is Rate (a wave every 1 / 2 / 4 / 8 / 16 beats).
- Dark techno effects use the palette colours like everything else.
- Squares: fingers make their own square where they touch (no more jumping); Size, Fill, Rate (one in-and-out every 1–16 beats), Count.
- Smoke beams: a fixed rig of 4–24 lamps along the top that fade softly in and out with the music; lamps near your finger light up and turn to point at it.
- Trails no longer drift up/down – they stay where the light was.
- Hex pulse: Heat is now **Shape** – hexagons, triangles, squares, circles or diamonds (put it on two layers with different shapes to stack them).
- Trails/latch: the last faint pixels now fade all the way out instead of sticking.
- Download page with full setup guide (Node.js, NDI Tools, iPad, updating) – ⬇ in the top bar; START HERE.txt in the zip.
- 1.4: Custom tab – make your own effects with Claude (copy the prompt, paste the answer back), saved and shareable as .json.
- Custom effects: Save file (backup/share) + a clear note that they live in the browser only.

## 1.5
- New **Extra** tab for less-used features.
- YouTube video: paste a link, the bridge downloads the clip with yt-dlp and Lightpad plays it on the selected layer as **Video (as is)** (no effects) – straight out on NDI. Fetched clips are listed for instant replay.
- New effect **Video (as is)** in the Image tab (Fit / Fill).
- Blackout and Live/Preview now **fade the output** (NDI, DMX, output window) over a set time (Output → Out fade, default 1 s) instead of cutting. Your own screen keeps showing everything (red frame = output is dark), so you can set up the next look and fade it in.
- **Hexagons** button next to LED blocks: turns anything into honeycomb cells on screen, NDI and the output window (size: Output → Hexagons across; gap follows the LED gap). DMX still gets the real pixels.
- **16 scenes** (two rows; keys 1–8, Shift+1–8 for 9–16; MIDI Scene 1–16).
- **Scene fade** slider under the scenes (Cut … 10 s): the old scene keeps running and fades out while the new one fades in, colours glide over the same time. Tap the value to switch between Cut and your fade. Also mappable on MIDI.

## 1.6
- **NDI delay fixed**: frames could pile up between the browser and the bridge (up to ~10 frames behind). Now only one frame is on its way at a time; a frame that can't go is skipped instead of queued. Needs the new bridge (1.6) for the full effect.
- Protocol out: new **Off (NDI only)** – no Art-Net/sACN on the network when you only use NDI.
- **Tap / Sync no longer reset the beat count** to 0 – that made latched fingers, per-finger rates and Auto jump around wildly. The tap still becomes the "1" of the bar.
- **Hold colour** next to the scene fade: scenes change the effects but keep the colours you have; switch it off to fade to the scene's own colours (MIDI too).
- **Auto speed** is now a smooth slider (Very calm … Wild); changing it glides, the movement never jumps (MIDI: Auto speed).
- LED blocks button removed from the play screen (still under Output).
- Number fields (Width/Height px, columns, rows, patch % …) take **calculations**: type 1440/2, 720x2 or (1080-40)/2 and press Enter.
- NDI faster and smoother: frames go out without extra copies (browser and bridge), the bridge unmasks big frames 4 bytes at a time, NDI is paced by screen frames (30 fps on 60 Hz = exactly every 2nd frame), and up to 2 frames may be on their way so a late reply never causes a skip. Bridge 1.6.1.
- **update-lightpad.bat**: updates the folder you already have to the newest version (keeps node_modules/NDI, media-cache and yt-dlp) – no new folders, no new NDI install.
- **Smooth NDI** (Output, on by default): the bridge sends the newest frame on its own steady clock, so Resolume gets an even stream even when frames arrive a bit unevenly from the browser (≤ 1 frame later). Bridge 1.6.2.

## 1.7
- **Prep / GO** (top bar, key P): what is live keeps going out (NDI, DMX, output window) while you build the next look on the big screen – a small live picture sits bottom right, *Live view* shows it full size. **GO** fades the new look out (scene fade time); ✕ / Esc throws the changes away.
- **Starfield**: Speed in the middle = standing still, up = flying forward, down = backward; top speed a bit calmer.
- 1.7.1: **4 layers** (was 6 – effects on layer 5–6 move into a free slot), categories in a list on the side and slimmer tiles → about twice as many effects visible.
- Layers have a **✕** to clear them.
- **GO** no longer flashes the new look (its preview trails were drawn at full strength).
- **Auto** moves in plain seconds – the BPM/Tap no longer changes its speed.
- 1.7.2: **Liquid** no longer jumps: the liquid stays put in space instead of sliding with the centre of the fingers (that centre jumped when Auto/Wrap moved a point across the edge or a loop restarted).
- 1.7.3: **PC ↔ iPad sync**: the iPad takes the PC's format, look and scene bank when it connects; after that whoever changes something last wins (scenes, layers, faders, colours) – the iPad no longer pulls the PC back to its own look every second. New scenes saved on either side are copied to the other. The picture format is shown in the top-right corner of the stage ("· from PC" on the iPad).
- 1.7.4: New effect **Sunstrip** (Grid tab): a wall of warm halogen lamps – Lamps across, Rows, Glow, Phase (in sync → wave → rolling → chaos) and Rate; dimmer lamps glow redder like real halogen, fingers wake the lamps near them.
- **Hexagons** fade in and out with the scene fade time.
- 1.7.5: **Quick colours on the Play page**: your 8 most used palettes (one tap), the three palette colours as colour pickers, and a **Hue** slider that turns all three colours at once (double-click resets it).
- 1.7.6: **Hex pulse** Rate goes much slower: a wave every 64, 32, 16, 8, 4, 2 or 1 beats (follows the BPM); waves from your fingers travel at the same pace.
- 1.7.7: The factory scene bank is now Kenneth's own 16 scenes – every new install, new iPad or cleared browser starts with them.
