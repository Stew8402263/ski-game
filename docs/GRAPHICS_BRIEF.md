# Ski game: graphics upgrade

Upgrade the graphics of the ski game in this repository using the seven techniques below, with parallel subagents. The game must feel exactly the same to ski when you are done.

## About me and this project

- I work only from an iPad and an iPhone Duo. I have no computer, I don't use a terminal, and I don't read code. Run every command yourself. Report to me in plain language with screenshots.
- The game runs as a Home Screen app on my iPhone Duo. I play on the outer screen in portrait, and on the inner screen in both portrait and landscape.
- My priorities, in order: how the skier controls, tricks, exploring the terrain, then graphics. If a graphics change hurts any of the first three, the graphics change loses.
- The look is inspired by Grand Mountain Adventure: clean, stylized, bright snow, readable from a high camera. Use these techniques to make that style richer, not to make it photorealistic. Create original assets; don't copy anything from that game.

## Rules

1. Don't change skier physics, controls, trick logic, camera behavior or scoring.
2. Keep the current engine and renderer. If one technique truly needs a different one, tell me why and wait for my answer.
3. The heightmap used for physics is the single source of truth. Rendered snow must match it under the skis.
4. Run erosion and wave function collapse ahead of time with a fixed seed, and ship the saved results. Neither runs while I play.
5. Give every technique its own on/off switch in a hidden Graphics Test panel, so I can compare before and after on my phone.
6. If the repository contains no ski game, stop and tell me.

## Phase 0: Prepare (lead agent only, no subagents yet)

1. Read the project. Identify the engine, renderer, terrain code, camera, lighting, tests, and how the game reaches my phone.
2. Save baseline screenshots from fixed camera spots: top of a run, mid-run, dense trees, a jump, and the widest view. Take each at all three screen layouts.
3. Record a scripted run (fixed inputs, fixed timestep) and save the skier's position over time. This is the **feel test**.
4. Add the Graphics Test panel, opened by a long press on the pause button. Show FPS, slowest frame time, draw calls, triangles, render resolution and the technique switches. Include a "Copy results" button.
5. Write `docs/GRAPHICS_PLAN.md` with the shared data formats below, which agent owns which files, and a progress checklist. Update it after every merge so a new session can continue if this one stops.

Shared data formats, agreed before any subagent starts:

| Data | Made by | Used by |
|---|---|---|
| Final height (rock + snow) | Erosion | Physics, clipmaps, placement |
| Snow depth, water flow, sediment | Erosion | Splatting, placement |
| Protected mask (runs, jumps, landings, lifts, spawn points) | Lead | Erosion, placement |
| Sun direction and color, sky function | Sky | Lighting, fog, sun rays |

## Phase 1–3: The swarm

"Swarm" means parallel subagents that you, the lead, coordinate. Use at most 3 at a time, each in its own git worktree, each editing only the files it owns. Give each one its section below, the Rules, and the shared data formats. Only the lead edits shared files such as the main render loop, and only the lead merges. Merge one branch at a time and run all checks after each merge.

- **Wave 1:** Agent A (erosion), Agent B (clipmaps, built against the current heightmap), Agent C (sky)
- **Stop here.** Give me a playable version and ask me to ski the new terrain. Continue after I approve it.
- **Wave 2:** Agent D (splatting), Agent E (wave function collapse), Agent F (image-based lighting)
- **Wave 3:** Agent G (sun rays), Agent H (performance), then Agent I (reviewer)

### Agent A: Hydraulic erosion

Goal: believable ridges, gullies and drainage lines instead of smooth noise.

- Use droplet-based erosion on the rock heightmap: droplets carry sediment downhill, cut where they are fast, and deposit where they slow. Use a soft brush of about 3 cells so it doesn't leave pits or spikes. Start near 200,000 droplets for a 1024×1024 map and tune by eye.
- Follow with a light thermal pass so overly steep faces slump naturally.
- Then add snow as a separate layer: deep in gullies and gentle bowls, thin on steep faces and wind-exposed ridges. Final height = rock + snow.
- Leave the protected mask untouched, with a smooth blend at its edge.
- Save final height, snow depth, flow and sediment maps.

Done when: ridges and gullies read clearly in the widest view, protected areas have identical heights to before, and there are no pits that trap the skier.

### Agent B: Geometry clipmaps

Goal: fine detail near the skier, cheap terrain far away, no visible popping.

- Draw nested square grid rings centered on the point the camera is looking at, each ring twice as coarse as the one inside it. Work out the ring count from the map size; a small map needs only a few.
- Reuse the same grid meshes and read height in the vertex shader. Check which height texture formats and filtering iPhone Safari supports, and include a fallback.
- Snap each ring to its own grid spacing so vertices don't swim.
- Blend heights across the outer edge of each ring into the next one, and close all gaps between rings.
- Make the innermost ring match the physics heightmap in resolution and triangle direction, so skis never float or sink.
- Skip rings and blocks that are off-screen.

Done when: there are no cracks, popping or swimming in a full-speed run, and rendered height matches physics height under the skier within 2 cm.

### Agent C: Rayleigh scattering

Goal: a sky and distance haze that come from one physical model.

