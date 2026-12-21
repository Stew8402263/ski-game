# Ski game: rules for Claude Code

## What this is
A Grand Mountain Adventure-style 3D skiing game set on Juniper Peak, a small, original, hand-designed mountain, for one player (Corey) on an iPhone Duo, played as a Home Screen web app hosted on GitHub Pages. It will never be published to an app store. The full design and milestone list is in GAME_PLAN.md. Read the sections a task touches before planning it.

## About me
I'm a beginner. I don't read code, I have no computer, and I work only from an iPad (the Claude app) and my iPhone Duo.
- Never ask me to run commands or use a terminal. Do everything yourself.
- Explain things in plain English, in a few sentences. Explain any jargon you can't avoid.
- When a change is ready, say so, remind me to publish (Create PR, then merge in the GitHub app), and give a short checklist of what to try on my phone.
- If you need something from me (a GitHub setting, a phone screenshot), tell me exactly what to tap.
- If you're unsure how Grand Mountain Adventure does something, ask me for a screenshot instead of guessing.
- Screenshots I upload to the repo root go in reference/gma/ (game screenshots) or reference/mountain/ (sketches and photos for our own mountain). Move them there for me.

## How we work
- Only work on the milestone I name. Never start the next one.
- Plan first. Keep plans short and in plain English.
- Work in small steps. Every change you hand me must leave the game playable.
- Before saying a change is ready, run the type check and tests and fix every error.
- After any visual, layout, HUD or camera change, use the preinstalled Chrome (CHROME_PATH) to screenshot the game in all three iPhone Duo layouts, look at the screenshots, and compare them with reference/gma/ when matching the art style.
- When I report a feel problem, try changing tuning values before rewriting code.
- Push your work to your session branch. When I ask, open a pull request with a clear title.
- Ask before adding any library. Already allowed: three and lil-gui (kept in vendor/), plus typescript, vitest and puppeteer-core for checks only.
- If you need a website that this environment blocks, tell me and propose the environment change for me to approve.

## Tech rules
- Plain JavaScript ES modules with no build step. GitHub Pages serves the main branch as it is. index.html loads src/main.js with an import map pointing at vendor/.
- Add JSDoc types and a jsconfig with checkJs so `tsc --noEmit` catches mistakes. Tests use vitest. package.json is for checks only; the game must never need npm to run.
- Use relative paths so the game works at https://<username>.github.io/ski-game/.
- Simulation runs at a fixed 120 Hz; rendering is separate and interpolated.
- Every feel number (speeds, turn rates, grip, gesture distances, camera offsets, scoring) lives in src/config/tuning.js and appears in the lil-gui tuning panel. No magic numbers in physics code.
- The tuning panel saves to localStorage and has a "Copy values" button so I can paste values to you.
- Show a version number, bumped with every change, in the debug overlay and the pause menu.
- Catch every JavaScript error and show it on screen in a red box with the message, file and line, so I can screenshot it.
- Reopening the app must load the newest published version. If you add offline caching, updates must win over the cache.
- The mountain is our own design. The earlier recreation of Snowbird was removed on purpose: never bring back its map, data, lifts, runs, names or credits, and never add another real place, unless I ask for it by name. The old version is kept on the snowbird-version branch; don't merge it or copy from it.
- The whole layout (runs, links, jumps, cliff, tree clumps, park, hidden spots, buildings, gondola) lives in src/world/mountain/layout.js, by name. When I ask to move something, change it there and nowhere else.
- After any change to the layout or the ground, run `node scripts/mountain/sim.mjs --many=20`, `node scripts/mountain/drops.mjs`, `node scripts/mountain/ski-routes.mjs` and `node scripts/mountain/features.mjs`, and fix anywhere a skier gets stuck, crashes on a normal line or falls through.
- Load the mountain in terrain chunks with lower detail far away, and draw trees with instancing.
- Keep files under about 400 lines, with one system per folder.
- Write vitest unit tests for physics math, trick counting, scoring and landing grades.
- Match Grand Mountain Adventure's art style, but make every model, texture, icon and font original. Never copy assets, logos or characters from Grand Mountain Adventure or any other game.

## iPhone Duo rules
- Layouts: outer-upright, inner-upright, inner-sideways. Outer-sideways pauses with "Turn your phone upright".
- Never hardcode screen sizes. Pick the layout from the live viewport on every resize.
- Folding, unfolding or rotating mid-run resizes everything on the next frame and never resets the game. Cancel active touches when the layout changes.
- Respect safe areas (Dynamic Island, rounded corners, home bar). Keep buttons and HUD off the fold line through the middle of the inner screen.
- Use pointer events with touch-action: none and support two touches at once. Disable zoom, text selection, long-press menus, pull-to-refresh and overscroll.
- Start audio on the first tap.
- Performance: a steady 60 fps first. Pixel ratio capped at 2 and lowered automatically when fps drops. Under 150 draw calls and 300k triangles. At most one shadow-casting light. Stop rendering when paused or hidden.
- Keep the debug overlay (screen size, pixel ratio, layout, safe areas, fps, version) behind a three-finger tap.
