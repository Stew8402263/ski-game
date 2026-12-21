# GMA skiing feel: measurements from gma-freeride-upright.mp4

Source: `gma-freeride-upright.mp4` (Grand Mountain Adventure 2, 55 s, 1004×706 at 30 fps, unfolded
screen held upright). One continuous freeride run: open slope, a small jump with a crash, a slow
section, a long carve, tree skiing, a lodge area with pushing, more tree skiing, and a fall at the end.
The gray box from 0:40 to 0:50 covers a notification and was ignored.

Confidence key: **high** = measured directly and repeatable · **medium** = measured, but depends on
an estimate · **low** = rough estimate, treat as a starting point.

## How it was measured

- **Frames.** Pulled at 5 per second and tiled into contact sheets with timestamps. Frames are not committed.
- **Ground motion.** OpenCV tracked snow features (ski tracks, shadows, texture) around the skier in
  every video frame (30 per second). Each frame-to-frame motion gives the skier's speed across the
  ground, the direction they are travelling on screen, and how much the camera rotated.
  Script: `tools/track.py`.
- **Which pole is pressed.** GMA's pole icons (lower left and right) tilt while that pole is held.
  Matching each icon against an upright and a tilted template gives a press timeline for the whole
  run, so the recording shows what was pressed after all. Script: `tools/poles.py`.
- **Ruler.** Shoulders are about 17 px wide (about 0.45 m) and the two ski tracks are about 7–8 px
  apart (about 0.25–0.3 m), which gives **about 30 px per metre** near the skier. The camera looks
  down steeply (estimated 65°), so up-screen motion was stretched by 1/sin(65°) to undo foreshortening.
- **Travel direction.** Direction on screen plus the camera's own rotation gives the direction in the world.
- **Our game, same input.** GMA's exact press timeline from 36.3–51.5 s (13 presses) was replayed
  in our game at the inner-upright size (669×869) in the preinstalled Chrome, with a virtual clock
  so it records exactly 30 frames per second, starting at the same angle to the fall line
  (script `tools/record-game.cjs`, presses in `tools/gma-presses-36s.json`). The test slope is
  17° with no rollers. For our game the exact speed and direction come from the game itself, which
  is more precise than tracking video. `tools/sim.mjs` runs the same physics without a browser, for
  quick tuning searches.

## Skiing (GMA)