- Compute Rayleigh scattering for the sky, plus a small Mie term for the glow around the sun. Precompute it into small lookup textures and update them only when the sun moves.
- Use the same model for distance haze on terrain, so far peaks shift toward blue. From a high camera this matters more than the sky itself, which may rarely be on screen.
- Output sun color and sky color for the other agents. Low sun should turn warm.
- Provide three presets: clear morning, midday, golden hour. Default to clear morning.
- Keep haze light enough that obstacles ahead stay easy to see.

Done when: the sky has no color banding, near and far terrain separate clearly, and all three presets look good.

### Agent D: Texture splatting

Goal: the ground tells me what I'm skiing on.

- Blend these layers: groomed corduroy, powder, wind-packed or icy snow, rock, and forest-edge snow.
- Set the blend weights from slope, height, snow depth, flow, sediment and the run mask. Bake the weights into textures.
- Blend by layer height so rock breaks through snow in crisp shapes instead of a blurry fade.
- Use triplanar mapping only on steep rock. Break up visible tiling with large-scale color variation.
- Corduroy lines follow the run's downhill direction. Fade sparkle and fine detail with distance so nothing shimmers.
- Keep existing ski tracks and snow spray working on top. If a surface already affects physics, the picture must match it.

Done when: I can tell groomed, powder, ice and rock apart at a glance at full speed on the outer screen, with no obvious repeating pattern.

### Agent E: Wave function collapse

Goal: natural, varied mountain dressing that never blocks good skiing.

- Run it on a coarse tile grid over areas outside the protected mask. Tiles: open powder, sparse trees, glade, dense forest, forest edge, rock garden, cliff band, natural kicker and clearing.
- Define which tiles may sit next to each other. For example, dense forest reaches open powder only through forest edge or sparse trees.
- Weight the choices by terrain: no trees on cliffs or above the tree line, cliff bands only on steep ground, rock gardens where snow is thin.
- Fix runs, jumps, landings and lifts in place first, then collapse around them. On a contradiction, backtrack, then retry with the next seed.
- Afterward, check that every off-run area has a skiable way in and out, that glades have gaps wide enough to turn through, and that landings are clear. Reject any layout that fails.
- Fill tiles with instanced trees and rocks, varying scale, rotation and snow cover. Visual objects and collision shapes come from the same data.

Done when: the layout has several off-run lines worth exploring, no visible grid, and passes every check above.

### Agent F: Image-based lighting

Goal: snow, trees and the skier look like they belong under the same sky.

- Capture Agent C's sky, plus a simple snow-colored ground, into a small environment map. Build diffuse and blurred reflection versions from it.
- Refresh it only when the sun preset changes, never every frame.
- Light everything with this plus one sun light with shadows. Remove old ambient lights so nothing is lit twice.
- Shadows on snow should lean blue. Give ice a soft reflection and goggles a clear one.
- Set exposure and tone mapping so sunlit snow keeps visible texture instead of turning solid white.

Done when: snow holds detail in full sun, shadows are blue rather than gray, and the skier stands out from the background.

### Agent G: Crepuscular rays

Goal: sunbeams through trees, ridges and clouds, as an accent.

- Use a screen-space radial blur from the sun's position, masked by what blocks the sun. Render at quarter resolution or lower with few samples, plus slight dithering to hide banding.
- Fade out smoothly as the sun leaves the screen, and skip the pass completely when it isn't contributing.
- If the normal camera rarely faces the sun, also add a few cheap, soft light shafts in forest clearings at golden hour, aligned with the real sun direction.
- Rays must never hide an obstacle or wash out the skier.

Done when: rays look good at golden hour, are barely there at midday, and cost nothing when off.

### Agent H: Performance

- Target a steady 60 FPS on the iPhone Duo on all three screen layouts.
- Starting budgets, adjusted after real phone results: 150 draw calls, 300,000 triangles, 150 MB of texture memory.
- Add High, Medium and Low quality levels, plus automatic render resolution that drops before the frame rate does. Reduce in this order: sun rays, shadow resolution, tree density far away, render resolution. Never reduce terrain accuracy near the skier.
- Folding, unfolding or rotating mid-run must resize cleanly with no stretch, restart or lost progress. Recover if the graphics context is lost.
- Use compressed textures and free unused memory, since iOS closes web apps that use too much.
- Your cloud machine probably has no real GPU, so its FPS says nothing about my phone. Use it for screenshots and counts. Get real FPS from me through the "Copy results" button.

### Agent I: Reviewer

Use a fresh subagent that wrote none of this code. Have it test each "Done when" line, compare against the baseline screenshots, look for broken rules, and list failures. Fix them, then run it again.

## Checks after every merge

- The game builds and starts with no console errors.
- The feel test matches the baseline on protected runs. If it doesn't, fix the graphics change, not the test.
- Screenshots at all three screen layouts show no cracks, missing textures, stretching or floating objects.
- Every technique switch works on its own and with the others off.

## What to give me

At the Wave 1 stop, and again at the end:

1. A version I can open on my iPhone Duo, with the exact taps to get there. Use the project's existing way of publishing.
2. Before and after screenshots from the same camera spots.
3. A short plain-language list of what changed, and anything unfinished or not working.
4. A 5-minute phone test: which run to ski, which screens to use, when to fold and unfold, and when to tap "Copy results". Remind me to turn off Low Power Mode first.

Don't say something works on my phone until I've sent you results from it.

Start with Phase 0 now.
