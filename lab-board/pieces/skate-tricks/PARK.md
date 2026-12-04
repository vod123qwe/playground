# Map: a street city (plan v3)

## Decisions
Jarek, 2026-12-02. In his words: "it must work, more spots, bigger", "mainly it has to be a street map". So it is one big map, mostly street, not a park.

This replaces the v2 skatepark in zones. From v2 we keep:
- rails close enough to jump from one to the next;
- soft banks instead of square boxes where it fits;
- the Own the Spot mode and Free skate.

There is only one small DIY corner with transitions. Most of the map is street obstacles (boxes, banks, stairs, rails, ledges), which the physics already handles well. The arc fix is only needed for the DIY corner.

## Inspirations
These are well-known street spots. We take the kind of obstacle from them, never their look or name:
- MACBA in Barcelona: a big plaza, long ledges, a gap down to a lower level;
- Love Park in Philadelphia: granite ledges and benches round a fountain, a few steps;
- Southbank Undercroft in London: banks and ledges under a roof;
- Brooklyn Banks in New York: brick banks under a bridge;
- Hubba Hideout in San Francisco: a ledge down a stair set;
- Pier 7 in San Francisco: flat ground, benches and curbs by the water;
- school yards and car parks: hubbas, picnic tables, parking blocks.

## Size and layout
The map is about **120 × 80 m**: three city blocks round two crossing streets. Sidewalks have curbs all along them, and the streets are one smooth ride.

| Area | What is in it | Sizes |
|---|---|---|
| Start | A sidewalk corner by the crossing; the street runs in two directions | |
| The streets | Two crossing roads with curbs, a few parking blocks, a manhole bump, a speed bump | Curb 0.15 m, parking block 0.12 m |
| Museum plaza (MACBA-like) | A wide plaza:<br>• two long ledges (0.35 and 0.5 m);<br>• a 4-stair gap from the upper level to the lower one (1.0 m drop, 3 m out);<br>• a bench row along the edge | Plaza 30 × 20 m |
| Fountain square (Love-like) | Granite blocks round a dry fountain:<br>• benches;<br>• 3 steps all round, which make a set of gaps | Square 20 × 20 m |
| Stairs and rails | Three stair sets next to each other:<br>• 5 stairs, with a handrail;<br>• 7 stairs, with a hubba ledge;<br>• 10 stairs, with a handrail in the middle | Riser 0.15 m, tread 0.36 m |
| Under the bridge (Banks-like) | Two brick banks facing each other (bank to bank), a wall at the top of one, a flat rail between them | Banks 1.2 m at 30°, 8 m apart |
| School yard | Picnic tables, a hubba down 4 stairs, a long flat bar, a manual pad | |
| Car park | Long lines of parking blocks to ollie in a row, a kinked rail by the ramp, a bank down to the street | |
| Rail line | Three rails, each ending where an ollie reaches the next one: flat → kinked → down a stair set | 6 m · 4 m with a 15° kink · 4 m down 3 stairs |
| DIY corner | A quarter pipe, a bank to wall, a small spine, built in an empty lot | QP 1.2 m |

Look: as now, "technical drawing+". Only rideable surfaces get the concrete texture. Facades, trees and lamps are plain and cast no shadow, and running into them is a bail.

## Spots (Own the Spot), about 12
Each spot is a zone marked on the ground (chalk or tape lines, softly lit). The 12 spots are:
- ★1 museum ledges;
- ★2 the museum gap;
- ★3 the fountain blocks;
- ★4 the 5-stair rail;
- ★5 the 7-stair hubba;
- ★6 the 10-stair (the big one);
- ★7 bank to bank;
- ★8 the school yard;
- ★9 the car park blocks (as many in one line as you can);
- ★10 the rail line (all three in one combo);
- ★11 the DIY corner;
- ★12 the crossing (a "game of lines" through the whole street).

The rules:
- **Starting.** In Free skate you start a challenge by riding into its zone. The name and the medal thresholds show up, then a short 3-2-1. In the menu (Levels), picking a spot puts you at its start.
- **Scoring.** Only tricks that start and land inside the zone count. Leaving the zone banks the combo.
- **Medals.** Bronze, silver and gold are point thresholds, with about 60–90 s each. Some spots also have their own goal, for example ★6 "land anything down the 10", ★10 "all three rails in one combo".
- **Progress.** The best score and the medal are kept per spot (localStorage `skate.game.spots`).

