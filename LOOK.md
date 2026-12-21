# Matching Grand Mountain Adventure's look

This file tracks the work to make the game look like Grand Mountain Adventure (GMA). It's done one layer at a time in a small test scene, the **look lab**. Each step is compared with one GMA screenshot. Snowbird and the test slope keep today's look until a later session applies the matched look to them (see "Next session" at the end).

## The reference shot

`reference/gma/play-trees-rail-score.png`: the skier mid-carve with a spray trail, pines with long blue shadows, wind-rippled snow, an old ski track, and rocks in the top-right corner. GMA's screenshots are the iPhone Duo's inner screen turned sideways, so they compare directly with our inner-sideways layout (867 × 669 points). The shot is a little wider than our screen, so the comparisons crop it from the middle (2601 of its 2853 pixels across).

Runner-up: `play-trees-pole-icons.png`. It has more pines, but the skier is going nearly straight.

## The look lab

- **Open it:** Pause → **Look lab**. **Close** goes back to the pause menu.
- **Play/Freeze** runs or stops the carving loop. **Reference pose** jumps to the moment that matches the GMA shot and freezes there.
- **Look button** (from layer a on) switches between today's look and the matched look.
- The line under the buttons shows fps, draw calls, triangles and the drawing size.
- Every look setting lives in the tuning panel's **Look** folder (`src/config/tuning-look.js`).

The scene is laid out from the GMA shot: tree and rock positions were picked on the screenshot and placed on the slope (`src/looklab/lab-layout.js`). The camera is GMA's: it looks down at 66°, 33 m away, with a 40° field of view, and the skier is 43% across and 68% down the screen.

### Taking the pictures

These run in the cloud with the preinstalled Chrome. Corey never needs them.

```
node scripts/look/shoot.mjs lab <folder> [--kit=old|new] [--layouts=all]   # the lab, repeatable, at pixel ratio 2
node scripts/look/compare.mjs --before=a.png --after=b.png --out=reference/look/NN-name.jpg --title="…"
node scripts/look/shoot.mjs game <folder>     # Snowbird and the test slope, to check they haven't changed
```

`compare.mjs` puts Before | After | GMA side by side and measures the colour patches in `scripts/look/patches.json`. A difference score (ΔE) of about 2 is barely visible and 10 is clearly different.

## Colour table

GMA's colours compared with each step of the lab, measured as the average over the outlined patches.

| Patch | GMA | Start (today's look) | ΔE |
|---|---|---|---|
| Sunlit snow | `#8086a8` | `#aaaddd` | 16.9 |
| Sunlit snow 2 | `#7f85a7` | `#a7abdb` | 16.5 |
| Shaded snow | `#446692` | `#778dc9` | 18.7 |
| Lit pine | `#3f4531` | `#48532f` | 10.9 |
| Pine trunk | `#4a3f4d` | not visible | – |
| Skier jacket | `#375c62` | `#466d70` | 7.0 |
| Spray | `#aaa0b7` | `#d2d7f2` | 19.8 |
| Dark scrub and rock | `#506686` | `#6a7caf` | 14.5 |
| Far snow (top) | `#7e8aaa` | `#9da5d7` | 14.7 |
| Whole picture | `#69799a` | `#9098c0` | 13.5 |

In GMA, sunlit snow is about 14 lightness points brighter than shade (56.6 vs 42.5 out of 100). Ours has the same gap, but the whole picture is about 15 points brighter. Our shade also leans purple, where GMA's shade is a cleaner mid blue.

## Differences, layer by layer (start: today's look vs GMA)

Picture: `reference/look/00-start.jpg`.

### 1. Overall colours
- **GMA:** muted and fairly dark. Sunlit snow isn't white: it's a grey lavender (`#8086a8`). Shade is a strong mid blue (`#446692`). The whole picture has a cool blue-violet cast, and warm pinkish tones show only in the spray, the haze and small glints. Nothing is pure white except a few snow chunks. The darkest parts are dark blue-green, never black.
- **Ours:** bright, pale and clean. The snow is periwinkle (`#aaaddd`, about 15 points too light, and too saturated). Shade is too light and too purple (`#778dc9`). The trees are too saturated and too yellow-green. It looks like plain computer graphics rather than a soft, filmic picture.
- **Fix:** layer a (colour grade, exposure, sky light).

### 2. Lighting and shadows
- **GMA:** a low sun from the right and a little up the slope. Shadows fall to the left and slightly down the screen, and they're long (about 3 to 4 times a tree's height). Shadow edges are crisp near the tree and a little softer further away. Big parts of the frame lie in shade cast by trees just off the screen: the top right and a band along the bottom. The skier's shadow is a long, dark-blue shape to their left. The shade is one even blue (skier's shadow `#426894` vs shade `#446692`).
- **Ours:** the sun comes from the left and behind, so shadows point the other way (up and to the right) and are shorter. Nothing off-screen casts shade into the frame. The shade is a lighter, purple blue.
- **Fix:** layer a (sun direction, warm sun, blue sky light) and layer b (shadow length and sharpness, off-screen trees).

