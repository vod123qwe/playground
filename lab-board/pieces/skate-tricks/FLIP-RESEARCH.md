# Flips and the catch: research (03.12.2026)

Why: Jarek felt that a flip stops dead when the input is released, which looks unnatural. He suspected that in skate. the board "still pulls the motion on a little, under its own momentum". Three parallel desk studies looked at EA's skate., other skate games and real-world physics. There are few hard numbers anywhere, so every claim below is marked as **fact** (a source states it) or **inference**.

## What we do today (game.js, `catchIt`)
- The flip rate comes from how far the input leans: 1.75 to 2.25 rev/s, that is **11 to 14 rad/s**.
- The board turns **only while the input is held**.
- Release is the catch: the roll **stops exactly where it is**. Within 55° (easy) or 30° (hard) of a whole turn it snaps level in about 0.1 s; outside that it is a bail.
- Spins (yaw) already coast for 0.09 s after release; flips do not.

## Findings
**EA skate.**
- Fact: the flick is a gesture read at 120 Hz and scored for speed and accuracy. It picks the trick and how hard it goes ([Game Developer, Blackwood](https://www.gamedeveloper.com/game-platforms/ea-s-blackwood-text-based-prototype-perfected-i-skate-i-s-control-scheme)).
- Fact: holding a flip trick is an optional setting, not the default ([EA](https://www.ea.com/games/skate/skate/news/get-control)).
- Fact: the pop comes from real forces, and the skater is physics chasing mocap ([Game Developer](https://www.gamedeveloper.com/design/new-tricks-scott-blackwood-talks-i-skate-i-and-i-skate-2-i-)).
- Inference: the catch is automatic, near the end of the turn, with a small tolerance.

**Other games.**
- In the physics games (Session, Skater XL, True Skate), the flick sets an angular speed and the board keeps spinning on its own. In Skater XL you "hold your feet out and the board keeps flipping".
- The catch is a separate step:
  - Session has Auto and Manual catch;
  - in Skater XL a stick click catches with one foot;
  - in OlliOlli a timed land press is graded Perfect, Good or Sloppy.
- Forgiveness matters. Roll7 found that strict press-to-land lost most players, so they softened it and kept a hard mode ([MCV](https://mcvuk.com/?p=23924)).
- No game publishes its tolerances in degrees.

**Real physics.**
- Fact: one front-foot flick at the pop gives the board its angular momentum. After that it spins freely, at a constant rate when no torque acts.
- Fact: the back foot catches the board and stops it. A late catch over-rotates, a weak flick under-rotates, and too little air means no time to finish ([Rad Math](https://tomrocksmaths.com/wp-content/uploads/2024/09/rad-math_-exploring-skateboarding-kinematics-world-records-and-the-intermediate-axis-theorem-thomas-shakespeare.pdf), [Red Bull](https://redbull.com/us-en/how-to-kickflip)).
- Estimate: a single kickflip spins at about 10 to 13 rad/s. **Our 11 to 14 rad/s is right.**
- Estimate: the feet stop the board over about 0.05 to 0.15 s, not instantly.
- Fact: about the board's principal axes, the long-axis flip and the vertical-axis shove-it are stable, while the transverse axis is unstable (the "impossible"). A 360 flip wobbles.

## Jarek's hypothesis: the board keeps going a little after release
- **Physics: supported.** The board has angular momentum and stops only when the feet stop it, over 0.05 to 0.15 s.
- **skate.: unclear, leaning yes.** No source states it directly. It fits the impulse model and the over-rotation that players report.
- **Our bug is not the run-out itself.** Our rotation exists only while held, so there is no momentum to carry on.

## Recommendation: a prototype with a switch (`?flip=hold|momentum|auto`)
1. **momentum** (recommended):
   - The flick sets the spin: lean and flick speed pick about 10 to 14 rad/s, more for a double.
   - The board then spins freely. Holding is no longer needed.
   - Release (or a tap) is the catch: the feet brake the spin over about 0.1 s, so it "pulls on a little".
   - The result is graded by where it actually stops: clean, sketchy (slower, fewer points) or bail.
   - Not catching means the board is still spinning at touchdown, which is a bail ("still flipping when it landed").
   - Doubles come naturally: catch one turn later.
2. **auto**: the same free spin, but the catch happens by itself at the nearest whole turn, if there is air time left (skate.-like). The risk is in air time, the landing angle and obstacles.
3. **hold**: today's model plus a coast after release (spin run-out plus a short braking), as the smallest change.
- Keep the 55°/30° tolerances as the starting point and tune them by playtest, since no data grounds them. Add Perfect/Sloppy-style grading instead of a hard bail near the limit.
- Later: an anisotropic inertia tensor on the Rapier board, so a 360 flip wobbles and shove-its feel heavier.
- Measure per mode (headless and by hand): the share of landed flat-ground kickflips on easy and hard, the catch time, and the spin at touchdown.

## As built, 03.12.2026
Switch: `?flip=momentum|auto|hold` in the address, or Settings → Flip (Momentum · Auto catch · Hold). The address wins. Default: **momentum**. The code is in game.js (`flipMode`, `pop`, `catchIt`, `flipStep`, `releaseCatch`, `tapCatch`); phys.js calls `flipStep` every frame and bails a board that comes down still flipping.

- **The rate** (all modes): the lean of the flick picks 1.75 to 2.25 turns a second, as before. In momentum and auto the flick's strength (how deep the crouch, how fast the flick) scales it by `0.9 + 0.5 x strength²` (an ordinary flick 0.9 to 1.15, only a full, fast one up to 1.4). Measured with the scripted pad flicks: 10.5 to 14.9 rad/s, median 12.5.
- **momentum**: after the pop the board turns on by itself (the servo follows a target that turns at a constant rate; a knock from a rail still wins against it). The catch is either letting go after holding on (the flick held for more than 0.15 s), or a fresh tap after a quick flick: a touch or click on the board side, the right stick pushed again, the pad's A, or Space. The result is judged where an even braking over 0.12 s would leave it (`w x 0.06` further on, about 40 degrees at 12 rad/s): within 65 degrees of a whole turn on easy, 35 on hard (tuned by the test below from 55 / 30; hold keeps 55 / 30), clean inside 22 / 12, sketchy between (slower, fewer points). Then the feet take the board in those 0.12 s from where it is, at the rate it turns, to the judged pose, ending at rest (a smooth curve: it visibly pulls on a little and settles); outside the window it ends where the braking leaves it and lands badly. Not caught before it lands: a bail, "still flipping when it landed". Catch a turn later: a double.
- **auto**: the same free turn; the catch fires by itself when the braked turn would come to rest on a whole turn. Holding the flick on keeps it going (the catch waits for the next whole turn after letting go). A tap still catches early. Too little air: it comes down still flipping, a bail.
- **hold**: the old model (it turns only while the board input is held), plus the same braking when it is let go (also when the spin is still held with two hands).
- Spins (shove-its) are unchanged: they still turn while the left hand holds and coast 0.09 s.
- The how-to's words for Flip and Catch follow the mode (gameui.js `sayOf`); the drawn gesture (flick, hold, let go) is still a valid way to do it in every mode, so it is unchanged.

### Measured (headless, 03.12; PHYSICS-NOTES.md section 8 has the method)
Flat ground, kickflips with a scripted pad: 3 leans x 2 crouch depths x 2 flick speeds, and either 7 catch times from 0.2 to 0.8 s after the pop ("absolute") or 7 offsets from -0.15 to +0.15 s around the moment the braked turn would end on one whole turn ("relative"). 84 tries each. Landed = a kickflip banked without a bail.

| mode | easy, absolute | hard, absolute | easy, relative | hard, relative | catch to settled | turn rate at touchdown (median) |
|---|---|---|---|---|---|---|
| hold (release to catch) | 33 / 84 | 21 / 84 | 41 / 84 | 22 / 84 | 0.17 s | 10.6 rad/s |
| momentum (tap to catch) | 18 / 84 | 11 / 84 | 34 / 84 | 18 / 84 | 0.13 s | 8.2 rad/s |
| auto (no catch input) | 77 / 84 | 63 / 84 | 77 / 84 | 63 / 84 | 0.13 s | 1.6 rad/s |

- The catch window, relative: hold easy 0 to +0.10 s (all 12 land), momentum easy -0.05 to +0.05 s (11, 9, 8 of 12) and -0.10 (6 of 12), hard about 0.05 s wide in both. Momentum with the old 55 / 30: easy 31, hard 16 of 84 (relative).
- What fails: momentum and auto "still flipping when it landed" are the weakest pops (a shallow crouch and a slow flick: about 0.45 s of air, not enough for a whole turn); hold lands those by catching at touchdown. Catching early lands it on its back; late, sketchy or a bail.
- Doubles: off the 10-stair (1.5 m drop), caught a turn later: momentum 3 of 5 timings, hold 3 of 5, auto 4 of 4 when the flick is held past the first turn. On flat ground none: the strongest scripted flick turned 14.9 rad/s, and two turns need about 17 in the 0.79 s of the highest flat pop.
- Every input catches: touch with one hand and two, the mouse alone and with keys (a click, Space or letting go after holding), the pad (the right stick again, or A). Darkslides out of a half flip over a rail still work (Half kickflip > Darkslide with a quarter spin).