## Free skate
- The whole city, no time limit.
- The spots glow softly. Riding into one offers its challenge.
- The pause menu has "Teleport" to any spot.

## Order of work
1. The physics fix that is running now. Its most important part for this map is that the board must not sink into blocks.
2. The city as a layout file of street pieces, plus the colliders.
3. The spot zones and the challenge flow.
4. Tests on every spot: ride in, land the obvious trick, no clipping.

## As built, 03.12.2026 (Own the Spot in the City)
The zones live in `spots.js` (data, point-in-polygon, the saved bests), the drawing and the challenge flow in `game.js` (the `Own the Spot` block), the list in `gameui.js` (`levels()`, `offer()`) and `shell.js` (Teleport in the pause menu). Where it differs from the plan above:
- **★11 is "The kickers", not the DIY corner.** The city has no quarter pipe, bank to wall or spine yet. The spot sits on the two road kickers; its goal is to fly 1.5 m off the first one.
- **★10 has two rails, not three.** The rail line is a flat rail and a handrail down 3 stairs; there is no kinked rail. Its goal is the handrail.
- **★12 is the N-S road only** (the whole-street game of lines would cover the start of Free skate and offer a challenge at once). Goal: five tricks in one combo.
- **Leaving the zone**: a combo that has landed on a rail is banked at the line; a combo in the air does not count. A combo counts only if it started and landed inside.
- Medal thresholds and times are guesses; nobody has played them for balance yet.
- `?tech=<id>` (gesture-tricks, soft-rail-entry, forgiving-landing, line-gates): one technique alone for the lab's Techniques page. A small autopilot pushes and steers (and ollies the manual pad in the line) until a real key is pressed, and puts the board back after a bail.

## Plan v4, as built 03.12.2026 (a roomier city)
Jarek, 03.12: "the maps are too tight, I have to turn very quickly"; the quest area should be quieter, only one visible during a task, and the rest fades into fog. Answers to the questions: spread the spots, wide streets, tubes and rails instead of curbs and steps, a pleasant ride with a run-up long enough before each spot; "Show how" during a run. Fog only during a task; in Free skate no zones at all.

**The map** (park.js, the city block): about **160 × 100 m** (x -80..80, z -50..50), six blocks round three roads. The main street runs east-west (z -6..6), two cross streets north-south (x -34..-22 and 22..34), each **12 m wide**. Everything is **flush with the road**: no curbs, no sidewalk step, no parking blocks. The roads are only a darker glaze with dashed centre lines, painted edge lines and zebras at the crossings. Free skate starts on the main street at x -70, riding east. The facades stand 2 m past the edge of what you can ride.

**Rails** now come in four looks, all the same thin round bar for the physics: a handrail, a fatter low round **tube**, a **flat bar** and a **kinked rail** (two rails linked: the grind runs on round the kink). Granite **ledges** have **steel caps** on their grindable edges.