### 3. Snow surface
- **GMA:** a fine relief everywhere. Small wind ripples run across the slope, lit on the sun side and dark on the other, giving a crusty, sparkly texture. It's strongest in sunlight and faint in shade. There are also soft, broad bumps, and small dimples near the old track.
- **Ours:** nearly flat, with only a faint darkening noise. No relief catches the light.
- **Fix:** layer c.

### 4. Rocks
- **GMA:** a dark outcrop of rock and scrub in the top-right corner: rough, mottled grey-brown with snow caught in it, and softened by the screen blur. Small reddish dead twigs poke out of the snow at the top left and top middle.
- **Ours:** two tiny dark specks. The rocks are almost invisible, and there are no twigs.
- **Fix:** layer e.

### 5. Trees
- **GMA:** slender pines. A thin, dark reddish-brown trunk shows for the bottom third to half. The branches are long, flat, drooping blades in tiers, olive to yellow-green on top in the sun and dark green underneath. Silhouettes are narrow and ragged, with snow showing through the gaps. Some tops bend over, and some trees are tall with long bare trunks (top right). One small sapling grows in the open.
- **Ours:** fat, wide cones of big triangular facets with no visible trunk. Too saturated, and the silhouettes are solid.
- **Fix:** layer e.

### 6. Skier
- **GMA:** a rounded, softly shaded figure: a puffy teal-green jacket (`#375c62`), a dark green beanie with a pompom, orange-tan mittens and short skis. The body leans into the turn, one side lit warm by the sun.
- **Ours:** blocky, with an orange helmet, a teal jacket (close: ΔE 7), black trousers and orange skis. More upright.
- **Fix:** layer f.

### 7. Spray and tracks
- **GMA spray:** a long, straight, streaky plume of fine white lines trailing back from the ski tails like a comet tail. It fades into a soft, pinkish-white cloud (`#aaa0b7`), with 3 to 5 small, sharp, faceted snow chunks around it. The plume is see-through.
- **Ours:** a chain of big, solid, white puffballs (`#d2d7f2`): too bright, too big and too round, with no streaks or chunks.
- **GMA tracks:** the old track is a pair of grooves carved into the snow. Each has a bright lip on the sun side and a dark trough, so it reads as 3D. The curves are clean and continuous.
- **Ours:** two thin dark lines painted on the snow, with no lip or groove.
- **Fix:** spray in layer f, tracks in layer c.

### 8. Falling snow
- **GMA:** sparse, large, soft, out-of-focus discs (about 5 to 20 points across) in lavender-white. They're see-through with a slightly brighter rim, easier to see against the shade, plus a few small sharp flakes.
- **Ours:** almost invisible tiny dots.
- **Fix:** layer f.

### 9. Distance haze
- **GMA:** the top of the frame (furthest away) fades toward a pale, slightly warm haze, which softens contrast on the far trees and snow. It's subtle: the far snow (`#7e8aaa`) is only a little lighter and greener than the near snow.
- **Ours:** no visible haze. The top is as crisp and colourful as the bottom.
- **Fix:** layer d.

### 10. Screen blur
- **GMA:** a tilt-shift effect. A sharp band runs across the middle around the skier. The top and bottom quarter of the frame get steadily blurrier (the top trees, the rocks, the snowflakes at the bottom), and the edges are softened a little too.
- **Ours:** a light CSS blur on the top and bottom edges. It's narrower and weaker, so the top trees look sharp.
- **Fix:** layer d (done in the picture itself, at quarter size so it stays fast).

### 11. HUD
- **GMA in this shot:** a "Rewind" tip box at the top left (a see-through dark rounded box with a small title and white text). A big "30p" score with "+5m Rail" under it, in a narrow yellow font with a soft shadow, at the right middle. Pole icons on the left and right edges at about three-quarters height: bigger than ours, white and see-through. A map marker icon at the top right.
- **Ours:** the rewind button at the top left; tuning, camera and pause at the top right; smaller pole icons in the bottom corners; our own score and landing pop-ups.
- **Fix:** not part of this pass. The lab hides the HUD, so the comparison is about the 3D picture. These notes are here for a later HUD session.

## Progress log

Each step saves `reference/look/NN-name.jpg` (Before | After | GMA, with the colour patches).

| Step | Version | Picture | What changed |
|---|---|---|---|
| Start | v0.14.0 | `00-start.jpg` | The look lab, built with today's look, and GMA's camera. |

## Performance (lab)

Budget: under 150 draw calls and 300k triangles, one shadow-casting light, pixel ratio at most 2.

| Step | Draw calls | Triangles | Extra screen passes |
|---|---|---|---|
| Start | 18 | 48,664 | 0 |

The cloud computer has no graphics chip, so its timings say nothing about the phone. Corey reads the fps from the lab's stats line on the inner screen.

## Next session: applying the look to Snowbird

To be filled in when the lab's layers are done.
