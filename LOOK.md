# Matching Grand Mountain Adventure's look

This file tracks the work to make the game look like Grand Mountain Adventure (GMA). It was done one layer at a time in a small test scene, the **look lab**, with each step compared with one GMA screenshot. Since version 0.16.0 the whole game has this look: the mountain (Juniper Peak), the test slope and the lab (see "On the mountain" at the end). "Today's look" below means the look before that, which is gone.

## The reference shot

`reference/gma/play-trees-rail-score.png`: the skier mid-carve with a spray trail, pines with long blue shadows, wind-rippled snow, an old ski track, and rocks in the top-right corner. GMA's screenshots are the iPhone Duo's inner screen turned sideways, so they compare directly with our inner-sideways layout (867 × 669 points). The shot is a little wider than our screen, so the comparisons crop it from the middle (2601 of its 2853 pixels across).

Runner-up: `play-trees-pole-icons.png`. It has more pines, but the skier is going nearly straight.

## The look lab

- **Open it:** Pause → **Look lab**. **Close** goes back to the pause menu.
- **Play/Freeze** runs or stops the carving loop. **Reference pose** jumps to the moment that matches the GMA shot and freezes there.
- The line under the buttons shows fps, draw calls, triangles and the drawing size.
- Every look setting lives in the tuning panel's **Look** folder (`src/config/tuning-look.js`).

The scene is laid out from the GMA shot: tree and rock positions were picked on the screenshot and placed on the slope (`src/looklab/lab-layout.js`). The camera is GMA's: it looks down at 66°, 33 m away, with a 40° field of view, and the skier is 43% across and 68% down the screen.

### Taking the pictures

These run in the cloud with the preinstalled Chrome. Corey never needs them.

```
node scripts/look/shoot.mjs lab <folder> [--layouts=all]   # the lab, repeatable, at pixel ratio 2
node scripts/look/compare.mjs --before=a.png --after=b.png --out=reference/look/NN-name.jpg --title="…"
node scripts/look/shoot.mjs game <folder>     # the mountain and the test slope after a few seconds of skiing
node scripts/mountain/pictures.mjs <folder> [--places=cliff,lodge] [--layouts=…] [--dsf=2]   # named places on the mountain
```

`compare.mjs` puts Before | After | GMA side by side and measures the colour patches in `scripts/look/patches.json`. A difference score (ΔE) of about 2 is barely visible and 10 is clearly different.

### How the snow colours were matched

Shaded snow is lit only by the sky, so its colour sets the sky light. Sunny snow minus shaded snow is what the sun adds, so that sets the sunlight. Each light's colour is scaled channel by channel by target ÷ measured, in linear light, after undoing the grade's darkest and brightest colours. One or two rounds land within ΔE 1.

## Colour table

GMA's colours compared with each step of the lab, measured as the average over the outlined patches.

