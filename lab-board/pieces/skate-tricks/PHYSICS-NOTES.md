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
