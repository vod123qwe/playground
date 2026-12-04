# PHYSICS-NOTES.md: what we learned building the board physics

Written 02.12.2026 after the fix round on `phys.js` (Rapier 0.19.3). `PHYSICS.md` says what the rules are; this file says why, what broke, and how to test. Everything below was measured in headless Edge unless marked GUESS. Not tested: a real pad, a phone, Jarek's hands.

## 1. Decisions with reasons

**Nothing of the board stays inside a solid (`unsink`)**
- Decision: after every physics step, find the deepest overlap between a board collider and a static collider (AABB query, then `collider.contactCollider(other, 0)`), and move the body straight out along `point2 - point1`. Floor-like pushes only count above 6 mm, wall-like ones above 2 mm. The curved mesh counts only on its side faces. The ground counts only while flying or bailed.
- Why: the engine's own push-out is soft; a contact that starts mid-step has already gone in by `speed x step` (2 cm at 2.5 m/s). The collision event arrives one step late, so reacting to events is too slow.
- Evidence (max penetration, cm, 10 solids x 6 angles x 3 speeds, plus holds): before 3.2 at 4.5 m/s, 1.5 at 2.5 m/s, 5.3 at 7.5 m/s; after 0.8 / 0.3 / 1.2. Holding push and steering into a wall: 3.5 before, 0.6 after. Random play with pops: 3.3 before, about 1.5 after. Exceptions after: a bollard and a post bail (1.2 to 1.5 cm) and a pipe arc pressed by a crouching board (3.3 cm).
- Trade-off: costs about 0.1 ms per frame near solids (0.2 vs 0.11 ms on a desktop). A hand-made position change adds energy if it pushes up; it only runs on deep overlaps.

**Bail against a wall springs back; the push does not drive into a wall**
- Decision: a bail against a face keeps 80% of the speed along it and returns 30% of the speed into it. A ray along the heading (`wallAhead`) stops the push impulses when a wall is within the nose + 7 cm.
- Why: the old code set the velocity "into the thing" on bail, so the engine pushed it 2 to 3 cm in. Holding W against a face kept re-pressing it.
- Evidence: the 4.5 m/s head-on bail went from 2.1 cm deep to 0.14 cm; the rail bail now hops about 11 cm instead of 3 cm.
- Trade-off: `bounce` and `bounceKeep` are taste values (GUESS that 0.3 looks right; not judged by eye on a real run).

**CCD only in the air, a grind and a bail (kept from before)**
- Why: with CCD on, the board lost speed on curved ground (the previous agent measured half the height on the pipe). We did not re-test this; we kept the rule.

**Halfpipe as one trimesh including the flat bottom (was: two meshes beside a ground cuboid)**
- Decision: one closed polygon from the west deck over the west arc, the flat, the east arc to the east deck. `FIX_INTERNAL_EDGES` on.
- Why: at every entry to an arc the board lost about a tenth of its energy. Per-step logging showed single steps with 0.3 to 0.6 m²/s² lost, with a contact normal tilted 20 degrees at a position where the surface is flat. The arc mesh began as a zero-thickness sliver exactly on the ground cuboid; the wheel rim hit its tip. Facet count (48 to 384), a mesh dip (0 to 2 mm), restitution, solver iterations and step size made no difference; joining the meshes did.
- Evidence: coast from 10.4 m, 3.2 m/s, height above the flat: 39 to 42 cm before; the entry loss vanished in the step log; first peak 45 to 46 cm after the other fixes below (old kinematic code: 46 to 47).
- Trade-off: the flat bottom's top is now the mesh and the ground cuboid below it; both are coplanar. Rolling off the side of the mesh onto the ground is untested (GUESS: a small edge).

**Arc radius = height (0.9 m), vertical at the lip**
- Why: with R 1.1 and height 0.9 the wall leaves the lip at 79 degrees, so the board always flew about 0.9 m/s toward the deck and landed on it.
- Trade-off: this changes the drawn ramp and the `?phys=old` ride on it (old still runs: checked all five spots and an arc ride).

