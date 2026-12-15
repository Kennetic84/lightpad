# Lightpad

A touch light instrument: play GPU effects with your fingers on a touch screen and send the result as **Art-Net** or **sACN** straight to LED pixels and fixtures – or as video over NDI (directly or via OBS) to grandMA3 and media servers.

![Lightpad](docs/screenshot.jpg)

Runs in the browser (Chrome/Edge recommended). No build step, no npm packages. The bridge only needs Node.js.

## Getting started

**Just playing (no DMX):** open `index.html` from a web server – e.g. GitHub Pages – or run the bridge (below) and go to `http://localhost:8090`.

**With Art-Net / sACN (Windows):**
1. Install [Node.js](https://nodejs.org) (LTS).
2. Double-click `start-lightpad.bat`. The browser opens `http://localhost:8090`.
3. Go to **Output** → turn on **Connect**. Pick Art-Net or sACN and a destination.
4. Go to **Patch** → set start universe/address for the LED pixels and, if you want, the three colour fixtures (HIGH/MID/LOW).

The first time, Windows Firewall asks whether Node may use the network – allow it on *private* networks (otherwise Art-Net/sACN can't get out).

**Lighting network (2.x / 10.x):** broadcast `255.255.255.255` only leaves through the computer's default network card. Use the node's/desk's IP as destination instead, or start the bridge with `--iface <your IP on the lighting network>` and type `broadcast` as destination.

macOS/Linux: `./start-lightpad.sh`. Several network cards: `node bridge/bridge.js --iface 2.0.0.10` (IP of the lighting network card).

**Kiosk (full screen without browser frame):** `chrome --kiosk http://localhost:8090` – or press F11.

Touch screen on another computer/tablet? Open `http://<pc-ip>:8090` on it – the bridge prints the addresses when it starts.

## Pages

| Page | What |
|---|---|
| **Play** | The stage (touch for light), 7 faders, 6 layers, effect library, mirror/kaleido, latch, wrap, auto, loop, 8 scenes |
| **Colour** | 20 palettes + your own. Everything is coloured by LOW / MID / HIGH, so a palette change recolours the whole library |
| **Patch** | LED pixel patch (order RGB/GRB/RGBW…, snake/rows/columns, gamma) + extra pixel groups (each its own area of the picture: LED bars, tape, panels) + 3 colour fixtures (RGB, RGBW, RGBA, CMY, 16-bit, Dim+RGB …) + DMX monitor |
| **Output** | Resolution, LED grid (columns × rows), LED preview, test pattern, output window for OBS/NDI, bridge connection, NDI, fade times |
| **Input** | Control from desk (14 channels), tempo source (tap, desk or microphone), MIDI, sound |

## Playing

- **Faders:** Master, Size, Heat (pushes towards the HIGH colour), Trails, Flow, Speed, Density. **Each layer has its own** Size/Heat/Trails/Flow/Speed/Density – pick a layer and the faders show and change only that layer. Only Master is shared. Double-tap = default.
- Faders are renamed after the effect on the selected layer (e.g. *Thickness*, *Turn*, *Growth*). Faders an effect doesn't use turn grey with "—". On effects that don't use Speed, Speed becomes **Pulse**: how hard the beat flash hits (all the way down = no pulse).
- Faders glide for a moment and time is integrated continuously, so Speed and Flow can be turned live without the picture jumping.
- **Layers:** up to 6 on top of each other. Tap a layer to pick it, tap an effect to put it in. ADD/SCREEN/MAX/MASK blending. **HOLD** = the layer only shows while a finger touches. Double-tap the name to clear the layer.
- **Safety:** with no fingers the output fades to black (fade times under Output). **Latch** keeps the light on after you let go. **Blackout** (key `B`).
- **Tempo:** Tap (or space bar), Sync, ½, ×2, nudge ‹ ›. Effects in the *Beat* category are locked to the tempo.
- **Live / Preview** (button at the top, key O): in Preview you can play and adjust on screen while DMX, NDI and the output view stay black.
- **Wide formats:** pick e.g. 2880 × 432 or type your own resolution under Output – the stage then runs across the whole top with the controls below.
- **Bump:** hold *Low / Mid / High / White* (or keys Q W E R) for full colour over the whole picture.
- **Auto:** virtual fingers (1–3, set by Density) moving in time – the button next to it picks the speed: Very calm, Calm (default), Medium or Wild. **Auto + Latch:** Auto takes over the points you let go of and drifts them calmly from exactly where you left them. Touch again and your fingers win; let go and Auto takes over the new points. Old points keep moving while they fade out.
- **Wrap:** the left and right edges connect (sideways only) – what leaves one side comes in on the other (fingers near an edge are also drawn on the opposite side). Without Wrap, Auto bounces off the edge instead of getting stuck.
- **Loop:** press *Loop*, play for 1–16 beats (tap the length to change it), and the movement plays back in time while you play on top. Press again to stop.
- **Scenes:** the buttons get a small picture of the scene. 8 ready-made scenes are included. Press *Save* and then a number. Press a number to recall (keys `1`–`8`). Each layer keeps its own faders; Master is never touched by scenes.
- With Latch on and nothing lit, picking a new effect starts it right away from the middle.
- **Every effect remembers its own faders** from last time you used it. **↺** (top right of the faders) resets the selected effect to its defaults.

## Effects

![All effects](docs/effects.jpg)

- **Touch:** Glow, Rings, Beams, Horizon, Cross, Spot, Lightning, Chain, Polygon, Orbit, Starburst, Spiral, Tunnel, Magnet, Smoke, Fire, Aurora, Cells, Touch plasma, Comet, Ripple, Lasers, Beam fan, Halo, Warp grid
- **Beat:** Shockwave, Kick, Pulse, Chase, Bounce, Wipe, Steps, Strobe (safe: max 10 Hz), Strobe (hard: 1–25 Hz, alternates High/Mid – turn one down to strobe against black), EQ bars, Ping-pong, Radar sweep, Quad flash, Breathe, Square/Triangle/Hexagon/Diamond/Star ripple and Shape mix (shapes growing out of your fingers – Spacing, Turn, Growth, Count)
- **Pixel:** Sparkle, Rain (up to ~165 columns; Flow = rain only around each finger), Blocks, Checker, Scanner, Noise grid, Starfield, Pixel walk, Halftone, Glitch, Mosaic
- **Wash:** Gradient, Waves, Liquid, Kaleido plasma, Clouds, Prism, Solid, Split, Caustics, Moiré, Sunrise
- **Image:** Text (scrolling text – tap the effect again to type), Image/video (logo, photo or video loop – Heat goes from original colours to the palette, Size zooms, Density tiles), Image spot (the image seen through your fingers). Tap the effect again to change file.

![The techno bank in wide format](docs/techno.jpg)

- **Techno** (runs by itself on the beat): Tunnel, Circle waves, Blobs, Laser scan, Glitch blocks, Pulse grid, Wave bars, Truchet, Speed lines, Hex pulse, Dot wave, plus dark techno: Dark beam, Pulse in the dark, Static, Industrial, Smoke beams, Ridgelines, Machine, Eye, Squares (mostly black, in the palette colours). Fingers join in: their own rings, blobs and hex waves where you touch, lasers aim at you, bars get pushed – hold for more.
- **Laser** (thin lines on black, made for a projector): Scanner Sweep, Target Pulse ● ■ ▲ (a new shape from the middle on every beat, growing past the edge – Thickness / Turn / Growth / Pulses), Laser Burst, Tunnel Spiral, Waveform Runner (sine → triangle → square), BlingBling ● ■ ▲ ⬢ Random (grid where shapes zoom 1 → 0 over 2 bars; Cell phase starts every cell on its own beat).
- **Odeology** (the owl from the Odeology logo as laser lines): one owl per finger, right where it lands; with no fingers one owl runs in the middle. Owl tap, Owl grow, Owl shrink, Owl ripple, Owl draw (a laser pen draws the owl), Owl pulse, Owl explode, Owl grid, Owl scan, Owl glitch.
- **Grid** (for mapping lamps): cells edge to edge – map one lamp per cell in your lighting software (via Art-Net/sACN or NDI). Patterns: Chase, Snake, Wave, Rings, Random. Faders: **Columns / Rows** (side by side, 1–16 each, middle = 8 × 8), **Amount** (down: only a few cells lit; up: almost all lit), **Phase** (down: strict chase; up: every cell on its own beat), **Fade** (hard pop → soft fades). Touch a cell to light it. Tip: turn Trails all the way down.
- **Event:** New Year countdown – counts down to midnight on the computer's clock (`1:44:57` → `12:30` → the last minute in big seconds; the last ten punch in with a ring). At 00:00 a white flash, a salvo of golden fireworks across the whole width, then *2027* and *HAPPY NEW YEAR* take turns while fireworks keep going. Touch = a firework where you touch. Size = text size, Heat = gold → palette colours, Flow = shine, Density = fireworks and glitter. **Rehearsal:** tap the effect again and pick a time (e.g. 23:59:30) – the countdown runs from there. Rehearsal is never saved: *Real time* or a reload puts it back on the real clock (the layer says *REHEARSAL* while it's on).
- **Two-shot** (one look while you hold, another when you let go): Nova, Lift, Thunderclap. The longer you hold, the bigger the release.
- **Shapes:** one shape per finger (3–8 corners) turning and pulsing on the beat.
- **Sim:** Fluid (real fluid simulation), Particles (65,000 GPU particles)

**Your own effects (no coding):** Custom tab → **+ New effect** → *Copy prompt for Claude*, describe the effect, paste Claude's JSON answer back and press *Add effect*. Saved in the browser; share them as .json files (*Load file…*). The prompt is in `docs/make-an-effect-prompt.txt`.

New built-in effect: add an object in `js/effects.js` with a GLSL function `vec3 fx(vec2 uv)`. Helpers: `pal(t)`, `tp(i)`, `tamt(i)`, `nearest(p)`, `nearX/nearY`, `tcenter()`, `kick(k)`, `gPh()/gKick(k)` (Growth clock), `noise`, `fbm`, `T` (time), `FT`/`F1` (integrated Flow), `A` (aspect).

## Sound

- **Sound on the faders:** tap **♪** under a fader – it lights up and the music drives that fader on the selected layer. A thin blue line in the fader shows where the sound has it right now. The fader is the ceiling: Master at 50 % means full sound gives 50 %. Each layer remembers its own ♪.
- Start the microphone under **Input**. **Depth** sets how far down it goes in quiet parts.
- **Microphone as tempo source** follows the music gently: tempo is only taken from a steady beat and the phase is nudged softly, so talking or noise can't make the picture jump. For shows, feed sound from the mixer into a sound card instead of using a room mic.

## Control from desk (14 channels)

Turn it on under **Input**, pick protocol, universe and start address. Patch a 14-channel generic fixture on your desk.

| Channel | Function |
|---|---|
| 1 | Master |
| 2 | Effect on layer 1 (0–255 spread over the library) |
| 3 | Palette |
| 4–9 | Size, Heat, Trails, Flow, Speed, Density |
| 10 | Mirror: 0–50 off, 51–101 sides, 102–152 top/bottom, 153–203 quad, 204–255 kaleido |
| 11 | BPM = value + 60 (when tempo source is *Desk*) |
| 12 | Tempo sync (rising edge above 127) |
| 13 | Latch – output without touch (> 127) |
| 14 | Blackout (> 127) |

**Priority:** *Touch first* = the desk only changes a value when its channel changes (LTP). *Desk first* = the desk locks the values.

## MIDI and backup

- **MIDI** (Input page, Chrome/Edge): press *Start MIDI*, then *Learn* next to a function and move a knob. Faders, Tap, Sync, Blackout, Latch, Loop, scenes 1–8 and layers on/off can be mapped. Works with APC, Launchpad, nanoKONTROL etc.
- **Backup** (Output page): copy all settings as text and paste them on another machine.

## Safety

- With no fingers the output fades to black. Lightpad only sends light while you play.
- Strobe is limited to max 10 Hz whatever the tempo.
- When you close the app the bridge ends cleanly: sACN sends *Stream Terminated*, Art-Net sends a black frame.
- Faders never jump when touched (relative drag). Double-tap = default.
- If the graphics card drops out, the app restarts itself with all settings.

## Tablet + PC (remote)

Play on an iPad/tablet while the PC sends the light:
1. Start the bridge on the PC. Open `http://localhost:8090` on the PC → **Output** → *Connect* + *Remote: Receive touch*.
2. Open `http://<pc-ip>:8090` on the tablet (same network) → **Output** → *Connect* + *Play from here*.
Fingers, layers, faders, palette and tempo follow. On each layer you can pick **BOTH / PC / IPAD** – e.g. the iPad drives Fluid and the PC drives Mosaic – and the tablet automatically takes the PC's format. Only the PC sends DMX.

## NDI (grandMA3, media servers)

**Directly from the bridge (recommended):**
1. Install **NDI Tools** (or NDI Runtime) from ndi.video.
2. Double-click `install-ndi.bat` once (runs `npm install grandi` – needs Node.js 20.19.5+ and internet).
3. Start Lightpad, go to **Output** → *Connect* → **Send NDI**. Pick source name, resolution and frames/sec.
4. The source shows up as `<PC name> (Lightpad)` on the grandMA3/media server. With **LED blocks** on, the solid-colour blocks are sent.

The status is shown under the switch (frames sent / dropped). The bridge would rather drop a frame than build up delay.

**Via OBS (no extra install):**
1. Run the bridge and Lightpad as usual (Connect on).
2. In [OBS](https://obsproject.com): add a **Browser Source** with `http://localhost:8090/?output` at the same resolution as Lightpad (e.g. 1280×720).
3. Turn on NDI output in OBS (DistroAV plugin) and pick the source on the grandMA3.

`?output` is a clean view without buttons that mirrors everything you play in the main window via the bridge. It doesn't send DMX itself. Turn on **Show LED blocks** if the desk pixel-maps, so each cell is a solid block.

Without the bridge: **Output → Open clean output window** and use *Window Capture* in OBS.

More: [docs/opsaetning-paa-pult.md](docs/opsaetning-paa-pult.md) – checklist for network, pixels, merge and desk control (Danish).

## Files

```
index.html, css/app.css      UI
js/engine.js                 WebGL2: layers, per-layer clocks, trails, mirror, grid sampling
js/effects.js, js/glsl.js    effect library + shared shader code
js/sims.js                   fluid + particles
js/dmx.js                    pixel/fixture patch → DMX universes, control fixture
js/touch.js, js/tempo.js     multitouch, tempo, microphone beat
bridge/bridge.js             Node: web server + WebSocket + Art-Net/sACN in and out + NDI (no dependencies)
tests/                       DMX packet tests (node tests/run.js)
```

## Requirements

- Browser with WebGL2 (Chrome, Edge, Firefox, Safari 15+). Fluid/Particles need float render targets (all recent GPUs).
- Node.js 18+ for the bridge.
