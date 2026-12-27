# Phone test checklist

A full check of the game on the iPhone Duo, updated for deep powder snow (version 0.21.0).
Open the game from its **Home Screen icon** for every test unless a step says otherwise.
Three fingers tapped at once show or hide the debug overlay, which lists the version, screen, layout, frame rate and more.

## Before you start

- [ ] The debug overlay (three-finger tap) shows **version 0.21.0** or newer. If it shows an older one, fully close the app (swipe it away), wait a minute and open it again.
- [ ] The overlay says **app Home Screen** (not "Safari tab").

## Opening and updating

- [ ] The game opens full screen, with no Safari bars, from its own icon and name.
- [ ] The start screen shows; one tap starts skiing.
- [ ] Sound plays after that first tap.
- [ ] After the next version is published, reopening the app shows the new version number. If the app was only in the background, a blue "New version ready. Tap to update" banner appears; tapping it updates.

## The new movement, side by side with Grand Mountain Adventure

Do each one in GMA first, then here. If something feels off, note which one and what's different.

- [ ] **Gentle turn:** press and hold one side. It starts at once, builds smoothly into a clean arc and keeps almost all your speed. Let go: it settles, no snap.
- [ ] **Sharp turn:** slide that thumb outward. Tighter, some spray, some speed lost.
- [ ] **Drift:** pull that thumb inward. The skis swing sideways, lots of spray, a wide smear in the snow, and you slow down a lot.
- [ ] **Full stop:** drag down. A quick pull trims speed; holding it stops you completely, even on a steep slope.
- [ ] **Push:** tap left, right, left, right from a standstill. It gets you going; at high speed it does nothing.
- [ ] **Small jump:** tap both sides together. Just before a lip goes farthest.
- [ ] **360:** in the air, hold one side. Slide it outward to spin faster. Let go to slow the spin for landing.
- [ ] **Backflip:** in the air, drag both sides up, then let go.
- [ ] **Switch landing:** land a 180. You ride on backwards with no penalty, and left still goes left. Pull down to face forwards.
- [ ] **Crash:** land sideways on purpose. The skier tumbles down the slope. Tap the big **Rewind** button: you're back just before it.
- [ ] **Held thumbs:** keep holding a turn through a small jump and its landing. No trick and no turn happens by accident.

## Controls & feel (pause menu)

- [ ] Pause → **Controls & feel** shows ten big sliders. They change the feel straight after Resume, and are remembered next time.
- [ ] **Reset** puts all ten back to Normal. **Copy settings** copies the numbers to paste to Claude.
- [ ] **Flip left and right** swaps the two sides (handy in the In front camera).

## Airplane mode (offline)

- [ ] With signal, open the game once and wait until you can ski (that saves everything on the phone).
- [ ] Close the app fully (swipe it away), turn on **Airplane Mode**, and open it again: the game opens, Juniper Peak loads, and you can ski, ride the gondola and open the piste map.
- [ ] Turn Airplane Mode off and reopen the app: it still opens, and still shows the newest published version.

## Outer screen, upright

- [ ] Nothing hides under the Dynamic Island, the rounded corners or the home bar.
- [ ] The buttons along the top (rewind, tuning, camera, map, pause) are all easy to tap.
- [ ] Holding the left or right half turns; both thumbs at once work; tapping both sides together jumps.
- [ ] No zooming, text selecting, pop-up menus, pull-to-refresh or bouncing, whatever you press, pinch or drag.

## Outer screen, sideways

- [ ] Turning the folded phone sideways pauses the game and shows "Turn your phone upright".
- [ ] Turning it back upright carries on exactly where you were.
- [ ] Turn sideways **in the middle of a jump**, then back: the jump carries on and you land normally.

## Inner screen, upright and sideways

- [ ] Unfolded upright, you see more slope ahead; sideways, more to the sides. The skier is a comfortable size in both.
- [ ] Sideways, the left and right pole halves meet at the crease, and your thumbs rest comfortably at the bottom corners.
- [ ] With the debug overlay on, a faint red line shows the crease. No buttons, scores, popups or menu buttons sit on it.
- [ ] The pause menu, credits, tuning panel and "Copy values" box all keep clear of the crease.

## Folding, unfolding and turning mid-run

- [ ] Fold and unfold while skiing: the picture resizes straight away, and the run, score and position carry on. Nothing restarts.
- [ ] **Fold while holding a side to turn:** the skier stops turning straight after the fold, even if your thumb is still down. Lift it and press again to turn.
- [ ] **Fold in mid-air:** you still land normally.
- [ ] **Fold in the middle of a trick** (thumbs dragged for a flip or spin): the thumbs are let go, the rotation coasts, and the trick still counts if you land it. The next jump's tricks score normally.
- [ ] Unfold and turn the inner screen sideways and back during a run: same as above.
- [ ] Fold with the pause menu open: it stays open and fits the new screen.
- [ ] Fold with the piste map open: the map fits the new screen, and dragging and pinching still work.

## Pausing and battery

- [ ] The pause button stops the game; Resume carries on.
- [ ] Leaving the app mid-run (home swipe) and coming back shows the pause menu.
- [ ] The phone stays cool-ish during a 10-minute session.

## Frame rate and smoothness

- [ ] On the inner screen, the debug overlay's **fps** stays steady (60, or around 120 if your phone allows it) in the trees, at the lodge and in the park.
- [ ] The **quality** line in the overlay reads `cap 120  blur ok  ratio ok` when all is well. An arrow (↓) means the game turned something down to stay smooth: tell Claude which one and where you were.
- [ ] The **draws** line stays under 150 and **tris** under 300k everywhere you ski.
- [ ] Skiing feels identical at 60 and 120 fps (try the Performance → Frame cap slider at 60 and at 120).

