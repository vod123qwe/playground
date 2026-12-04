# Physics Sketch

A sandbox for the lab's physics foundation (`../../shared/physics/`, read its README for the materials table, the sources and the limits). Drop or throw a thing, change what it is made of and what it lands on, and watch it. Opens full page, works in an iframe (the back arrow hides itself there).

## Use

- **Object** (five to choose from, Jarek 04.12.2026): skateboard (the real model, real masses: deck 1.75 kg, trucks 0.605 kg each, wheels 0.11 kg, 3.40 kg in all), ball, box, cylinder, character (a rigged person as a ragdoll, see below). The loose wheel and truck are no longer in the list (their code stays).
- **Material**: the whole object (ball, box, cylinder), or per part (deck, trucks, wheels; wheels from urethane 78A to 101A, rubber, plastic, steel).
- **Surface**: concrete, asphalt, wood, grass, ice, steel, glass.
- **Stage**: *Skate road* (a 40 cm wood ramp and a low steel bar to ride at), *Boxes on the road* (two piles of empty cardboard boxes, a 3-2-1 of 30 cm boxes at 2.2 m, 0.35 kg each, and a 4-3-2-1 of 22 cm boxes at 4.6 m, 0.2 kg each; picking it sets a 5 cm start and a throw speed of 4 m/s if it was lower, so the thing rolls in and reaches them (measured: the board hits the first pile at 2.7 m/s and throws boxes up to 1.5 m; dropped from 0.3 m instead it loses about 80% of its speed on landing, the tyres do not spin in the air, and stops short); the character's Trip runs into them) or *Open floor*.
- **Body**: mass (kg), friction, restitution. They start from the materials (the line below them says which pair and where the numbers come from); move one and it becomes an override (orange, "auto" puts it back).
- **Drop**: height, throw speed, spin, orientation (on its wheels, on its edge, upside down). Drop, Reset. "Assist: keep it level in the air" turns on a PD servo that lets go when you untick it.
- **Character**: a man or a woman (real rigged models, 75 and 60 kg, mass slider 20 to 150 kg), 14 rigid bodies with limited joints. The look is a crash-test dummy: the CC0 "Prototyping Mannequin" by burning_barb (`shared/physics/assets/mannequin.gltf`), split into its pieces at load, each piece fitted to one segment and riding that segment's rigid body (yellow vinyl, steel joint rings, quadrant targets on the head, chest and hips). `?look=shapes` shows the collider shapes instead. Drop height, throw speed, spin and orientation (standing, on the back, face down, head first) work as for the other objects. **Push** (a shove of N*s to the chest of a person standing stiff, strength slider) and **Trip** (runs at 3 m/s or the throw speed into the low rail and falls over it) hold the person upright until the shove or the first touch of the ramp or the rail, then let go. "Standing on a skateboard" puts the person on the real board (feet across the deck): Drop rolls them at the throw speed, Trip and a ramp or rail make the board stop and the rider is thrown. Readouts: fastest part (m/s), impact (the speed of the fastest part when the first part above the ankle touches the floor; for a free drop, the first part of any kind), time to rest, slid.
- **Compare**: tick it and Setup B appears next to A (B starts as a copy of A on ice). Edit one, press Drop, both fall at once.
- **Copy config**: puts the current values on the clipboard as a JS object (materials, mass, friction, restitution, rolling, drop settings) to paste into a project.
- **Readouts**: speed, bounce (height of the first rebound), time to rest, slid (distance from the first touch). Slow motion in the View section. Drag the picture to orbit, scroll to zoom.

## What was measured (headless Edge, 03.12.2026, physics step 1/120 s)

Ball (r 8 cm) dropped from 1 m onto concrete, rebound height: rubber 57 cm, steel 19, ABS 24, glass 27, urethane 87A 10, wood 4, maple 3, ice 19. Rubber ball on other floors: asphalt 49, wood 27, ice 30, grass 7.

Skateboard from 1 m on concrete: on its wheels bounces about 10 cm and stays upright; dropped on its edge it falls over and ends on its wheels; upside down it lands on the grip tape, does not bounce and stays upside down. With "keep it level" on, the upside-down board ends on its wheels.

Maple box thrown at 5 m/s, slid distance: concrete 1.4 m, asphalt 1.5, wood 2.5, grass 1.9, ice 23. Board upside down at 5 m/s: concrete 0.7 m, ice 3.5 m.

Board rolling at 5 m/s, speed after 10 s on concrete: 78A 3.59, 83A 3.77, 87A 3.91, 92A 4.01, 99A 4.10, 101A 4.15 m/s. By surface (87A): asphalt 3.73, ice 4.03, grass 0.19. Sideways 3 m/s on concrete, distance before the tyres stop it: 78A 0.45 m, 87A 0.50, 101A 0.64; on ice 5.4 m (it keeps sliding).

## What was measured for the character (headless Edge, 03.12.2026, physics step 1/240 s)

96 falls (man and woman, four orientations, 0.3, 1 and 3 m, throws of 0 and 5 m/s, spins), 8 s each: none exploded, joints stretched 0.4 mm on median and 3.4 mm at most, hinge angles at most 0.6 degrees past the limit, mass 75.00 and 60.00 kg, mesh not stretched, 92 of 96 at rest within 7 s (median 1.6 s). Full table, method and the failed first attempt in `../../shared/physics/README.md`. One figure costs 1.2 ms per frame in the physics and bone update on this desktop, two (compare) 2.3 ms. Push of 200 N*s from standing: falls forward onto the hands in about 0.7 s. Trip: the shins catch the rail at x = 1.6 m, the person falls face down past it. On the board: the board stops at the rail, the rider is thrown forward and lands face down.

## Not checked

A real phone's frame rate and touch (the character costs about 4 times the skateboard's physics; a phone was not measured), Jarek's eye on how natural the falls look (the models have no balance control and no reflexes, they are limp or stiff, nothing in between; no twist at hips and shoulders), the push and trip strengths (E, tuned by eye), the board ridden over the ramp (only the rail was tried), Jarek's eye on the look and the feel, runs longer than 60 s, the bounce of a board on very soft ground. The numbers marked E in the materials table are estimates, so the table is a place to start, not a measurement.

## Panel and tile (03.12.2026)
- **The panel** is built from the lab's shared controls (`shared/lab-ui.js`, LabUI). Opened in the board's popup, it goes into the popup's left column through the LabHost contract (see `shared/README.md`), and the sketch's own panel is hidden. Full screen, it is a card beside the stage (soft look, 28 px sides). At the top: Drop / Reset / Copy config and Compare (the A/B tabs show only while comparing). Then three tabs, Object, Body and Drop, one at a time, and the readouts under them. Mass, friction and restitution follow the materials (Auto) until they are moved by hand. The readout bar on the stage shows only in Compare.
- **The tile** has two modes:
  - `?demo=1`: a rubber ball is thrown, bounces once and bursts a 3-2-1 pyramid of light boxes in short slow motion. The camera follows, then everything rewinds to the start, so the loop has no cut (about 78 frames at 30 fps).
  - `?thumb=1`: the moment of the burst.

  Both are on the tile's grey (#f3f2ee), with no floor (only its shadow), rendered at a higher pixel ratio.
