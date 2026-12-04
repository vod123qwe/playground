# PHYSICS.md: the rules of the board

All rules live in one object, `PHYS`, at the top of `phys.js`. Each value has its unit and a one-line comment there. This file explains them in words, in the same groups. Under `?debug` you can change any of them while playing:

    __skateGame.phys.set("assist.pop.tailKick", 1.2)
    __skateGame.phys.get("ride.push.top")
    __skateGame.phys.reset()          // back to the defaults
    __skateGame.phys.config           // the whole object

Rules read every step (almost all of them) take effect at once. Masses, materials and the solver are re-applied by `set`. Only `world.hullDetail` needs a reload (the board is built once).

## What is real physics

The board is one rigid body in Rapier, built from the real model: 8 convex slices of the deck (kicks, concave and rounded edges are in the slices), one hull per truck, four wheels (round-edged cylinders), with real masses (3.40 kg in all) and the inertia that follows from where they sit. The world is real too: ground, every box, wedge, stair, bank, the halfpipe (one smooth mesh), rails and posts, benches, lamps, trees. Gravity is 9.81. Collisions, friction, bounces, tumbling, scraping, sliding upside down, rolling over onto its wheels: all of it is the engine's. A bail is the assist letting go. Nothing else holds the board.

What the engine does by itself while riding: speed up and slow down on slopes, climb a ramp and roll back, fly off an edge, hit a wall, land.

## What is assisted, and why

The rider is not in the simulation, so the game plays the rider with forces. Each is small and explicit:

* **Weight on the bolts** (`ride.riderLoad`, `crouchLoad`): the rider's weight pressed into the board along the surface. It gives grip and keeps the wheels down on transitions. It does not pull along slopes.
* **Tyres** (`ride.tyre*`): a wheel rolls freely along its heading and grips across it, up to what friction allows. Real wheel bodies on joints would need pivoting trucks, 7 bodies and 8 joints, and run badly on a phone; this gives the same behaviour for far less. The front axle turns one way and the rear the other, which is how a skateboard steers.
* **Steering** (`ride.turn`, `steerMax`): the left hand asks for a yaw rate (the old curve); the assist turns the trucks the angle that gives it. Standing still it is a kick turn (`ride.kick`).
* **Push, brake, rolling resistance, pumping** (`ride.push`, `brake`, `rollBase`, `pump`): forces along the way it travels. Rolling resistance is cut on a sloping surface (`rollSlope`, a rider rolls a curve on the wheels).
* **Speed** (round 10): one push, no boost (A, RB, RT, W and Shift all push). While held, a kick every 0.62 s: a smooth surge over 0.45 s, never a jump (at most 0.048 m/s in a frame), weaker the faster the board goes (`1 - (v / ref)^taperPow`), so pushing on flat gives about 4 m/s after 3 s, 4.6 after 4 s and levels at about 5.8 m/s. Up a bank or a ramp a push adds `1 + uphill x slope` times as much; gravity still wins on a long or steep one. More speed comes from hills, drops and pumping. Rolling resistance is smaller at speed (`rollSpeedSq`); above 7 m/s on flat ground a gentle extra drag (`ride.fast`) slows a fast board back toward cruising. Pumping: crouch on the way down into the arc, let go on the way up; every descent adds speed, so each swing goes a little higher. History in PHYSICS-NOTES.md, section 14.
* **The pump has a ceiling** (`ride.pump`: `vMax`, `power`, `refSpeed`, `speedPow`, `floor`): each pump is worth more the faster you go up to about 3 m/s and then less and less, and gives nothing at `vMax` (12 m/s). Together with the air drag (`materials.quadDrag`, a = k v², on the ground, on a slope and in the air; the rolling resistance stops growing with speed above `ride.rollMaxSpeed`) and the little each landing loses (`landing.scrubBase`), the big ramp settles at airs of about 2 m above the coping and no more. The weight on the bolts is scaled by how level the surface is and fades out at a standstill (`loadMin`, `loadSpeed`): a stopped board is not held on a steep wall by being pressed into it.
* **Deck and trucks while riding** (`materials.deckRiding`): almost frictionless. Only the tyre model grips; the rider's weight on the bolts used to glue a board that touched a steep arc with its deck to the arc.
* **Drop-in** (`assist.dropIn`): rolling off a deck over a wall is pulled back to the wall the same way, so the board rides down it. The air also takes its heading about the surface it left, not about the horizontal (on a vertical wall the horizontal heading is meaningless and the board used to spin round).
* **Air over a steep transition** (`assist.airPull`): an air that starts on a steep arc (the pipe) is pulled back down that slope, so the board drops into the curve, not onto the deck behind the lip. A small roll over the lip (less than about 20 cm of air) still ends on the deck.
* **Pop** (`assist.pop`): an impulse. Its size comes from the crouch and the flick, in `game.js`, exactly as before (20 to 75 cm). `tailKick` adds the nose-up spin of the tail strike.
* **Flips, spins, wraps** (`assist.spin`): the controls make a target pose in `game.js` (the same rates as before). The body follows it with a torque-limited servo, so its mass and inertia are real and a knock from a rail wins against it. The catch is the same servo toward level.
* **Base** (`assist.base`): how fast the board's frame turns to the surface under it in the air (so it comes down square on a bank).
* **Walls** (`ride.walls`): the physics decides that it hit; the assist applies the rules: glancing turns it along the wall and keeps 75 percent of the speed, square on slower than 3 m/s stops it, faster bails and springs back off the face (`bounce`). Nothing of the board stays inside a solid: after every step the deepest overlap with a box, a step or a rail is moved straight out (`sinkTol`; the curved pipe is left to the engine). The push does not drive the board into a wall it is already standing against (`probe`), and the kick turn and the rider's weight cannot press it in either.
* **Manuals** (`assist.manual`, 03.12): the game asks for a pitch (nose up on the back wheels, down on the front ones, by the balance); a torque about the board's side axis pulls it there, and the rider's weight is put over the rolling truck. Gravity still pulls the other end down: let the input go and it drops back on four wheels by itself. No push during a manual.
* **Grinds** (`grinds`): the board touches the rail for real. The assist adds a spring that keeps it on the line, a servo that turns it to the grind's pose, a push down onto the rail, and the drag of that grind type. A falling board over a thin bar lands on it without having to touch the bar (`rail.catch`: within 0.2 m of the middle of the deck), so a fair landing is not lost to the 4 cm of steel. Up to about 52 degrees the board eases onto the line (50-50, or crooked or smith with a lean); above that it is a slide; coming across a bar (more than about 66 degrees of travel) is a bail that springs off the bar (`rail.bounce`). The top edge of each quarter pipe is a ledge (the coping) and works the same way. A **kinked rail** is two rails linked (`next`/`prev`, set in park.js): past the kink the grind goes on along the next piece, its speed turned along it, and the combo counts it as on the piece it ended on. A caught board's fall stops on the bar (at most 0.3 m/s down), and a board that has dropped more than 8 cm below the bar while grinding bails ("slipped off the rail") instead of grinding on under it. Popping out of a grind leaves along the rail: the line-holding spring's sideways sway is removed, so a pop at the end of one tube lands on the next tube in a row.