### Getting 120 fps (optional)

iPhone Safari (and Home Screen web apps, which use Safari's settings) is normally limited to 60 fps. To allow 120, switch off a Safari setting:
1. Open **Settings → Apps → Safari → Advanced → Feature Flags**.
2. Switch **off** "Prefer Page Rendering Updates near 60fps".
3. Fully close and reopen the game. The overlay's fps should read about 120 on the inner screen.

- [ ] With that setting off, the overlay shows about 120 fps and the quality line stays at `cap 120`.
- [ ] If it can't hold 120 smoothly, the quality line changes to `cap 60↓` and stays a steady 60. That's expected, not a bug.
- [ ] Low Power Mode also limits the game to 60 fps. That's fine.

## Errors

- [ ] No red error box appears in any test. If one does, screenshot it and send it to Claude.

## Quick milestone checks (from GAME_PLAN.md)

- [ ] Folding mid-air still lets you land normally
- [ ] The skier never gets stuck turning after a fold
- [ ] Frame rate is steady on the inner screen
- [ ] The game opens in airplane mode after it has loaded once

## The new look

- [ ] Snow is soft lavender in the sun and blue in the shade, like Grand Mountain Adventure's, with far mountains fading gently into the sky, and long, crisp tree shadows across the runs.
- [ ] Homeward and Cat Track have fine corduroy lines; everywhere else has wind ripples.
- [ ] Cliffs are dark, streaky rock with ragged edges and snow caught in them.
- [ ] Turning hard throws lumpy puffs off the outside of the turn, and a wall of them in a hard stop. Landings and crashes throw a puff of snow.
- [ ] Ski tracks are pressed into the snow as two grooves with a raised edge: deeper in powder, shallow on groomed runs. There are none under a jump, and Rewind takes them back.
- [ ] Trees, rocks and buildings sit in soft shade where they meet the snow. Nothing seems to float.
- [ ] Both cameras look right: Behind (high up, looking down the hill) and In front (looking back up it). Neither shakes, and neither swings with single turns.
- [ ] Trees don't pop or flicker as you ski towards them.
- [ ] Lodge windows glow, and riding the gondola you see your cabin's roof with a green rim.

## Snow types, trees and rocks

- [ ] You can tell groomed snow, powder, light, slightly greenish-blue ice and rock apart while skiing fast. Ice only looks different; it skis the same.
- [ ] The park's jumps are easy to see coming in Morning, Midday and Golden.
- [ ] Off the runs there are glades, rock gardens and natural kickers. Big boulders crash you; small stones don't.
- [ ] You can always get back to a run from anywhere, and the runs' own trees haven't moved.

## Sunbeams and quality

- [ ] With the Golden sky, riding the gondola, light glows round the sun and spills over ridges. No tree or jump gets harder to see, and the skier's colours stay the same.
- [ ] The Graphics Test panel has two tabs, Powder (six switches) and Graphics (seven), which fit on every screen, and nothing sits on the crease.
- [ ] Quality on Auto: the game looks and plays smoothly on all three screens. High, Medium and Low change at once, without a restart.
- [ ] The first gondola ride after opening the game starts without a stutter.
- [ ] After a long time in another app, the game comes back to the same spot.

## Graphics Test panel

- [ ] Hold the **pause** button for about a second: the Graphics Test panel opens. A short tap still pauses.
- [ ] Each switch changes the picture. "Eroded mountains" and "Softer hills" reload the game where you were.
- [ ] On the Powder tab, turning all six switches off brings back the brighter look from before version 0.21.0.
- [ ] Morning, Midday and Golden change the light.
- [ ] **Ski** shrinks the panel so you can ski with the frame rate showing. **Copy results** copies the numbers to paste to Claude.
- [ ] The mountains off the runs are soft, rounded bowls and ridges with a few rocky crags, the snow has no cracks or jumps in it, and the skis never float or sink.

## Juniper Peak (the mountain)

### The three routes
From the summit, seen as you ski down (the piste map is seen from the lodge, so there the sides are swapped):
- [ ] **Homeward**, off to your right: wide, groomed and easy, with banked bends and rollers. About 80 seconds.
- [ ] **Timber Run**, straight ahead: winds around clumps of trees, with four natural jumps. About 60 seconds.
- [ ] **The Plunge**, off to your left: steep, then a cliff drop, then the park. About 65 seconds.
- [ ] You never stop, get stuck or have to push with your poles on the way down.
- [ ] The cliff is landable with skis straight.

### Switching and secrets
- [ ] **Cat Track** leaves Timber Run near the top on your left and joins The Plunge below the cliff.
- [ ] Homeward and Timber Run cross at **Crossroads**, halfway down; you can swap there.
- [ ] Homeward meets The Plunge at **Lower Meadow**, just above the park.
- [ ] There are two hidden spots. Finding one shows a "You found" card, and it stays pinned on the piste map.
- [ ] Skiing off the side of any run brings you back to a run. There's no invisible wall.

### Park and gondola
- [ ] The park has three jumps on your right (small, medium, large) and a box and two rails on your left. A little ramp leads up to each rail.
- [ ] Skiing into the gondola station by the lodge takes you back to the summit; a tap skips the ride.

### Piste map and saving
- [ ] Runs you've skied show as snow, the rest as brown rock. **Go here** works on snowy spots.
- [ ] Found places, hidden spots and records are still there after closing and reopening the game.
- [ ] Your best scores, settings and slider values carried over from the older version.