| Patch | GMA | Start (today's look) | a: colour and light | b: shadows | c: snow | d: haze and blur | e: trees and rocks | f: skier, spray, falling snow |
|---|---|---|---|---|---|---|---|---|
| Sunlit snow | `#8086a8` | `#aaaddd` (ΔE 16.9) | `#8086a8` (ΔE 0) | `#8086a9` (ΔE 0.6) | `#7f85a7` (ΔE 0.4) | `#7f85a7` (ΔE 0.4) | `#7f85a7` (ΔE 0.4) | `#7f85a7` (ΔE 0.4) |
| Sunlit snow 2 | `#7f85a7` | `#a7abdb` (ΔE 16.5) | `#8086a8` (ΔE 0.4) | `#8085a8` (ΔE 0.7) | `#8287a9` (ΔE 0.9) | `#8287a9` (ΔE 0.9) | `#8287a9` (ΔE 0.9) | `#8287a9` (ΔE 0.9) |
| Shaded snow | `#446692` | `#778dc9` (ΔE 18.7) | `#456692` (ΔE 0.3) | `#446692` (ΔE 0) | `#446792` (ΔE 0.8) | `#446692` (ΔE 0) | `#446692` (ΔE 0) | `#446692` (ΔE 0) |
| Lit pine | `#3f4531` | `#48532f` (ΔE 10.9) | `#3b4b37` (ΔE 4.8) | `#43513a` (ΔE 5.9) | `#3e4e39` (ΔE 5.4) | `#3f4e39` (ΔE 5.1) | `#485038` (ΔE 5.1) | `#485038` (ΔE 5.1) |
| Pine trunk | `#4a3f4d` | not visible | not visible | not visible | not visible | not visible | `#493433` (ΔE 11.9) | `#493433` (ΔE 11.9) |
| Skier jacket | `#375c62` | `#466d70` (ΔE 7.0) | `#39595f` (ΔE 1.8) | `#456667` (ΔE 5.3) | `#446669` (ΔE 4.6) | `#446669` (ΔE 4.6) | `#446669` (ΔE 4.6) | `#2f545f` (ΔE 4.6) |
| Spray | `#aaa0b7` | `#d2d7f2` (ΔE 19.8) | `#b4b8d3` (ΔE 9.5) | `#b4b8d3` (ΔE 9.5) | `#b5b9d4` (ΔE 9.8) | `#b5b9d4` (ΔE 9.8) | `#b5b9d4` (ΔE 9.8) | `#aea3ba` (ΔE 1.3) |
| Dark scrub and rock | `#506686` | `#6a7caf` (ΔE 14.5) | `#6c7492` (ΔE 8.1) | `#3e5d83` (ΔE 5.9) | `#3e5c80` (ΔE 5.5) | `#586b8d` (ΔE 2.7) | `#5a6885` (ΔE 3.2) | `#5a6885` (ΔE 3.2) |
| Far snow (top) | `#7e8aaa` | `#9da5d7` (ΔE 14.7) | `#8086a8` (ΔE 2.7) | `#707ea3` (ΔE 5.6) | `#707ea3` (ΔE 5.6) | `#7883a5` (ΔE 2.9) | `#7e86a8` (ΔE 2.3) | `#7e86a8` (ΔE 2.3) |
| Whole picture | `#69799a` | `#9098c0` (ΔE 13.5) | `#6e7895` (ΔE 2.9) | `#677594` (ΔE 1.9) | `#667592` (ΔE 2.8) | `#6a7795` (ΔE 2.0) | `#727d9d` (ΔE 2.6) | `#727d9d` (ΔE 2.6) |

The lab's patches sit on the same kind of surface as GMA's (sunny snow, shade, a lit tree), but not always in the same spot, because the lab's trees stand in slightly different places. From layer e on, the pine and trunk patches sit on the big pine's new blades and trunk. From layer b on, the shaded-snow patch sits in the shade band along the bottom, which is solid shade in both pictures.

After layer b, the skier's jacket and the far snow moved away from GMA: the jacket now catches more of the side sun (the skier's own colours come in layer f), and the far-snow patch is crossed by tree shadows where GMA's is sunny (the haze in layer d lightens it).

### Snow texture

