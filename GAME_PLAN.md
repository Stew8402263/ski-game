# Ski game build plan

Dec 18, 2026 · @Corey

## How to use this plan

You’ll build the game in 13 small milestones using only your iPad and phone. Claude Code writes all the code on its own cloud computer; your job is to paste a prompt, approve its plan, publish, test on your phone, and say what feels wrong.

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

| Action | Touch |
| --- | --- |
| Slight turn | Light tap on one side |
| Keep turning / harder turn | Hold, or swipe sideways, on one side |
| Speed up on flat ground | Tap left and right quickly, back and forth |
| Brake or stop | Drag down on either side |
| Jump | Tap both sides together. Jumping right at the lip goes farther |
| Ground 180 (go switch) | Quick flick outward on one side while on the ground (our addition) |
| Switch camera | Camera button in a top corner |
| Pause | Pause button |

Before Milestone 2, take a screenshot of GMA’s in-game controls help screen and give it to Claude Code. If it differs from this table, the screenshot wins.

### Tricks

In the air you drag the pole zones to start a trick and hold it as long as you like. Letting go, or returning your fingers to neutral, gets the skier ready to land.

| Trick | Gesture in the air |
| --- | --- |
| Backflip | Drag both sides up |
| Frontflip | Drag both sides down |
| Spin left or right | Drag one side outward (left side drags left = spin left) |
| Roll (off-axis) | One side up, the other down |
| Rodeo | One side up, the other to the side |
| Crunch grab | Drag both sides inward |
| Spread grab | Drag both sides outward |

- **Counting:** spins count in 180° steps (180, 360, 540…). Flips and rolls count whole rotations.
- **Combos:** different tricks chained on one jump add ×0.5 to the multiplier for each extra trick.
- **Repeats:** doing the same trick on back-to-back jumps scores half.
- **Names:** a popup names the trick, such as “Switch 540 + Backflip”.
- **Landing:** skis must land close to flat and lined up with your direction of travel, forwards or backwards. Grades are Perfect, Good, Sketchy and Crash. A Perfect landing gives a small speed boost.
- **Crashes:** landing sideways, upside down or way off-angle is an “edge cut” or “bad landing”. The skier tumbles, then respawns on the run after about 2 seconds (tap to skip).

### Switch skiing

The skier can ride backwards, and it should feel as natural as riding forwards.

- You go switch by landing a 180, 540 or 900, or by doing a ground 180.
- Steering always follows the screen, never the way the skier faces. Riding switch never makes the controls feel reversed.
- The skier model faces backwards and looks over its shoulder.
- Takeoffs and landings can be switch. Those tricks get “Switch” in the name and a score bonus (×1.25 to start, tunable).

### How the skiing feels

The physics are “arcade-real”: simple enough to tune by feel, real enough that slopes and speed make sense.

- Steeper slopes are faster. Air drag sets a top speed.
- At speed, turns are smooth carved arcs that keep your speed. Sharp turns and braking skid, scrub speed and throw snow spray.
- Turning gets a little slower at high speed, so you can’t snap sideways at full speed.
- Going uphill slows you down. On flat ground you push with your poles (alternating taps).
- Turning hard into a steep slope or landing badly catches an edge and crashes you.

### Cameras

Two camera views, switched with a button. The game remembers your choice.

- **Mountain view (default, GMA-style):** a high bird’s-eye angle that follows smoothly, turns gently with your direction of travel, and pulls back a bit at high speed.
- **Chase view:** low and behind the skier, looking where you’re going. When you ride switch it stays behind your direction of travel.
- **Both:** no jitter, smooth through jumps and crashes, and framed to suit each screen shape on the iPhone Duo.

### The mountain: Snowbird

The end goal is a recreation of Snowbird in Little Cottonwood Canyon, built in two stages from real map data. The ground comes from free public elevation data, and the runs and lifts come from OpenStreetMap.

- **Real terrain:** the ground shape comes from USGS elevation data, from the base (about 7,760 ft) to Hidden Peak (11,000 ft). It’s built at real scale, so Chip’s Run is about 2.5 miles long.
- **Real runs and lifts:** run lines, run names and lift positions come from OpenStreetMap ski data. The game credits OpenStreetMap contributors.
- **Stage 1, front side (Milestone 7):** Gad Valley and Peruvian Gulch, the Aerial Tram to Hidden Peak, Peruvian Express, Gad 2, Little Cloud and the base area.
- **Stage 2, back side (Milestone 12):** the Peruvian Tunnel into Mineral Basin, Mineral Basin Express, Baldy Express, and every remaining lift and run.
- **Trees and bowls:** trees fill the lower forested slopes, using OpenStreetMap’s forest areas where they exist. The high bowls and ridges stay open.
- **Terrain park:** the test park from Milestone 6 moves to a good spot on the front side.
- **Getting around:** ride the tram or any lift, or open the trail map and jump to any spot you’ve already found.
- **Rails and boxes:** jump on to slide, trick off the end. Landing on one crooked knocks you off.
- **Staying fast:** a mountain this big loads in chunks, with less detail far away and simple repeated trees, so it stays smooth on the phone.
- **Your photos help:** pictures you take at Snowbird can go in the repo’s `reference/snowbird/` folder for Claude to match.

