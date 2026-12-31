# Resolume – status 26. dec. 2026

Kort overblik, så en ny chat kan arbejde videre uden at gå baglæns. **24. dec. 2026:** grenen vaeg-layout-plugins er lagt ind i **main** – arbejd videre på main fra nu af. **25. dec. 2026:** PC'en er logget ind på GitHub og pusher nu selv til main. Alt arbejde foregår i tråden på PC'en. **Fast regel:** læs denne fil først, og opdater den + push til sidst – se `CLAUDE.md`. Læs også `ffgl/README.md` og `CHANGELOG.md`.

**31. dec. 2026, Lightpad-appen:** Frame-trinnet 5 × i Video (as is) er nu **4 ×**: den midterste video fylder præcis bagvæggen (0,375-0,625), sorte sider i 4:3-klip skæres væk, og toppen af billedet beholdes. Testet i browser på 1440 × 216 med et 4:3-klip, og både appen og Prøv plugins åbner uden fejl.

**30. dec. 2026, Lightpad-appen:** Video (as is) har fået trinnet **5 ×** på Frame (samme video fem gange side om side). Testet i browser på 1440 × 216: Fit, 5 × og Fill. Lightpad tager selv sit NDI-navn tilbage efter F5 (testet), og et klip kan startes over broen på et tidspunkt (kørt på væggen kl. 04.08). Kl. 12 spiller kun én video og én lyd, også når et andet program starter klippet (testet i browser med gammel og ny udgave).

**28. dec. 2026, Lightpad-appen (ikke plugins):** iPad + PC rettet: NDI slukker selv ved Play from here, Latch slipper begge steder, fingre springer ikke, Auto-hastighed følger med, Owl grid holder sig inden for modulerne, fadere kører ikke i ring med hvert sit lag valgt, nye skydere Sound og Fall, Use Resolumes BPM er en lås (bro 1.8.3), BlingBling følger modulerne. Testet med to browsere på en separat bro, ikke med den rigtige iPad eller på væggen.

