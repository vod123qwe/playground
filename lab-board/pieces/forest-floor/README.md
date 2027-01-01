# Forest Floor

Dry beech leaves to sweep aside with the hand, in the browser. The lighter sister of `sciolka` (ray traced, desktop only).

- `index.html`, `main.js`: the page, the hand, the camera, the panel. `?thumb=1` is the tile (the hand sweeps without pressing), `?demo=1` sweeps by itself, `?bare` has no controls, `?leaves=3000|4500|6000|9000`, `?cam=az,el,d`.
- `physics.js`: the leaves on the graphics card. 32 points a leaf, 420 steps a second, only leaves near something that moves are worked out, the rest sleep.
- `engine.js`: what is drawn and in what order. At rest it gathers 48 frames into one clean picture and then draws nothing.
- `shaders.js`: all WGSL. Surfaces, sun shadow (soft), light between the leaves (half size, from the screen), frames gathered, motion blur, lens blur, tone.
- `assets`: made by `sciolka/eksport_web.py`, not by hand. `still.jpg` is shown where there is no WebGPU.

One unit is 10 cm, y is up, the sun and the tone are the desktop's.

Checks: `node tools/check.mjs <folder> [desk|phone|none]` (real input), `node tools/speed.mjs [w] [h] [dpr]` (frames a second for every amount), `tools/test.js` with `python tools/receive.py <folder>` (pictures and timings from inside the page, also in a hidden window).

Rules learned here:
- Measure in a real Edge window. A hidden browser pane holds back a WebGPU page to about 12 frames a second although the card needs 3 ms.
- Another program on the card (Blender, Godot, a test of another session) makes every time here three to five times longer. Look at `nvidia-smi` first.
- A new thing that leaves must not pass through belongs in the collision heights of the exporter, not only in the picture.
