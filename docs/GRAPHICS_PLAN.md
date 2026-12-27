# Graphics upgrade: plan and progress

A new session can carry on from this file. Corey's full brief is below in short form; the rules come first.

## The rules

1. No change to skier physics, controls, trick logic, camera behaviour or scoring. Priorities: controls, tricks, exploring, then graphics. If a graphics change hurts one of the first three, the graphics change loses.
2. Keep Three.js and WebGL 2 as they are. If a technique truly needs something else, ask Corey first. No new libraries.
3. One height for everything: `M.hf` / `M.shape.heightAt` (built in `src/world/mountain/mountain-build.js`). The drawn snow must match it under the skis.
4. Erosion and wave function collapse run ahead of time with a fixed seed, and their results are saved in the repo. Neither runs while playing.
5. Every technique has its own on/off switch (`src/core/graphics.js`), shown in the hidden Graphics Test panel. With every switch off, the pictures are the same as version 0.20.0 (0.16.0's look, with the new cameras and skier).
6. The look: clean, stylized, bright snow, readable from a high camera, inspired by Grand Mountain Adventure but all original. Not photorealistic.
7. Also everything in `CLAUDE.md`: plain ES modules, no build step, relative paths, JSDoc types (`npm run check`), numbers in `src/config/`, files under about 400 lines.

## How it fits together

- Engine: Three.js 0.187 (in `vendor/`), WebGL 2, plain ES modules, published by GitHub Pages from `main`. Corey publishes: Create PR, then merge.
- The ground: `terrain-build.js` sculpts a 191 × 281 grid, 4 m apart, from `layout.js`, read with Catmull-Rom curves (`heightfield.js`). Jumps are added on top (`shape.heightAt`).
- World axes: downhill is −z, x = −across, z = −down. The map is x −360 to 400, z −1000 to 120.
- Cameras: Behind and In front (both high up, looking down), and the gondola (sees the horizon).

## Shared data formats

| Data | Where | Made by | Used by |
|---|---|---|---|
| Final height | `M.hf` (`heightAt`, `sample`), and `M.shape.heightAt` with the jumps | Sculpted ground + baked `delta` | Physics, clipmaps, placing things |
| `delta`, snow depth, water flow, sediment | `M.terrainData`, a `TerrainData` (`src/world/mountain/terrain-data.js`): `Float32Array`s on a 381 × 561 grid, 2 m apart, same corner as the ground. Saved in `src/world/mountain/baked/terrain.js` by `node scripts/bake/terrain.mjs`. `null` when erosion is off or the layout changed since the bake | Agent A | Splatting, placement |
| Protected mask | `M.protectedAt(x, z)`: 1 = must not change, 0 = free (`src/world/mountain/protect.js`). Runs plus 10 m, fading over 24 m; also stations, towers, buildings. 23% of the map is protected, 61% is free | Lead | Erosion, placement |
| Sun and sky | The atmosphere object from `src/look/atmosphere/` (see its typedef) | Agent C | Light, haze, image-based light, sun rays |

| Dressing | `M.dressing`, a `Dressing` (`src/world/mountain/dressing/index.js`), saved by `node scripts/bake/dressing.mjs`; `null` when off. `M.trees`, `M.forestMask` and `M.obstacles` already include it | Agent E | Collisions, drawing, forest-edge snow |
| Ground types | `createSplat(M, tuning)` (`src/look/splat/index.js`), given to `snowSurface.useSplat`, switched live by `snowSurface.showSplat` | Agent D | The snow's shader |
| Ice, for a reflection | in the snow's shader, `float snowIce` (0 to 1), set before the lighting | Agent D | Joined to agent F's reflection by the lead |
| Sky reflection | `look.ibl` with shared `uniforms` and `glsl` declaring `vec3 iblReflect(vec3 dir, float rough)`; world directions, linear colour, 0 when off | Agent F | Ice, goggles |

| Snow depth map (ski tracks) | `src/fx/carve/press.js`: 1024 × 1024 points over 64 m round the skier, two 16-bit floats a point: red = groove 0 to 1, green = berm 0 to 1. Shared uniforms `uPress`, `uPressMap`; shader functions `pressInside`, `pressAt`; `pressHeight` turns them into height. A drawing only, made again every frame from the list of track pieces | Agent B2 | The snow's shader (C2), the old track ribbon |
| Two saved mountains | `src/world/mountain/bakes.js`: the soft one (loaded always) and the craggy one from 0.19 (`terrain-craggy.js`, `saved-craggy.js`, fetched only while "Softer hills" is off) | Agent A2 | `buildMountain` |

`delta` is exactly 0 for at least 4 m past every run edge, so heights there are bit-for-bit what they were.

## Who owns which files

The lead owns everything not listed, merges one branch at a time, and runs all checks after each merge.

| Agent | Files | State |
|---|---|---|
| A erosion | `scripts/bake/**`, `src/world/mountain/baked/terrain.js`, `tests/erosion.test.js` | merged |
| B clipmaps | `src/world/clipmap/**`, `src/config/tuning-clipmap.js`, `src/look/snow.js`, `src/world/mountain/jumps-mesh.js`, `scripts/graphics/clipmap.mjs`, `tests/clipmap.test.js` | merged |
| C sky | `src/look/atmosphere/**`, `src/look/sky.js`, `src/look/light.js`, `src/look/world-look.js`, `src/config/tuning-sky.js`, `scripts/graphics/sky.mjs`, `tests/atmosphere.test.js` | merged |
| D splatting | `src/look/splat/**`, `src/look/snow.js`, `src/config/tuning-splat.js`, `scripts/graphics/splat.mjs`, `tests/splat.test.js` | merged |
| E wave function collapse | `src/world/mountain/dressing/**`, `scripts/bake/dressing.mjs`, `scripts/bake/dressing/**`, `trees-mesh.js`, `props-mesh.js`, `props.js`, `masks.js` (all in `src/world/mountain/`), `src/look/pine.js`, `src/look/rocks.js`, `scripts/graphics/dressing.mjs`, `tests/dressing.test.js` | merged |
| F image-based light | `src/look/ibl/**`, `src/look/light.js`, `src/look/sky.js`, `src/look/world-look.js`, `src/look/composite.js`, `src/look/post.js`, `src/look/skier-figure.js`, `src/config/tuning-ibl.js`, `scripts/graphics/ibl.mjs`, `tests/ibl.test.js` | merged |
| G sun rays | `src/look/rays/**`, `src/look/post.js`, `src/look/composite.js`, `src/look/world-look.js`, `src/config/tuning-rays.js`, `scripts/graphics/rays.mjs`, `tests/rays.test.js` | merged |
| H performance | `src/core/quality.js`, `screen.js`, `loop.js`, `frame-stats.js`, `src/main.js`, `src/look/light.js`, `src/look/blur.js`, `src/world/mountain/trees-mesh.js`, `src/ui/graphics-test.js`, `css/graphics.css`, `src/config/tuning-quality.js`, `scripts/graphics/perf.mjs`, `tests/quality.test.js`, `tests/perf.test.js` | merged |
| I reviewer | reads everything, changes nothing | done; last look found no failures |

## Checks after every merge

Run these at the same time where possible:

- `npm run check` and `npx vitest run --dir tests` (`--dir` keeps out agents' unfinished copies in `.claude/worktrees`; includes the feel test, `tests/feel-baseline.test.js`: fixed inputs on every route must end within 1 mm of version 0.16.0. Never re-record it to make a graphics change pass.)
- `node scripts/mountain/sim.mjs --many=20`, `drops.mjs`, `ski-routes.mjs`, `features.mjs`
- `node scripts/graphics/sky.mjs` (banding, presets, haze on every material exactly once)
- `node scripts/graphics/clipmap.mjs` (height under the skis, cracks, popping; about a minute) and `node scripts/graphics/fallback.mjs` (a phone without float textures gets the old ground)
- `node scripts/graphics/ibl.mjs` (nothing lit twice, no clipped snow, blue shade; about a minute)
- `node scripts/graphics/splat.mjs` (where each snow type lies, live switching; about a minute)
- `node scripts/graphics/dressing.mjs <folder>` (off-run spots: everything drawn can be hit, nothing floats)
- `node scripts/graphics/rays.mjs` (sunbeams: nothing when off, no leaks from snow, trees and skier stay clear; about 80 s)
- `node scripts/graphics/carve.mjs` (pressed-in tracks: shape, jumps, Rewind, fading, cost), `node scripts/graphics/grounding.mjs` (contact shadows, spray, far haze) and `node scripts/graphics/snowlook.mjs` in parts, `--only=morning,midday,golden,glints`, `--only=live,tracks`, `--only=shimmer` (GMA's colours, no pure white, blue shade, shimmer)
- `node scripts/graphics/perf.mjs --only=hitches,memory` (or `levels`, `folds`, `lost`; see its header: no shader made while skiing, texture memory, quality levels, folding, losing the graphics)
- `node scripts/graphics/panel.mjs` (the Graphics Test panel and every switch)
- `node scripts/graphics/shots.mjs <folder>` (7 fixed spots × 3 layouts), then look at the pictures. `python3 scripts/graphics/diff.py reference/graphics/baseline <folder>` compares; with every switch off (`--graphics=erosion:0,clipmap:0,sky:0,ibl:0,splat:0,wfc:0,rays:0,hills:0,carve:0,powder:0,gma:0,contact:0,puffs:0,quality:high`) every number must be 0.00.
- `python3 scripts/graphics/sheet.py out.jpg --cols=3 a.jpg b.jpg …` puts pictures side by side.

## Progress

Corey's full brief, with each agent's section, is in `docs/GRAPHICS_BRIEF.md`.

- [x] Phase 0: baseline pictures (`reference/graphics/baseline/`), feel test, Graphics Test panel (hold the pause button), protected mask, shared formats
- [x] Wave 1: A erosion (merged; `node scripts/bake/terrain.mjs`, about 15 s, writes `src/world/mountain/baked/terrain.js`)
- [x] Wave 1: B clipmaps (merged; 8 rings, one draw call, about 8.7 MB of textures)
- [x] Wave 1: C sky (merged; `look.atmosphere`, typedef in `src/look/atmosphere/index.js`)
- [x] **Stop: Corey published wave 1 (0.17.0) and said to start wave 2.** They sent no phone numbers, so nothing is confirmed on the phone yet.
- [x] Wave 2: F image-based light (merged; `look.ibl`, 64 KB of textures)
- [x] Wave 2: D splatting (merged; two 381 × 561 maps and two 256² patterns, about 3 MB; ice reflects the sky through `iblIce`)
- [x] Wave 2: E wave function collapse (merged; 5,353 trees, 824 stones, ten off-run lines, six natural kickers, seed 15, saved in 64 KB)
- [x] **Stop: Corey published wave 2 (0.18.0), sent the first phone numbers (below) and said to start wave 3.** Before and after pictures are in `reference/graphics/wave2/`.
- [x] Wave 3: G sun rays (merged; two small passes in golden light when the sun is in reach, 242 soft shafts between trees in one draw call)
- [x] Wave 3: H performance (merged; High, Medium, Low and Auto, shaders made ready behind the start screen, recovery from a lost picture, better Copy results)
- [ ] Wave 3: I reviewer: three looks done, the last with no failures; fixes below
- [ ] **Corey tries wave 3 (0.19.0)** and sends new phone results from all three layouts.

First review, and what was done:

- Protected ground differed by millimetres from 5 m outside the runs, and by up to 12 cm near lift towers, because curves between saved points reach two points out: `readBy` in `scripts/bake/bake.mjs` now keeps all those points, and `openDips` cuts ways out of dips that must stay. Trees were placed again.
- The open piste map held 227 MB on the inner screen: the mountain's picture is now let go while the map is up (131 MB).
- Not every switch could be seen in the panel: it now fits on all three screens.
- Ice looked like shade from above: it's now a greener blue (`splat.iceColor`).
- Second review: off the runs, a skier could be trapped in the notch between two touching crags. Crags in a row now have a way through between them, and `scripts/mountain/rocks.mjs` aims skiers at every rock (also part of the dressing bake).
- Boulders and crags between the Chase camera and the skier aren't drawn while they hide the skier (`dressing/clear-view.js`); they can still be hit.
- Accepted as they are: seams between groomed runs where they meet, trees briefly in front of the Chase camera in thick forest (the camera may not change), tight spots on some off-run lines.

## Budgets (adjust after Corey's phone results)

60 fps on all three layouts; 150 draw calls; 300,000 triangles; 150 MB of textures. At version 0.16.0 the fixed spots take 40 to 64 draw calls and 51,000 to 195,000 triangles. The phone's fps with the 0.16.0 look was never confirmed.

Phone results so far (Copy results):

| Version | Layout | Sky | fps | Slowest 1% | Slowest frame | Code | Draws, triangles | Pixels |
|---|---|---|---|---|---|---|---|---|
| 0.18.0, everything on | inner-upright, 86 s | golden | 58.2 | 28.5 ms | 140 ms | 1.8 ms | 60, 218k | 1338 × 1738 |

The quality line read `cap 60↓  blur ok  ratio ok`: it tried for 120, fell back to 60 and needed nothing more. The outer screen and inner-sideways aren't measured yet.

## Notes for later waves

- Trees and rocks are placed at start-up from `forestMask` and a hash (`masks.js`, `props.js`); collisions read the same list.
- Graphics marked `reload` in `src/core/graphics.js` restart the game at the same spot.
- Any material made after `look.adopt()` needs `look.atmosphere.attach(material)`, or it misses the haze.
- For F (light): midday is the flattest preset (relief hard to see from above); golden hour's snow ripples are a bit busy; snow keeps a slight lavender tint from `lookSnow.color`.
- For G (rays): there are no clouds yet.
- For D (splatting): tint and groom reach the clipmap through `surfaceAt` on the 4 m grid; its material is in `src/look/snow.js`. Faint scallops from the 4 m grid show along run edges from high up.
- For H (performance): the ground's share is 28,000 to 46,000 triangles while skiing, up to 97,000 from the two highest cameras.
- After any change to `layout.js` or the sculpted ground, bake the erosion again (`node scripts/bake/terrain.mjs`), or the saved layer no longer fits; `tests/erosion.test.js` notices.
- If the ground off the runs feels too steep on the phone (its typical slope went from 21 to 33 degrees), lower `valleys.steepest` or `valleys.lift` in `scripts/bake/settings.mjs` and bake again. The runs themselves can't change.
- For D (splatting): the sediment map has beads along the run edges (blur it or use a threshold), and snow is thin at the map's border. The jagged dark walls beside The Plunge and The Keyhole are the old rock paint and read as harsh stripes from the gondola.
- For E (placement): trees and rocks still stand where they did before erosion, dropped onto the new ground. Far trees can sit slightly off the coarse snow under them.
- Past the map's edge the clipmap mirrors the mountain, carrying on smoothly for the first 60 m (`carryOn` in `heights.js`, and the same in `ring-glsl.js`): change both together.
- Three.js keeps the first list of uniforms it gets when a material goes back to a shader it already made, so a live switch that swaps shaders must always pass every uniform, on or off (see `snow.js`).
- For H (performance): the snow types take about 150 to 280 ms to work out at start-up, and views full of rock cost about 30% more to draw (software rendering). Watch The Cliff on the phone.
- Jumps are tinted by `splat.jumpColor` so they can be seen coming; check them in every preset after any change to snow or light.
- After any change to `layout.js` or a new erosion bake, also run `node scripts/bake/dressing.mjs` (7 minutes or more), after the terrain bake. Until then the game falls back to the old trees, and `tests/dressing.test.js` says what to run.
- The baker accepts a layout when at least 93% of off-run snow can be reached; the rest is closed in by trees. Its settings are in `scripts/bake/dressing/settings.mjs`.
- On off-run lines the Chase camera can lose the skier behind a crest for under a second (as it did before the upgrade); never on the runs, and never in Mountain view.
- For H (performance): with everything on, the fixed spots take up to 58 draw calls and 214,000 triangles, off-run spots up to 60 and 240,000.
- No compressed textures, on purpose. All colour textures together are under 5 MB, the big ones (heights, slopes, snow types) hold exact numbers that compression would damage, and most memory is the screen's own pictures, which can't be compressed. It would also need a new library. Look again if large painted textures are ever added.
- Memory, by calculation: about 79 MB on the outer screen and 131 MB on the inner one, map open or not.
- Exact picture comparisons need `quality:high` in `--graphics=`; on Auto, slow frames lower the quality.

## Deep powder upgrade (version 0.21.0)

Corey's brief: snow that feels deep and soft, in GMA's style; where realism and GMA disagree, GMA wins. No change to physics, controls, tricks, cameras or runs, and the feel test must pass without being recorded again. Corey approved the plan on 2026-12-27, including two things that change what they know: the picture gets darker and more lavender (GMA's colours, `LOOK.md`), and the ground, trees, off-run lines and natural kickers move off the runs.

Six switches: `hills` (restarts), `carve`, `powder`, `gma`, `contact`, `puffs`. The tuning panel's **Deep powder** folder has the seven main controls (`src/config/tuning-powder.js`).

| Agent | Files | State |
|---|---|---|
| A2 terrain | `scripts/bake/**`, `src/world/mountain/baked/terrain.js`, `src/world/mountain/dressing/**`, `tests/erosion.test.js`, `tests/dressing.test.js` | merged |
| B2 carving | `src/fx/tracks.js`, `src/fx/carve/index.js` (and new files beside it), `src/config/tuning-carve.js`, `scripts/graphics/carve.mjs`, `tests/carve.test.js` | merged |
| C2 snow | `src/look/snow.js`, `snow-maps.js`, `splat/**`, `world-look.js`, `composite.js`, `ibl/**`, `src/config/tuning-snowlook.js`, `scripts/graphics/snowlook.mjs`, `tests/snowlook.test.js` | merged |
| D2 grounding and spray | `src/look/contact/**`, `src/look/plume.js`, `src/look/atmosphere/**`, `src/look/sky.js`, `src/config/tuning-grounding.js`, `scripts/graphics/grounding.mjs`, `tests/grounding.test.js` | merged |
| E2 reviewer | changes nothing | see below |

The lead owns everything else, `press.js` included. `node scripts/graphics/turns.mjs <folder>` takes pictures in the middle of turns.

What was built:

- **Softer hills** (A2). The saved ground is gentler off the runs: typical slope 36° down to 29°, ground over 40° from 35% to 8%, and typical snow depth 0.9 m up to 2.2 m. Runs and 10 m beside them are bit-for-bit the same. 5,129 trees and 246 boulders and stumps to hit, ten off-run lines, eight natural kickers (terrain seed 1809, dressing seed 13). The terrain bake takes about 15 s, the dressing about 10 minutes.
- **Carved tracks** (B2). Each piece of track is pressed into a map round the skier, following the ribbon's own rules (`track-math.js`): thin in a carve, wide in a drift or hard stop, softer in powder, a dent on landing, one rough trench after a fall. Tracks last the run (6,144 pieces, 1.8 to 3.7 km); only chunks near the skier are drawn. One draw call, about 4 MB for the map and 1.2 MB for the pieces.
- **Powder snow and GMA colours** (C2). Morning's sunny powder is ΔE 1.6 from GMA's, groomed snow 2.6, shade 0.6. Nothing is pure white. 9 texture reads a pixel, 12 or 13 near the skier. Corduroy is 30 cm apart and 1.5 cm high, so it shows from the high cameras. Mounds go smooth with distance (`snowlook.moundsFade`), or their repeats show as hatching on far hills.
- **Contact shadows, puffy spray, melting distance** (D2). Contact shadows are one draw call of at most 12,000 triangles, laid on the snow. The puffs use the plain spray's own knowledge (`sprayAmount`, `sprayThrow`, `offSnow` in `plume.js`) and hold at most 520 squares, in one draw call with chunks beside it.

Good to know:

- While this was being built, version 0.20.0 replaced the skier's movement and the cameras. Everything was fitted to it and checked again; the feel test passes against 0.20.0's own recording, which nobody here touched.
- The dressing depends on the movement now: `tests/dressing.test.js` flies every natural kicker. If a later movement change breaks one, run `node scripts/bake/dressing.mjs`.
- `tests/erosion.test.js` asks for deep snow now, where it used to ask for thin snow on crags. The bake accepts slightly smaller and closer kickers than before, and only warns about a place where skiers get stuck on ground it may not change.
- One such place, also in 0.20.0: behind the lodge at across −32, down 911, a skier can be wedged between a tree and the lodge until they face away and push. Moving that tree is a change to the mountain, so it waits for Corey.
- For pictures that must not change by themselves, use `holdStill` in `scripts/look/browser.mjs`: the camera eases on, the skier shifts their arms and tracks fade slowly while the game waits.
- `clipmap.mjs` prints a gap of up to 48 m between the drawn and the real ground: that's past the map's edge, where nobody can ski.
- Golden light shafts are a little softer (0.2), because the new cameras see trees through more of them.
- With GMA colours on, the sky's own brightness and contrast sliders do nothing.

| Place | Draw calls | Triangles |
|---|---|---|
| Fixed spots, all three layouts | up to 56 | up to 216,000 |
| Skiing powder, open slopes and runs | up to 56 | up to 215,000 |

Reviewer (E2): one look at the finished game in all three layouts, no failures. Small things left: shadows of boulders behind a ridge look cut out, because the ground itself casts none (0.20.0 has them too; clearest in Golden off the runs); icy patches can read as shade; the skier is dim in full shade from In front in Golden; the first picture behind the start screen may take longer. Texture memory: 87 MB on the outer screen, 139 MB on the inner.

Pictures: `reference/graphics/powder/` (before, after and GMA side by side; the three layouts).

Nothing in this upgrade has been measured on the phone yet.
