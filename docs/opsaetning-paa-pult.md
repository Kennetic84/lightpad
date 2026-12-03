# Lightpad sammen med en lyspult

En kort huskeliste. Lightpad er testet mod Art-Net/sACN-pakkeformatet, men ikke mod en bestemt pult endnu – tjek altid på rigtigt udstyr før et show.

## 1. Netværk
- Sæt PC'en på lysnettet (typisk 2.x.x.x eller 10.x.x.x) med fast IP.
- Start bridgen: `start-lightpad.bat` (eller `--iface <din IP på lysnettet>` hvis PC'en har flere netkort).
- Output → **Forbind**. Under destination: tryk på broadcast-knappen for lysnettet, eller skriv IP'en på noden/pulten.

## 2. Pixels direkte til LED (uden om pulten)
- Patch → LED-pixels: start-univers/-adresse, farverækkefølge (fx GRB for WS2812-tape) og kabelføring (slange/rækker).
- Output → LED-preview viser præcis hvad hver pixel får. **Testbillede** hjælper med at finde rækkefølge og retning.
- Flere barer/paneler: Patch → **Ekstra pixel-grupper** – hver gruppe sampler sit eget område af billedet.

## 3. Lightpad gennem pulten (pulten merger)
- Lad Lightpad sende på universer, pulten lytter på (Art-Net eller sACN input), og lad pulten merge (HTP/LTP) med sine egne cues.
- Med sACN kan pulten bruge **prioritet**: Lightpad sender prioritet 100.
- Når Lightpad lukkes, sender bridgen *Stream Terminated* (sACN) eller et sort billede (Art-Net), så intet bliver hængende tændt.

## 4. Pulten styrer Lightpad (14 kanaler)
- Input → **Kontrol fra pult**: vælg protokol, univers og adresse.
- På pulten: patch 14 generiske 8-bit-kanaler (fx 14 dimmere) på samme adresse. Kanaltabellen står på Input-siden og i README.
- *Touch først* = pulten ændrer kun noget når en kanal flytter sig. *Pult først* = pulten låser værdierne (Master på kanal 1 = 0 betyder mørkt!).

## 5. Video/NDI til pult eller mediaserver
- OBS → Browser Source: `http://localhost:8090/?output` i samme opløsning som Lightpad → NDI-output (DistroAV-plugin).
- Pixel-mapper pulten videoen, så slå **LED-blokke** til, så hver celle sendes som en ensfarvet blok.
