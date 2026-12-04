# shared/physics: the lab's physics foundation

Version 0.2 (03.12.2026). Plain ES modules, no build step, no three.js inside. Engine: Rapier `@dimforge/rapier3d-compat@0.19.3` (loaded from the CDN by `loadRapier()`).
First real use of the rules: the skate game (`../../pieces/skate-tricks/phys.js`, rules in `PHYSICS.md`, decisions and gotchas in `PHYSICS-NOTES.md` next to it). The game is NOT on this module yet; it keeps its own copy. First user of the module: `../../pieces/physics-sketch/`.

## The three layers

1. **materials** (`materials.js`): what things are made of. Density, friction, restitution, rolling resistance, each with a source tag. A table of pairs for combinations that matter and a documented rule for the rest.
2. **bodies** (`bodies.js`): a rigid body (or several joined) built from parts. Each part = shape + material + size. Mass = density x volume (or an explicit mass, or "this part weighs X kg in maple"), so the total mass, centre of mass and inertia come out right.
3. **assist** (`assist.js`): the "assisted physics" patterns from the skate game: a PD orientation servo, a force-limited velocity controller, an assist that can let go, a tyre model and an un-sink repair.

`world.js` ties them together: a Rapier world with a fixed step, surfaces made of materials, and the rule that gives every contact its friction, bounce and rolling resistance from the material pair.

## Use it in a new project in 3 steps

```js
import { createWorld } from "../../shared/physics/world.js";            // 1. a world (loads Rapier)

const pw = await createWorld();                                          // fixed step 1/120 s, gravity 9.81
pw.addGround({ material: "concrete" });                                  // the top of the floor is y = 0
pw.addRamp({ material: "wood", x0: 3, x1: 4, height: 0.4, halfWidth: 0.9 });
pw.addBar({ material: "steel", from: [1.5, 0.06, -0.9], to: [1.5, 0.06, 0.9], r: 0.02 });

const ball = pw.addBody({                                                // 2. a body from parts
  id: "ball", pos: [0, 1, 0],
  parts: [{ id: "b", shape: { type: "ball", r: 0.08 }, material: "rubber", rolls: true }],   // mass = 1100 kg/m3 x volume = 2.36 kg
});
// ball.mass, ball.root.rb (the Rapier body), ball.setPose([x,y,z], quat), ball.setMotion([vx,vy,vz], [wx,wy,wz])

function frame(dt) {                                                     // 3. step it, draw it
  pw.update(dt);                                                         // runs fixed steps; call once per frame
  const t = ball.root.rb.translation(), q = ball.root.rb.rotation();     // copy these to your mesh
}
```

Bigger things: `shape: { type: "hull", points }` (x,y,z,...) for a convex part; `refMass: { kg: 1.75, material: "maple" }` when the hull is not the true volume (the mass then follows the density if you change the material); `extraMass` for what the shape does not show (bearings in a wheel). Several bodies joined: `pw.addAssembly({ bodies: [...], joints: [...] })` (revolute joints only). `totalMass` rescales a whole assembly to a weight (the mass slider). Change a pair on the fly: `asm.override = { friction, restitution, rolling }` (null = from the table). Measure: `asm.lowest()` (lowest point in the world), `asm.speed()`, `asm.isUpsideDown()`. Run a test without a frame loop: `pw.simulate(seconds, eachStep)`. Hooks: `pw.onPre(fn(h))`, `pw.onPost(fn(h))`.

Test in node without a browser: import `rapier.mjs` from a local copy, `await R.init()`, then `new PhysWorld(R)` instead of `createWorld()`.

## Materials

Source tags: **H** read from a published handbook table (Engineering ToolBox friction and rolling resistance tables, read 03.12.2026: steel, ice, glass, wood on concrete, rubber on concrete and asphalt, steel rail wheel); **M** manufacturer or qualitative trend only (the direction is known, the number is ours); **E** estimate, chosen so the lab feels right. **No restitution value is measured**, and the rolling resistance of urethane is a trend, not a measurement. The maple density is from memory of the Wood Database (about 700 kg/m3) and was not re-checked. Do not quote an E or M value to a client as a fact.

