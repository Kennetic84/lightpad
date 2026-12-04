# Lightpad

Et touch-lysinstrument: spil GPU-effekter med fingrene på en touchskærm, og send resultatet som **Art-Net** eller **sACN** direkte til LED-pixels og fixtures – eller som video via OBS/NDI til grandMA3 og mediaservere.

![Lightpad](docs/screenshot.jpg)

Kører i browseren (Chrome/Edge anbefales). Ingen build, ingen npm-pakker. Bridgen kræver kun Node.js.

## Kom i gang

**Kun at spille (ingen DMX):** åbn `index.html` via en webserver – fx GitHub Pages – eller kør bridgen (nedenfor) og gå til `http://localhost:8090`.

**Med Art-Net / sACN (Windows):**
1. Installer [Node.js](https://nodejs.org) (LTS).
2. Dobbeltklik `start-lightpad.bat`. Browseren åbner `http://localhost:8090`.
3. Gå til **Output** → slå **Forbind** til. Vælg Art-Net eller sACN og destination.
4. Gå til **Patch** → sæt start-univers/-adresse for LED-pixels og evt. de tre farvefixtures (HIGH/MID/LOW).

Første gang spørger Windows Firewall om Node må bruge netværket – sig ja til *privat* netværk (ellers kan Art-Net/sACN ikke komme ud).

**Lys-netværk (2.x / 10.x):** broadcast `255.255.255.255` går kun ud på computerens standard-netkort. Brug i stedet nodens/pultens IP som destination, eller start bridgen med `--iface <din IP på lysnettet>` og skriv `broadcast` som destination.

macOS/Linux: `./start-lightpad.sh`. Flere netkort: `node bridge/bridge.js --iface 2.0.0.10` (IP på lys-netkortet).

**Kiosk (fuld skærm uden browser-ramme):** `chrome --kiosk http://localhost:8090` – eller tryk F11.

Touchskærm på en anden computer/tablet? Åbn `http://<pc-ens-ip>:8090` på den – bridgen skriver adresserne ved start.

## Sider

| Side | Hvad |
|---|---|
| **Spil** | Scenen (rør for lys), 7 faders, 6 lag, effektbibliotek, spejl/kaleido, latch, 8 scener |
| **Farve** | 20 paletter + egne. Alt farves af LOW / MID / HIGH, så paletteskift farver hele biblioteket |
| **Patch** | LED-pixel-patch (rækkefølge RGB/GRB/RGBW…, slange/rækker/kolonner, gamma) + ekstra pixel-grupper (hver sit område af billedet: LED-barer, tape, paneler) + 3 farvefixtures (RGB, RGBW, RGBA, CMY, 16-bit, Dim+RGB …) + DMX-monitor |
| **Output** | Opløsning, LED-grid (kolonner × rækker), LED-preview, testbillede, output-vindue til OBS/NDI, bridge-forbindelse, fade-tider |
| **Input** | Kontrol fra pult (14 kanaler) og tempo-kilde: tap, pult eller mikrofon |

## Spil

- **Faders:** Master, Size, Heat (skubber mod HIGH-farven), Trails, Flow, Speed, Density. Dobbelttryk = standardværdi.
- **Lag:** Op til 6 lag oven på hinanden. Tryk på et lag for at vælge det, og tryk på en effekt for at lægge den i. ADD/SCREEN/MAX/MASK-blending. **HOLD** = laget vises kun mens en finger rører (to-skud-effekter). Dobbelttryk på navnet rydder laget.
- **Sikkerhed:** Uden fingre fader output til sort (fade-tider under Output). **Latch** holder lyset tændt efter slip. **Blackout** (tast `B`).
- **Tempo:** Tap (eller mellemrum), Sync, ½, ×2, nudge ‹ ›. Effekter i *Beat*-kategorien er låst til tempoet.
- **Live / Preview** (knap øverst, tast O): i Preview kan du spille og justere på skærmen, mens DMX, NDI og output-visningen er sort.
- **Brede formater:** vælg fx 2880 × 432 eller skriv din egen opløsning under Output – så ligger scenen hen over hele toppen med knapperne under.
- **Bump:** hold *Low / Mid / High / Hvid* (eller tasterne Q W E R) for fuld farve over hele billedet – uden for fade-envelopen, men under Master og Blackout.
- **Auto:** virtuelle fingre (1–3, styret af Density) der bevæger sig i takt – knappen ved siden af vælger fart: Meget rolig, Rolig (standard), Medium eller Vild – til når du står med hænderne fulde.
- **Loop:** Tryk *Loop*, spil i 1–16 beats (tryk på længden for at skifte), og bevægelsen afspilles i takt, mens du spiller ovenpå. Tryk igen for at stoppe.
- **Scener:** knapperne får et lille billede af scenen. 8 færdige scener er med fra start (Varm glød, Is-regn, Neon puls, Lava, Nordlys, Techno, Kaleido, Partikler). Tryk *Gem* og så et nummer. Tryk et nummer for at hente (taster `1`–`8`). Master røres aldrig af scener.

## Effekter (84)

![Alle effekter](docs/effects.jpg)


- **Touch:** Glow, Rings, Beams, Horizon, Cross, Spot, Lightning, Chain, Polygon, Orbit, Starburst, Spiral, Tunnel, Magnet, Smoke, Fire, Aurora, Cells, Touch plasma, Comet, Ripple, Lasers, Beam fan, Halo, Warp grid
- **Beat:** Shockwave, Kick, Pulse, Chase, Bounce, Wipe, Steps, Strobe (max 4 blink pr. beat), EQ bars, Ping-pong, Radar sweep, Quad flash, Breathe, Firkant-/Trekant-/Sekskant-/Diamant-/Stjerne-ripple og Form-mix (former der vokser ud fra fingrene – en ny ring på hvert beat; Size = afstand, Density = antal ringe, Flow = rotation)
- **Pixel:** Sparkle, Rain, Blocks, Checker, Scanner, Noise grid, Starfield, Pixel walk, Halftone, Glitch, Mosaic
- **Wash:** Gradient, Waves, Liquid, Kaleido plasma, Clouds, Prism, Solid, Split, Caustics, Moiré, Sunrise
- **Billede:** Tekst (rullende tekst – fx eventnavn på LED-væggen; tryk på effekten igen for at skrive), Billede/video (logo, foto eller videoloop – Heat skifter fra originale farver til palettens, Size zoomer, Density fliser), Billede-spot (billedet ses gennem dine fingre). Tryk på effekten igen for at skifte fil.
![Techno-banken i bredformat](docs/techno.jpg)

- **Techno (kører af sig selv på beatet – ingen fingre nødvendige):** Tunnel, Cirkel-bølger, Blobs, Laser-scan, Glitch-blokke, Puls-gitter, Bølge-barer, Truchet, Speed-linjer, Hex-puls, Prik-bølge. Faderne skifter navn efter effekten (fx *Dybde*, *Kilder*, *Linjer*). Fingrene spiller med: de laver egne ringe, blobs og hex-bølger der hvor du rører, sigter laserne, skubber barerne og gør glitch vild – og holder du, bliver det kraftigere.
- **Two-shot (ét look mens du holder, et andet når du slipper):** Nova (kernen lades op → chokbølge og gnister), Løft (søjler stiger → drop med flash og gnistregn), Tordenslag (knitrende buer → lynnedslag oppefra). Jo længere du holder, jo kraftigere udløsning.
- **Former:** én form pr. finger (3–8 hjørner), der drejer og pulserer på beatet.
- **Sim:** Fluid (rigtig væske-simulering), Particles (65.000 GPU-partikler)

Ny effekt: tilføj et objekt i `js/effects.js` med en GLSL-funktion `vec3 fx(vec2 uv)`. Hjælpere: `pal(t)`, `tp(i)`, `tamt(i)`, `nearest(p)`, `tcenter()`, `kick(k)`, `noise`, `fbm`, `T` (tid), `A` (aspect).

## Kontrol fra pult (14 kanaler)

Slå til under **Input**, vælg protokol, univers og startadresse. Patch en 14-kanals generisk fixture på pulten.

| Kanal | Funktion |
|---|---|
| 1 | Master |
| 2 | Effekt på lag 1 (0–255 fordelt over biblioteket) |
| 3 | Palette |
| 4–9 | Size, Heat, Trails, Flow, Speed, Density |
| 10 | Spejl: 0–50 fra, 51–101 sider, 102–152 top/bund, 153–203 quad, 204–255 kaleido |
| 11 | BPM = værdi + 60 (når tempo-kilde er *Pult*) |
| 12 | Tempo-sync (stigende flanke over 127) |
| 13 | Latch – output uden touch (> 127) |
| 14 | Blackout (> 127) |

**Prioritet:** *Touch først* = pulten ændrer kun en værdi, når kanalen ændrer sig (LTP). *Pult først* = pulten låser værdierne.

## MIDI og lyd

- **MIDI** (Input-siden, Chrome/Edge): tryk *Start MIDI*, så *Lær* ved en funktion og bevæg en knap. Faders, Tap, Sync, Blackout, Latch, Loop, scener 1–8 og lag til/fra kan mappes. Virker med APC, Launchpad, nanoKONTROL osv.
- **Lyd styrer**: mikrofonens niveau kan skubbe Master, Size, Heat, Flow, Speed eller Density. **Mikrofon som tempo-kilde** finder beatet selv.
- **Backup** (Output-siden): kopiér alle indstillinger som tekst og indsæt på en anden maskine.

## Sikkerhed

- Uden fingre fader output til sort. Lightpad sender kun lys, når du spiller.
- Strobe er begrænset til max 10 Hz uanset tempo.
- Lukker du appen, afslutter bridgen pænt: sACN sender *Stream Terminated*, Art-Net sender et sort billede.
- Faders hopper aldrig ved berøring (relativ træk). Dobbelttryk = standardværdi.
- Mister grafikkortet forbindelsen, genstarter appen selv med alle indstillinger.

## Tablet + PC (fjernbetjening)

Spil på en iPad/tablet, mens PC'en sender lyset:
1. Start bridgen på PC'en. Åbn `http://localhost:8090` på PC'en → **Output** → *Forbind* + *Fjernbetjening: Modtag touch*.
2. Åbn `http://<pc-ens-ip>:8090` på tabletten (samme netværk) → **Output** → *Forbind* + *Spil herfra*.
Fingre, lag, faders, palette og tempo følger med. På hvert lag kan du vælge **BEGGE / PC / IPAD** – fx iPad'en styrer Fluid og PC'en styrer Mosaik (vælg det på iPad'en, da dens lag sendes til PC'en), og tabletten tager automatisk PC'ens format. Kun PC'en sender DMX.

## NDI (grandMA3, mediaservere)

**Direkte fra bridgen (anbefalet):**
1. Installer **NDI Tools** (eller NDI Runtime) fra ndi.video.
2. Dobbeltklik `install-ndi.bat` én gang (kører `npm install grandi` – kræver Node.js 20.19.5+ og internet).
3. Start Lightpad, gå til **Output** → *Forbind* → **Send NDI**. Vælg kildenavn, opløsning og billeder/sek.
4. Kilden dukker op som `<PC-navn> (Lightpad)` på grandMA3/mediaserveren. Med **LED-blokke** slået til sendes de ensfarvede blokke.

Status står under knappen (billeder sendt / droppet). Bridgen dropper hellere et billede end at bygge forsinkelse op. *Ikke testet mod rigtig NDI endnu – kun med en test-stand-in.*

**Via OBS (uden ekstra installation):**
1. Kør bridgen og Lightpad som normalt (Forbind slået til).
2. I [OBS](https://obsproject.com): tilføj en **Browser Source** med `http://localhost:8090/?output` i samme opløsning som Lightpad (fx 1280×720).
3. Slå NDI-output til i OBS (DistroAV-plugin) og vælg kilden på grandMA3.

`?output` er en ren visning uden knapper, der spejler alt du spiller i hovedvinduet via bridgen (fingre, lag, faders, palette, bump, blackout). Den sender ikke selv DMX. Slå **Vis LED-blokke** til, hvis pulten pixel-mapper, så hver celle er en ensfarvet blok.

Uden bridge: **Output → Åbn rent output-vindue** og brug *Window Capture* i OBS.

Mere: [docs/opsaetning-paa-pult.md](docs/opsaetning-paa-pult.md) – huskeliste til netværk, pixels, merge og pult-kontrol.

## Filer

```
index.html, css/app.css      UI
js/engine.js                 WebGL2: lag, trails, spejl, grid-sampling
js/effects.js, js/glsl.js    effektbibliotek + fælles shader-kode
js/sims.js                   fluid + partikler
js/dmx.js                    pixel-/fixture-patch → DMX-universer, kontrol-fixture
js/touch.js, js/tempo.js     multitouch, tempo, mikrofon-beat
bridge/bridge.js             Node: webserver + WebSocket + Art-Net/sACN ind og ud (ingen afhængigheder)
tests/                       test af DMX-pakker (node tests/run.js)
```

## Krav

- Browser med WebGL2 (Chrome, Edge, Firefox, Safari 15+). Fluid/Particles kræver float-render targets (alle nyere GPU'er).
- Node.js 18+ til bridgen.

## Laser-fanen
Tynde laser-linjer på sort, lavet til projektor. Kører selv på beatet – fingrene tager over.
- **Scanner Sweep** – Tykkelse / Vinkel / Linjer. Én tur pr. takt, linjerne forskudt.
- **Target Pulse ● ■ ▲** – ny form fra midten på hvert beat, vokser ud over kanten. Tykkelse / Drej / Pulser.
- **Laser Burst** – stråler fra midten. Længde / Rotation (helt oppe = strobe) / Stråler.
- **Tunnel Spiral** – Tykkelse / Retning (under midten = baglæns) / Arme.
- **Waveform Runner** – Amplitude / Bølgeform (sinus → trekant → firkant) / Frekvens.
- **BlingBling ● ■ ▲ ⬢ Random** – grid hvor formerne zoomer 1 → 0 over 2 takter. Stroke / Celle-fase (0 = samtidig, op = hver celle starter på sit eget beat) / Repeat (rækker; kolonner fylder bredden, så formerne holder sig runde).
Lydstyring: Indstillinger → Lyd styrer en fader.

## Odeology-fanen
Ugler hvor du trykker (én pr. finger): **Ugle-tryk** (bliver og pumper på beatet), **Ugle-vokser** (vokser langsomt), **Ugle-krymper** (lander stor og synker langsomt væk), **Ugle-ripple** (nye ugler skyder ud fra fingeren på hvert beat).

Uglen fra Odeology-logoet, lagt ind som laserlinjer (ingen billedfil nødvendig). Fingrene flytter uglen, og holder du, bliver den større.
- **Uglen tegnes** – en laser-"pen" tegner uglen streg for streg og blinker, når den er færdig. Tempo: 4 / 2 / 1 takt.
- **Ugle-puls** – en kopi af uglen sendes ud på hvert beat og vokser ud over kanten.
- **Ugle-eksplosion** – stregerne springer fra hinanden på beatet og samler sig igen. Spræng = hvor meget.
- **Ugle-grid** – mange ugler, der zoomer 1 → 0 som BlingBling, med celle-fase.
- **Ugle-scan** – en scanlinje løber ned over uglen, fuld flash på hvert 4. beat.
- **Ugle-glitch** – skiver hopper og RGB-split på beatet. Kaos = hvor meget.

## Grid-fanen (til at mappe lamper)
Felter der ligger kant i kant – map én lampe pr. felt i dit lysprogram (via Art-Net/sACN eller NDI). Felterne fader ind og ud på beatet, og du kan tænde et felt ved at røre ved det.
Mønstre: **Chase** (kolonne for kolonne), **Slange** (felt for felt, frem og tilbage), **Bølge** (diagonal), **Ringe** (fra midten og ud), **Random** (ny rækkefølge hver runde).
Faderne skifter navn, når et Grid-lag er valgt:
- **Kolonner / Rækker** – ligger ved siden af hinanden (Size og Heat), 1–16 hver vej (midt på = 8 × 8).
- **Mængde** – nede: kun et par felter tændt ad gangen. Oppe: næsten alle tændt, kun lidt ind og ud.
- **Fase** – nede: ren chase i rækkefølge. Oppe: hvert felt på sit eget beat (stadig i takt).
- **Fade** – nede: hårdt pop. Oppe: bløde fades.
Tip: sæt Trails helt ned, så felterne holder sig skarpe.

**Auto + Latch:** med Latch slået til tager Auto over de punkter, du slap, og bevæger dem roligt rundt der, hvor du satte dem. Rører du igen, har dine fingre forrang; når du slipper, overtager Auto de nye punkter.

## Lyd på faderne
Tryk på **♪** under en fader → knappen lyser, og musikken styrer den fader på det valgte lag (en tynd blå streg i faderen viser, hvor lyden har den lige nu). Faderen er loftet: Master på 50 % betyder, at fuld lyd giver 50 %. Tryk igen for at slå fra. Hvert lag husker sine egne ♪, så Tunnel kan pumpe på Drej, mens et andet lag pumper på Master. Lagknappen viser en lille ♪, når laget har lyd på. Mikrofonen startes under Input; Dybde dér bestemmer, hvor langt ned det går i stille passager.

## Bløde fadere
Faderne glider nu et øjeblik (≈0,1 s), og tid/drejning regnes løbende, så Speed og Flow kan skrues live uden at billedet hopper.

## Drej og Vækst på puls-effekterne
På Target Pulse, form-ripples (Firkant, Trekant, Sekskant, Diamant, Stjerne, Form-mix), Cirkel-bølger, Ugle-puls og Ugle-ripple:
- **Drej** (Flow): midt på = stille, op = drejer den ene vej, ned = den anden vej. Glider blødt.
- **Vækst** (Speed): hvor tit en ny form fødes og hvor hurtigt den vokser – hver 4. / 2. / hvert / ½ / ¼ beat. Holder sig på beatet.
Fadere en effekt ikke bruger, bliver grå med "—" (fx Drej på cirklen).

## Fadere pr. lag
Size, Heat, Flow, Speed og Density hører til det valgte lag: vælg et lag, og faderne viser og ændrer kun det lag. Master og Trails er fælles. Gemte scener husker hvert lags fadere.
- **Puls**: på effekter, der ikke bruger Speed, hedder Speed-faderen "Puls" og styrer, hvor hårdt beat-flashet slår igennem (helt nede = ingen puls).
- Fadere, en effekt ikke bruger, bliver grå med "—".

## Rundt
Knappen **Rundt** ved Latch får kanterne til at hænge sammen: det, der går ud i den ene side, kommer ind i den anden (fingre tæt på en kant tegnes også på den modsatte side). Auto kører så hele vejen rundt; uden Rundt preller Auto af kanten i stedet for at sætte sig fast.
