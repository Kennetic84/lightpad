# Lightpad plugins for Resolume (FFGL)

Two video effects for Resolume Arena/Avenue 7.3+ (Windows, 64-bit):

- **LP Fire** – whatever moves, shines or has an edge in the clip catches fire. Flames rise, flicker and cool off into tongues.
- **LP Fireworks** – fireworks go off where the clip moves (or shines), in the clip's own colours or gold, with trails and gravity like Lightpad's New Year effect.

## Install
Copy `dist/LPFire.dll` and `dist/LPFireworks.dll` to `Documents\Resolume Arena\Extra Effects` (make the folder if it isn't there) and restart Resolume. They show up under Effects as **LP Fire** and **LP Fireworks**.

## Build
The plugins are built automatically by GitHub Actions (`.github/workflows/ffgl.yml`) with the Resolume FFGL SDK whenever `ffgl/src` changes; the DLLs land in `ffgl/dist`.
