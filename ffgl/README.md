# Lightpad plugins for Resolume (FFGL)

Two video effects for Resolume Arena/Avenue 7.3+ (Windows, 64-bit):

- **LP Fire** – whatever moves, shines or has an edge in the clip catches fire. Flames rise, flicker and cool off into tongues.
- **LP Fireworks** – fireworks go off where the clip moves (or shines), in the clip's own colours or gold, with trails and gravity like Lightpad's New Year effect.

## Install
Copy `dist/LPFire.dll` and `dist/LPFireworks.dll` to `Documents\Resolume Arena\Extra Effects` (make the folder if it isn't there) and restart Resolume. They show up under Effects as **LP Fire** and **LP Fireworks**.

## Build
The plugins are built automatically by GitHub Actions (`.github/workflows/ffgl.yml`) with the Resolume FFGL SDK whenever `ffgl/src` changes; the DLLs land in `ffgl/dist`.

## The LED wall (4 + 5 + 4 modules)

The composition is 1440 x 216. The wall has 13 module columns, each 72 px wide, at x = 0, 144, 288, 432 | 540, 612, 684,
756, 828 | 936, 1080, 1224, 1368: four a side with one module's gap between them, half a module's gap, and five close
together in the middle. 20 even columns fit the sides but land half a module off in the middle.

- **Wall layout** (Strobe, Column Glitch, Beams, Mask Shapes; default *Even columns*): *4 + 5 + 4
  modules* uses the real positions. The GLSL is `lp::GLSL_WALL` in LPCommon.h (`wallX`, `wallAt`, `wallNear`). In a gap
  Strobe stays dark (except in mode All) and Glitch leaves the clip alone. Mask Shapes uses it only when Columns is on.
- **LP Wall Chase** (source, LPWC) is made for this wall only: its pieces are the 4 + 4 side columns and the back wall
  (.375–.625, off / one slice / five slices); Squares splits each column in three (one 1.2 m cabinet, 72 x 72 px).
  *Pattern chase* is only the shown name; the parameter is still saved as "Chase pattern". *Phase* (saved as "Offset") gives each piece its
  own delay inside the hit, rounded to quarter beats; Random keeps the lit pieces in slots, so the number on is constant.
- **LP Kick Rider** (source, LPKR): up to 3 light trails (24 segments each) moved on the CPU, turned 90 degrees on each hit;
  the shader finds the floor and the standing light walls per pixel (ray against the floor and each segment's plane).
- **LP Fire 2** (effect, LPF2): a small fluid simulation (curl, velocity, divergence, 22 pressure steps, gradient) carries heat and
  smoke; embers are points in a float texture. Its colours are `GLSL_FIRE` in LPCommon.h.
- **LP Strings** (source, LPSG): the heights of up to 64 strings are drawn once per pixel column into a small R32F texture (HFS), the
  picture only looks them up. `lp::Bands` (96 bands here, each against its own loudest moment) pulls 96 damped springs; their last 4 s
  are kept in a texture, so strings further back show the sound a moment later (Echo). Sixteen extra texels per line hold what *Variation* has
  heard: four hills (place, width, height), how much bass and treble, and whether the kick is gone.
- **LP Room EQ** (source, LPEQ): 13 x 1-8 bars, mirrored round the middle, so there are exactly as many bands as the wall shows.
- **LP Line Draw** (effect, LPLD) and **LP Grunge** (effect, LPGR) work on any size.
- **LP Room Mask** (effect, LPRM): one number per pixel (when does this spot open?), compared with Size; the module masks use `wallNear`/`wallX`.
- **LP Glide Out** (effect, LPGO): the light at both edges of the back wall is kept as columns in a 1024 wide ring texture. A column's number is the
  distance the glide had come, not the time, so Speed only changes what comes next. The strip is the whole picture, or x 240-1680, y 492-708 of 1920 x 1200.
- **LP Screen Off** (effect, LPSO): four controls that turn the left side, the back wall, the right side or everything black, with a soft fade
  of its own. Made for flash buttons over DMX or MIDI (0 = as usual, 1 = black). Same strip rules as LP Glide Out.
- **LP Flow Field** (source, LPFF): 256 x 256 particles in an RGBA32F state texture, moved by the curl of 3D value noise,
  drawn as GL_POINTS (gl_VertexID + texelFetch, an empty VAO) into an RGBA16F trail buffer that fades each frame.
- **LP Wire Room** on this wall: Layout *Back wall + side columns*, back wall edges .375 and .625.
- Parameter names: at most 16 characters, Resolume cuts off the rest.
- Add new parameters last, right before `P_COUNT`, and keep the old look as the default: saved compositions depend on it.

## Kick detection (Strobe, Beams, Column Glitch)

Each beat plugin registers an FFT buffer parameter ("Audio", 512 bins, `FF_USAGE_FFT`) that Resolume fills with the
audio spectrum. `lp::Kick` (LPCommon.h) looks at the lowest ~6 % of bins, measures the positive jump in energy from
frame to frame (spectral flux) and fires when it rises clearly above its running average (scale-independent, 0.14 s
hold-off). `lp::Trigger` turns that into the hit counter the shaders already use. The "Follow" option picks BPM, Kick,
or Kick with BPM taking over when no kick has come for a bar. Tested on synthetic 125 BPM spectra at different scales:
every kick caught, no hits on a sustained bass line.

## Try page

`try.html` runs the same shaders in the browser (phone too). After changing any shader, regenerate them:
`python3 ffgl/extract_shaders.py js/plugin-shaders.js` – and mirror any change in a plugin's C++ part in `js/try.js`.