| id | kind | density kg/m3 | friction | restitution | rolling Crr | sources (density / friction / restitution / rolling) |
|---|---|---|---|---|---|---|
| concrete | surface | 2400 | 0.75 | 0.5 | 0.002 | H / E / E / E |
| asphalt | surface | 2300 | 0.85 | 0.4 | 0.004 | H / E / E / E |
| steel | both | 7850 | 0.45 | 0.55 | 0.001 | H / H / E / H |
| aluminium | body | 2700 | 0.5 | 0.45 | 0.002 | H / E / E / E |
| maple | body | 705 | 0.4 | 0.4 | 0.004 | M / H / E / E |
| wood | both | 680 | 0.4 | 0.4 | 0.002 | M / H / E / E |
| grip | body | 1400 | 1.2 | 0.2 | 0.01 | E / E / E / E |
| rubber | both | 1100 | 0.9 | 0.7 | 0.015 | H / H / E / E |
| abs | body | 1050 | 0.35 | 0.5 | 0.004 | M / H / E / E |
| ice | both | 917 | 0.05 | 0.4 | 0.001 | H / H / E / E |
| grass | surface | n/a | 0.6 | 0.15 | 0.05 | n / E / E / E |
| glass | both | 2500 | 0.5 | 0.55 | 0.001 | H / H / E / E |
| urethane-78a | body | 1130 | 1 | 0.45 | 0.01 | M / M / M / M |
| urethane-83a | body | 1150 | 0.95 | 0.5 | 0.008 | M / M / M / M |
| urethane-87a | body | 1170 | 0.9 | 0.53 | 0.0065 | M / M / M / M |
| urethane-92a | body | 1190 | 0.85 | 0.56 | 0.0055 | M / M / M / M |
| urethane-99a | body | 1210 | 0.75 | 0.6 | 0.0045 | M / M / M / M |
| urethane-101a | body | 1220 | 0.7 | 0.62 | 0.004 | M / M / M / M |
| human | body | 1010 | 0.6 | 0.1 | 0 | H / E / E / n |

