# Resolume – status 24. dec. 2026

Kort overblik, så en ny chat kan arbejde videre uden at gå baglæns. **24. dec. 2026:** grenen vaeg-layout-plugins er lagt ind i **main** – arbejd videre på main fra nu af. **Fast regel:** begge sider (chatten og Claude Code på PC'en) læser denne fil først og opdaterer den + pusher til sidst – se `CLAUDE.md`. Læs også `ffgl/README.md` og `CHANGELOG.md`.

## Plugins
- 14 LP-plugins, kilde i `ffgl/src`. GitHub bygger selv DLL'erne til `ffgl/dist`, når kilden ændres.
- Nyeste ændring (1.10.14): **Wall layout** i LP Strobe, LP Column Glitch, LP Beams og LP Mask Shapes, så søjlerne rammer LED-væggens 13 modulsøjler (4 + 5 + 4). Positionerne står i `ffgl/README.md`.
- Computeren på stedet kører denne udgave af de fire plugins (bygget lokalt af samme kilde).
- Gemte kompositioner bruger parametrenes navne: omdøb eller fjern ikke parametre, og tilføj nye til sidst.

- 1.10.15: ny kilde **LP Wall Chase** (LPWC) lavet i chatten – chaser til væggen: Columns/Squares (ét kabinet), Back wall Off/One/Five slices, Shape inkl. Mix. Testet i testværten på 1440 × 216, ikke i Resolume endnu. Skærmbilleder: `assets/wall-chase.png`.
- 1.10.15: ny kilde **LP Flow Field** (LPFF) lavet i chatten – partikler i flow-felt (Mutek-look), burst/gather/swirl/scatter på slaget. Testet i testværten, ikke i Resolume endnu. Ikke med på "Prøv plugins" (kræver float-teksturer og punkter). Skærmbilleder: `assets/flow-field.png`.
- 1.10.15: ny effekt **LP Area Copy** (LPAC) lavet i chatten – kopierer et område (fx bagvæggen) til et andet (fx projektoren) med fader; to kopier A/B. Testet i testværten på en 1920 × 1296-komposition. Skærmbilleder: `assets/area-copy.png`.

## Kompositionen "Odeology nytår 2026"
Ligger kun på computeren på stedet, ikke på GitHub. Originalen "Odeology 12_12_26v3" må aldrig ændres.

| Fil | Indhold |
|---|---|
| Odeology nytår 2026 / v_1 | Kopi af originalen + decket "Nytår" med 12 looks |
| v_2 | 34 looks (22 nye) |
| **v_3 (nyeste)** | 67 kolonner: 33 nye looks (35–44 Wire Room, 45–52 buer, 53–58 masker, 59–63 fyrværkeri, 64–67 ild), og alle looks tilpasset væggen |

## Faste ønsker
- LP Wire Room står altid på **Back wall + side columns**, bagvæggens kanter 0,375 og 0,625.
- Strobe, Glitch, Beams og kolonnemasker bruger **4 + 5 + 4 modules**.
- Gem hver god opdatering som en ny version. Overskriv aldrig en ældre.
- Ikke flere nytårs- eller nedtællingslooks. Hellere Wire Room, buer, masker, fyrværkeri, ild og blandinger.

## Mangler
- LP Flow Field: prøv den i Resolume – især hvor tung den er med Particles helt oppe (65.000 punkter).
- LP Area Copy: sæt områderne op i kompositionen med projektoren (fx 1920 × 1296 med LED-striben øverst) og gem en preset. Til nytår er Layer Router-klip i en projektor-gruppe den sikre løsning; Area Copy er en bonus.
- LP Wall Chase: prøv den i Resolume på PC'en, og lav et par looks i kompositionen (ny version, v_4), hvor hvert kabinet fader ind og ud med sin egen effekt: Wall Chase (Squares, Background Transparent eller som maske-lag) over fx ild, buer, Wire Room eller Mask Shapes.
- Looks og væg-layout er set på Arenas udgang, men ikke bedømt på selve LED-væggen.
- Grenen `vaeg-layout-halve-soejler` (skabeloner og LED-værktøjer til samme væg) er ikke lagt ind i `main`.