## Plugins
- 23 LP-plugins, kilde i `ffgl/src`. GitHub bygger selv DLL'erne til `ffgl/dist`, når kilden ændres.
- Nyeste ændring (1.10.14): **Wall layout** i LP Strobe, LP Column Glitch, LP Beams og LP Mask Shapes, så søjlerne rammer LED-væggens 13 modulsøjler (4 + 5 + 4). Positionerne står i `ffgl/README.md`.
- Computeren på stedet har nu alle 15 plugins fra 1.10.17 (main 130ecfb, installeret 25. dec. kl. 19.33 med Resolume lukket). De gamle ligger i `Resolume Arena/Backup LP-plugins 24-12`. Kl. 20.02 blev LP Strobe, LP Column Glitch og LP Flow Field skiftet til 1.10.18 (bygget på PC'en af samme kilde).
- Gemte kompositioner bruger parametrenes navne: omdøb eller fjern ikke parametre, og tilføj nye til sidst.

- 1.10.15: ny kilde **LP Wall Chase** (LPWC) lavet i chatten – chaser til væggen: Columns/Squares (ét kabinet), Back wall Off/One/Five slices, Shape inkl. Mix. Testet i testværten på 1440 × 216 og i Resolume. Skærmbilleder: `assets/wall-chase.png`.
- 1.10.15: ny kilde **LP Flow Field** (LPFF) lavet i chatten – partikler i flow-felt (Mutek-look), burst/gather/swirl/scatter på slaget. Testet i testværten og i Resolume. Ikke med på "Prøv plugins" (kræver float-teksturer og punkter). Skærmbilleder: `assets/flow-field.png`.
- 1.10.15: ny effekt **LP Area Copy** (LPAC) lavet i chatten – kopierer et område (fx bagvæggen) til et andet (fx projektoren) med fader; to kopier A/B. Testet i testværten på en 1920 × 1296-komposition. Skærmbilleder: `assets/area-copy.png`.
- 1.10.16 (25. dec., lavet i chatten): ny kilde **LP Kick Rider** (LPKR) – Tron-/arcade-linjer, der knækker 90 grader på slaget eller kicket. Camera "Arcade" bruger hele væggen som bane. Testet i testværten på 1440 × 216, ikke i Resolume endnu. Skærmbilleder: `assets/kick-rider.png`.
- 1.10.16: LP Wire Room **Line thickness**: 0 = linjer og glød helt væk, 0,2-0,8 som før, 1 = ca. tre gange så tykt. Gamle looks under 0,2 bliver svagere, og over 0,8 tykkere. Testet i testværten, ikke i Resolume endnu.
- 1.10.17 (25. dec., lavet i chatten): LP Arc Turn har fire nye **Turn by**: Follow lines (angle), Follow movement, Spin where picture, Spin on edges. LP Arc Turn og LP Flow Field har fået **Motion** (Flowing / Steps on hit), tilføjet sidst. Testet i testværten med linjer og en cirkel i bevægelse, ikke i Resolume endnu.
- 1.10.18 (25. dec., lavet på PC'en): LP Column Glitch **Edge line** (den lyse stribe, 0 = væk, 0,5 = som før), LP Strobe **Frequency (Hz)** (0-20, 0 = følger beatet), LP Flow Field **Smooth hits** (0 = ryk på slaget som før, 1 = jævn strøm; Motion skal stå på Flowing). Testet i testværten og i Resolume med v_8: faderne virker, og alle gemte værdier er uændrede.
- LP Strobe har fået skærmnavne (SetParamDisplayName): Column count, Strength og Flash length for Columns, Flash og Decay. De rigtige navne er uændrede. Det er ikke bekræftet, at Resolume viser skærmnavnene.
- 1.10.19 (25. dec., lavet på PC'en): LP Flow Field: **Smooth hits** ligger nu lige før Hit amount, og **Motion** er fjernet efter Kenneths ønske (ingen klip brugte Steps on hit). Installeret kl. 20.32 og tjekket i Resolume med v_8: alle 34 Flow-klip har de gemte værdier. LP Arc Turn beholder Motion, for den virker ved Turn by Spin, Ripple, Spin where picture og Spin on edges, og looket "Buer: Hakker på kanterne" bruger den.
- 1.10.20 (25. dec., lavet på PC'en): **Rate** går fra langsom til hurtig (2 bars først) i LP Mask Shapes, Wall Chase, Flow Field og Kick Rider. Resolume gemmer selve hastigheden, ikke pladsen, så rækkefølgen kan ændres uden at røre gemte klip. Installeret kl. 21.20 og tjekket i Resolume med v_8: alle klip har den gemte hastighed.
- 1.10.21 (25. dec., lavet på PC'en): LP Wall Chase **Edge feather** er en del af faden. Helt tændt = ingen kant (intet mørkt gitter), på vej ud slukker siderne først, og naboer på bagvæggen og firkanter går blødt over i hinanden. 0 = hele brikken fader ens. Navne og gemte værdier er uændrede. Testet i testværten, i Prøv plugins og i Resolume med v_11.
- 1.10.22 (25. dec., lavet på PC'en): LP Wire Room: gitterlinjerne fader ud i dybden sammen med dybdelinjerne, ny **Beam count** sidst i listen. LP Mask Shapes: Bands hopper ikke mere. LP Wall Chase: S-formet fade i øverste halvdel. LP Fire/Fireworks: nye viste navne (SetParamDisplayName med event); de gemte navne er de samme. Testet i testværten og i Resolume med v_12.
- 1.11.0 (26. dec., lavet på PC'en): fire nye: kilderne **LP Strings** (LPSG) og **LP Room EQ** (LPEQ), effekterne **LP Line Draw** (LPLD) og **LP Grunge** (LPGR). Testet i testværten (alle parametre i yderstillinger, 0 fejl; ved 1080p 0,1-1,3 ms), på "Prøv plugins" i browseren og i Resolume. Installeret på PC'en 26. dec.
- Aftenfilen **aften v_2** (69 kolonner) = v_1 plus 20 klip i kolonne 51-59 og 61-69: 51-59 LP Strings, 61-65 LP Room EQ, 66-67 storm med ny maske, 68-69 tegnet med LP Line Draw. Knap 8 "Slid" = LP Grunge Amount. Stil: mørk techno, hvid eller dyb rød. v_1 er urørt.
- Tjekket i v_2: gemte værdier og alle 160 knapper på de nye klip. Prøven af v_1 blev stoppet efter 23 minutter på Kenneths ønske: 70 skift, ingen fejl, hukommelse 2713 -> 2725 MB. Den lange prøve (3 timer) er altså ikke gennemført, og de nye plugins er kun prøvet kort og uden rigtig musik.
- Windows- og Mac-zippen er begge 1.11.0 med alle 19 plugins (26. dec.). Mac-udgaven er bygget af GitHub, men ikke prøvet på en Mac.
- 1.12.0 (26. dec., lavet på PC'en): ny effekt **LP Fire 2** (LPF2), og **Mountains** i LP Strings tegnes nu af musikken (96 bånd, flad ved stilhed). Testet i testværten (alle parametre i yderstillinger, 0 fejl; ved 1080p 1,0-1,2 ms), på "Prøv plugins" og i Resolume. Installeret på PC'en 26. dec.; den gamle LPStrings.dll er gemt på PC'en.
- Aftenfilen **aften v_3** (78 kolonner) = v_2 plus 8 ild-looks i kolonne 71-78. Alle gemte værdier, alle kolonner og de 64 nye knapper er tjekket. v_2 er urørt. Kenneth er meget glad for 71-78.
- Mangler: rigtig musik gennem de nye bjerge og ilden, og en prøve på den rigtige væg.
- Aftenfilen **aften v_4** (90 kolonner) = v_3 plus 10 ild-kombinationer i kolonne 81-90. Tjekket i Resolume: værdier, kolonner og knapper.
- 1.13.0 (26. dec., lavet på PC'en): **Line glide** i LP Wire Room (fem nye parametre sidst i listen). Testet i testværten (0 fejl, 0,23 ms ved 1080p; slukket = samme billede som før) og på "Prøv plugins". Installeret i Resolume på PC'en 26. dec. sammen med **aften v_5** (96 kolonner, glid i 91-96): alle værdier, alle looks med Wire Room og knapperne i 91-96 er tjekket uden fejl.
- 1.13.1 (26. dec., lavet på PC'en): **LP Fireworks** og **LP Countdown** rettet: ingen sorte huller i skuddene, bløde haler, fine gnister i alle størrelser. Ingen nye parametre. Tungeste indstilling koster det samme som før. Installeret 26. dec. kl. 3.55; de gamle ligger på PC'en i `win-build/backup-1.13.0`.
- Aftenfilen **aften v_6** (99 kolonner) = v_5 plus midnat: 97 nedtælling efter PC'ens ur (skifter selv til HAPPY NEW YEAR), 98 det samme øjeblik med det samme (reserve), 99 guldfyrværkeri. Alle 1367 værdier og kolonne 95-99 er tjekket uden fejl. v_5 er urørt. Prøven af v_5 kørte 50 minutter (147 skift, 0 fejl, 3011 -> 3124 MB) og blev stoppet for at prøve v_6 i stedet. Prøven af v_6 kørte 2½ time uden stop (447 skift, 0 mangler, 0 langsomme, 2937 -> 3117 MB, højest 44 % grafik og 65 grader).
- Resolume klipper parameternavne efter 16 tegn. Hold nye navne kortere.
- 1.14.0 (26. dec., lavet på PC'en): nedbrud ved deckskift rettet i alle plugins (`ffgl/patch-sdk.sh`: SDK'et frigav et plugin, mens Resolume stadig spurgte det), ny effekt **LP Room Mask** (LPRM), Strings: Speed begge veje, Middle focus, Kick sensitivity; Mask Shapes: Fit the room; Room EQ: Opacity øverst og Silence wait/fade/level sidst. Testet i testværten (0 fejl), nedbrudstest og "Prøv plugins". Installeret på PC'en.
- Aftenfilen **aften v_7** (93 kolonner) = v_6 plus 6 enkle byggeklodser i 1-6 (gamle kolonner +6), 92 Gas firkant, 93 tegnet fra video eller laget nedenunder. Alle klip: Audio = External, alt foldet sammen undtagen Dashboard. Tjekket i Resolume: værdier, 93 af 93 kolonner og 42 deckskift på 5 minutter uden nedbrud. Resolumes hukommelse voksede ca. 700 MB imens; tre af vores plugins, målt alene, voksede ikke.
- Aftenfilen **aften v_8** = v_7 (gemt kl. 19.10) plus blød slukning ved stilhed på de seks equalizer-klip. Åbnet i Resolume 26. dec. kl. 19.11: alle værdier og 93 af 93 kolonner er tjekket. Mangler rigtig musik og LED-væggen.
- 1.15.0 (26. dec., lavet på PC'en): LP Wall Chase har fået **Offset** (sidst i listen): brikkerne skifter efter hinanden på kvarte slag, 0 = som før. "Chase pattern" vises som **Pattern chase** (SetParamDisplayName; det gemte navn er uændret). Resolume viser skærmnavne, når de sættes med event = true (set på LP Fire). Testet i testværten: 0 fejl, 0,18 ms ved 1080p, Offset 0 giver samme billede som 1.14.0 i alle fem mønstre, antal tændte er konstant i Random. Også prøvet på "Prøv plugins". Installeret på PC'en 26. dec. kl. 22.10.
- 1.16.0 (28. dec., lavet på PC'en): LP Room Mask har fået **Phase** (sidst i listen; gemmes som "Out of step", kun det viste navn er ændret efter Kenneths ønske): hvert af de 13 moduler får sit eget sted i bevægelsen og sin egen kvarte del af slaget; 0 = som før. Testet i testværten: 0 fejl, 0,2 ms ved 1080p, 0 giver samme billede som 1.15.0 på alle 12 masker, og skrues den ned igen, er modulerne samlet igen. Også prøvet på "Prøv plugins". Installeret på PC'en 28. dec. kl. 3.00 (den gamle ligger i `win-build/backup-1.15.0`); aften v_11 åbner med de gemte værdier og Out of step på 0 alle ni steder. Den installerede udgave viser stadig "Out of step"; navnet Phase kommer med, næste gang Resolume er lukket (`win-build/nye/LPRoomMask.dll`). Kenneth er glad for den og har lagt den på dashboardet.
- 1.21.0 (31. dec., lavet på PC'en, installeret 31. dec. kl. 00.07 med Kenneths ja): **LP Screen Off** har fået **Strength** (sidst i listen, 1 = som før, 0 = sort) til en fader. Grund: projektorens udgang læser lag 8 før lagets Opacity og Master (målt), så en fader på lagets Opacity virker ikke. Testet i testværten: uden Strength samme billede som 1.20.0, 0 = helt sort, halv = 0,50, med LED-valget 0 ændringer uden for LED, 0 fejl. Også prøvet på Prøv plugins. Målt i Resolume (aften v_23): Strength 0 på lag 8 gør projektoren helt sort, 0,5 cirka halvt lys, LED uændret. Fader 8 på APC40 er sat til Strength på lag 8, men den fysiske fader er ikke prøvet.
- 1.20.0 (30. dec., lavet på PC'en, installeret 30. dec. kl. 23.51 med Kenneths ja): **LP Screen Off** har fået valget **Bottom of 1920 x 1416** i Strip, fordi kompositionen nu har projektorens billede øverst (1200 linjer) og LED nedenunder (216). Med Whole picture slukkede knapperne også en del af projektorens billede i det samlede billede; målt på udgangene: den rigtige projektor læser lag 8 og blev ikke ramt. Testet i testværten på 1920 × 1416: 0 billedpunkter ændret uden for LED-delen, de gamle valg giver samme billede som 1.19.0, 0 fejl, 0,5 ms ved 1080p. Også prøvet på Prøv plugins. Installeres med `win-build/installer-v20.ps1`, som også laver næste aftenfil (Strip = det nye valg, Back wall 0,375 og 0,625). Tjekket i Resolume (aften v_23): LED-knapperne rammer kun LED-udgangen, All off på lag 8 kun projektoren.
- 1.19.0 (29. dec., lavet på PC'en, installeret kl. 6.13 sammen med 1.18.0; de gamle ligger i `win-build/backup-plugins-v1.17`): ny effekt **LP Screen Off** (LPSO) til flash-knapper: Left off, Back wall off, Right off, All off (0 = normal, 1 = sort), blød Fade out/in. Testet i testværten (0 fejl, 0,08 ms ved 1080p) og på "Prøv plugins".
- Aftenfilen **aften v_15** (nyeste) = v_14 som gemt ved lukning 29. dec. kl. 6.12 plus LP Screen Off sidst på kompositionen (LED) og på lag 8 (projektor). v_14 er urørt. Lys-univers 8: kanal 121 = venstre, 122 = bagvæg, 123 = højre, 124 = projektor. Alle fire er målt i Resolume med rigtige Art-Net-signaler. Mangler: MIDI-knapperne fra laptoppen og de rigtige skærme.
- 1.18.0 (29. dec., lavet på PC'en, **installeret 29. dec. kl. 6.13** med Kenneths ja): ny effekt **LP Glide Out** (LPGO). DJ-billedet står på bagvæggen, og kanten glider ud ad sideskærmene. Testet i testværten (alle parametre i yderstillinger, 0 fejl; 0,21 ms ved 1080p), med rigtig dansevideo på 1440 × 216 og 1920 × 1200, og på "Prøv plugins" i browseren (32 indstillinger, 0 fejl). Prøvet kort på et klip i Resolume: kanten glider ud. Mangler: væggen og rigtigt kamera.
- 1.17.0 (28. dec., lavet på PC'en, installeret på PC'en 28. dec. kl. 13.30, de gamle ligger i `win-build/backup-plugins-v1.16`): LP Strings **Variation** (Mountains bevæger sig efter musikkens type), LP Wall Chase **Sound opens** og **Open on hit**, Offset vises som **Phase**, de 16 trin vises kun ved Custom, LP Room Mask **Exact number**, LP Mask Shapes **Fit to** (Whole room / Back wall). Alle nye står på 0 eller som før, så gamle klip ser ens ud. Testet i testværten (0 fejl, højst 1,4 ms ved 1080p) med lavet musik og på "Prøv plugins" i browseren. Også prøvet i Resolume 7.18.2: de 16 trin kommer frem ved Custom (steps), når klippet spiller, og skjules igen. Mangler: rigtig musik og væggen.
- Aftenfilen **aften v_12** (nyeste, lavet af `win-build/aften12.mjs` ud fra den gemte v_11, som er urørt): Variation på bjergene i kolonne 2, 49 og 50, Gas firkant (93) i bagvæggens format og roligere, kolonne 4 og 6 rent hvide (farven styres fra lagene; ild beholder altid sin egen farve efter Kenneths ønske), Audio = External på de sidste klip. Tjekket i Resolume: 1521 værdier og 94 af 94 kolonner med indhold, højst 42 % grafik.
- Aftenfilen **aften v_9** (95 kolonner) = v_8 (gemt kl. 22.09) plus Offset på knap 4 på de Wall Chase-klip, hvor knap 4 er ledig, og navnet Pattern chase på knap 8. Kolonne 15 og 20 har ingen ledig knap. Tjekket i Resolume: 1502 værdier, 93 af 93 kolonner med indhold, og knap 4 styrer Offset. Mangler rigtig musik og LED-væggen.

## Test på PC'en 24. dec. 2026 (Arena 7.18.2)
**Virker**
- Arena starter med v_3 uden at crashe, og alle 14 plugins bliver indlæst.
- LP Wall Chase og LP Flow Field ligger under kilder, LP Area Copy under effekter.
- De gamle looks i v_3 finder stadig deres plugins.

**Driller**
- Laget "Nytår" (lag 9) åbner med opacity 0 i v_3. Skru det op, ellers er alle looks usynlige.
- Loggen har én linje "Incorrect context used for context deactivation". Den var der også før de nye plugins og ser harmløs ud.

**Ikke testet**
- De tre nye plugins er ikke set med øjnene på Arenas udgang eller på LED-væggen. Lydstyring (Kick) er ikke prøvet med musik.
- LP Area Copy er ikke prøvet i den rigtige opsætning med projektoren.
- Looks i v_3 er ikke set igen med de nye DLL'er.

**De tre nye plugins, afprøvet samme aften**
- Alle tre kører i et klip i Arena uden crash og uden nye fejl i loggen. Alle indstillinger er prøvet: Wall Chase 93, Flow Field 93 og Area Copy 71 værdier.
- LP Flow Field er let: ingen målbar ekstra belastning på PC'ens RTX 2080 med 65.000 partikler og største punkter.
- I testværten ser billederne rigtige ud (Columns, Squares med Mix, partikler med og uden farve, kopi af bagvæggen til hele fladen). Tid pr. billede i 1080p med standardværdier: 0,30 / 0,24 / 0,08 ms.
- Styring via Arenas API: send hele effektlisten ved PUT, for Transform og den første effekt kan have samme id. Tøm feltet før en ny kilde lægges i, ellers svarer Arena ikke (gælder også de gamle plugins).

**Nattest 24.–25. dec. (v_5, 6 timer, 88 looks på skift, 20 sekunder hver)**
- 1.076 afspilninger uden crash, uden manglende svar og uden nye linjer i loggen.
- Hukommelse: 4.559 MB ved start, 4.740 MB efter første runde og 4.767 MB til sidst. Efter den første halve time voksede den kun ca. 4 MB i timen.
- RTX 2080: højst 46 grader. Den arbejdede typisk 32 % ved lav hastighed (825 af 2.100 MHz).
- Tungest, men stadig lette: kolonne 89 Flow: Søjlestrobe, 60 Fyrværkeri: I buerne, 25 Peak: Blå gasild. Forskellen mellem looksene er lille.
- Ikke målt: billeder pr. sekund. Testen kørte uden musik, med slukket væg og ét look ad gangen.

**Backup:** `backup-2026-12-24` på PC'ens skrivebord (hele Extra Effects før udskiftningen + v_3).

## Kompositionen "Odeology nytår 2026"
Ligger kun på computeren på stedet, ikke på GitHub. Originalen "Odeology 12_12_26v3" må aldrig ændres.

| Fil | Indhold |
|---|---|
| Odeology nytår 2026 / v_1 | Kopi af originalen + decket "Nytår" med 12 looks |
| v_2 | 34 looks (22 nye) |
| v_3 | 33 nye looks (Wire Room, buer, masker, fyrværkeri, ild), alle tilpasset væggen. Kenneth har selv flyttet og slettet nogle klip, så kolonnenavnene 57–67 passer ikke længere med klippene, og 65–67 er tomme |
| v_4 | Kolonne 1–67 som i v_3 + 24 nye looks med de nye plugins: 68–76 Kabinet, 77–81 Søjler, 82–89 Flow, 90–91 Spejl |
| **v_5** | Som v_4, men navnene på kolonne 57–63 passer nu til klippene. 65–67 er tomme og uden navn |
| **v_6** | v_5 som gemt 25. dec. kl. 18.43 + 16 nye LP Flow Field-looks i **lag 8**, kolonne 1-9 og 13-19 (10-12 er nedtælling/ur og er ikke rørt). Filen er skrevet direkte af chatten og åbner fint i Arena, og Kenneth har spillet alle 16 klip. Starter man en hel kolonne, kommer Flow-klippet oven i det gamle look |
| **v_7** | Kenneths v_6 som gemt 25. dec. kl. 19.26 + 10 nye looks i **lag 8**, kolonne 20-23 og 25-30: seks LP Kick Rider og fire med LP Arc Turns nye Turn by. Skrevet direkte af chatten, ikke åbnet i Resolume endnu |
| v_8 | v_7 + Kenneths ændringer i v_5 fra 25. dec. kl. 19.13: looksene i kolonne 1-4 ligger i lag 1, Wire Room i lag 2 og Hvid storm som maske i lag 4. Lag 1-3 står på Add og lag 4 på Mask (før Difference og Darken). Det gælder alle decks, så "Odeology 19/04" og "Patterns" ser også anderledes ud. Skrevet af chatten. Åbnet i Resolume og gemt igen af Kenneth 25. dec. kl. 20.00 og 20.31 (nogle Flow-klip er flyttet til lag 3) |
| v_9 | v_8 som Kenneth gemte 25. dec. kl. 21.47 + 16 scener i kolonne 93-108 i Nytår-dækket: 5 rolige, 5 groove, 6 peak. Visuals i lag 1-3 (Add), masker i lag 4-5 (Mask), højst to farver pr. scene. Ét klik på kolonnen starter hele scenen. Ingen gamle klip er ændret. Faderne: lag 1 helt oppe, lag 2-5 i midten; på lag 2 og op betyder midten begge lag for fuld styrke, helt oppe kun det øverste. Alle scener er spillet i Resolume. Gemt af Kenneth 25. dec. kl. 22.34: scenerne er flyttet til lag 1-5 i kolonne 13-28 |
| v_10 | v_9 som Kenneth gemte 25. dec. kl. 22.34. 13 af de 16 scener i kolonne 13-28 (lag 1-5) er lavet langsommere og blødere; Peak 2, 3 og 4 (kolonne 24-26) er ikke rørt. 16 nye scener i kolonne 94-109: Gasild 1-4, Lanterne 1-3, Rum 1-4, Ild 1, Diamant 1-2, Glitch 1 og Scanner 1, bygget ud fra de looks Kenneth gav flest point. Intet andet er ændret, og faderne står som Kenneth gemte dem (lag 1-5 nede). Alle ændrede og nye scener er spillet i Resolume |
| v_11 | v_10 som Kenneth gemte 25. dec. kl. 22.47 + rigtige thumbnails på de 71 klip fra chatten, der manglede dem (win-build/thumbs.mjs lægger dem i filen som EmbeddedThumbnail). Intet andet er ændret |
| v_12 | v_11 som Kenneth gemte 25. dec. kl. 23.23. Alle kolonner i Nytår-decket hedder nu kun deres tal (navn `#`, så tallet følger med). Kolonne 110 er en kopi af 11 med to stråler. 12 nye mørke, minimale scener i 111-122 (buer med Flow Field som maske, ildkanter, rum), alle med thumbnails. Kolonne 1-109 er ellers urørt |
| **v_13 (nyeste)** | v_12 som Kenneth gemte 26. dec. kl. 00.36 (kolonnerne er flyttet om af Kenneth, så gamle numre 94-122 gælder ikke). Add Subtract costum med R/G/B på alle ni lag (Link 6-8, område -1 til 0). Samme knapper på alle klip: 1-4 bløde, 5 form, 6 farve, 7 tempo, 8 kant (EdgeDetection, 0 fra start) eller mønster. Bagvæggen er centreret i 1, 11 og 47. Firkanterne i 29 passer til modulerne: videoen har 18 felter på tværs, Scale W 67,5 %, X -144, og ét LP Area Copy flytter 504-864 til bagvæggen og 72-288 til højre side; 29 har to vinduer i højden (Scale H 101,25 %), 80 har tre (67,5 %, Y 36). Nye scener i 60-81, ét billede og én maske. Gamle klip på lag 8-9 er flyttet 80 kolonner frem (82-190). Alle andre værdier er uændrede |

## Faste ønsker
- LP Wire Room står altid på **Back wall + side columns**, bagvæggens kanter 0,375 og 0,625.
- Strobe, Glitch, Beams og kolonnemasker bruger **4 + 5 + 4 modules**.
- Gem hver god opdatering som en ny version. Overskriv aldrig en ældre.
- Ikke flere nytårs- eller nedtællingslooks. Hellere Wire Room, buer, masker, fyrværkeri, ild og blandinger.

## Mangler
- Åbn v_8, og tjek de 10 nye klip i lag 8. Prøv LP Kick Rider, Line thickness, Arc Turns nye Turn by og Motion.
- v_4: alle 24 nye looks er afspillet i Arena uden fejl, og billederne er set i testværten. De mangler at blive set på LED-væggen og med musik.
- LP Area Copy: sæt områderne op i kompositionen med projektoren (fx 1920 × 1296 med LED-striben øverst) og gem en preset. Til nytår er Layer Router-klip i en projektor-gruppe den sikre løsning; Area Copy er en bonus.
- Looks og væg-layout er set på Arenas udgang, men ikke bedømt på selve LED-væggen.
- Grenen `vaeg-layout-halve-soejler` (skabeloner og LED-værktøjer til samme væg) er ikke lagt ind i `main`.