| ★ | Spot | Block | What is there | Run-up to the trick (m) | Goal |
|---|---|---|---|---|---|
| 1 | Museum ledges | NW | two 14 m ledges (0.35, 0.5) with steel caps, a flat bar between | 17 | grind the high ledge |
| 2 | The museum gap | NW | a terrace 0.9 m high, 6 stairs down (a handrail on their north side), a bank down beside | 18 (on the terrace) | land down the gap |
| 3 | Fountain blocks | N | an 8 × 8 m granite block 0.45 high, steel caps all round; a low tube to the north | 17 | grind the block |
| 4 | The 5-stair rail | NE | ramp up 9 m, deck 8 m, 5 stairs, handrail on the lane's north side | 27 (10 flat + ramp + deck) | grind the handrail |
| 5 | The 7-stair hubba | NE | the same lane shape, 7 stairs, a hubba on the south side | 27 | grind the hubba |
| 6 | The 10-stair | NE | the same, 10 stairs (1.5 m), handrail on the north side | 27 | land down the 10 |
| 7 | Bank to bank | SW | a deck 1.2 m high, a bank down, 18 m flat with a round rail, a bank up to a wall | 17 (deck, bank, flat) | grind the rail |
| 8 | School yard | S | ramp, deck, 4 stairs with a hubba (south) and a handrail (north); a 16 m tube; picnic tables | 19 | grind the hubba |
| 9 | The tube line | SE | four low round tubes (0.25 to 0.35) in a row, 4 m long, 1.8 m apart | 18 | three tubes in one combo |
| 10 | The rail line | SE | a low round rail, a ramp up to a deck, a kinked rail (flat along the deck, down 4 stairs) | 16 | grind the kinked rail down |
| 11 | The kicker | N | a kicker 1.8 m long, 0.35 high, 25 m of landing | 17 | fly 1.5 m past the lip |
| 12 | The row | SW | a ledge, a tube, a flat bar, a low ledge, in one line 2 m apart | 17 | five tricks in one combo |

Changed or replaced from v3: the car park blocks became **the tube line** (★9); the road kickers became **the kicker** in a plaza (★11, nothing on the roads any more); the N-S road line became **the row** (★12); the rail line got its **kinked rail** (★10). After every spot there are 10 m or more of open ground (often a flush road) before anything else. Sizes kept realistic: riser 0.15, tread 0.36, rails 0.3 to 0.6 above what they stand on.

**Quest zones** (game.js, the `Own the Spot` block):
- A challenge starts only from the menu (Levels, City spots). It puts the rider at the spot's run-up. Riding into a zone in Free skate does nothing and no zone is drawn. Teleport (pause menu) only rides you there.
- During a challenge only its zone is drawn: a thin ink line on the ground (16% opacity), darker corner marks (40%), the spot's number (32%). No glow, no walls.
- **Zone fog**: three's fog chunks are patched once (top of game.js) with the world position of every fragment. Outside the zone's box (plus 1.5 m) and its run-up lane (start to the zone, 6 m wide) things fade into the sky colour by world distance over 10 m, up to 97%. It eases in and out over 0.6 s. The board itself never fades (its materials are marked `userData.noZoneFog`). It rides on the scene's own fog, so the shadow pass is untouched.

**Show how** (gameui.js `how()`): during a spot's run, a quiet "Show how" row under the goals (also **H**, or the pad's **left bumper**). It opens a card: the goal, one line on the line to take (`tip` in spots.js), and each trick the goal needs (`how` in spots.js: names from the trick list), drawn as in the trick list: the gesture for the device in the hand (tabs switch it) next to the board doing it, plus the how-to's words. The run's clock stands still while it is open. H, the bumper, Esc, the X or "Back to the run" closes it.

**Not done / open**: the DIY corner (quarter pipe, bank to wall, spine) is still not in the city. Medal thresholds and times are still guesses. The spot tests are scripted (a placed board, a timed pop), not a human.

