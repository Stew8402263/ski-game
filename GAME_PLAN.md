# Ski game build plan

Dec 18, 2026 · @Corey

## How to use this plan

You’ll build the game in 12 small milestones using only your iPad and phone. Claude Code writes all the code on its own cloud computer; your job is to paste a prompt, approve its plan, publish, test on your phone, and say what feels wrong.

1. Do the one-time setup in the next section (about 20–30 minutes, all on your iPad).
2. Put this plan in your GitHub repository as `GAME_PLAN.md` (setup step 4). Claude Code reads it every session, so it always knows the full design.
3. Run the milestones in order. For each one:
   1. In the Claude app, tap **Code**, start a new session, and pick your `ski-game` repository.
   2. Set the permission mode to **Plan**, paste that milestone’s prompt, and send it.
   3. Read the plan Claude shows you. If it looks right, approve it.
   4. When Claude says it’s ready, publish it (see “Publishing a change” below) and test on your phone using the checklist under that milestone.
   5. Give specific feedback in the same session until it feels right, publishing after each round. Expect 1–3 rounds.
   6. Publish the last round before starting the next milestone. Each new session starts from the published version, so unpublished work would be missing.
4. Don’t rush milestones 2–5. They decide how the skiing and tricks feel, and that’s what makes Grand Mountain Adventure fun. Mountains and graphics are easy to add later. Bad-feeling controls are hard to fix later.

Claude Code works on its own cloud computer, so it can’t touch anything on your iPad or phone. Its changes only reach the game when you merge them, so nothing goes live without your tap.

### Publishing a change

Publishing puts Claude’s latest work into the game on your phone. It takes three taps and a short wait.

1. In the Claude Code session, tap **Create PR** on the Changes card beside the chat, or tell Claude “open a pull request”.
2. Open the GitHub app, open that pull request, and tap **Merge pull request**, then confirm.
3. Wait 1–2 minutes, then fully close the game on your phone and reopen it. The version number in the debug overlay shows which version you’re on.

## One-time setup on your iPad

Setup takes about 20–30 minutes and happens once, all on your iPad. You’ll make a free GitHub account to hold the game, put this plan in it, and connect Claude Code.