### Screens and HUD

- **While skiing:** trick names, combo and score popups, landing grade, and buttons for camera, map and pause.
- **Pause menu:** resume, camera view, control sensitivity, tuning panel on or off, and restart at the top.
- **Saved on your phone:** settings, discovered spots and best scores.

### Not in this version

Snowboarding, other skiers, multiplayer, challenges and medals, avalanches, weather and day–night. Any of these can come after the core game feels great.

## Look and vibe

The game copies Grand Mountain Adventure’s art style as closely as possible, with every model, texture and icon made new in code. Claude Code can’t use GMA’s own files, so it matches the style from screenshots you upload.

### What makes up the GMA look

- Clean, bright snow with soft blue shading, so slopes read clearly from high above.
- Simple stylized low-poly trees, rocks, lift towers and buildings in soft, flat colors.
- One strong sun with crisp shadows, so terrain shape and jumps are easy to read.
- A small skier seen from high above, with snow spray and sluff that cast their own shadows.
- Ski tracks left behind in the snow.
- A calm mood, with warm light at sunrise and sunset.
- A minimal, clean HUD with short text popups.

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
  data/snowbird/        processed Snowbird terrain, runs and lifts
  reference/gma/        your Grand Mountain Adventure screenshots
  reference/snowbird/   your Snowbird photos and sketches
  src/
    main.js             starts the game
    core/               game loop, screen manager, saving
    input/              touches become pole actions
    skier/              skier physics, states, switch
    tricks/             trick detection, names, scoring, landings
    world/              terrain chunks, Snowbird data, park, lifts, tram
    camera/             mountain view and chase view
    ui/                 HUD, menus, trail map, debug overlay, error box
    config/tuning.js    every feel number in one place
  tests/                physics and trick tests (not part of the game)
```

## CLAUDE.md contents

Claude Code reads `CLAUDE.md` at the start of every chat, so these rules apply to every milestone without you repeating them. Milestone 0 has Claude Code create this file from the block below.

```markdown
# Ski game: rules for Claude Code

## What this is
A Grand Mountain Adventure-style 3D skiing game set on a recreation of Snowbird, for one player (Corey) on an iPhone Duo, played as a Home Screen web app hosted on GitHub Pages. It will never be published to an app store. The full design and milestone list is in GAME_PLAN.md. Read the sections a task touches before planning it.

## About me
I'm a beginner. I don't read code, I have no computer, and I work only from an iPad (the Claude app) and my iPhone Duo.
- Never ask me to run commands or use a terminal. Do everything yourself.
- Explain things in plain English, in a few sentences. Explain any jargon you can't avoid.
- When a change is ready, say so, remind me to publish (Create PR, then merge in the GitHub app), and give a short checklist of what to try on my phone.
- If you need something from me (a GitHub setting, a phone screenshot), tell me exactly what to tap.
- If you're unsure how Grand Mountain Adventure does something, ask me for a screenshot instead of guessing.
- Screenshots I upload to the repo root go in reference/gma/ (game screenshots) or reference/snowbird/ (photos and sketches). Move them there for me.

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
- Snowbird data: download and process elevation and OpenStreetMap data once, save the compact results in data/snowbird/, and never download map data while the game runs. Credit OpenStreetMap contributors in a credits screen.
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

This is the most important milestone. Attach a screenshot of GMA’s in-game controls help screen, or upload it to the `reference` folder first.

```text
Do Milestone 2 from GAME_PLAN.md: core skiing feel. I've shared a screenshot of Grand Mountain Adventure's controls help screen. Build a long test slope with gentle, medium and steep sections, a flat area and a few bumps. Add the GMA-style pole controls from the Controls table: light turns, harder turns, poling on flats and braking. Add the physics from "How the skiing feels": carving vs skidding, speed from slope, drag and edge catches. Add the lil-gui tuning panel with every feel number. Use a simple chase camera for now, and leave out jumps and tricks.
```

- [ ] A light tap makes a small turn, holding keeps turning, and a swipe turns hard
- [ ] Carving at speed keeps your speed; sharp turns skid and slow you down
- [ ] Braking stops you, and poling gets you across the flat
- [ ] Sliders tried until it feels like GMA, then “Copy values” pasted to Claude with: “Make these the defaults.”

### Milestone 3: The two cameras

Share two or three GMA screenshots that show its camera angle.

```text
Do Milestone 3 from GAME_PLAN.md: the two cameras. Build Mountain view (GMA-style bird's-eye, the default) and Chase view, add a camera button to switch between them, and remember the choice. I've shared GMA screenshots for the Mountain view angle. Make the framing adapt to all three iPhone Duo layouts, and put every camera number in the tuning panel.
```

- [ ] The camera button switches views instantly
- [ ] Neither view jitters during fast turns
- [ ] Folding or unfolding mid-run keeps the skier well framed in every layout

### Milestone 4: Switch, jumping, landing and crashing

