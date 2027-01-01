# Forest Floor

Dry beech leaves to sweep aside with the hand, soil to dig and fill, wild strawberries to sow and pick, grass and moss, in the browser. The lighter sister of `sciolka` (ray traced, desktop only).

- `index.html`, `main.js`: the page, the hand, the camera, the panel. `?thumb=1` is the tile (the hand sweeps without pressing), `?demo=1` sweeps by itself, `?bare` has no controls, `?leaves=3000|4500|6000|9000`, `?cam=az,el,d`. `?tech=sleep|rest|wind`: one technique made visible, for the board's Techniques page.
- `physics.js`: the leaves on the graphics card. 32 points a leaf, 420 steps a second, only leaves near something that moves are worked out, the rest sleep.
- `engine.js`: what is drawn and in what order. At rest it gathers 48 frames into one clean picture and then draws nothing.
- `shaders.js`: all WGSL. Surfaces, sun shadow (soft), light between the leaves (half size, from the screen), frames gathered, motion blur, lens blur, tone.
- `earth.js`: the soil (keys 1 2 3: Sweep, Dig, Fill). A height map of 521 x 391 cells of 5 mm on the processor: firm soil stands steep, loose soil slides, dark above and brown below, wet when fresh. Clods carry the soil through the air and give it back where they land, so the heap is exactly the hole (`balance` must stay 0). Stones, moss, tufts and strawberries hold the soil around them. Pebbles and thin roots come to light, twigs tip into the hole.
- `plants.js`: the strawberries. A skeleton of damped springs on the processor, drawn as many small parts. Hold still 0.55 s on bare soil to sow (at most 14), ripe fruit snaps off when pulled, unripe slips out of the hand.
- `grass.js`: 88 tufts beside the moss. Every blade is bent in the vertex step, every tuft is one spring for the hand. The middle stays free for sweeping and sowing.
- `../../shared/techniques/wind.js`: the one wind, the same formula in JS and WGSL.
- The wind drops after 30 s without a person, so that the picture can rest. Any move brings it back.
- `assets`: made by `sciolka/eksport_web.py`, not by hand. `still.jpg` is shown where there is no WebGPU.

One unit is 10 cm, y is up, the sun and the tone are the desktop's.

Checks: `node tools/check.mjs <folder> [desk|phone|none]` (real input), `node tools/speed.mjs [w] [h] [dpr]` (frames a second for every amount), `tools/test.js` with `python tools/receive.py <folder>` (pictures and timings from inside the page, also in a hidden window), `tools/hand.js` (a strawberry from sowing to picking, mouse or touch), `tools/dig.js` (digging and filling, and the sums of soil), `tools/loop.js` + `tools/loop.py` (loops and thumbs of the techniques).

Rules learned here:
- Measure in a real Edge window. A hidden browser pane holds back a WebGPU page to about 12 frames a second although the card needs 3 ms.
- Another program on the card (Blender, Godot, a test of another session) makes every time here three to five times longer. Look at `nvidia-smi` first.
- When timing, keep the picture awake (`E.wake(true)` and a pointer event every frame), or the last number repeats for ever.
- Pictures one by one from a hidden pane take 3 s each. Gather raw frames in the page and send one file (`tools/loop.js`).
- More moss = more carpets in `KOBIERCE` in `sciolka/eksport_web.py`, then `eksport_web.py dane` and a higher `?v=` in `engine.js`.
- A new thing that leaves must not pass through belongs in the collision heights of the exporter, not only in the picture.
- Leaves wake only where the soil sinks below what they lay on (`felt`). Waking them on every change lets them climb out of soil that is poured on them.
- Soil that slides to single neighbours by a fixed limit makes pyramids. Use the true slope (across and along together), let tips crumble first.
- In WGSL anything with derivatives (`dpdx`) is worked out before an `if`, never inside.
- While digging the hand points at the surface as it was at the start (`ground0`), or the hole runs away from the pointer.