1. **Update everything.** Update your iPad and iPhone to the latest software and update the Claude app. Sign in to the Claude app on your iPad with your Pro account.
2. **Make a free GitHub account** at [github.com](https://github.com) in Safari. Then install the **GitHub** app on your iPad and phone and sign in.
3. **Create the game’s repository.** On github.com, tap **+** → **New repository**. Name it `ski-game`, choose **Public**, turn on the README option, and create it. Free hosting needs it public, and Claude Code needs the README to start.
4. **Add this plan.** Open this doc in Safari on your iPad, tap ⋯ beside its name → Export → Markdown, and save it to Files (in the Claude app, Export is under Share). Rename the file `GAME_PLAN.md` in the Files app. On github.com, open `ski-game`, tap **Add file** → **Upload files**, choose the file, and commit. Upload it again whenever this plan changes.
5. **Connect Claude Code.** In the Claude app, tap **Code** and follow the prompt to connect GitHub, approving on GitHub’s page. A **Default** environment is created for you; leave it as it is.
6. **Run a test session.** Start a new session, pick `ski-game` in the repository selector, and send “What files are in this repository?” If it lists README and GAME\_PLAN.md, you’re ready for Milestone 0.

| To | Do this |
| --- | --- |
| Start a milestone | New session in the Code tab, pick `ski-game`, set the permission mode to **Plan**, paste the prompt |
| Show Claude a screenshot | Attach it to your message. If attaching doesn’t work, upload it to a `reference` folder in the repo on github.com and tell Claude its name |
| Publish a change | **Create PR** on the Changes card, then merge it in the GitHub app |
| Undo a change | Tell Claude “undo that last change”. If it’s already published, say “go back to the version before the last pull request” |
| Step away | Close the app. Sessions keep running and wait for you in the Code tab |

Plan mode makes Claude show its plan before changing anything; once you approve, it builds. Phone screenshots reach your iPad through iCloud Photos or AirDrop.

## Game design

The game is a free-roam ski game where three things come first: how the skier feels, the tricks, and exploring one hand-built mountain. Everything else waits until those are great.

### Priorities, in order

1. **Skier feel.** Turning, carving and speed feel smooth and responsive, like Grand Mountain Adventure (GMA).
2. **Tricks.** Flips, spins, rolls, grabs, combos and switch. Landing a big trick feels earned.
3. **Exploration.** One mountain with runs, a terrain park, trees and off-piste areas worth finding.

### Controls (copy GMA to start)

The left half of the screen is your left ski pole and the right half is your right pole. Every number behind the controls, like turn speed and swipe distance, lives in an on-screen tuning panel so the feel can be matched to GMA.

| Action | Touch (from GMA’s help screens) |
| --- | --- |
| Get speed | Tap left, right, left, right quickly. Finding the rhythm gives quick acceleration |
| Turn | Press and hold one side. Don’t swipe. It builds smoothly while you hold |
| Sharp turn | Drag one side outward |
| Drift turn | Pull one side inward: the skis swing sideways, spray and slow you down |
| Brake | Pull down on either side. A short pull trims speed; holding it stops you |
| Jump | Tap both sides at the same time. Jumping just before the lip goes farthest |
| Switch back to forwards | While skiing backwards, pull either side down |
| Rewind | Rewind button: jumps back a few seconds, as often as you like |
| Zoom | Tap the skier to toggle the camera distance |
| Switch camera view | Camera button in a top corner (our addition) |
| Pause | Pause button |

Left and right are the skier’s own. “Flip left and right” in the pause menu swaps them. A thumb held through a takeoff or a landing does nothing until you move it on purpose or lift it.

These controls come from GMA’s in-game help screens, which go in reference/gma/. If anything here differs from those screenshots, the screenshots win.

### Tricks

In the air you drag the pole zones to start a trick and hold it as long as you like. Letting go, or returning your fingers to neutral, gets the skier ready to land.

| Trick | Gesture in the air |
| --- | --- |
| Flip (back or front) | Drag both sides up or down. Move them inward or outward during the flip for style |
| Spin | Press and hold one side. Dragging it outward starts and spins faster; both sides the same way is fastest |
| Roll | One side up, the other down |
| Rodeo and Misty | One side outward, the other up or down |
| Cork spin | While spinning with both sides, move one up or down |
| Off-axis flip | While flipping, drag one or both sides to the side |
| Shifty | Drag either side down |
| Grabs | Both sides outward (also flies a little farther) or both inward (also lands a little sooner) |
| Align landing | Press and hold both sides without dragging; the skier slowly lines up with the landing |
| Press (advanced) | Just before landing, hold both sides up or down. Lets you chain tricks for big multipliers |
| Spin tap (advanced) | Clip a tree in the landing with only your ski tip while holding both sides down, for an extra quick spin |

- **Counting:** spins count in 180° steps (180, 360, 540…). Flips and rolls count whole rotations.
- **Combos:** different tricks chained on one jump add ×0.5 to the multiplier for each extra trick.
- **Repeats:** doing the same trick on back-to-back jumps scores half.
- **Names:** a popup names the trick, such as “Switch 540 + Backflip”.
- **Landing:** judged on how the skis line up with the snow (within about 30 degrees, forwards or backwards) and how hard you hit *into* the slope. Steep landings are smooth, flat ones are harsh. Grades are Perfect, Good, Sketchy and Crash. Sketchy wobbles and slows you.
- **Crashes:** only from landing sideways or upside down, an extreme impact, or a hard hit on a tree or rock. The skier tumbles down the slope and the skis can come off. One tap on the big Rewind button goes back to just before it, or wait and the skier gets up.

### Switch skiing

The skier can ride backwards, and it should feel as natural as riding forwards.

- You go switch by landing backwards after a 180, 540 or 900. To ski forwards again, pull either side down.
- Riding switch never reverses the controls: left still goes left.
- The skier model faces backwards and looks over its shoulder.
- Takeoffs and landings can be switch. Those tricks get “Switch” in the name and a score bonus (×1.25 to start, tunable).

### How the skiing feels

Calm, smooth and weighty, never twitchy. The slope gives the speed; there is no forward button. When realism and GMA’s feel disagree, GMA’s feel wins.

- The skis steer the skier’s momentum; nothing ever turns the skier’s path in an instant. The slope is averaged along the skis, so small bumps don’t jitter.
- **Three turns:** a gentle turn is a clean arc that keeps almost all your speed. A sharp turn is tighter, skids a little and costs some. A drift slides sideways with heavy spray and slows you a lot.
- Turning across the hill slows you naturally. Going faster makes turns wider.
- Groomed snow is fast and grippy; powder is softer, slower and floatier.
- Pushing with the poles helps from a standstill and on flats, and does nothing at high speed.
- Light contact with trees and rocks slows or turns you aside. Only hard hits crash. Turning hard never makes you fall.

### Cameras

Two camera views, switched with a button, plus GMA’s zoom: tap the skier to toggle the camera distance. The game remembers your choices.

- **Behind (default, GMA-style):** high up behind the skier, looking steeply down the hill, so the mountain looks like a miniature.
- **In front:** high up and downhill, looking back up the mountain, so the skier travels down the screen. The skier’s left is on the right of the screen here.
- **Both:** turn slowly with your general direction and ignore single turns, ease out a little with speed and big jumps, keep the landing in view, never shake, and are framed to suit each screen shape on the iPhone Duo.

### The mountain: Juniper Peak

A small, original mountain designed for fun laps: 55 to 80 seconds from the summit to the lodge. It follows how GMA lays out a run: winding ribbons of snow through forest and rock, which split, cross and all end at one village with a gondola back up.

The game first used a recreation of Snowbird. **That was removed on purpose in December 2026** and must not come back. A copy is kept on the `snowbird-version` branch.

| Name | What it is |
| --- | --- |
| **Homeward** (easy) | Wide and groomed, with big banked bends and rollers |
| **Timber Run** (trees) | Winds around clumps of trees, with four natural jumps: Stump Jump, Windlip, Log Pile and Last Hop |
| **The Plunge** (steep) | A steep face, then The Cliff (a 10 m drop) onto a steep landing, then the park |
| **Cat Track** (link) | From Timber Run across to The Plunge, below the cliff |
| **Juniper Park** | Three jumps on one side; a box and two rails on the other, each with a little ramp up to it |
| **The Hollow** (hidden) | A gap in the trees that opens into a bowl with an old cabin |
| **The Keyhole** (hidden) | A slot between rock walls that sneaks round the cliff |

- **Switching routes:** Homeward and Timber Run cross at Crossroads, halfway down. The Plunge meets Homeward at Lower Meadow, above the park.
- **Natural edges:** forest banks, rock walls and ridges hold you in and drain back to a run. There are no invisible walls and no flat spots to get stuck in.
- **One data file:** `src/world/mountain/layout.js` holds every run, jump, tree clump, building and hidden spot by name. To change the mountain, ask by name: “move The Cliff 30 m lower” or “make Cat Track wider”.
- **Getting around:** ride the Juniper Gondola from the lodge, or open the piste map and jump to any spot you’ve already found.
- **Rails and boxes:** jump on to slide, steer left and right to stay balanced, and drag a side outward to spin on the rail. Landing on one crooked knocks you off.
- **Staying fast:** the mountain loads in chunks, with less detail far away and simple repeated trees, so it stays smooth on the phone.
- **Placeholder art for now:** the matched GMA look is still only in the look lab. It moves to the mountain when you ask (see LOOK.md).
- **Your sketches help:** drawings of runs you’d like can go in the repo’s `reference/mountain/` folder for Claude to follow.

### Screens and HUD

- **While skiing:** GMA’s layout, with Rewind top left, the map top right, and see-through ski-pole icons marking the left and right touch zones. Trick and score popups (like “30p +5m Rail”), the landing grade, and our camera and pause buttons.
- **Piste map:** like GMA’s, a 3D tabletop model of the mountain cut out as a block. Areas you’ve explored show as snow and the rest stays dark rock-brown, with the gondola line, run names, hidden spots you’ve found, and your records (highest drop, longest jump) pinned where they happened.
- **Pause menu:** resume, camera view, tuning panel on or off, restart at the top, and “Controls & feel”: ten big sliders for the movement and camera, Flip left and right, Reset and Copy settings.
- **Saved on your phone:** settings, discovered spots and best scores.

### Not in this version

Snowboarding, other skiers, multiplayer, challenges and medals, pushing objects, GMA’s gadgets (double jump, zipline, rope swing, parachute, super jump, winch), avalanches, weather and day–night. Any of these can come after the core game feels great.

## Look and vibe

The game copies Grand Mountain Adventure’s art style as closely as possible, with every model, texture and icon made new in code. Claude Code can’t use GMA’s own files, so it matches the style from screenshots you upload.

### What makes up the GMA look

- **Snow:** soft white with a lavender-pink tint in the light and cool blue in the shadows, with fine surface texture, footprints and old ski tracks.
- **Runs:** groomed runs show corduroy lines; off-piste snow is smooth and wind-rippled.
- **Trees:** flat-shaded low-poly pines in olive and dark green, casting long, crisp blue shadows.
- **Light:** one low sun with long shadows. Distant areas fade into a pale gray-green haze.
- **Camera effects:** soft blur toward the top and edges of the screen (a tilt-shift look), and falling snowflakes with soft out-of-focus discs. Done the cheap way, so they stay fast on the phone.
- **Skier:** small and simple, throwing up puffy clumps of snow spray when carving or braking and leaving a deep track.
- **Props:** wooden fences, rocks, signs, blue safety nets, lamp posts, lodges with snowy roofs, a snowcat, a gondola station, cars and buses.
- **HUD:** minimal see-through white icons; dark see-through rounded tip cards with a yellow serif title; yellow italic score numbers (“30p”) with a white label underneath (“+5m Rail”).

### Reference screenshots

Before Milestone 3 (cameras) and Milestone 8 (art pass), take 8–12 GMA screenshots on your phone. Cover a wide mountain view, the skier turning up close, trees, a jump, a lift, a building, the HUD during a trick, and a sunset. Upload them to the repo on github.com, and Claude moves them into `reference/gma/` and compares its screenshots against them.

### Rules

- Original models, textures, icons and fonts only. Never GMA’s files, logo or characters.
- The look must stay within the performance rules in the next section.
- One fixed time of day for now, matched to your favorite GMA screenshot. A time-of-day setting can come later.

## iPhone Duo requirements

The game runs in three screen shapes and switches between them instantly, mid-run, when you fold, unfold or rotate the phone. Both screens have ProMotion up to 120Hz and a Dynamic Island ([Apple specs](https://www.apple.com/iphone-duo/specs/)).

| Screen mode | Screen | Supported | Notes |
| --- | --- | --- | --- |
| Outer, upright | 5.4", 1398 × 2034 px, tall | Yes, main folded mode | Pole zones are the left and right halves; buttons in the top corners |
| Outer, sideways | Same screen, turned | No | Pause and show “Turn your phone upright” |
| Inner, upright | 7.6", 1878 × 2670 px, tall | Yes | More slope visible ahead |
| Inner, sideways | Same screen, turned | Yes | More visible to the sides; thumbs rest at the bottom corners |

### Screen and layout rules

1. **Never hardcode sizes.** Read the real screen size from the browser every time it changes, then pick the layout: outer-upright, inner-upright, inner-sideways, or the “turn upright” pause.
2. **Fold, unfold or rotate mid-run without losing anything.** Resize the view, camera and HUD on the next frame. Never reload, restart or reset the run. Cancel any touches held during the change so the skier doesn’t get stuck turning.
3. **Frame the camera per layout.** Tall screens show more slope ahead; wide screens show more to the sides. The skier stays a comfortable size in all three.
4. **Keep things clear of the edges.** Use the safe areas so nothing hides under the Dynamic Island, the rounded corners or the home bar. Keep buttons and HUD away from the fold line through the middle of the inner screen.
5. **Handle rotation yourself.** Home Screen web apps on iPhone can’t reliably lock rotation, so the game must handle every orientation, including the outer-sideways pause.
6. **Add a debug overlay.** It shows screen size, pixel ratio, layout name, safe-area sizes, frames per second and the version number, and a three-finger tap toggles it. Any error also pops up on screen in a red box, since there’s no computer to check for errors. In Milestone 1 you’ll screenshot it in every mode so Claude Code learns the real numbers.

### Home Screen web app rules

- Opens full screen from its own Home Screen icon and name, with no browser bars.
- No pinch zoom, double-tap zoom, text selection, long-press menus, pull-to-refresh or bounce scrolling.
- Both thumbs work at once, with no tap delay.
- Sound starts after the first tap, because iPhones block sound until you touch the screen.
- Always loads the newest published version when reopened. Nice to have: works offline after the first load, without blocking updates.

### Performance rules

- **Frame rate:** target a steady 60 frames per second first, then 120 if it stays smooth. Safari may limit web pages to 60.
- **Physics:** run at a fixed 120 steps per second, separate from drawing, so the skiing feels identical at 60 or 120 fps.
- **Resolution:** cap the render resolution (pixel ratio 2 at most) and lower it automatically if fps drops. The inner screen has about 5 million pixels.
- **Scene budget:** under about 150 draw calls and 300,000 triangles on screen, one shadow-casting light at most, and no heavy screen effects by default.
- **Battery and heat:** stop drawing while paused or in the background.

## Tech plan

The game is plain HTML and JavaScript files using Three.js, with no build step, hosted free on GitHub Pages. Claude Code edits the files in the cloud, GitHub Pages serves them as they are, and you add the game to your Home Screen from Safari.

| Piece | Choice | Why |
| --- | --- | --- |
| 3D graphics | Three.js (WebGL 2), its files kept in the repo | Mature, runs well in iPhone Safari, Claude Code knows it well, and it works offline |
| Code | Plain JavaScript modules, no build step | GitHub Pages serves the files directly, so publishing is just a merge |
| Error checks | Type checks and unit tests that Claude runs in the cloud | Catches many mistakes before they reach your phone |
| Physics | Custom skier physics on the terrain, no physics engine | Much easier to tune the feel |
| Tuning panel | lil-gui | On-screen sliders for every feel number |
| Hosting | GitHub Pages, from the main branch | Free secure (https) hosting, which a proper Home Screen app needs |

On a free GitHub account, Pages needs the code to be public, so anyone who found it could see it. That’s fine for a personal game. If you’d rather keep it private, ask Claude Code to use Netlify or Cloudflare Pages instead.

### How you’ll test

- **Every test is on the real thing:** publish, then open the game from its Home Screen icon. Each round takes 1–2 minutes.
- **Tune without publishing:** the tuning panel changes the feel live on your phone. When it feels right, tap “Copy values” and paste them to Claude.
- **Errors show on screen:** if something breaks, the red error box says what went wrong. Screenshot it and send it to Claude.
- **Claude checks its work first:** it runs the type checks and tests in the cloud before saying a change is ready.

### How the code fits together

Each system lives in its own folder, and one game loop runs them in order every frame. Physics runs at a fixed 120 steps per second; drawing happens once per screen refresh.

*Diagram: The game loop drives every system; folding only changes the layout (how the code fits together · 9 systems)*

Touches become pole actions for the skier, and the tuning panel feeds every feel number in. Folding the phone only resizes the controls, camera and HUD, so a run is never reset.

```
ski-game/
  GAME_PLAN.md          this plan
  CLAUDE.md             rules Claude Code reads every session
  README.md
  index.html            the page GitHub Pages serves
  manifest.webmanifest  Home Screen name, icon, full screen
  icons/                Home Screen icons
  vendor/three/         the Three.js files
  reference/gma/        your Grand Mountain Adventure screenshots
  reference/mountain/   your sketches and photos for our mountain
  src/
    main.js             starts the game
    core/               game loop, screen manager, saving
    input/              touches become pole actions
    motion/             how the skier moves: one shared state, then snow, air, rails, crashes, rewind
    skier/              draws the skier: lean, absorb, tumble
    tricks/             trick detection, names, scoring, landings
    world/              the mountain (mountain/layout.js says where everything is), park, gondola
    camera/             the views from behind and in front
    ui/                 HUD, menus, trail map, debug overlay, error box
    config/tuning.js    every feel number in one place (movement in tuning-feel.js)
  scripts/mountain/     robot skiers that check every route (not part of the game)
  tests/                physics, trick and mountain tests (not part of the game)
```

## CLAUDE.md contents

Claude Code reads `CLAUDE.md` at the start of every chat, so these rules apply to every milestone without you repeating them. Milestone 0 has Claude Code create this file from the block below.

```markdown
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
```

## Milestone prompts

These are the prompts as first used. Version 0.20.0 replaced some of what they ask for: edge catches, the chase camera and camera shake are gone, and must not come back.

Paste each prompt into a new session in the Code tab, with `ski-game` picked and the permission mode set to **Plan**. If the plan looks wrong, say what to change before you approve it. Publish, tick the checklist on your phone, and make sure the final round is published before the next milestone.

### Milestone 0: Project setup and first publish

```text
Read GAME_PLAN.md and do Milestone 0: project setup and first publish. Create CLAUDE.md from the "CLAUDE.md contents" section. Set up the files and folders from the Tech plan, with Three.js and lil-gui in vendor/. Make a test scene: a long snowy slope, a simple capsule "skier" that slides down it, and a sky color. Add the resize handling, the version number, the on-screen error box and the debug overlay now. Then walk me step by step through publishing and turning on GitHub Pages for the main branch, and tell me the game's web address.
```

- [ ] GitHub Pages is on, and the game’s address opens in Safari on your phone
- [ ] Folding, unfolding and rotating resizes the scene without reloading
- [ ] A three-finger tap shows the debug overlay and the version number

### Milestone 1: Home Screen app and screen layouts

```text
Do Milestone 1 from GAME_PLAN.md: make the game a proper Home Screen web app and build the screen layouts. Add the app manifest, a simple placeholder icon, full-screen mode, safe areas and every "Home Screen web app rule". Build the layout detector for the three iPhone Duo layouts plus the "turn upright" pause. Then tell me how to add the game to my Home Screen.
```

- [ ] Added to your Home Screen from Safari (Share → Add to Home Screen), it opens full screen with no Safari bars
- [ ] Screenshots of the debug overlay in all four screen modes are sent to Claude with: “Set the layout detection from these real numbers.”
- [ ] The outer screen turned sideways shows the pause message

### Milestone 2: Core skiing feel

This is the most important milestone. The GMA help screenshots should already be uploaded (see the Look and vibe section).

```text
Do Milestone 2 from GAME_PLAN.md: core skiing feel. Use the GMA controls help screenshots in reference/gma/ as the source of truth. Build a long test slope with gentle, medium and steep sections, a flat area and a few bumps. Add the ground controls from the Controls table: get speed (rhythmic left-right tapping), turn (press and hold), sharp turn (drag outward) and brake (pull down). Add the physics from "How the skiing feels": carving vs skidding, speed from slope, drag and edge catches. Add the lil-gui tuning panel with every feel number. Use a simple chase camera for now, and leave out jumps and tricks.
```

- [ ] Pressing and holding a side turns smoothly, and dragging outward turns sharply
- [ ] Carving at speed keeps your speed; sharp turns skid and slow you down
- [ ] Pulling down brakes, and quick left-right tapping builds speed like GMA
- [ ] Sliders tried until it feels like GMA, then “Copy values” pasted to Claude with: “Make these the defaults.”

### Milestone 3: The two cameras

Share two or three GMA screenshots that show its camera angle.

```text
Do Milestone 3 from GAME_PLAN.md: the cameras. Build Mountain view (GMA-style bird's-eye, the default) and Chase view, add a camera button to switch between them, and add GMA's zoom: tapping the skier toggles the camera distance. Remember both choices. Use the GMA screenshots in reference/gma/ for the Mountain view angle. Make the framing adapt to all three iPhone Duo layouts, and put every camera number in the tuning panel.
```

- [ ] The camera button switches views instantly
- [ ] Neither view jitters during fast turns
- [ ] Folding or unfolding mid-run keeps the skier well framed in every layout

### Milestone 4: Jumping, landing, crashing and Rewind

```text
Do Milestone 4 from GAME_PLAN.md: jumping, landing, crashing and Rewind. Add small, medium and large jumps to the test slope. Add the jump (tap both sides at the same time, with more distance when timed at the lip) and airtime. Add landing grades (Perfect, Good, Sketchy, Crash), crashes with a tumble, and GMA's Rewind button that jumps back a few seconds as often as I like. No air tricks yet. Add unit tests for landing grades.
```

- [ ] Tapping both sides jumps, and jumping right at the lip goes noticeably farther
- [ ] Straight landings work; crooked landings crash
- [ ] Rewind jumps you back a few seconds, as many times as you like

### Milestone 5: Air tricks and switch

```text
Do Milestone 5 from GAME_PLAN.md: air tricks and switch. Add every trick in the Tricks table, matching the GMA help screenshots in reference/gma/: flips with style, spins, rolls, rodeos and mistys, cork spins, off-axis flips, shifty, long jump, align landing, press and spin tap. Holding keeps a trick going and letting go sets up the landing. Add switch: landing backwards rides switch with screen-relative steering, and pulling a side down switches back. Add rotation counting, trick names, switch takeoffs and landings, combos, the repeat penalty and scoring, with trick-name and score popups. Add unit tests for rotation counting, names and scoring.
```

- [ ] Every trick in the table works from its gesture
- [ ] Long jump stretches or shortens your flight, and align landing saves a messy rotation
- [ ] Landing backwards rides switch, steering still feels normal, and pulling a side down switches back
- [ ] Popups name tricks correctly, such as “Switch 540 + Backflip”
- [ ] Combos score more, and repeating a trick scores half

### Milestone 6: Terrain park features

```text
Do Milestone 6 from GAME_PLAN.md: terrain park features. Build a test park with rails, boxes and jumps in three sizes. Add sliding on rails and boxes like GMA: jump on, steer left and right to stay balanced, drag a side outward to spin on the rail, and get knocked off if you land crooked or lose balance. Add tricks off the end and scoring for slides, with every number in the tuning panel.
```

- [ ] You can jump onto a rail or box and slide it
- [ ] Landing on crooked knocks you off
- [ ] You can trick off the end and land it

### Milestone 7: The mountain

Done, and rebuilt in version 0.15.0 as our own mountain. To change it later, paste this with your idea at the end:

```text
Follow "The mountain: Juniper Peak" in GAME_PLAN.md. Change the mountain in src/world/mountain/layout.js, ski every route in the preinstalled Chrome with simulated touches, and fix anywhere the skier gets stuck, falls through or can't land. Show me a top-down picture before and after. What I want changed:
```

- [ ] Each of the three routes takes about 55 to 80 seconds without stopping
- [ ] You can switch routes at Cat Track, Crossroads and Lower Meadow
- [ ] The cliff, the four natural jumps and the park are all landable
- [ ] The gondola rides back to the summit, and the piste map’s jump-to-spot works
- [ ] Both hidden spots can be found
- [ ] The debug overlay shows steady fps everywhere

### Milestone 8: Look and vibe

Upload your GMA reference screenshots first (see Look and vibe).

```text
Do Milestone 8 from GAME_PLAN.md: the art pass. Match the Grand Mountain Adventure style in "Look and vibe", using the screenshots in reference/gma/ as the target: snow, shadows, lighting, sky, the skier model, trees, rocks, the gondola, buildings, snow spray and the UI style. Make every model, texture and icon original. Screenshot the game in all three iPhone Duo layouts with the preinstalled Chrome and compare it with the references until it matches closely. Stay within the performance rules, then tell me what to look at on my phone.
```

- [ ] Side by side with your GMA screenshots, it looks like the same game
- [ ] Frame rate is still steady on the inner screen

### Milestone 9: Game feel extras

```text
Do Milestone 9 from GAME_PLAN.md: game feel extras. Add snow spray when carving and skidding, ski tracks in the snow, landing puffs, wind and ski sounds that change with speed, landing and crash sounds, a small camera shake on big landings, and animated trick popups. Make each effect switchable and tunable in the tuning panel. Sounds must be generated in code or free to use (CC0), and start after the first tap.
```

- [ ] Spray and tracks look good and follow your turns
- [ ] Sounds react to your speed
- [ ] Frame rate stays steady with every effect on

### Milestone 10: HUD, menus and saving

```text
Do Milestone 10 from GAME_PLAN.md: HUD, menus and saving. Build everything in "Screens and HUD": the in-run HUD, a simple start screen, and the pause menu (resume, camera view, control sensitivity, tuning panel on or off, restart at the top). Save settings, discovered spots and best scores on my phone. Lay everything out well in all three iPhone Duo layouts.
```

- [ ] Every button is easy to reach with your thumbs in each layout
- [ ] Settings and best scores survive closing and reopening the app

### Milestone 11: Final iPhone Duo pass

```text
Do Milestone 11 from GAME_PLAN.md: the final iPhone Duo pass. Check every rule in "iPhone Duo requirements" and fix anything missing. Make sure folding, unfolding and rotating work mid-run, mid-air and mid-trick. Do a performance pass for the inner screen (resolution scaling, draw calls, triangles) and turn on 120 fps if it can stay smooth. Add offline support where updates still win over the cache, then give me a full test checklist.
```

- [ ] Folding mid-air still lets you land normally
- [ ] The skier never gets stuck turning after a fold
- [ ] Frame rate is steady on the inner screen
- [ ] The game opens in airplane mode after it has loaded once

## Feedback and fixing problems

Specific feedback usually gets fixed in one round; vague feedback can take five. Say what you did, what happened, what you expected, and which screen mode you were in, and add a screenshot or your tuning values when you can.

| Instead of | Say |
| --- | --- |
| “Turning feels bad” | “Light taps turn too much. Holding should take about a second to reach a full turn.” |
| “Tricks are hard” | “Backflips rotate too slowly. I can’t finish one off the medium jump.” |
| “The camera is weird” | “In Mountain view on the inner screen sideways, the skier sits too low and I can’t see ahead.” |
| “It’s laggy” | “The debug overlay shows 35 fps in the trees on the inner screen.” |
| “It’s broken” | “After I unfolded mid-jump, the skier kept turning left until I tapped again.” |

### When something goes wrong

1. **A change made things worse:** tell Claude “undo that last change”. If it’s already published, say “go back to the version before the last pull request”, then publish.
2. **Blank or broken screen on your phone:** screenshot the red error box and send it to Claude. No box? Say “The game shows a blank screen on my phone. Find and fix the error.”
3. **Claude goes in circles:** after 2–3 failed tries, start a new session and describe the problem from scratch.
4. **The Home Screen app shows an old version:** check the version number in the debug overlay. Fully close and reopen the app; if it’s still old after a few minutes, tell Claude.
5. **A new session is missing recent work:** the last round wasn’t published. Go back to the old session, create the PR and merge it.
6. **You hit your Pro usage limit:** wait for it to reset. Smaller asks use less.

## Sources

- Grand Mountain Adventure touch controls, tricks and scoring: [Level Winner guide](https://www.levelwinner.com/grand-mountain-adventure-guide-tips-tricks-strategies-to-earn-more-medals-and-ski-passes/), [Gamezebo beginner’s guide](https://www.gamezebo.com/walkthroughs/grand-mountain-adventure-beginners-guide-tips-cheats-and-strategies/)
- Grand Mountain Adventure’s look: [NoobFeed review](https://www.noobfeed.com/reviews/1843/grand-mountain-adventure-wonderlands-pc-review)
- iPhone Duo displays: [Apple iPhone Duo specs](https://www.apple.com/iphone-duo/specs/)
- Claude Code from an iPad or phone: [Claude Code on mobile](https://code.claude.com/docs/en/mobile.md), [getting started in the cloud](https://code.claude.com/docs/en/web-quickstart.md), [cloud sessions reference](https://code.claude.com/docs/en/claude-code-on-the-web.md), [cloud environments and network access](https://code.claude.com/docs/en/cloud-environments.md)