## The groups

* **solver**: the step (1/120 s), iterations, how many steps a frame may catch up.
* **masses**: deck, truck, hardware, wheel (kg).
* **materials**: friction and restitution for concrete, steel, deck, trucks, wheels; the grip tape upside down; wheel friction while tumbling; friction on a rail; air drag. The smaller friction of the two surfaces counts, restitution is the average. Wood on concrete bounces a little more than before (0.22 instead of 0.1).
* **world**: the bar radius, how far below the bar the posts stop, how coarse the hulls are.
* **ride**: everything about riding listed above, plus when it counts as flying (`airAfter`), the drawn lean and wobble.
* **assist**: the pop, the servo (frequency, torque cap, fastest turn), the base frame.
* **landing**: the windows (clean, sketchy, bail) for Easy and Hard, how much speed a rough landing loses, the dip of the bushings, "saved it" (back on its wheels within 1.6 s), when a bailed board counts as at rest.
* **grinds**: when a landing near a ledge or rail is a grind, the springs and servos, the stall, the end of the rail, points per second, and the drag table per grind type.

## Not here

The pop height from the flick, the flip, spin and wrap rates, the spin curve, the catch snap, `grindFor` (which grind it is from the entry angle and lean) and the scoring stay in `game.js`: they are controls and rules of the game, not physics. `grinds.drag` and the landing windows were copied from there and now live only here when `?phys` is on.

## The vert ramp

Spot `vert` (Free skate: Vert ramp): 3.3 m high (3.0 m radius and 0.3 m of vertical), flat bottom 4.5 m, 8 m wide, a 1.5 m deck behind each lip, coping on both lips. Start on the west deck; roll off to drop in. Pop at the lip and the board goes straight up and comes back down into the same wall; flips and spins land against the slope of the wall (a landing on the curved ground is never a "hit the side"). Pumping: crouch going down the wall, stand up going up. Rounds: Highest air (1 m, 2 m above the coping) and Three in one run.

## Known limits

The halfpipe is one smooth mesh from the flat bottom to both lips (a wheel rolling from the flat onto a curve crosses no seam), and its arcs have the radius of the height, so the wall is vertical at the lip. Wheels are not separate bodies and the trucks do not pivot (see Tyres). Continuous collision is asked for only in the air, in a grind and in a bail (with it on, the board loses speed on curved ground), and since 03.12 it is switched on only when something thin is near (a rail, a post, a lamp, a bench; `solver.ccd`). Everywhere else a cheap predictive contact (`solver.ccd.soft`, 0.25 m) keeps a fast landing from digging into a curve or a box. Hard CCD beside the vert ramp's curved mesh cost 10 to 18 ms a step and made the game stutter through every air. Real pad, phone and your hands are not tested.
