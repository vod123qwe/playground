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