`human` is a clothed person with shoes (the ragdoll's material). Its pairs with concrete, asphalt, wood, steel, glass and grass only set a low restitution (0.05, grass 0.02, E); friction comes from the combine rule (human on concrete 0.67).

Urethane hardness trend (M, the numbers are E): softer = more grip, more rolling loss, less rebound. From 78A to 101A: friction on concrete 1.00 to 0.70, rolling 0.010 to 0.004, wheel-on-concrete restitution 0.30 to 0.39.

### Pairs (they override the combine rule; the key order does not matter)

The other urethane hardnesses have the same rows as 87A with their own numbers (see `materials.js`).

| pair | friction | restitution | rolling | source |
|---|---|---|---|---|
| steel on steel | 0.42 | - | 0.002 | H: steel on steel dry, kinetic 0.42; rolling 0.001-0.002 (Engineering ToolBox) |
| concrete on maple | 0.62 | 0.22 | - | friction H: wood on concrete 0.62 (Engineering ToolBox); restitution E: the skate game uses 0.22 (a deck on concrete barely bounces) |
| concrete on wood | 0.62 | 0.25 | - | friction H: wood on concrete 0.62; restitution E |
| maple on wood | 0.4 | 0.25 | - | friction: inside H range 0.25-0.5 (wood on wood); restitution E |
| asphalt on maple | 0.6 | 0.2 | - | E |
| aluminium on concrete | 0.4 | 0.25 | - | E: a cast truck on concrete is dead; the skate game uses 0.25 |
| aluminium on asphalt | 0.45 | 0.22 | - | E |
| concrete on steel | 0.45 | 0.45 | - | E: steel on concrete rings, but a flat piece loses more than a ball |
| concrete on rubber | 0.7 | 0.75 | - | friction H: rubber on dry concrete 0.6-0.85; restitution E |
| asphalt on rubber | 0.65 | 0.7 | - | friction H: rubber on dry asphalt 0.5-0.8 kinetic; restitution E |
| ice on rubber | 0.15 | 0.55 | - | E: rubber on ice is very low and varies with temperature |
| ice on ice | 0.02 | - | - | H: ice on ice 0.02 kinetic at 0 C |
| ice on steel | 0.03 | - | - | H: ice on steel 0.03 |
| ice on maple | 0.05 | - | - | E |
| ice on wood | 0.05 | - | - | E |
| abs on ice | 0.05 | - | - | E |
| glass on ice | 0.04 | - | - | E |
| glass on glass | 0.4 | - | - | H: glass on glass 0.4 kinetic |
| grip on ice | 0.3 | - | - | E: abrasive surface, cuts into the ice |
| grass on rubber | 0.65 | 0.3 | - | E |
| concrete on urethane-87a | 0.9 | 0.34 | 0.0065 | friction M/E: rubber on concrete 0.6-0.85 (H), urethane trend by hardness; restitution E (skate game: wheel 0.35); rolling E |
| asphalt on urethane-87a | 0.9500000000000001 | 0.32 | 0.0085 | E: asphalt a little grippier, rougher and deader than concrete |
| urethane-87a on wood | 0.675 | - | 0.0065 | E |
| grass on urethane-87a | 0.54 | - | 0.0465 | E |
| ice on urethane-87a | 0.11200000000000002 | - | 0.0052499999999999995 | E: urethane on ice is slippery, a little less so for the soft one |
| steel on urethane-87a | 0.5850000000000001 | - | - | E |

### The combine rule for a pair that is not in the table

friction = sqrt(mu_a x mu_b); restitution = sqrt(e_a x e_b); rolling = rolling_a + rolling_b. `pairProps(a, b)` returns the numbers, where they came from (`from`: table or combined) and the source note.

The engine keeps one number per collider and combines two with a fixed rule, so `world.js` sets the numbers of every moving part, before every step, from the pair of what it is about to touch (the nearest collider within reach). That is how "urethane on ice" and "urethane on concrete" differ.

## Assist patterns (`assist.js`)

Rules: an assist only pushes, through impulses on the real body; every assist has a limit (a rider's feet are not infinitely strong, so a hard knock wins); letting go means switching it off, nothing else holds the body.

| function | what it does | numbers from the skate game |
|---|---|---|
| `pdOrientation(rb, qTarget, { wn, cap, wT }, h)` | critically damped spring on the angle toward a target orientation, the target's own turning as feed-forward, torque capped per axis, scaled by the real inertia | wn 40 rad/s, cap 25 N*m |
| `velocityController(rb, target, { maxAccel, gain, axes }, h)` | pushes the velocity toward a target, never harder than maxAccel; control some axes only, gravity keeps the rest | |
| `createAssist(fn, { fade })` | wraps a controller: `engage()`, `release()` (instant: a bail), `fadeOut()`; `update(h)` returns false once it has let go | |
| `createTyres(pw, asm, wheels)` | wheels that are colliders of one body: roll free along the heading (only rolling resistance), grip across it up to mu x load, the collider is frictionless while a ray finds ground. mu and Crr come from the material pair | tyreMu 1.1, relax 0.8 |
| `createUnsink(pw, { tol, max, soft })` | after a step, moves a body straight out of a static collider it is deeper in than tol, along point2 - point1. A REPAIR: it changes position. Measured in the sketch: board at 9 m/s into the ramp end, deepest overlap 0.89 cm without, 0.11 cm with | tol 2 mm wall, 6 mm floor |

Not extracted yet (still only in `skate-tricks/phys.js`): steering, push, pump, pop, grinds, landing judgement, air pull, drop-in, the halfpipe geometry rules, the unsink variant with wall-like and floor-like tolerances, the ray probe, the virtual-clock test driver. See PHYSICS-NOTES.md section 5.

## Ragdoll (`ragdoll.js`)

`createRagdoll(pw, model, { sex, mass, material })` turns a rigged human (a three.js skinned model with Unreal-style bone names: pelvis, spine_01..03, neck_01, head, clavicle/upperarm/lowerarm/hand, thigh/calf/foot/ball, _l and _r) into 14 rigid bodies, joins them, and drives the bones from the bodies. The module has no three.js inside: it only reads and writes `bone.position` and `bone.quaternion` (scale must be 1) and needs the model in its rest pose (a fresh `SkeletonUtils.clone`). Returns `rd = { asm, bodies, joints, sync(), setPose(), setMotion(), applyImpulse(), shove(), setStiffness(), measure(), motion(), com(), dispose() }`. `rd.asm` is a normal assembly: `asm.setPose`, `asm.setMotion`, `asm.lowest()` work as for any other thing. Call `rd.sync()` after every step (before drawing).

**Models** (`assets/`, see `assets/LICENSE.md`): `gardener.glb` (man, 1.78 m, 2.0 MB) and `lady.glb` (woman, 1.64 m, 1.4 MB), both MakeHuman output with CC0 parts only, animations stripped, textures at 256 px. The rest pose is an A-pose, facing +z, feet on y = 0.

**Segments and masses.** Mass fractions of de Leva (1996), J Biomech 29(9):1223-1230 (Zatsiorsky-Seluyanov data adjusted to joint centres). Thigh, shank and foot were re-read on 03.12.2026 against a table that reproduces the paper (male .1416 .0433 .0137; female .1478 .0481 .0129). The other values are from memory of the same table and were NOT re-checked. Lower, middle and upper trunk are the pelvis, abdomen and chest; the hand's share goes with the forearm.

| body | shape (size scales with the model) | male % | female % | kg in the body, man 75 kg |
|---|---|---|---|---|
| pelvis | capsule across, 34 cm wide | 11.17 | 12.47 | 6.9 |
| abdomen | box 28 x 13 x 19 cm | 16.33 | 14.57 | 10.1 |
| chest | box 33 x 35 x 21 cm | 15.96 | 15.45 | 9.8 |
| head + neck | ball r 9.5 cm + neck capsule r 5 cm | 6.94 | 6.68 | 4.3 |
| upper arm x2 | capsule r 4.5 cm | 2.71 | 2.55 | 1.7 |
| forearm + hand x2 | capsule r 3.8 cm, reaches 8.5 cm past the wrist | 2.23 | 1.94 | 1.4 |
| thigh x2 | capsule r 7.5 cm | 14.16 | 14.78 | 8.7 |
| shin x2 | capsule r 5 cm | 4.33 | 4.81 | 2.7 |
| foot x2 | box 10 x 10 x 27 cm | 1.37 | 1.29 | 0.8 |

Sizes come from the bone positions (lengths) and a size factor (head bone height / 1.625 m). Mass of a part is explicit (not density x volume), so the table holds for any total: `mass` (default 75 kg male, 60 kg female) is the weight of the whole figure. 13.5 of the 75 kg sit in the 7 gimbals (below; 30% of the segment each one carries, taken out of the segments), so the 14 bodies hold 61.5 kg, which is what the last column adds up to. Measured standing centre of mass: 0.566 of the height (man), 0.546 (woman); the textbook value is about 0.55 to 0.57.

**Joints.** Each body's origin is its proximal joint and it has the identity rotation at the rest pose, so angle 0 = the rest pose. Ranges are typical adult textbook values (E, round numbers, not a measurement), degrees from the rest pose:

| joint | type | range |
|---|---|---|
| knee x2 | hinge | 0 to 140 flexion (the model has about 7 degrees of bend at rest; the limit is set so the absolute angle is -2 to 140) |
| elbow x2 | hinge about the axis square to the bent arm | -3 to 145 |
| ankle x2 | hinge | -20 (toes up) to +45 (toes down) |
| hip x2 | universal (2 hinges) | flexion 120, extension 20, abduction 45, adduction 25 |
| shoulder x2 | universal | flexion 170, extension 60, abduction 135 (from the A-pose), adduction 55 |
| neck | universal | flexion 50, extension 60, side 35 |
| lumbar, thoracic | universal | flexion 30, extension 20, side 20 |

Why these joint types: Rapier 0.19 has hard limits only on a hinge (revolute), none on a ball joint (spherical) or the generic joint in its JavaScript API. Tried first: a ball joint with a soft limit (a velocity constraint applied before each step). It failed in the real case: when the body lies on a limb, the contact pushes the joint past the limit again every step (twists of 100 degrees and swings of 40 degrees, for more than a quarter of the time in the test set). What works: a universal joint made of two hinges in a row through a small body without a shape (the "gimbal": first hinge about the lateral axis, second about the front-back axis of the gimbal). The engine itself holds both limits, and the twist about the bone is not possible (so there is no twist at the hips, shoulders, neck and spine, a known limit). The gimbal weighs 30% of the child and has twice its biggest inertia: lighter ones let the joints stretch (largest stretch in a 32-run subset: 18 mm at 5%, 6 mm at 15%, 2 mm at 30%). `opts.universal = false` gives back the soft-limit ball joint (kept for comparison).

**Damping and settling.** Every body has angular damping 0.2 and linear 0.02, every joint has "muscle tone" (a damping of the relative spin, 4 per second, scaled by the real inertia), and the figure sleeps when still. The step is 1/240 s with 12 solver iterations (the sketch makes its world like that): at 1/120 s the stretch was 4 times bigger (90th percentile 31 mm against 7 mm, with the light gimbal).

**Self collision.** Off between bodies that are joined or overlap at the rest pose (pelvis and chest, abdomen and thighs, head and upper arms by hand); on for the rest (a hand can hit a thigh). Done with collision groups (bit i = body i), so the figure still collides with everything else.

**Stiffness and assists.** `rd.setStiffness(0..1)` adds a PD toward the rest pose on every joint (torque capped at 8 N*m per kg of body mass times the stiffness). The sketch's "stand stiff" assist is outside the module: it holds every body at its placed orientation with `pdOrientation` (cap 25 N*m per kg), optionally drives the bodies forward with `velocityController`, and lets go (`createAssist`) at the first contact with an obstacle or after a time. `rd.shove(impulse, point)` gives a stiff body's shove (same velocity change for every body plus the turning from the lever); `rd.applyImpulse(body, impulse, point)` hits one segment.

**Measured** (headless Edge, 96 runs: man and woman x standing / on the back / face down / head first x 0.3, 1, 3 m x throw 0 or 5 m/s x spin 0, 10 or -12 rad/s, 8 s each on concrete): no explosion (the fastest part reached 17 m/s at most), joint stretch median 0.4 mm and at most 3.4 mm, hinge angles at most 0.6 degrees past the limit, mass 75.00 and 60.00 kg, the skin follows (the longest side of the mesh at most 2.27 m for a man with arms over his head, rest pose 1.81 m; bone-to-bone distance changes at most 3.4 mm, which is the joint stretch). 92 of 96 came to rest (every body below 0.05 m/s and 0.5 rad/s for 0.5 s) within 7.1 s, median 1.6 s, 90% within 3.0 s; 7 of 96 were still moving slowly in the last 2 seconds (at most 0.75 m/s and 3.4 rad/s: a slow settling, not a jitter). Cost: about 75 ms of CPU per simulated second per figure; 1.2 ms per 60 Hz frame for one figure in a fall (physics and the bone update, the drawing is extra), 2.3 ms for two (this desktop; a phone was NOT measured).

## Known limits

- A part touching two different materials at once takes the pair of the nearest one. Between two moving bodies each part looks at its nearest neighbour only.
- A contact uses the numbers set one step before it (we look ahead by speed x step x 2), so a very fast part (more than about 20 m/s) can bounce with the numbers of the previous surface.
- Rolling resistance is a torque against the spin (balls and wheels with `rolls`) or an impulse against the roll (tyres). A box has none: friction is all it has.
- Joined bodies: a 0.11 kg wheel on a revolute joint under a 3 kg board bounces unevenly on impact (the joint stretches) and the board tumbles (5 rad/s after a 1 m drop); more solver iterations, CCD off and more internal iterations did not help. Use `createTyres` for wheels that are part of a vehicle; a separate body only for a loose wheel.
- Friction is one kinetic Coulomb number per pair. No static friction, no temperature, no wet surfaces.
- Ragdoll: no twist at the hips, shoulders, neck and spine (the universal joints have 2 rotations); the limits are a box of two angles, so a combined swing can go a little further than a cone would; the hand is part of the forearm (no wrist, no fingers); the feet are boxes (no toe bending); the body parts are simple shapes, not the skin (a hand can look inside a thigh by a centimetre); the chest, abdomen and pelvis bend only at the two spine joints; a standing figure with no assist collapses at once (there is no balance control); clothes and hair follow the bones, there is no cloth. Skirts and dresses stretch with the thighs.
- Not tested: a phone's frame rate, a real pad, runs over 60 s.
- Rapier prints a harmless deprecation warning at start-up (`using deprecated parameters for the initialization function`); it comes from the library.

## Files

`materials.js` table and pairs, `bodies.js` parts to bodies, `world.js` world and pair rule, `assist.js` assists, `ragdoll.js` a rigged human as a ragdoll, `math.js` small vector helpers, `assets/` the two human models (`assets/LICENSE.md`).

## Changelog

- 0.2 (03.12.2026): `ragdoll.js` (14 bodies, universal joints through gimbals, de Leva masses), the `human` material, two CC0 human models in `assets/`. Used in `pieces/physics-sketch/` (Character, with or without a skateboard).
- 0.1 (03.12.2026): first version, extracted from the skate game's physics (materials, parts to bodies, servo, tyres, unsink) and exercised in `pieces/physics-sketch/`. Test numbers in that README.