```text
Do Milestone 4 from GAME_PLAN.md: switch skiing, jumping, landing and crashing. Add small, medium and large jumps to the test slope. Add the jump (tap both sides, with more distance when timed at the lip), airtime, the ground 180, and riding switch with screen-relative steering. Add landing grades (Perfect, Good, Sketchy, Crash) and crashes with a tumble and quick respawn. No air tricks yet. Add unit tests for landing grades.
```

- [ ] Jumping right at the lip goes noticeably farther
- [ ] The ground 180 puts you switch, and steering still feels normal
- [ ] Straight landings work forwards and switch; crooked landings crash
- [ ] Respawn is quick and puts you back on the run

### Milestone 5: Air tricks

```text
Do Milestone 5 from GAME_PLAN.md: air tricks. Add every gesture in the Tricks table: flips, spins, roll, rodeo, and crunch and spread grabs. Holding keeps the trick going and letting go sets up the landing. Add rotation counting, trick names, switch takeoffs and landings, combos, the repeat penalty and scoring, with trick-name and score popups. Add unit tests for rotation counting, names and scoring.
```

- [ ] Every trick in the table works from its gesture
- [ ] Holding keeps rotating, and letting go sets up the landing
- [ ] Popups name tricks correctly, such as “Switch 540 + Backflip”
- [ ] Combos score more, and repeating a trick scores half

### Milestone 6: Terrain park features

```text
Do Milestone 6 from GAME_PLAN.md: terrain park features. Build a test park with rails, boxes and jumps in three sizes. Add sliding on rails and boxes: jump on, stay on if lined up, get knocked off if crooked. Add tricks off the end and scoring for slides, with every number in the tuning panel.
```

- [ ] You can jump onto a rail or box and slide it
- [ ] Landing on crooked knocks you off
- [ ] You can trick off the end and land it

### Milestone 7: Snowbird, part 1 (front side)

Claude downloads the elevation and map data itself. If it asks to change the environment’s network access, check that it names a map or elevation data site, then approve its card.

```text
Do Milestone 7 from GAME_PLAN.md: Snowbird, part 1. Follow "The mountain: Snowbird". Build the terrain at real scale from public elevation data (USGS 3DEP or the AWS Terrain Tiles), covering all of Snowbird so part 2 fits later. Add the front side's runs and lifts from OpenStreetMap ski data: Gad Valley, Peruvian Gulch, the Aerial Tram to Hidden Peak, Peruvian Express, Gad 2, Little Cloud and the base area. Move the test park to a good spot on the front side. Add trees, lift and tram rides, the trail map with jump-to-spot, and OpenStreetMap credits. Load the terrain in chunks with less detail far away to stay within the performance rules. Save the processed data in the repo so the game never downloads it. If you can't reach a data source, propose the environment change I need to approve.
```

- [ ] The mountain looks like Snowbird from the tram and from the base
- [ ] Chip’s Run, or the run you know best, skis like the real one from top to bottom
- [ ] The tram, the lifts and the trail map’s jump-to-spot all work
- [ ] Hitting a tree crashes you
- [ ] The debug overlay shows steady fps everywhere on the front side

### Milestone 8: Look and vibe

Upload your GMA reference screenshots first (see Look and vibe).

```text
Do Milestone 8 from GAME_PLAN.md: the art pass. Match the Grand Mountain Adventure style in "Look and vibe", using the screenshots in reference/gma/ as the target: snow, shadows, lighting, sky, the skier model, trees, rocks, lifts, the tram, buildings, snow spray and the UI style. Make every model, texture and icon original. Screenshot the game in all three iPhone Duo layouts with the preinstalled Chrome and compare it with the references until it matches closely. Stay within the performance rules, then tell me what to look at on my phone.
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

### Milestone 12: Snowbird, part 2 (back side)

```text
Do Milestone 12 from GAME_PLAN.md: Snowbird, part 2. Add the back side from OpenStreetMap ski data: the Peruvian Tunnel into Mineral Basin, Mineral Basin Express, Baldy Express, and every remaining Snowbird lift and run. Add them to the trail map, stay within the performance rules, and give me a test checklist.
```

- [ ] The Peruvian Tunnel takes you into Mineral Basin
- [ ] Every Snowbird lift on the trail map works
- [ ] Frame rate stays steady in Mineral Basin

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
- Snowbird elevations, acreage, tram, tunnel and areas: [Snowbird on Wikipedia](https://en.wikipedia.org/wiki/Snowbird,_UT), [evo Snowbird guide](https://evo.com/travel-guides/ski-snowboard/utah/snowbird)
- iPhone Duo displays: [Apple iPhone Duo specs](https://www.apple.com/iphone-duo/specs/)
- Claude Code from an iPad or phone: [Claude Code on mobile](https://code.claude.com/docs/en/mobile.md), [getting started in the cloud](https://code.claude.com/docs/en/web-quickstart.md), [cloud sessions reference](https://code.claude.com/docs/en/claude-code-on-the-web.md), [cloud environments and network access](https://code.claude.com/docs/en/cloud-environments.md)
