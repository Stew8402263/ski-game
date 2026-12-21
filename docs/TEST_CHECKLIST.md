# Phone test checklist

A full check of the game on the iPhone Duo, written for Milestone 11 (version 0.12.0).
Open the game from its **Home Screen icon** for every test unless a step says otherwise.
Three fingers tapped at once show or hide the debug overlay, which lists the version, screen, layout, frame rate and more.

## Before you start

- [ ] The debug overlay (three-finger tap) shows **version 0.12.0**. If it shows an older one, fully close the app (swipe it away), wait a minute and open it again.
- [ ] The overlay says **app Home Screen** (not "Safari tab").

## Opening and updating

- [ ] The game opens full screen, with no Safari bars, from its own icon and name.
- [ ] The start screen shows; one tap starts skiing.
- [ ] Sound plays after that first tap.
- [ ] After the next version is published, reopening the app shows the new version number. If the app was only in the background, a blue "New version ready. Tap to update" banner appears; tapping it updates.

## Airplane mode (offline)

- [ ] With signal, open the game once and wait until you can ski (that saves everything on the phone).
- [ ] Close the app fully (swipe it away), turn on **Airplane Mode**, and open it again: the game opens, Snowbird loads, and you can ski, ride lifts and open the piste map.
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

- [ ] On the inner screen, the debug overlay's **fps** stays steady (60, or around 120 if your phone allows it) in the trees, at the base village and in the park.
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

## Back side (Milestone 12)

Check the version in the pause menu says **0.13.0** first.

### Getting there through the Peruvian Tunnel
- [ ] Ride **Peruvian** (Peruvian Express) to the top. About 50 m from where it drops you off, a little downhill, there's a grey concrete tunnel entrance with a yellow stripe, set into the slope, with a dark belt leading into it.
- [ ] Ski onto the belt. A **Peruvian Tunnel** banner appears ("Through the ridge to Mineral Basin. Tap to skip.") and you glide along the belt into the tunnel.
- [ ] Inside, the screen fades to dark with a warm glow in the middle, then gets light again as you come out of the other entrance.
- [ ] You get off just past the far entrance, in **Mineral Basin**, facing downhill. No cable, towers or gondola cabins run over the ridge.
- [ ] Tapping the screen during the tunnel ride skips straight to the far end.

### Mineral Basin
- [ ] Ski down into the basin. There are trees in the lower parts of the basin, boulders on the steep rocky bits, and lighter groomed runs.
- [ ] The fps in the debug overlay (three-finger tap) stays steady while skiing Mineral Basin, and **draws** stays under 150 and **tris** under 300k.

### Back-side lifts
- [ ] At the bottom of the basin, ski into the **Mineral Basin** lift station (Mineral Basin Express). It rides up to Hidden Peak, near the top of the Aerial Tram, and drops you off facing downhill.
- [ ] Ski into the **Baldy** lift station (Baldy Express; its bottom station is close to Mineral Basin's). It rides up to the Mount Baldy shoulder.
- [ ] From the top of Mineral Basin Express you can ski back down to the front side (Gad Valley or Peruvian Gulch).

### Magic carpets at the base
- [ ] Near the Gad Valley base (by Baby Thunder), ski onto **Thunder Tube** or **Conveyor #3**: a dark belt with yellow side walls. You stand on the belt and it carries you up to its top.
- [ ] Tapping during a carpet ride skips to the top.

### The trail map
- [ ] Open the map (top-right button). The pale blue lines are the runs; they show on both sides of the mountain, even where you haven't been yet.
- [ ] Every lift has a red line and red station boxes, including Mineral Basin, Baldy, the Peruvian Tunnel (drawn over the ridge) and the base carpets.
- [ ] Lift names are labelled. Where two labels would overlap, only one shows; pinch to zoom in and the others appear.
- [ ] If you open the map while you're on the back side, it starts looking across Mineral Basin from the south. On the front side it starts looking up from the base as before.
- [ ] After skiing Mineral Basin, those places show as snow on the map, and **Go here** works there.

### Every lift works
Ride each one once (ski into its bottom station). Tick them off:
- [ ] Aerial Tram
- [ ] Peruvian
- [ ] Gadzoom
- [ ] Gad 2
- [ ] Little Cloud
- [ ] Mid-Gad Lift
- [ ] Wilbere
- [ ] Chickadee Lift
- [ ] Baby Thunder
- [ ] Thunder Tube (magic carpet)
- [ ] Conveyor #3 (magic carpet)
- [ ] Peruvian Tunnel
- [ ] Mineral Basin
- [ ] Baldy

### Milestone 12 checks (from GAME_PLAN.md)
- [ ] The Peruvian Tunnel takes you into Mineral Basin
- [ ] Every Snowbird lift on the trail map works
- [ ] Frame rate stays steady in Mineral Basin
