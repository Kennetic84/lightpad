# Lightpad plugins for Resolume (FFGL)

Two video effects for Resolume Arena/Avenue 7.3+ (Windows, 64-bit):

- **LP Fire** – whatever moves, shines or has an edge in the clip catches fire. Flames rise, flicker and cool off into tongues.
- **LP Fireworks** – fireworks go off where the clip moves (or shines), in the clip's own colours or gold, with trails and gravity like Lightpad's New Year effect.

## Install
Copy `dist/LPFire.dll` and `dist/LPFireworks.dll` to `Documents\Resolume Arena\Extra Effects` (make the folder if it isn't there) and restart Resolume. They show up under Effects as **LP Fire** and **LP Fireworks**.

## Build
The plugins are built automatically by GitHub Actions (`.github/workflows/ffgl.yml`) with the Resolume FFGL SDK whenever `ffgl/src` changes; the DLLs land in `ffgl/dist`.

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