**Air pull toward the wall (`assist.airPull`) and drop-in (`assist.dropIn`)**
- Decision: remember the downhill direction of the last steep surface under the wheels for 0.2 s; an air that starts then is accelerated that way (12 m/s²) up to 0.4 m/s. A drop-in (ground 0.5 m ahead more than 1 m below the board) is pulled back to the wall.
- Why: even a vertical lip leaves the board with 1 to 1.4 m/s toward the deck because the wheels leave the wall while the board is still pitching over.
- Evidence (apex above the lip, landing): 5.4 m/s in: 1.23 m, lands in the arc at x 8.4; 6.0 m/s: 1.55 m, lands on the flat. Before: lands on the deck at 7.7 to 8.0. Air under about 20 cm still ends on the deck (by design).
- Trade-off: it is an assist, not physics (a rider's weight shift). Value 0.4 m/s was chosen so a 3 m ramp is landed on the wall, not the floor; 1.2 m/s (small ramp) dropped a 4.5 m air flat onto the floor and tipped the board over.

**Heading of an air is taken about the surface normal**
- Why: on a vertical wall the horizontal heading (`atan2(-fwd.z, fwd.x)`) is garbage, so the board spun 25 degrees about the wall normal in the air and landed sideways, drifting 3 m/s. Taking the heading in the frame of the surface fixed it.

**Deck and trucks nearly frictionless while riding (0.03), 0.45 in the air and bails**
- Why: the rider-weight impulse presses the board into the surface; a board touching a steep arc with its deck was held there by `friction x load`. Only the tyre model grips.
- Evidence: a board at rest on a 65 degree wall now slides back.

**Weight on the bolts: scaled by the normal's up component (min 0.25) and faded in from 0 to 0.6 m/s**
- Why: with only the friction fix the board still hung on a steep wall near rest (stuck at 68 cm on the arc, speed 0.01). Without any load it slid (verified by switching the load off in that state). Cause of the hold itself was not isolated (GUESS: the pressing direction from two wheel rays vs the real contact normal).

**Pumping model and its ceiling**
- Decision: gain per frame = `accel x max(floor, (v/refSpeed)^2) x (1 - v/vMax)^1.5` while crouching on the way down a slope steeper than 0.15. Rolling resistance speed term capped at 5 m/s (`rollMaxSpeed`), then air drag `a = 0.0045 v^2` everywhere, plus the 4% each landing already loses.
- Why: a constant 1.4 m/s² pump built a small pipe to 57 cm but, on a 3.3 m ramp, bottom speeds only decayed (8.4 to 7.9 to 6.9 per pass) because a pump was worth less than the losses. Worth-more-when-faster lets a big ramp build; the falloff and drag stop it.
- Evidence, small pipe (height above the flat, half-cycles): coast 46, 37, 31; constant crouch 45, 48, 50, 52, 53, 56, 57, 61. Vert ramp, pumping every descent and popping at each lip, air above the coping per pass: 0.66, 1.15, 1.70, 1.94, 2.07, 2.19, then 1.9 to 2.2 for 18 more passes (bottom speed about 9 m/s). Without pumping: never reaches the lip (bottom 6.1, 5.2, 4.4, ...). The plateau starts at pass 5 or 6.
- Trade-off: the ceiling comes from drag and landings, not from `vMax` (12 m/s is never reached: 9.3 m/s at the plateau). `vMax` is the hard backstop. Numbers were tuned on one script (see 3); a human with worse timing will plateau lower.

**Rolling resistance cut on slopes (`rollSlope`)**
- Why: needed 1 to 2 cm for the 46 cm target on the small pipe. Honest note: the engine still loses about 4% more than the old animation on a curve (board inertia; GUESS).

**Coping = a ledge along each lip**
- Decision: `rail(..., {ledge:true})`, nothing else. The existing `ledgeUnder` / `grindFor` work as on a curb.
- Evidence: on both lips and both directions 50-50, Nosegrind (nose lean) and 5-0 (tail lean, keyboard) work; the board must come within 0.05 to 0.3 m of the lip on the deck side.

**Rail entry window**
- Decision: a falling board within 0.2 m (plus 0.25 x half length x sin(angle)) of a bar, at most 5 cm above where the trucks sit, lands on the bar without touching it (`grinds.rail.catch`). Coming across the bar (travel more than about 66 degrees off) must still hit it and bails.
- Evidence (3.5 m/s, nominal lateral offset, step 0.1 m): the window is 0.3 to 0.4 m wide at 20 to 45 degrees; the catch centred it (before: 0 to +0.3, after: -0.1 to +0.2). The 0.2 m limit is the classifier (`grindFor` bails above 0.2 m), so the catch did not widen it. Results by angle: 20 to 45 50-50 (Crooked / Smith with a lean at 35 and 45, both sides); 52 Boardslide or 50-50; 60 Boardslide / Tailslide; 70 and 90 bail "across".

## 2. Gotchas

- `rb.setRotation` / `setTranslation` need `world.propagateModifiedBodyPositionsToColliders()` before any query on the colliders; without it `contactCollider` sees the old pose.
- `world.contactPair` and `contactDist` come from the narrowphase run at the START of the last step, so they lag one step. Use `collider.contactCollider(other, 0)` for the current pose. `contactDist` is negative for penetration.
- Collision `started` events for a board hitting a wall arrive after the overlap exists. A manifold normal's sign depends on handle order, not on argument order (both orders returned the same normal); we avoid it by using `point2 - point1`.
- `contactCollider(...).distance` is signed (negative = penetration); `point2 - point1` is the displacement that separates.
- `rb.applyImpulse` changes `linvel` immediately in this JS build (checked), so energy bookkeeping around impulses is possible.
- A closed trimesh that starts as a sliver exactly on another collider's surface gives knocks at the tip (see section 1). `FIX_INTERNAL_EDGES` does not help there.
- Energy accounting trap: `U = E_before - E_after` includes the rider-load impulse (about 0.011 m²/s² per step at 120 Hz), gravity's semi-implicit loss (half (g h)^2) and rolling resistance. We tried an "energy keeper" that gave back lost energy on curves; it was removed because the real cause was the seam, and because it also gave back legitimate losses. Do not retry without measuring those three first.
- `unsink` on the curved arcs held the board on a steep wall (it moved the body "out" along a direction that was partly up the slope). Fixed by excluding the curved mesh except its side faces.
- An inline `//` comment inserted into a one-line callback swallowed the rest of the line and broke the module (a known gotcha from the project memory; it happened again). Run `node --check --input-type=module < phys.js` after every edit.
- `PHYS_RESET` is `ph.resetRules()`; `ph.reset()` is the BOARD reset. Mixing them made several early numbers cumulative. Reload the page between measurements.
- The built-in browser freezes `requestAnimationFrame`; headless Edge over CDP does not. Under a virtual clock (see 3) screenshots need `onPickUp()` (freeze) and the real clock back.
- Placing a board overlapping a solid (a test artefact) is pushed out over about a second; discard such starts (penetration at placement > 5 mm).
- Pad flick for a pop needs the stick to go from low to below -0.7 in a few frames; releasing the stick too early catches the trick (flip rolled 1.2 turns when held 40 frames, landed when released at about 34 frames).
- The `pop` test line `else { ax = 0 }` kept firing after the first pop and silently switched the pump off for the rest of the run: scripts that "stop working" can be script bugs.

## 3. How we test physics (rerunnable)

Server `http://localhost:8804/lab-board/pieces/skate-tricks/?debug`; headless Edge `--remote-debugging-port=9491`; driver `cdp.mjs 9491 nav|eval|shot|size`. The scripts live in the session scratchpad (`sk/*.js`); re-create them from this description.

1. **Boot into play**: wait for `__skateGame.ready()`, dispatch `ArrowDown`, `Enter`, `Enter` on `document`, then `__skateGame.ui().close()`. `__skateGame.setSpot(name)`, `__skateGame.test.place(x, z, dir, v)` (heading vector is `(cos dir, -sin dir)`).
2. **Virtual clock**: replace `performance.now` with a counter and loop `G.update()` once per 1/60 s. It runs 3 s of play in a few ms. Put `D.frame()` around it and stop the real clock; restore `performance.now` only for screenshots.
3. **Fake pad**: override `navigator.getGamepads` with an object whose `axes` (left x/y, right x/y) and `buttons` you set. Keys: `test.keys.u/d/l/r`. Pop: right stick y 0.9 for 4 frames, then -0.95 for 6. Crouch: right stick y 0.95 held (`loadIn()` = (ry-0.1)/0.8).
4. **Penetration**: wrap `world.step` to read `contactDist` after each step, and after each frame call `propagateModifiedBodyPositionsToColliders`, `intersectionsWithShape` for each board collider (exclude the body), and `contactCollider(o, 0)`; keep the max of `-distance`. Report both.
5. **Wall matrix**: 10 solids, face point + outward normal + run-up; angle alpha from the normal; the board starts at `face - h * run / cos(alpha)` (for 90 degrees: 0.16 m off the face, parallel). 2.2 s per case. Also: hold push, steer left and right, push + steer, for 3.5 s while standing against the wall. 400 cases take about 6 min.
6. **Fuzz**: random start, random steering and pushes every 0.25 to 0.75 s, random pops, 20 s; log the first frame over 2 cm with state, contacts and the worst pair.
7. **Pipe**: `place(10.4, 0, 0, 3.2)`, height = max `y - geo.rest` over 9 s; with and without constant crouch. Peaks: local maxima above 0.3 m. Per-step energy: `ph.update(1/120, 0)` in a loop and log `v²/2 + g y`; look for single steps that drop more than 0.1 m²/s².
8. **Air out of the lip**: `place(10.4, 0, PI, v)` for v 4.8 to 6.0, print the first air's apex and where it lands.
9. **Grinds**: place the board so that its straight path crosses the bar at a nominal lateral offset and angle; pop 8 frames after the start; the landing distance is about 0.5 s x speed for the rail (1.8 m at 3.5 m/s). Sweep lateral offset (-0.4 to 0.4) and angle; read `test.state().grind`. Lean via keys for 5-0 / nosegrind.
10. **Vert ramp**: script drop-in, crouch when `vy < -0.3` on the wall, pop when `y > 2.95` and rising; record air above 3.3 m per air and the bottom speed. 80 s of play = 4800 frames, about 1 min of wall time.
11. **Timing**: call `ph.update(1/60, 0)` 600 times with the real clock: 0.11 to 0.22 ms per frame (2 steps) on a desktop. GUESS: 5 to 10 times that on a phone.
12. **Screenshots**: freeze with `ph.onPickUp()`, restore `performance.now`, set `window.__skate.camG` (tx, ty, tz, half, az, el; az 0 looks toward -z) after replacing `__skateGame.update` with a no-op, wait 1.5 s, `shot`.

## 4. Open questions, still assisted vs real

Real (engine): collisions, friction of the board parts, restitution, gravity, climbing and rolling back on slopes, falling off edges, tumbling after a bail, grinds touching the bar when the bar is hit.

Assisted: rider weight on the bolts, wheel grip (tyre model), steering, push, brake, rolling resistance, pump, pop, flips and spins (servo), catch, landing judgement, air pull and drop-in, rail catch, grind spring and pose, wall rules, `unsink`.

Open:
- Cause of the hold on steep walls under rider load is not understood (only avoided).
- The pipe arc can still show 3 cm of penetration when a crouching board is pressed into a steep wall (unsink is off there).
- First pass on the vert ramp is 0.66 m with a full pop; the brief asked about 0.5 m. A weaker pop was not tested.
- Real pad, phone and a human's timing: untested. The plateau is for the scripted rider.
- `unsink` and the rail catch could be one "keep out" layer with the rest of the physics; they are separate for now.
- Ideas: raycast wheels instead of wheel colliders (no seams, no rim knocks, but more assist); a rider mass added only while riding (changes pitch coupling; GUESS that it would cut the small energy loss on curves); a physics sketch page with sliders for `PHYS` and a live energy graph.

## 5. Reusable

Generic:
- The `PHYS` object (every tunable with unit and comment, live `set`, `reset`, applied hooks) and the materials table with the min-friction combine rule.
- Building a body from parts: convex hulls from the real model, masses per part, inertia read back from the colliders.
- Assist patterns: servo to a target pose with torque cap and feed-forward; tyre as lateral impulse limited by friction x load; impulses in acceleration units times mass; rules read every step.
- `unsink` (AABB query, `contactCollider`, move along `point2 - point1`), the ray probe, spring-back on bail, the virtual-clock test driver, the penetration measurer, the per-step energy log.

Skateboard-specific:
- Tyre steering by truck angle, kick turns, pop with tail kick, pump rule, rail/ledge/coping grind assists and `grindFor`, the air pull and drop-in, the halfpipe/vert geometry rules (radius = height), landing windows.

## 6. 03.12: speed, uphill, rails in a row (the city v4)

Jarek: "sometimes the board goes too fast, it should be more realistic; we build up speed and can go faster. And a bit easier to ride up a slope, so it does not stop almost to zero, but still natural." Measured headless (virtual clock, `feel.js` in the session scratchpad: push on the flat main street, coast, ride up five ramps of the city from a set speed with and without the push held). Not tested: a human, a pad, a phone.

**Values, before → after** (all in `PHYS.ride`):
- `push`: `{ top: 4.8, add: 1.05, ref: 5.8 }` → `{ add: 1.0, ref: 6.2, uphill: 2.0 }`; each push adds `add (1 - v/ref)`, no `top` (it was a hard cap).
- `boost`: `{ top: 6.8, add: 1.5, ref: 7.8 }` → `{ add: 1.4, ref: 7.8 }`.
- `rollBase` 0.1 → 0.12 m/s², `rollSpeedSq` 0.02 → 0.006 1/m (at 5 m/s: 0.6 → 0.27 m/s² of rolling resistance).
- new `fast: { from: 7, k: 0.08 }`: above 7 m/s on flat ground an extra `k (v - 7)²` (0.08 m/s² at 8, 0.32 at 9). With k 0.03 the vert ramp's ceiling rose to 2.2 to 2.5 m above the coping; 0.08 brings it back.

**Numbers, before → after:**
- Flat, 10 s of pushing from a standstill (speed at 2, 4, 6, 8, 10 s): push 3.3, 4.0, 4.4, 4.4, 4.3 → 3.3, 4.3, 4.9, 5.0, 5.0 m/s; hard push 5.5, 6.2, 6.5, 6.6, 6.5 → 5.5, 6.5, 6.8, 7.0, 6.9 m/s.
- Coasting to a stop from cruising (6.5 / 6.9 m/s, from the hard push): 22 s (distance not recorded) → 27 s, 70 m. The last metres crawl: below 1 m/s only `rollBase` slows it.
- Up a ramp entered at 4.5 m/s, push held, speed at the top: 5-stair ramp (0.75 m over 9 m) 3.7 → 4.0; 10-stair ramp (1.5 m over 9 m) 2.5 → 2.7; yard ramp (0.6 over 4) 3.3 → 3.9; plaza bank (0.9 over 5) 3.1 → 3.6; deck ramp (1.2 over 7) 2.6 → 3.5. Entered at 5.5: 3.6 → 4.3, 3.0 → 3.8, 3.6 → 4.2, 3.3 → 4.2, 2.8 → 3.6.
- Coasting (no push) at 5.5 m/s: 5-stair ramp 1.4 → 2.6 at the top; plaza bank 0.6 → 2.0; the 10-stair ramp and the 1.2 m deck ramp still stop before the top (gravity wins on a long one, as asked).
- Vert ramp, pumping and popping each lip (`vert.js`), air above the coping per pass: before 1.8 to 2.2 from pass 4 on; after 1.9 to 2.2. Bottom speed 8.9 to 9.1 both.

**Rails in a row and the kink** (phys.js `grindFrame`, `railLanding`, `onPop`): measured on the city's spots, a board placed on the run-up, popping at a set distance (`trial.js`, `aim.js`).
- Tubes 1.8 m apart, popping at the end of each: before, the second tube was missed by 0.19 m sideways (the spring's sway carried into the air) and the caught board fell past the bar and "grinded" on the ground under it; after, all four tubes in one combo at 4.5 m/s (at 3.8 m/s it stalls on the fourth).
- The kinked rail: lineKinkA → lineKinkB in one grind, the goal counts.
- Penetration in the twelve spot trials: 0.1 to 0.9 cm, the kinked rail 1.8 cm.

**Gotchas**
- A rail caught by `railNear` (not touching the bar) kept its full fall speed (`y: min(0, vel.y)`); with the deck 0.19 m to one side the spring could not centre it before it dropped past. Now the fall is capped at 0.3 m/s.
- Test scripts that switch the virtual clock back to the real one must keep time running forward (`performance.now = realNow() + offset`): a clock that jumps back makes `dt` negative and blew up the camera's eased ground height (a NaN-like 1e15 camera, a grey screen in the shot).

## 7. 03.12, round 2: the vert stutter, the 24 m vert ramp

Jarek: "when I played the ramp the game stuttered a bit, especially when I was high in the air."

**Cause (measured).** Headless Edge, frame rate uncapped, 45 to 60 s of a scripted rider pumping and popping on the vert ramp in real time (`vprof.js`: rAF frame times, the time in `game.update` and in the render, grouped: on the ramp, in the air below 1 m over the coping, in the air above it). Frames of 100 to 280 ms came in runs during airs and bails, all inside `phys.update`. Timing `world.step` alone: 10 to 18 ms per step while continuous collision (CCD) was on next to the vert ramp's curved trimesh (normally 0.05 ms). A slow frame made the next frame catch up with more steps (up to 14): the spiral that showed as a stutter for a whole air. Not the shadow camera, the fog or the camera follow (render time stayed 0.3 to 1.6 ms).

**Fix.** `solver.ccd`: CCD is switched on (when the air, a grind or a bail asks for it) only if a rail, a post or a decoration body is within 1.2 m plus 0.12 s of travel (`thinNear`, an AABB query per step). Elsewhere a soft (predictive) CCD of 0.25 m. Without the soft CCD the vert airs fell apart (landings in the curve lost speed: air above the coping per pass 1.2 to 2.0 and down to 3.7 m/s landings); with it they match the old hard CCD (see below).

**Frame times, before → after** (ms; p50 / p95 / p99 / max; the "before" is the old build of this morning, 8 m wide ramp, served from the backup):
- On the ramp: 1.3 / 3.4 / 4.4 / 236 → 1.1 / 2.9 / 3.9 / 19.
- In the air, up to 1 m over the coping: 1.0 / 3.7 / 30.8 / 284 → 1.1 / 2.9 / 3.8 / 13.
- In the air, more than 1 m over: 0.7 / 2.1 / 2.9 / 9 → 1.0 / 2.7 / 3.6 / 12.
- City (free skate / in a spot, mean fps uncapped): 948 to 1168 / 745 to 881 before this round → 1047 / 858.

**The vert ramp is 24 m wide** (z -12..12, a wall at the north end, the south end open). Air above the coping per pass, pumping every descent and popping each lip (`vert.js`, 80 s): before (8 m, hard CCD) 1.8 to 2.2 from pass 4 on; after (24 m, thin CCD + soft) 1.9 to 2.2 (passes 4 to 25: 1.94, 2.11, 2.05, 2.08, 2.03, 2.02, 2.01, 2.03, 2.10, 2.08, 2.19, 2.10, 2.15, 2.09, 2.14, 2.09, 2.12, 2.01, 2.10, 2.12, 2.16, 2.05). Hard CCD everywhere on the wide ramp: 1.9 to 2.2 too, but each run took several times longer. Bottom speed 8.9 to 9.3 m/s throughout.

**Penetration** in the twelve city spot trials after the CCD change: 0.1 to 1.2 cm (before 0.1 to 1.8).

**Gotcha, again:** replacing the start of a line with text that ends in a `//` comment swallowed the rest of the line (`VT.H`, `VT.lipW`, `VT.lipE`), every vert number became NaN and Rapier threw "expected instance" while building the world. Put the comment on its own line.

## 8. 03.12, round 3: the flip and its catch; manuals; the pad pushes with A only

**Flip modes** (`?flip=momentum|auto|hold`, Settings → Flip; FLIP-RESEARCH.md "As built" has the rules and the table). The body is still the Rapier board: game.js turns the target pose (`flipStep`), the servo (`assist.spin`) makes the body follow, and the landing is judged on the body's real pose (`evalPose`). Values: `FLIP_BRAKE` 0.12 s (the feet's braking and settle), `FLICK_WIN` 0.15 s (letting go sooner than this after the pop is the flick's own end, not a catch), catch window momentum/auto 65° easy / 35° hard (hold 55 / 30), rate scale `0.9 + 0.5 x strength²`.

How it was measured (`flip.js` in the session scratchpad): virtual clock, the fake pad. Flat spot, 3 m/s. Crouch (right stick y 0.4 or 0.9 for 8 frames), flick to (−0.95 x lean, −0.95) in 1 or 4 frames, leans 0.5, 0.8, 1.2 (kickflip); then per mode: hold keeps the stick out until the catch time and lets go; momentum lets go at once and pushes the stick out again for 3 frames at the catch time; auto lets go. Catch times absolute (0.2 to 0.8 s) or relative (−0.15 to +0.15 s round the moment the braked turn ends on one whole turn). "Turn rate at touchdown" is the body's angular speed about its long axis on the first frame on the ground; "catch to settled" is from the catch to the pose being within 3° of the judged one. Results: FLIP-RESEARCH.md. Two rounds of tuning came out of it: (1) the first momentum build braked evenly and then let the old snap settle it (0.22 s), so a board caught late was often still turning when it landed; the feet now take it straight to the judged pose in the 0.12 s (catch to settled 0.13 s, clean landings 17 of 18 instead of 12 of 15). (2) The window went from 55 / 30 to 65 / 35 for momentum and auto (relative landed: easy 31 → 34, hard 16 → 18 of 84).

**Manuals** (game.js `MAN`, `manStep`; phys.js `assist.manual`).
- The physics: while the game asks for a manual, a torque about the board's side axis pulls the pitch to the asked angle (`kp` 250 N·m/rad, `kd` 9 N·m·s/rad, capped at 40 N·m) and the rider's weight is put over the truck that rolls (applied at that axle, not at the centre). Gravity on the board still pulls the other end down. With the weight at the centre (first try) 110 N·m/rad held only 0.2°: the weight alone made 25 N·m against it. Measured pitch while balanced: 1 to 7.7° nose up (Manual), the same nose down (Nose manual); the asked angle is 8° ± 3.4° with the balance.
- The balance: the input's fine position (pad: how far the left stick is held back or forward, 0 to 1; touch and mouse: how far a slow drag is held, 0.16 of the screen is full) against a sweet spot that drifts (0.55 + 0.16 sin 0.8t + 0.06 sin 2.1t). Band: ±0.20 of the travel on easy, ±0.12 on hard; outside it for 0.3 s: past it the tail (nose) touches down and the combo is lost, short of it the board drops onto four wheels (banked, sketchy). Measured (following the band with an offset): easy holds at +0.18 and −0.15, fails at +0.22 / −0.22 after 0.33 s; hard holds at ±0.11, fails at ±0.14 after 0.32 s. Holding the stick still at the middle survives the drift on easy (12 s), not off it (0.4: 3.1 s; 0.7: 0.3 s).
- Points: 20 to start, 60 a second, +100 when it links into the next trick (a pop out of it). Landing with the manual held goes straight into it and keeps the combo; letting go banks it.
- The tube row was re-spaced for it (tubes 3.5 m long, 3.4 m apart; the legs 14% in from the ends so a board dropping off the end clears them). Scripted run in the spot (`chain.js`): grind tube 1, drop off into a manual, ollie onto tube 2, grind, manual, ollie onto tube 3, grind, manual, let go: one combo "Ollie > 50-50 > Manual > Ollie > 50-50 > Manual > Ollie > 50-50 > Manual", about 10,000 points, the spot's goal met, in 3 of 4 runs (the fourth slipped off tube 2: the script's ollie timing). The spot's medals went up to 1,500 / 4,000 / 9,000. Also checked: a manual across the fountain block and off its edge lands into a second manual (one combo, 0.25 cm penetration); a touch or mouse drag held down, then flicked up, gives "Manual > Ollie" in one combo.

**The pad pushes only with A** (tap: one push, hold: keeps pushing; RB / RT the hard push as before; LT brakes). The left stick steers and balances manuals; it no longer pushes or brakes. Measured: left stick forward for 3 s from a standstill: 0 m/s; A held 3 s: 3.9 m/s; LT for 1 s from about 3.8: 1.2 m/s.

## 9. 03.12, round 4: the Hill's grinds, manuals out of and into things

- **Rising and arched rails stalled**: the grind's vertical damping acted on the absolute vertical speed and braked a board climbing a rainbow. It now damps only the speed across the rail (`vyR`). Then down rails sped boards up to 13.8 m/s (the press pushed straight down): the press and the hold now act along the rail's own up.
- **Kinks stopped boards** (4.6 to 0.6 m/s): a chain's pieces were cylinders whose end rims met at the kink. Chain pieces are capsules now; no stall in 8 runs after.
- **A young grind slipped off** sideways at the catch: in its first 0.2 s the lateral spring helps it onto the line. A board below a rising rail's line while the spring lifts it no longer counts as "slipped off".
- **A ledge made of several solids** (a wall down stairs): at a bend the wheels met the next solid's end face (5.2 to 1.4 m/s). The next solid starts 3 cm lower (`HL.seam`).
- **Grind items know where they began** (`from`, next to `on`), so a goal can ask for "the whole wall".
- **Level zones need an id**: without one, the next Hill round kept the last round's clear box and its line was in the fog.
- **Manual**: the rider holds the heading (it drifted 0.4 m in 2 m); climbing in a manual costs more: up the plaza bank (1 m, 14 degrees) from 7 m/s the top is reached at 4.03 m/s in a manual, 4.34 on four wheels; steeper than slope 1.6 the manual drops to four wheels; the balance band is up to 40 % narrower on slopes.
- **Out of a manual** every pop works and the combo goes on; out of a nose manual the pop is a nollie. Measured (flat, 4 m/s, flick held and released): Manual > Kickflip, Manual > Heelflip, Nose manual > Nollie kickflip, Nose manual > Nollie heelflip all landed in one combo; up the bank in a manual, a pop at the lip: Manual > Kickflip (2/2) and Manual > Ollie landed on the deck in one combo.
- **Known**: popping out of a manual within about 0.3 m of a drop's edge, the tail catches the edge. On a spine (or any transition) a pop is pulled back into the curve by the air assist (`airPull`): a spine is rolled over, not popped over.

## 10. 03.12, round 5: two-way surfaces

- The hip and the bowl are height fields with their own closed trimesh (inner edges fixed, one collider each, `solids.meshes`); the ground query gives gx and gz from a central difference. The unsink pass skips them (`meta.mesh`): the engine's contact is enough (max sink 3 to 13 mm while carving).
- `airPull.skip` (a regex on the surface id under the board at takeoff): no pull-back on the hip, so a transfer goes on across the crease (0 of 7 before, 5 of 6 after).
- A coping on a mesh edge as ledge pieces braked a 50-50 hard (2.9 to 0.8 m/s in 0.2 s); a tube chain (capsules) grinds round the bowl.

## 11. 03.12, round 7: pad layouts (skate. by default, Classic on the switch)

Settings → Pad: **skate.** (default) or **Classic**; `?pad=skate|classic` in the address (saved), like `?flip=`. Keyboard and touch are unchanged.

- **skate.**: the left stick only steers (and leans spins in the air); A pushes (hold to keep pushing), LT brakes. The right stick: half way down and held = manual, half way up and held = nose manual, balanced in the same drifting band with the same tip rules and meter; a full flick (down then up, fast) pops and flips as before.
- **Telling "half and hold" from a flick's crouch** (`PADM` in game.js, live under `?debug` as `window.__PADM`): a manual starts once the stick has sat in the half band 0.35 to 0.75 for 0.12 s without passing 0.85; past 0.85 it is a crouch (no manual) until the stick comes back under 0.2. In a manual the stick may leave its band for 0.2 s (a flick out of it on its way through the middle): the manual holds until the pop, so a flick up out of a manual pops (ollie or flip trick, a nollie out of a nose manual) in one combo, also at a bank's lip.
- **Wraps** (the stick rolled down after the flick): in skate. only along the rim (stick over 0.8 out); half way down in the air is the manual a landing is held into.
- **A in the air only catches**: A pressed while airborne catches the flip; held on through the landing it does not push (until released and pressed again).
- **Classic**: the left stick held back / forward does manuals (as round 3).

Measured (scripted pad, virtual clock): manual and nose manual held 9.3 m from 4 m/s and 8.6 m from 3 m/s (starting 0.133 s after the stick reaches the band); a stick taken straight to 0.95, or held at 0.3, starts none. The kickflip sweep from round 3 (momentum, tap to catch, relative timing, easy): 34 of 84 landed in both layouts, the same bails; none of its crouches (0.4 and 0.9 deep, held 0.117 s) started a manual. Hill: Downhill whole line in one combo with the manual on the right stick (1/1), Tube cascade all four in one combo 3/4. Manual > Kickflip and Manual > Ollie at the plaza bank's lip, Manual > Kickflip and Nose manual > Nollie kickflip on the flat, Nose manual > Nollie with the stick pulled through the middle: all one combo. A caught in the air and held through the landing: 2.53 m/s a second later, the same as with A released (no push).

Side effect: landing on a rail with the stick held half way down leans the back truck, so a grind out of a manual reads as a 5-0 (as in skate.).

## 12. 03.12, round 8: speed spikes ("as if it shot out")

**Telemetry** (game.js `spikeStep`, under `?debug`, `window.__spikes`): every time the board's whole speed (the body's, 3D) rises more than 1.5 m/s within 0.1 s, not across a takeoff (a pop's upward kick) and not within 0.6 s of a placement, one line: map, position, from / to, vertical speed, state and the state before, manual, grind and rail, the ground piece, what the board touched (wheel / truck / deck against ground / solid / rail), push, pump, slope, frame time, and the speeds of the last 0.1 s. Gravity alone gives under 1 m/s in 0.1 s, a push or a pump less still.

**Per-step log** (phys.js, `debug().clamps`): every physics step (1/120 s) whose speed gain is more than gravity's (g h) plus 0.04 m/s (plus the air pull while it pulls) is logged with its state and contacts: that is the contact solver pushing the board out of something, or an in-step assist overdoing it. The frame-level push, pump, pop, grind kinks and landings happen outside the steps and are not counted.

**Sessions**: a seeded scripted free ride on every map (pushes, steering waves, ollies and flips caught by hold-and-release, manuals on the right stick, pumping, a reset after a bail), with a 0.1 s frame hitch every 8 s, plus 5 laps of pumped carving in the bowl.

**Found, and what changed** (counts over the same seeded sessions, 60 s a map, 8 maps plus 5 bowl laps; the solver count is per session; physics runs are not bit-identical, so two clamp-off sessions are given):

| Source | Evidence | Fix | Before | After |
|---|---|---|---|---|
| A push while the board moves across a transition (carving on the vert ramp's wall): the kick was tapered by the speed along the board only, so nearly a full kick (1.0 m/s, times up to 1.7 uphill) went in on top of the speed across | the only spikes over 1.5 m/s in 0.1 s that were not placements: vert, +1.5 to +1.6 m/s in one frame, `push: true`, slope 0.3 to 0.6 | tapered by the whole ground speed; one kick adds at most 1.2 m/s (`ride.push.maxAdd`) | 1 + 2 spikes (sessions on / off) | 0 |
| The contact solver pushing the board out of a solid's edge (wheels against a ledge, curb or ramp edge; the deck on a solid) | per-step gains over the limit: 1 to 7 a map a minute, largest 1.03 m/s in one 1/120 s step (Park, `roll` wheel>solid), 0.2 to 0.6 elsewhere | `solver.gainClamp`: a step's gain beyond g h + 0.04 m/s is cut | up to 1.03 m/s in one step | at most 0.12 m/s a step |
| The lift that brings a just-caught board up onto a rail (`young` grind): 25² x the offset, 37 m/s² for 6 cm (a hop off a coping, a rail) | `grind` steps over the limit with no contact (rail map, the coping) | `grinds.youngCap` 20 m/s² | grind steps up to 0.73 m/s | cut (clamp) |
| A 0.1 s frame (hitch) | one every 8 s in every session | none needed | 0 spikes | 0 |
| Pop, landing, pump, air pull, flip servo | not seen in the log (a landing turns a fall into a roll without adding speed; the pop's kick is up) | none | 0 | 0 |

Totals: spikes over 1.5 m/s in 0.1 s (not after a placement): clamp off 0 and 2 (vert, push), clamp on before the push fix 1 (vert, push), after all fixes 0. Not reproduced by script: anything Jarek did that the rider does not (the boost on RB / RT / Shift adds 1.4 m/s a kick every 0.3 s by design).

The clamp does not touch speed from drops, hills or pumping: those come from gravity (inside g h a step) or from the frame-level impulses (outside the steps). Checked after the fixes: bowl laps pumped 3.55 to 4.35 m/s, Hill tube cascade all four in one combo (1/1), the hip transfer 2/2; the Park street line landed everything but split its combo after the handrail in the one run (a manual that started a moment late), so that line is worth another look.

## 13. 03.12, round 9: the boost, and light bounces (the boost was removed in round 10, see 14)

**Boost** (RB / RT, Shift): no longer a 1.4 m/s kick every 0.3 s, but a steady push while held: 1.8 m/s² fading smoothly to nothing at 8 m/s (`ride.boost.accel`, `.top`, by the whole ground speed). It replaces A's kicks while held (no stacking), works only where a push can (two wheels down, not up a wall steeper than a push allows), and letting go just coasts. Measured on flat, trigger held: from 0 m/s 1.66 m/s after 1 s, 3.08 after 2, 5.0 after 4, 6.36 after 8; from 2 m/s 3.38, 4.42, 5.66, 6.49; from 4 m/s 4.86, 5.45, 6.14, 6.59; with A held as well the same curve (6.5 after 8 s); the biggest step 0.028 m/s in a frame (no pulses). The old kicks re-accelerated a slowed board at up to about 4.7 m/s² in 1 m/s pulses: after a bounce had slowed it, that was the "turbo".

**Light bounces** (a scripted matrix, `t/bump.js`): 9 targets (the Park's 0.4 m ledge and its end corner, the Street's curb, the flat bar, a Hill tube, the pyramid's side, the bowl deck's 1.8 m side, the bowl's rim from its deck, the bottom riser of the Park's 8 stairs) x approach speeds 2 / 4 / 6 m/s x angles 5 / 15 / 30 / 60 / 90 degrees x nothing / A / the boost held = 405 rides. Speed and height 0.25 s before the contact against 0.5 s after it, as energy (a drop or a climb is not a gain), minus what the hold alone adds from that speed over the same time. Results: with the round 8 fixes switched off (no gain clamp, no young-grind cap, the old push taper) 1 of 405 gained (a push from almost rest after the board had been stopped earlier on its path: the test, not a contact); now 0 gained, 29 the same, 376 lost. No contact in the matrix adds speed by itself; the side hits lose speed (glance: 75 % kept along the face).

**Also (round 9, skate. layout)**: in the air the manual's 0.12 s dwell is not needed: a landing with the right stick held half way goes straight into the manual. Off the Park's handrail the board often came down before the dwell was up, and the combo banked on the landing (the street line split 4 of 4 runs; now 2 of 2 whole). The kickflip sweep is unchanged (34 of 84, no manual started by a flick).

## 14. 03.12, round 10: one push, no boost

Jarek: "I should simply push off with my foot, nothing more... There shouldn't be anything like turbo, just pushing. Turbo boost makes no sense."

**Controls**: there is no boost any more. A, RB, RT (pad), W / up and Shift (keys) all do the same thing: push. A trigger in the air catches the board, as A does. `ride.boost`, `boostIn` and the boost labels are gone; the pad diagram says "Push (as A)" for RB / RT and "Push (as W)" for Shift.

**One push model** (`ride.push`, phys.js): while push is held a kick starts every `every` s (0.62), when a foot can reach the ground (two wheels down, not in a manual, not up a wall, slope under `maxSlope`). A kick is not a jump in speed but a surge over `dur` s (0.45), eased in and out over `ease` s (0.1), of up to `accel` m/s² (2.85), times `1 - (v / ref)^taperPow` (ref 6.8, taperPow 2.5) by the whole ground speed, times `1 + uphill x slope` up a slope (uphill 1.0), never more than `maxStep` m/s in a frame (0.048). Kicks get weaker as the board gets faster and fade out near 5.8 m/s on flat; more speed comes only from hills, drops and pumping. The no-physics fallback in game.js pushes the same way in steps (0.8 m/s a kick, every 0.7 s, up to 5.8).

**Measured, flat, push held** (`t/push.js`, speed at 0.5 / 1 / 2 / 3 / 4 / 5 / 6 / 8 / 10 / 12 s):
- from 0 m/s: before (A) 1.78, 2.42, 3.35, 3.95, 4.33, 4.55, 4.69, 5.01, 5.00, 4.94, the boost (RT) 0.83, 1.64, 3.07, 4.19, 5.00, 5.56, 5.94, 6.37; now (any button) 0.93, 1.72, 2.69, 3.96, 4.57, 5.06, 5.42, 5.76, 5.82, 5.80.
- from 2 m/s: before 3.14, 3.52, 4.06, 4.39, 4.58, 4.93, 4.96, 4.96; now 2.81, 3.44, 4.08, 4.90, 5.20, 5.46, 5.66, 5.85.
- from 4 m/s: before 4.49, 4.60, 4.75, 4.83, 4.86, 5.08, 5.06, 5.03; now 4.50, 4.85, 5.09, 5.50, 5.60, 5.70, 5.81, 5.89.
- the biggest step in a frame: before (A) 0.85 m/s from rest, 0.58 from 2, 0.32 from 4; now 0.046, 0.042, 0.029.
- the same 6 s from rest with A, RB, RT, A + RT, W, Shift (city free ride; at 1 / 2 / 4 / 6 s): 1.75 2.71 4.58 5.43 / 1.28 2.81 4.50 5.27 / 1.79 2.97 4.74 5.49 / 1.42 2.60 4.40 5.33 / 1.43 2.99 4.67 5.37 / 1.73 2.69 4.57 5.42. The same curve; the small differences are where the first kick falls against the start.

**Short uphill** (`t/up10.js`, city: speed at the top / the lowest on the way): yard ramp (0.6 m over 4 m) entered at 3 m/s, push held: before 4.40 / 3.38, now 4.76 / 3.07; coasting 2.32 → 2.55. The five-stair ramp (0.75 m over 9 m) at 3 m/s, push held: 4.57 / 2.97 → 5.17 / 3.03; coasting 1.86 → 1.87. At 4.5 m/s, push held: yard 4.82 → 5.34, five 4.84 → 5.51; coasting unchanged (3.82 → 3.99, 3.41 → 3.41). Pushing up a gentle ramp gains a little more than before because the cruising speed is higher; a long or steep one is still won by gravity. (The plaza bank's start point in the test no longer reaches the bank: not measured.)

**Lines and rounds** (`t/suite.sh`, scripted rider, skate. layout; whole line or goals per run), before → after with the same script:
- Hill 1 whole line: 2 of 3 → 3 of 3.
- Hill 2 whole line: 3 of 3 → 0 of 3 with the old script. The board leaves the rainbow a little faster (4.1 to 4.5 m/s, was 3.7 to 4.2), so the pop onto the low ledge has to come 0.15 m earlier: popping at x -41.8 makes it 3 of 3 (6 runs with 1 to 2 s of pushing), at -41.5 0 of 5 (it clips the ledge's edge). A matter of timing for a rider, not of reach.
- Note: the scripted runs are not exactly repeatable (the same script run twice in a row gave Hill 1 3 of 3 and 1 of 3); the counts above are single sweeps.
- Hill 3 top to bottom: 2 of 3 → 1 of 3 with the old timing; with the pop lead 0.53 to 0.58 s (instead of 0.50 to 0.55) and 1.5 to 2.5 s of pushing: 6 of 6. "Switch routes midway" not done by the script before or after.
- Hill 4 left: 1 of 1 → 0 of 1 with 6 s of pushing (the gap lands past the goal's zone at 5.5 m/s); with 4 s: 1 of 1. Right: 2 of 3 goals before and after.
- Hill 5: all 3 goals → 2 of 3 with 8 s of pushing; with 6 s: all 3.
- Park 4 (roll in, no pushing needed): before the pad goal 2 of 2 and the rail 0 of 2; after the rail 2 of 2 and the pad 0 of 2; across 6 more timings each goal is reached in some runs. The scripted rider is sensitive here at any push model.
- Park 5 street line: 0 of 2 → 2 of 2 (all 3 goals).
- Park 6 hip: the air goal 2 of 2 before and after.

**Not checked**: a human with a pad or keys; a phone; the light-bounce matrix (section 13) with the new push; the city challenges' gaps by script (from the curve: speed after 3 s is the same as before, 4 m/s; after that higher).