| What | GMA value | Confidence |
|---|---|---|
| Cruising speed in linked tree turns (36–53 s) | **about 16 m/s** (about 58 km/h), swinging 13–19 m/s | medium (the px-per-metre ruler could be ±30%) |
| Fastest straight running seen | about 19–20 m/s | medium (same ruler caveat) |
| Typical press length in linked turns | **0.8–1.5 s** (most about 1.1 s) | high |
| Gap between letting go of one pole and pressing the other | **0.1–0.2 s** (median 0.13 s) | high |
| Direction change per press | 37–115°, average about 60° (short 0.6–0.7 s presses straight after a long turn give only about 10°) | medium |
| Turn rate mid-turn, at about 16 m/s | **85–95°/s at its peak**, about 65°/s averaged over a press | medium |
| Typical turn radius | **about 13–16 m** | medium (scales with the ruler) |
| Switching turns | the old turn carries on about 0.15 s after the opposite press, crosses straight at about **0.2 s**, reaches about 90% at about **0.55–0.6 s** | medium-high |
| Letting go | the turn fades to straight in about 0.25 s | medium |
| Speed cost of a normal linked turn | **almost none**: speed in and out of a turn is within about ±15%, with no steady loss | medium |
| Sharp or skidded turns | peak about 170°/s at 10–15 m/s. One 1.5 s hard turn at 5 s halved speed (15 → 8 m/s) | low (can't tell from the video whether it was a drag-outward or a brake) |
| Slow-speed turning | snappy: about 30° in a quarter second at 2–5 m/s | low (one example) |
| Pushing (lodge area, 30–36 s) | quick alternating taps held **0.13–0.27 s**, **0.36–0.40 s apart**, speed 12 → 20 m/s over about 1.5 s with almost no change of direction | high for the timing, low for the speed gain (the slope helps too) |

## Snow spray (GMA)

- Puffy plumes of snow appear during the **hard middle of turns at speed**. In the tree run they
  appear on nearly every turn. The long carve at 23.6–25.4 s has a big plume. Confidence: high.
- **None when running straight** (0–4 s) or while pushing (30–36 s). Only a ski track is left. Confidence: high.
- Plumes hang about 1 s, about 1–2 skier-heights long, and trail behind on the outside of the turn. Confidence: medium.
- GMA also leaves **lasting ski tracks** in the snow. Confidence: high.

## Camera (GMA): saved for the cameras milestone, not applied yet

| What | GMA value | Confidence |
|---|---|---|
| Looking-down angle | steep, about **55–70°** (you see the top of the skier's head and shoulders, and trees lean outward) | low-medium |
| Distance to the skier | roughly **20–30 m** (from the ruler and a guessed 45–60° field of view), so the skier is small, about 30 px tall on a 706 px screen | low |
| Height above the skier | roughly 18–25 m (follows from the two rows above) | low |
| Skier position on screen | centred side-to-side (0.45–0.50 of the width), **below the middle** (0.60–0.70 of the height), leaving more view ahead | high |
| Following through turns | turns lazily: it follows the skier's direction at a rate of about **0.5–0.75 per second** (a 1.5–2 s time constant), lagging 0.3–0.6 s. In linked turns it swings only about **40%** as far as the skier | medium |
| During a long carve or a new direction | catches up over about 1–2 s, and the whole scene rotates visibly | medium |

Our current chase camera is low (10 m behind, 5 m up) and follows turns quickly (turn follow rate 4).
That is the biggest visual difference in `compare/side-by-side.jpg`, and it is the job of the
cameras milestone.

## Our game after tuning (v0.3.3), same 13 presses

| What | Ours (v0.3.2, before) | Ours (v0.3.3, after) | GMA |
|---|---|---|---|
| Direction change per press (°) | −120, +96, −151, +92, −74, +169… then stalled across the hill | −90, +62, −99, +38, −27, +79, −113, +61, −72, +79, −24, +69, −11 | −69, +37, −95, +47, −7, +54, −115, +75, −45, +76, −10, +46, +10 |
| Average size of the miss vs GMA | about 50° | **about 16°** | — |
| Speed through the turns | fell to 1–2 m/s (turned uphill) | **13.0–17.6 m/s, mean 15.6** | 13–19 m/s, mean 16.3 |
| Peak turn rate | about 128°/s | **about 85°/s** | 85–95°/s |
| Switching: straight after | 0.07 s | **0.13–0.2 s** | about 0.2 s |
| Switching: 90% of new turn after | 0.3 s | **0.5–0.55 s** | about 0.55 s |
| Turn radius | 6–10 m | **11–15 m** | 13–16 m |
| Spray during hard turning | almost never | **about 70% of the time** | most of the time |
| Spray when straight | never | never | never |
| Falls during linked turns on 22–40° slopes | 0 | 0 | 0 |

See `compare/turns-chart.png` for both games' travel direction and speed over the same presses, and
`compare/side-by-side.jpg` for matching moments from both games.

## Values changed (now the tuning panel defaults)

| Setting | Before | After | Why |
|---|---|---|---|
| Turn ramp-in (`controls.turnRampTime`) | 0.04 s | **0.4 s** | GMA takes about 0.55 s to fully switch turns |
| Tap max time (`controls.tapMaxTime`) | 0.22 s | **0.28 s** | GMA push taps last up to 0.27 s |
| Turn rate (`turning.turnRate`) | 2.6 | **2.3** | peak about 85–95°/s at 16 m/s |
| Sharp turn rate (`turning.sharpTurnRate`) | 5.5 | **4** | GMA's hardest turns peak about 170°/s |
| Carve angle limit (`carving.carveSlipDeg`) | 16° | **10°** | hard held turns skid a little at their peak, so they spray like GMA |
| Carve grip (`carving.carveGrip`) | 10 | **7** | the path follows the skis a little more smoothly through switches |
| Skid grip (`carving.skidGrip`) | 3 | **5** | stops a slight skid running away into a full skid and an edge catch on steep slopes |
| Skid friction (`carving.skidFriction`) | 0.6 | **0.3** | spray without bleeding speed: GMA keeps its speed through linked turns |
| Ideal tap rhythm (`pushing.idealInterval`) | 0.3 s | **0.37 s** | GMA's tap-to-tap spacing |
| Skid speed to catch an edge (`edgeCatch.sideSpeed`) | 9 | **11** | normal spraying turns never catch an edge, but hard sharp skids across a steep slope still do |
| Spray amount (`spray.rate`) | 160 | **300** | denser plumes |
| Spray lifetime (`spray.lifetime`) | 0.7 s | **1 s** | GMA plumes hang about a second |
| Spray puff size (`spray.size`) | 0.35 | **0.6** | puffier, more like GMA |

## Still different

- **Camera.** GMA looks down from high up and turns lazily. Ours is low behind the skier and snappy.
  Saved above for the cameras milestone.
- **Ski tracks.** GMA leaves lasting tracks in the snow. We leave none yet.
- **Short presses straight after a long turn.** GMA's barely change direction (about 10°). Ours give
  about 25°: the old turn carries on a bit longer in GMA.
- **Slow-speed turns.** GMA looks snappier when nearly stopped (one example only, low confidence).
- **Absolute speed.** It depends on the px-per-metre ruler (±30%) and on how steep GMA's slope was,
  which isn't known. Our 17° test slope gives a similar speed.
- **Pushing strength.** The rhythm now matches GMA's, but how much speed each push adds couldn't be
  separated from the slope.