## 03.12, round 2: the vert ramp, the Top camera, the round sheets
- **Vert ramp 24 m wide** (was 8): `VT.z0 -12, z1 12` in park.js. The north end (z0) is closed by a wall 1 m higher than the decks, from the back of one deck to the back of the other. The south end (z1) is open: past it the zone fog (the same world-distance fog as the city's zones, softer: 6 m) fades the world, and 2.5 m out a soft fade to the fog's colour puts the rider back on the deck (`.gfade` in game.js). Pumping, airs and the coping are unchanged; see PHYSICS-NOTES.md section 7 for the numbers.
- **Top camera** (the new default, first on the camera switch): high, from the south, a fixed heading (it never swings round with the board), looking down at about 57 degrees, a little ahead of the board along its speed; it does not rise with an air. On the vert ramp Top is a side view from the open end, nearly level, wide enough for both copings and the highest air, following the rider along the ramp slowly. Behind, Follow, Side and Wide stay on the switch (C, Y, the camera button). A saved camera setting moves to Top once (`skate.game.camTop`). The perspective camera's near and far planes follow the view (real.js `camNear`, `camFar`): Top uses 0.5 to 160 m, so the road paint 1 mm above the ground does not flicker.
- **Round sheets** (gameui.js `intro`, `summary`): one white card like Show how. Mono caps eyebrow, left-aligned title, medals as three chips (earned in ink), numbers with small mono labels, the goals as the HUD's checklist (open circle, thin ink tick when done; the HUD list uses the same now), buttons Levels (quiet), Again (outlined, with its key), Next round (dark pill). In with the board's ease (rises 22 px and settles, 0.5 s), out the same way down (0.24 s). A phone gets a sheet from the bottom, compact in landscape.

## 03.12, round 3: the tube line for manuals
The tubes of ★9 are now 3.5 m long and 3.4 m apart (were 4 m and 1.8 m), their legs 14% in from the ends: the line is ridden grind, drop off the end into a manual, ollie onto the next tube from the manual, all in one combo (Jarek: "that way I can do combos between the tubes"). The goal stays three tubes in one combo; the medals went up to 1,500 / 4,000 / 9,000 because a linked line multiplies (about 10,000 in the scripted run). Popping straight from one tube to the next is no longer possible (too far).

## 03.12, round 4: the Hill, the Park's new lines, the Chase camera, the Textured look

### The Hill (a second map; the City stays)

A district on a slope, +x is downhill. Three lines run down it in lanes of their own (profiles of boxes, wedges and steps along x, like the City); the plaza is at the bottom (x -13..18, 1.0 m up), the ground below it. Each line is a round in Levels with its own start at the top; `Hill` is also free to ride.

| Round | What it is | Goals |
|---|---|---|
| hill-1 Downhill (z -40..-24) | 20 m descent (5.0 to 3.0 m), kicker, flat tube, handrail down 6 stairs (the stairs right of it gap-able; a wall with a steel edge on its left), run-out with a manual pad, bank down to the plaza | tube, stairs, manual in one combo; the same over the handrail; 4,000 |
| hill-2 Tube cascade (z -18..-6) | flat tube, kinked tube down a bank, rainbow tube, low ledge; 5 and 5.6 m between the tubes | two tubes in one combo; all four; 6,000 |
| hill-3 Stair cascade (z 2..18) | slope off the top, deck tube, 3 stairs + handrail, landing + tube, 5 stairs + hubba, landing + tube, 7 stairs onto a low ledge; landings fall 4 %; a wall (0.4 m) all the way down on the left: the second route | top to bottom in one combo; switch routes; 6,000 |
| hill-4 Plaza fork | 12 m ledge; a planter splits the last 4 m: north edge, left (the deck ends: a 1 m gap); south edge, right (bank down, flat bar) | each side once; 5,000 |
| hill-5 Gap to manual (extra) | off the deck's end into a manual, out of it onto a bench | gap into a manual; then a bench; 3,000 |
| hill-6 The wall (extra) | the stair cascade's left wall as one 58 m ledge | down one set; the whole wall; 4,000 |

Proposed, not built: Bank to rail (plaza), Hubba to manual (line 3), Downhill race (line 1 against the clock).

**The numbers** (scripted pad, virtual clock): an ollie off flat ground reaches 0.47v / 0.57v / 0.65v m (weak / normal / full; air 0.47 / 0.57 / 0.67 s; apex 0.28 / 0.41 / 0.56 m) at 3 to 7 m/s. A tube grind loses about 0.1 m/s per 4 m; the 58 m wall 5.1 to 2.85 m/s. A drop off a tube's end lands 1.0 to 1.4 m on; a full pop off it at 3 m/s 2.27 m on. The shortest manual before a pop: 0.07 s pre-crouched, 0.17 s with a normal crouch. Speeds: line 1 5.6 to 6.2 m/s at the slope's foot (1 to 3 s of pushing); line 2 4.4 to 5 m/s at x -74; line 3 5.3 to 5.6 on the deck (3.0 to 3.9 before the slope off the top was added), 3.3 to 4.0 at the top of the 7. The 5 m gaps between tubes cannot be jumped: a full pop off the end at 5.1 to 5.3 m/s comes down about 4 m on, into the next tube's leg (6 of 6 tries bailed); drop, manual, ollie lands on it. Where a wall made of several solids bends, the next solid starts 3 cm lower (`HL.seam`): level with it, its end face stopped a grinding board dead (5.2 to 1.4 m/s).

**Scripted runs of the intended line**: hill-1 one combo 7/9, over the handrail 5/9; hill-2 three tubes 6/6, all four 4/6; hill-3 top to bottom 6/9 (3/3 on the final layout), all six elements 2/9; hill-4 left 2/2, right 3/3; hill-5 4/4; hill-6 3/10 (the end-on entry is a 0.1 s window: open).

### The Park's new lines (the old corner stays for its three rounds)

South of the old corner, flat ground, along +x. Built like the Hill, plus quarter pipes (one curved solid each, a metre of flat apron in front of the toe).

| Round | Line | Goals | Scripted |
|---|---|---|---|
| park-4 Flow line (z 8..16) | roll-in from a 1.8 m deck (5.5 to 5.7 m/s at its foot, no pushing), a 0.45 m pyramid with a down rail on its south side, a 0.45 m spine with a 0.5 m flat top, a manual pad, a 1.2 m quarter (2 m deck) | the pyramid's rail; over the spine, then a manual on the pad; 3,000 | rail 7/12, spine + pad manual 3/3 |
| park-5 Street line (z 20..28) | 1.2 m deck, handrail down 8 stairs, manual pad (3 m after the rail's end), flat bar (3.5 m after the pad: too far to jump from it), ledge (0.4 m, 3.5 m after the bar), a bank up to a small deck | handrail, pad manual, flat bar in one combo; and the ledge too; 5,000 | whole line 3/4 |

Not built: a hip and a bowl (both need a surface sloping in two directions; the layouts are profiles along x). A spine with a sharp apex threw a board in a manual on its back, and a 0.6 m spine sent a manual back down: the spine is 0.45 m with a flat top. Speed after the spine is about 2 m/s: the end quarter cannot be aired from the line (open).

### The Chase camera (the new default; saved settings move to it once)

30 degree perspective, about 6.5 m behind, 8.6 degrees down (the horizon a little over half way up from the middle of the picture), a look-ahead of 1.1 to 1.8 m with speed, the heading eased (2.4/s). It rises where it would be under a deck or a slope behind it, and where a deck's edge would hide the board. On the vert ramp Chase is the side view (behind, it would swing 180 degrees at every wall: see the screenshots). The other views stay on the switch.

### Look switch (Settings → Look, `?look=textured|technical`, saved)

- **Textured** (default): steel dark with a white highlight line and a polished strip where it is ground, brushed; pieces a light concrete over a darker, calmer ground and decks; banks, kickers and quarters a warmer concrete with trowel sweeps and fine fall lines; every slope shaded by its angle (shader, `slopeShade`); a dark nosing on every step; a steel coping on every bank's top edge; contact shadows at the foot of every piece and under every bar; darker ink; the road an asphalt grey; the sun's shadows in a 28 m square that follows the board in x and z.
- **Technical**: exactly the look before round 4 (one textured concrete, light full metal, plain old-park concrete, no marks, ink 0.42, the light slabs, the studio's 1.4 m shadow square at z = 0).
- Gameplay, maps, colliders, heights, camera and fog are the same in both.
- Wiring: `kit.js` DEF `look`; `shell.js` the Look row calls `game.setLook`; `game.js` `LOOKS`, `lookNow()`, `setLook()` (the ground texture, `slabTex`), the shadow call in the camera step; `park.js` `LOOK` (material properties per look), `setLook()` (exported), `lookOnly` (the marks only Textured shows), `slopeShade` (its `uSlK` uniform is 0 in Technical); `real.js` `followShadow(x, z, y, ext)`.
- **Restore by files**: a copy of the whole folder as it was when the switch went in is in the session scratch folder `skate-v4/snap_technical/` (the readability, contrast and shadow work was already in it, behind nothing); the files as they were before any of round 4's visual work (app, game, gameui, index, levels, park, phys, real, shell, kit, diagram) are in `skate-v4/bak4/`. To go back by files: copy them over the piece's files (they carry their own `?v=` numbers, so the browser reloads them). The switch is the normal way back.

### Shadows (found)

The sun's shadow camera covered 1.4 m round x at z = 0 (`followShadow(x)` and the studio's frustum): in the City and on the Hill nothing cast a shadow, only the board's own soft patch showed. Textured now aims it at the board (x, y, z), 28 m across, 70 m deep, bias -0.0006, normal bias 0.03, radius 3, map 2048. The solids, bars and posts cast and receive; the merged decoration receives only.

## 03.12, round 5: the hip and the bowl (surfaces that slope both ways)

**How it is built** (park.js, "surfaces that slope both ways"): a field is a height function h(x, z) over a footprint (`PKF`, `hipField`, `bowlField`). The ground query (`parkAt` → `fieldAt`) takes the highest of the profiles and the fields, with the slope both ways from a central difference (gx, gz). Each field builds one closed triangle mesh in world space (`solids.meshes`): phys.js makes it one trimesh collider with its inner edges fixed, and the unsink pass leaves it to the engine (as the pipe). The drawn faces use the same vertices: flat for the hip's planes, smooth for the bowl's wall. Both looks apply: the walls and faces use the bank concrete (slope shading, fall lines), the decks the deck concrete.

- **Hip** (line C, z 32..44, centre x -6): a 1.2 m square pyramid turned 45 degrees, faces at slope 0.7 (35 degrees), a 0.5 m diamond deck on top; one crease points at the rider coming along +x, the faces either side of it meet at 90 degrees in plan. A steel angle on each crease; the two creases along x are grindable ledges (`pkHipFront`, `pkHipBack`). A roll-in from a 1.8 m deck before it (5.5 to 5.6 m/s at its foot), a bank up to the bowl's deck after it.
- **Bowl** (x 8..23, z 32..44, a 1.8 m deck): bottom a 6 x 4 m rounded rectangle (1.5 m corners), its shallow (west) end 0.6 m higher than the deep (east) end; walls a 2.0 m radius transition up to the deck: 1.2 m deep and about 63 degrees at the lip at the shallow end, 1.8 m and about 78 degrees at the deep end; about 10 x 8 m at the rim. Coping: a closed chain of steel tube pieces round the rim (its top 3 cm over the deck; capsule colliders, a grind runs on round it). A dark tile band under it, inked lines at the rim and at the bottom's edge.
- **Rounds**: park-6 Hip transfer (air across the crease; with a flip or shove-it; 2,000), park-7 Carve the bowl (one lap without stopping, three laps, grind the coping). A lap counts the angle round the bowl's centre while the board keeps moving inside it; a stop (under 0.6 m/s on the ground), a bail or leaving resets it. Air events (takeoff and landing points) go to the goals.

**Measured** (scripted pad, virtual clock):
- Carving: on one line (1.2 m into the side walls, 0.3 m into the ends), from 5 m/s. Pumping (crouch going down): lap 1 2.81, then 3.08, 3.04, 2.79, 2.93 m/s at the end of laps 2 to 5 (never under 2.65); from 4 m/s 2.62, 2.89, 3.00, 2.73, 2.91. Without pumping: 1.64 m/s after lap 1, nearly stopped in lap 2 (21.8 s). The pump is the vert's (same rate and limit). On lines that ride higher up the walls the script loses speed (it turns too late at the shallow end).
- Max sink of the board into the bowl's walls: 3 to 13 mm over a run (the deeper lines most), no bail from it.
- Airs out of the bowl (straight at a wall from the bottom, 6 to 7 m/s, pop near the lip): 3 of 3 came back in (apex 0.11 to 0.77 m over the deck).
- Coping grind (ollie onto the coping from the deck, along the south rim at about 3 m/s): it grinds round the corner and loses about 0.3 m/s per metre; popped out straight it lands on the deck in one combo 3 of 3; leaning into the bowl or onto the deck in the grind hangs up (2 of 2).
- Hip transfer (angled approach, pop just before the crease): 5 of 6 across (the miss never reached the crease). Before the fix 0 of 7: the air assist that pulls a pop on a steep slope back down it (`airPull`) pulled every transfer back onto the face it left; it now skips the hip (`airPull.skip`). The spine still has it (Jarek has not decided on the spine pop).
- Frame rate in the bowl and at the hip: 144 fps in both looks (headless Edge, capped at 144 by vsync).
- The chase camera inside the bowl stays above the rim (its ground check and the line-of-sight check lift it): see the screenshots.

**Found and changed**: the coping as ledge pieces on the mesh's own rim edge braked a 50-50 from 2.9 to 0.8 m/s in 0.2 s; it is a tube chain now. The tile band was first drawn at mismatched heights (a zigzag); it is now taken from the wall's own height.

**Open**: the Wall round's entry (Hill) and the spine pop are still open (no decision yet). The hip-transfer flip goal is not tested by script (the script only ollies).

## 03.12, round 6: the map picker

Main menu → **Maps**, and the pause menu's old Teleport (now **Maps**, on every map). On the left the maps (City, Hill, Park, Vert ramp, Street, Estate, Rail, Flat), each opening into its spots and rounds (number, name, goal, medal or stars). On the right a window onto the real scene from high up: a flat (orthographic) camera at the iso angle, 35 degrees down and 45 round, framing the selected map or spot (the camera eases there as the game's camera does); a spot or a round shows its zone outline (the challenge one) and a ring and arrow on its start. Under it the facts (map size; spots and rounds; a spot's zone, run-up and medal points; a round's zone, time, goals and score goal, the best) and the actions: Ride here (free skate there, on the start), Start the spot / Start round. Lists: arrows, D-pad or stick move, A or Enter selects then starts, B or Esc back; a mouse hover selects; a tap selects, a second tap starts. Phone upright: the window on top (half the height with the facts), the list under it.

How it is wired: `gameui.js` `maps()` (the list, the facts, the actions; it sends the window's rectangle with each preview); `game.js` `mapPreview`, `mapClose`, `mapFrame` (fits the map's or the spot's rectangle, with its height, into that window), `mapStep` (the game holds still: update returns there; the board is hidden), `mapStill`; `app.js` stops drawing once the camera has settled (the last frame stays: 0 draws in 2 s settled, measured) and draws again while it moves; `real.js` `orthoNear` / `orthoFar` (a wide map needs a deeper flat camera than the studio's); `shell.js` the menu entries and `UIS.hooks.resume` (a ride started from the pause menu resumes). The map rectangles are `MAPRECT` in game.js.

Waiting for Jarek (not built): a skate.-like pad layout (right stick half-way down or up = manual or nose manual, a full flick = pop; left stick steers only; A pushes).

## 03.12, round 8: a bigger bowl

Jarek: "the bowl we have is a little too small". About 1.45 times in plan:

| | before (round 5) | now |
|---|---|---|
| flat bottom | 6.0 x 4.0 m, corners 1.5 m | 10.4 x 6.8 m, corners 2.0 m |
| at the rim | about 10 x 8 m | about 14.3 x 10.7 m |
| deck (plateau) | 15 x 12 m (x 8..23, z 32..44) | 20 x 16 m (x 8..28, z 30..46) |
| transition, depths | R 2.0 m; 1.2 m shallow end, 1.8 m deep end | the same |

The hip (x -6), the roll-in and the bank up onto the deck stay where they were (the bank now runs the deck's whole 16 m); lane B (z 20..28) stays clear (2 m to the deck). L7 Carve the bowl: start on the deck's south-west corner (9.5, 31.2), zone x 7..29, z 29..47, laps round (18, 38). The picker frames the Park to z 47.

Carving, the same scripted line (1.2 m into the side walls, 0.3 m into the ends), pumping, from 5 m/s: speed at the end of laps 1 to 5 **before** 2.81, 3.08, 3.04, 2.79, 2.93 m/s (about 5.4 s a lap); **now** 3.55, 4.09, 4.21, 4.35, 4.16 m/s (about 6.4 s a lap, never under 3.3). Without pumping the board still stops in lap 2 (before 1.64 m/s after lap 1; now 2.83 m/s after a 12.8 s lap 1). L7 with the pumped run: one lap and three laps done. Max sink into the walls 10.6 mm.
