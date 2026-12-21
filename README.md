# ski-game

A Grand Mountain Adventure-style skiing game for iPhone, built as a Home Screen web app and set on Juniper Peak, a small original mountain.

Play: https://stew8402263.github.io/ski-game/

- Design and milestones: [GAME_PLAN.md](GAME_PLAN.md)
- Rules for Claude Code: [CLAUDE.md](CLAUDE.md)
- Three-finger tap shows the debug overlay (D key on a computer).
- The sliders button in the top-right corner opens the tuning panel. Changes save on the phone; "Copy values" copies the changed numbers to paste to Claude.
- Pause → **Look lab** opens a small test scene that copies one GMA screenshot, for tuning the art style the whole game uses (see [LOOK.md](LOOK.md)). Its settings are in the tuning panel's **Look** folder. `node scripts/look/shoot.mjs` takes the comparison screenshots with the preinstalled Chrome.
- The skiing feel defaults were matched to a GMA recording: see [reference/gma/video/measurements.md](reference/gma/video/measurements.md). Adding `?probe` to the address lets test scripts read the skier's state.

## Controls (from GMA's help screens, in `reference/gma/`)

The left half of the screen is the left ski pole, the right half the right pole.
- Press and hold a side to turn that way. Drag a side outward for a sharp turn.
- Pull a side down to brake.
- Tap left, right, left, right in a rhythm to get speed.
- Tap both sides at the same time to jump. Jumping right at a kicker's lip goes farther.
- In the air (for now, until air tricks): hold a side to slowly twist the skis. Land with the skis lined up for a Perfect; crooked landings are Good, Sketchy or a Crash.
- The Rewind button (top left) jumps back a few seconds. Tap it as often as you like.
- On a computer: arrow keys turn (Shift for sharp), down arrow brakes, Z and X are left and right taps, Space jumps.

## Add it to your Home Screen

1. Open the Play link above in Safari.
2. Tap the Share button (square with an arrow), then **Add to Home Screen**.
3. Leave **Open as Web App** switched on, then tap **Add**.
4. Open the game from its new icon: it runs full screen with no Safari bars.

Screen layouts: outer-upright, inner-upright and inner-sideways. The outer screen turned sideways pauses with "Turn your phone upright".
The layout numbers live in `src/config/tuning-view.js` under `layout`. `node scripts/make-icons.mjs` redraws the placeholder icons.

The game runs straight from these files with no build step. `package.json` is only for checks:
`npm run check` (type check), `npm test` (unit tests), `npm run vendor` (refresh `vendor/` from node_modules).

## The mountain

Everything on the mountain is in one file, by name: `src/world/mountain/layout.js`. The ground, trees, piste map and tests are built from it. These checks run in the cloud and are never needed on the phone:

- `node scripts/mountain/sim.mjs [--many=20]`: robot skiers on every route, without drawing (a few seconds)
- `node scripts/mountain/drops.mjs`: skiers dropped all over the mountain must all reach the gondola
- `node scripts/mountain/ski-routes.mjs`: every route in the preinstalled Chrome with simulated thumbs
- `node scripts/mountain/features.mjs`: every jump, the cliff, rails, box, edges, gondola, Rewind, jump-to-spot, saving and offline
- `node scripts/mountain/pictures.mjs <folder>`: pictures in all three layouts

The earlier Snowbird version was removed on purpose. It's kept on the `snowbird-version` branch.

## Offline, frame rate and testing

- After one full load the game works in Airplane Mode. `sw.js` always asks the server first, so a newly published version wins whenever there is signal; the saved copies are only used when the network fails.
- Drawing is capped by Performance → Frame cap (120 by default; physics is always 120 steps a second). If the game can't stay smooth it steps down by itself: 60 fps, then no edge blur, then a lower pixel ratio. The debug overlay's `quality` line shows where it is.
- iPhone Safari limits pages to 60 fps unless Settings → Apps → Safari → Advanced → Feature Flags → "Prefer Page Rendering Updates near 60fps" is switched off.
- The full phone test checklist is in [docs/TEST_CHECKLIST.md](docs/TEST_CHECKLIST.md).