How much the brightness varies inside a patch (the standard deviation of brightness, 0 to 255, measured at the phone's pixel ratio of 2), and the two walls of the old ski track:

| Measure | GMA | Start | c: snow |
|---|---|---|---|
| Sunlit snow (ripples and grain) | 4.5 to 5.5 | 1.4 to 1.7 | 4.2 to 5.3 |
| Shaded snow | 1.8 | – (no even patch of shade) | 1.1 |
| Track: the wall facing the sun | 150 (snow around it: 125) | a thin dark line | 152 |
| Track: the wall facing away | 100 (the same as shade) | a thin dark line | 99 |

At the start, GMA's sunlit snow was about 14 lightness points brighter than its shade (56.6 vs 42.5 out of 100). Ours had the same gap, but the whole picture was about 15 points brighter, and our shade leaned purple where GMA's is a cleaner mid blue.

## Differences, layer by layer (start: today's look vs GMA)

Picture: `reference/look/00-start.jpg`.

### 1. Overall colours
- **GMA:** muted and fairly dark. Sunlit snow isn't white: it's a grey lavender (`#8086a8`). Shade is a strong mid blue (`#446692`). The whole picture has a cool blue-violet cast, and warm pinkish tones show only in the spray, the haze and small glints. Nothing is pure white except a few snow chunks. The darkest parts are dark blue-green, never black.
- **Ours:** bright, pale and clean. The snow is periwinkle (`#aaaddd`, about 15 points too light, and too saturated). Shade is too light and too purple (`#778dc9`). The trees are too saturated and too yellow-green. It looks like plain computer graphics rather than a soft, filmic picture.
- **Fix:** layer a (colour grade, exposure, sky light). **Done in v0.14.1:** sunny and shaded snow now match (ΔE under 1).

### 2. Lighting and shadows
- **GMA:** a low sun from the right and a little up the slope. Shadows fall to the left and slightly down the screen, and they're long (about 3 to 4 times a tree's height). Shadow edges are crisp near the tree and a little softer further away. Big parts of the frame lie in shade cast by trees just off the screen: the top right and a band along the bottom. The skier's shadow is a long, dark-blue shape to their left. The shade is one even blue (skier's shadow `#426894` vs shade `#446692`).
- **Ours:** the sun comes from the left and behind, so shadows point the other way (up and to the right) and are shorter. Nothing off-screen casts shade into the frame. The shade is a lighter, purple blue.
- **Fix:** layer a (sun direction, warm sun, blue sky light) and layer b (shadow length and sharpness, off-screen trees). **v0.14.1:** the sun now comes from the right and shadows fall to the left; the shade colour matches. Still to do: length, sharpness, and the shade from off-screen trees.
- **Done in v0.14.2:** the sun is 26° high and comes straight from the right (88°), so shadows fall to the left and are about twice a tree's height. (GMA's skier shadow, about 75 points long, gives the same sun height; its very long shadows at the top come from tall trees off the screen.) The sun's shadow area is fitted to the ground the camera sees every frame, so a 2048-pixel shadow map gives sharp edges, and the area moves in whole shadow pixels so edges don't shimmer. Two forests just off the right edge of the screen cast GMA's big shade areas: the top right and a band along the bottom. The skier's shadow is a dark-blue shape to their left, like GMA's. Still different: GMA's top-right shade is almost solid, while ours is broken into saw-tooth tree shadows with sunny gaps, and GMA's shadow edges soften a little further from the tree. GMA's slimmer, droopier pines (layer e) should give more ragged, fuller shadows.

### 3. Snow surface
- **GMA:** a fine relief everywhere. Small wind ripples run across the slope, lit on the sun side and dark on the other, giving a crusty, sparkly texture. It's strongest in sunlight and faint in shade. There are also soft, broad bumps, and small dimples near the old track.
- **Ours:** nearly flat, with only a faint darkening noise. No relief catches the light.
- **Fix:** layer c.
- **Done in v0.14.3:** the snow has real relief, lit by the sun. A small texture drawn in code holds the slopes of wavy, broken wind ripples (about half a metre apart, running diagonally like GMA's) and of fine grain. The snow's material tilts its surface by those slopes, so each ripple has a lit side and a dark side. The texture is read twice, at two sizes and turned, so its repeats don't show, and three long, gentle waves add broad bumps. The ripples show strongly in sunlight and faintly in shade, because the sky light now leans towards the sun and the light bounced up from the snow is darker. The sunny snow's brightness now varies about as much as GMA's. Still different: GMA's ripples are a little softer and blobbier, and its far snow is blurred (layer d).

### 4. Rocks
- **GMA:** a dark outcrop of rock and scrub in the top-right corner: rough, mottled grey-brown with snow caught in it, and softened by the screen blur. Small reddish dead twigs poke out of the snow at the top left and top middle.
- **Ours:** two tiny dark specks. The rocks are almost invisible, and there are no twigs.
- **Fix:** layer e.
- **Done in v0.14.5:** a band of dark, faceted stones with snow caught on their level facets sits in the top-right corner, with dead twigs among them, and a few reddish twig clumps poke out at the left and top. Still different: GMA's outcrop is a rough, continuous patch of rock, while ours is made of separate stones that read as small dark triangles.

### 5. Trees
- **GMA:** slender pines. A thin, dark reddish-brown trunk shows for the bottom third to half. The branches are long, flat, drooping blades in tiers, olive to yellow-green on top in the sun and dark green underneath. Silhouettes are narrow and ragged, with snow showing through the gaps. Some tops bend over, and some trees are tall with long bare trunks (top right). One small sapling grows in the open.
- **Ours:** fat, wide cones of big triangular facets with no visible trunk. Too saturated, and the silhouettes are solid.
- **Fix:** layer e.
- **Done in v0.14.5:** new pines, drawn in code: a thin reddish trunk, bare for the bottom third, with 11 tiers of flat blades. Each blade is narrow at the trunk, widest at a blunt, slanted tip, folded down its middle and bent at a knee, so the low sun lights its halves differently. Tree shadows are now ragged like GMA's. Trees this airy let sun through, so the forests off the right edge also get a solid core that is never drawn and only casts shadow, which keeps the big shade areas solid. Still different: all our pines are the same model at different sizes, so there are no very tall bare trunks, bent tops or dense saplings, and our trunk is a little redder than GMA's (ΔE 12).

### 6. Skier
- **GMA:** a rounded, softly shaded figure: a puffy teal-green jacket (`#375c62`), a dark green beanie with a pompom, orange-tan mittens and short skis. The body leans into the turn, one side lit warm by the sun.
- **Ours:** blocky, with an orange helmet, a teal jacket (close: ΔE 7), black trousers and orange skis. More upright.
- **Fix:** layer f.
- **Done in v0.14.6:** a new, original figure with rounded, softly shaded shapes: a quilted teal jacket, an orange bobble hat, navy trousers, arms held out and poles trailing. It crouches lower and leans harder into turns (up to 48°, from 35°). It's deliberately not GMA's character: it copies the proportions and muted tones, but not the green hat or the orange trousers. Still different: GMA's jacket has a knitted texture and a fuzzy outline, and ours is plain.

### 7. Spray and tracks
- **GMA spray:** a long, straight, streaky plume of fine white lines trailing back from the ski tails like a comet tail. It fades into a soft, pinkish-white cloud (`#aaa0b7`), with 3 to 5 small, sharp, faceted snow chunks around it. The plume is see-through.
- **Ours:** a chain of big, solid, white puffballs (`#d2d7f2`): too bright, too big and too round, with no streaks or chunks.
- **GMA tracks:** the old track is a pair of grooves carved into the snow. Each has a bright lip on the sun side and a dark trough, so it reads as 3D. The curves are clean and continuous.
- **Ours:** two thin dark lines painted on the snow, with no lip or groove.
- **Fix:** spray in layer f, tracks in layer c.
- **Tracks done in v0.14.3:** the old track and the skier's own tracks are drawn as grooves with the snow's light: each groove is a V about 40 cm wide and 10 cm deep, so the wall facing the sun is brighter than the snow and the other wall is as dark as shade, like GMA's old track (measured: 152 and 99, GMA 150 and 100). Their size and depth are in **Look › Snow & tracks**. The game's own tracks are unchanged. Still different: GMA's groove edges are a little bumpy, ours are smooth.
- **Spray done in v0.14.6:** a short comet tail. Each piece starts as a long white streak along the skier's path and turns into a soft pinkish puff, so the tail ends in a small cloud (ΔE 9.8 to 1.3). A few faceted snow chunks fly out beside it, land and lie on the snow for about a second. Still different: GMA's cloud is lumpier and more solid, and its tail throws a thin dark shadow on the snow.

### 8. Falling snow
- **GMA:** sparse, large, soft, out-of-focus discs (about 5 to 20 points across) in lavender-white. They're see-through with a slightly brighter rim, easier to see against the shade, plus a few small sharp flakes.
- **Ours:** almost invisible tiny dots.
- **Fix:** layer f.
- **Done in v0.14.6:** soft lavender and pale-pink discs with a slightly brighter rim (6 to 22 points across) and a few small sharp flakes, all in one draw call. Still different: GMA has a few more discs on screen at once.

### 9. Distance haze
- **GMA:** the top of the frame (furthest away) fades toward a pale, slightly warm haze, which softens contrast on the far trees and snow. It's subtle: the far snow (`#7e8aaa`) is only a little lighter and greener than the near snow.
- **Ours:** no visible haze. The top is as crisp and colourful as the bottom.
- **Fix:** layer d.
- **Done in v0.14.4:** distance haze in a pale lavender grey (`#a3a6c4`), starting 30 m from the camera. It lightens the far snow and softens the far trees a little; the far-snow and rock patches moved from ΔE 5.6 and 5.5 to 2.9 and 2.7.

### 10. Screen blur
- **GMA:** a tilt-shift effect. A sharp band runs across the middle around the skier. The top and bottom quarter of the frame get steadily blurrier (the top trees, the rocks, the snowflakes at the bottom), and the edges are softened a little too.
- **Ours:** a light CSS blur on the top and bottom edges. It's narrower and weaker, so the top trees look sharp.
- **Fix:** layer d (done in the picture itself, at quarter size so it stays fast).
- **Correction after a closer look:** in this shot GMA's blur is mild. Its top trees and the snow by the rocks are only a little soft, and the bottom snow is sharp (the soft discs at the bottom are out-of-focus snowflakes, layer f). A first try with a strong blur looked much blurrier than GMA, so the defaults are gentle.
- **Done in v0.14.4:** the picture makes its own tilt-shift blur. It's shrunk to a quarter of its width and height, blurred there across and down, and mixed back in above and below a sharp band around the skier (and a little at the sides). That costs 3 extra small passes instead of the CSS blur, which the lab now hides. The quality ladder's "drop the blur" step turns it off. There's also an optional soft glow (off by default). All settings are in **Look › Haze & blur**.
- **Also in v0.14.4 (snow):** GMA's snow close to the camera has fine wind streaks running a little uphill to the right. Fine streaks now sit under the ripples (they replaced the plain grain, which barely showed).

### 11. HUD
- **GMA in this shot:** a "Rewind" tip box at the top left (a see-through dark rounded box with a small title and white text). A big "30p" score with "+5m Rail" under it, in a narrow yellow font with a soft shadow, at the right middle. Pole icons on the left and right edges at about three-quarters height: bigger than ours, white and see-through. A map marker icon at the top right.
- **Ours:** the rewind button at the top left; tuning, camera and pause at the top right; smaller pole icons in the bottom corners; our own score and landing pop-ups.
- **Fix:** not part of this pass. The lab hides the HUD, so the comparison is about the 3D picture. These notes are here for a later HUD session.

## Progress log

Each step saves `reference/look/NN-name.jpg` (Before | After | GMA, with the colour patches).

| Step | Version | Picture | What changed |
|---|---|---|---|
| Start | v0.14.0 | `00-start.jpg` | The look lab, built with today's look, and GMA's camera. |
| a. Colour and light | v0.14.1 | `01-color-light.jpg` | A new light and picture pipeline for the matched look (the lab's **Look** button switches between the two). The sun is low (18°) and comes from the right and a little downhill, in a warm peach (`#ffdfd2`). The sky light is a strong blue (`#63a9ff`), which colours the shade. The scene is drawn off-screen, then one colour-grade pass sets brightness (0.8), the darkest colour (a dark green-blue, `#1b2420`, like GMA's darkest tree shade), the brightest colour (`#f0ecf8`), a light vignette and dither. The light colours were solved from the measured snow colours, so sunny and shaded snow now match GMA almost exactly. Trees, spray and rocks are still off: their own layers fix them. |
| b. Shadows | v0.14.2 | `02-shadows.jpg` | The sun is now 26° high, straight from the right. The shadow area follows the camera, so shadows are long and crisp, with sliders for sharpness (map size), edge softness, speckle fixes (bias) and darkness in **Look › Shadows**. Forests just off the right edge cast the big shade areas GMA has in the top right and along the bottom. The light colours were solved again for the new sun angle, so sunny and shaded snow still match GMA (ΔE 0.6 and 0). |
| c. Snow | v0.14.3 | `03-snow.jpg` | The snow has wind ripples, grain and broad bumps that catch the low sun, and ski tracks are lit grooves with a bright wall and a dark wall. The sky light leans 50° towards the sun and the light bounced up from the snow is darker (`#303040`), so relief shows a little in the shade too; the light colours were solved again so sunny and shaded snow still match GMA. New sliders in **Look › Snow & tracks** (snow colour, ripple size and height, grain, bumps, groove depth, width and gap) and **Look › Colour & light** (sky light lean). |
| d. Haze and blur | v0.14.4 | `04-haze-blur.jpg` | Distance haze, and a tilt-shift blur made at quarter size in the picture pipeline (sharp around the skier, softer at the top, bottom and sides), replacing the CSS edge blur in the lab. Fine wind streaks in the snow. The far-snow and rock patches are now within ΔE 3 of GMA, and the whole picture within ΔE 2. |
| e. Trees and rocks | v0.14.5 | `05-trees-rocks.jpg` | Slender pines with drooping blades and thin reddish trunks, dark stones and dead twigs, with colours, shape and rock sliders in **Look › Trees & rocks**. The whole-picture score went from ΔE 2.0 to 2.6 because the slimmer trees cover less of the snow with dark green, while GMA's shot also has a dark tip box in it. |
| f. Skier, spray and falling snow | v0.14.6 | `06-skier-spray-snow.jpg` | The rounded skier with a deeper lean, the comet-tail spray with snow chunks, and soft out-of-focus snowflakes. Settings in **Look › Skier, spray & snowfall**. |
| Start to finish | v0.14.6 | `07-final.jpg`, `08-three-layouts.jpg` | Today's look, the matched look and GMA together; and the lab in all three iPhone Duo layouts. |
| On the mountain | v0.16.0 | `09-mountain.jpg` | The whole look on Juniper Peak and the test slope, and the old look removed. See "On the mountain" below. |

## Performance (lab)

Budget: under 150 draw calls and 300k triangles, one shadow-casting light, pixel ratio at most 2.

| Step | Draw calls | Triangles | Extra screen passes |
|---|---|---|---|
| Start | 18 | 48,664 | 0 |
| a | 18 | 48,138 | 1 (colour grade), with 4× antialiasing on the off-screen picture |
| b | 18 | 58,926 | 1, plus the sun's 2048 × 2048 shadow map (the off-screen forests add about 10k triangles) |
| c | 18 | 58,926 | 1 (the snow reads one small texture twice; the grooves are part of the tracks' single draw call) |
| d | 21 | 58,932 | 4: shrink, blur across, blur down (all at quarter size), then the colour grade |
| e | 24 | 205,864 | 4 (about 200 pines at 406 triangles each, counted twice because they're also drawn into the shadow map) |
| f | 25 | 212,824 | 4 |

The cloud computer has no graphics chip, so its timings say nothing about the phone. Corey reads the fps from the lab's stats line on the inner screen.

## On the mountain (v0.16.0)

Picture: `reference/look/09-mountain.jpg` (before and after). The look lives in `src/look/`, its settings in `src/config/tuning-look.js`, and the old look was removed. What the mountain needed beyond the lab:

- **Light.** The runs go the same way as the lab's slope, so the lab's sun and colours are used unchanged.
- **Sky and far haze** (`sky.js`, **Look › Haze & blur**). The game's cameras look down; the gondola sees the horizon. The haze changes from the lab's to a longer grey-green one as the camera looks up, with a sky in the same colour (measured from GMA's `play-village-groomed-run.png`).
- **Snow** (`snow.js`). Groomed runs have corduroy that follows the run in patches of straight lines, as a groomer leaves it. Steep ground is dark, streaky rock with a ragged snow edge.
- **Trees** (`pine.js`). Three versions: 406 triangles within 45 m, about 76 further off, about 30 for the far forest. Heights now run from about 4 m to 14 m (they were 5 to 9 m), and the crash and tree-tap heights match.
- **Stones and twigs** (`rocks.js`) replace the old boulders and add dead scrub beside the runs.
- **Spray** (`plume.js`) also makes the landing and crash puffs.
- **Buildings and gondola.** Lighter wood and glowing windows, because the blue shade darkens them.

| Place | Draw calls | Triangles |
|---|---|---|
| Busiest seen (Timber Run) | 58 | 199,982 |
| Most draw calls (summit) | 62 | 161,576 |

Before, the same places took 30 to 54 draw calls and 88,000 to 136,000 triangles. The fps on the phone still has to be read by Corey. If it's under 60 on the inner screen, try these in order: edge smoothing at 2 (**Look › Colour grade**), a 1024 shadow map (**Look › Shadows**), then a smaller distance for full trees (**Mountain**).

## Deep powder (v0.21.0)

Snow, tracks, spray and distance were brought closer to GMA on the mountain: softer hills, tracks pressed into the snow, lavender powder, puffs of spray, contact shadows, and far mountains melting into the sky. Where realism and GMA differed, GMA won. The colours are held to GMA's by `scripts/graphics/snowlook.mjs` in Morning light (sunny powder ΔE 1.6, shade 0.6); Midday and Golden keep their own light. Six switches turn the parts off, "GMA colours" among them. Details, costs and pictures: "Deep powder upgrade" in `docs/GRAPHICS_PLAN.md`.

Later, separately: the HUD differences in section 11.
