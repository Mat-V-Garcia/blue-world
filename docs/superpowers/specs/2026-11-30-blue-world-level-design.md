# Blue World: the last pebble level

Date: 2026-11-30

## What Mathew asked for

"Create a final level with blue hills and call it Blue World."

Settled with him before building:

| Choice | His answer |
|---|---|
| Kind of level | An ordinary pebble level. It is the final level **before the final boss**; the final boss is a later piece of work. |
| Colours | Back to normal. The colour flip of the inverted levels is gone: the world is put right. |
| Hills | Rolling blue grass hills. |
| Enemies | Baby crocodile lizards (a new enemy). |
| How they are dealt with | Both tricks work: jump on them or bite them, and push-ups scare them off. The dropped tail fools them too, as it does every enemy. |
| Their 3D model | A new rigged model made in his Magnific Personal project (concept picture 75 credits, rigged model 1,035 credits; the original file is kept in `art/magnific/croclizard-rigged.glb`). |
| Title picture | Reuse the first level's picture, tinted blue. No credits. |
| Win screen | Hints at the final boss, since the boss does not exist yet. |

## Goals

- A thirteenth level named "Blue World" that opens after the Inverted Mama Cat is beaten.
- Blue hills that are a real climb: bigger and steeper than the desert dunes.
- Ten golden pebbles, found the usual ways (easy ones, hilltops, boulders, a tall stone).
- Baby crocodile lizards roaming the hills.
- Works on a phone as well as with keyboard and mouse (nothing new to press).

## Not in this piece of work

- The final boss. The win screen only says it is coming.
- New controls, new sounds or a new title painting.
- An inverted copy of this level.

## What would make it a failure

- Hills so steep or so alike that pebbles are a chore to find.
- Enemies faster than the lizard's walk (every beatable enemy in the game can be outrun).
- Breaking saved progress or the existing twelve levels.

## Ways of building it that were considered

1. **A new level module plus a third group in the level list (chosen).** `src/levels/blueHills.js` builds the place the same way `desert.js` does, and the level list becomes "six regular, six inverted, then the finale". The title screen gets a third row. This keeps the inverted levels' "map over the regular six" trick untouched.
2. **Add it to the regular six.** Simple, but it would automatically make an "Inverted Blue World" and shift every inverted level's number, which would scramble saved progress.
3. **Reuse the desert module with a "blue" switch.** Least code, but the desert's mesas, riverbed and wagon are the wrong place, and the switch would tangle two levels together.

## The level

- **Ground:** a round world 92 across from the middle (the same size as the desert), flat where the lizard starts, then rolling hills. Five named hills, the tallest about 13 high, with gentle bumps between them, and a ring of far blue hills that closes the edge. The ground uses the existing grass picture turned grey and tinted in blues: deep blue in the valleys, lighter and brighter towards the hilltops.
- **Sky:** the plain blue sky dome with a few slow white clouds. No painted desert horizon; the far blue hills are the horizon.
- **Things on the hills:** blue-grey boulders to climb, a ring of standing stones on one hilltop with one tall stone, round blue bushes and small rocks to go around, blue-leaved trees (not climbable), and little white and yellow flowers that are only decoration.
- **Pebbles (ten):** one easy one by the start, hilltops, boulders, the tall standing stone, a valley, one in the middle of the stone ring, one tucked among trees.
- **Start:** the middle of the map, as in the desert.

## Baby crocodile lizards

- They use the existing small-enemy code (`src/enemies.js`) with their own settings: seven of them, wander slowly, notice the lizard from about 8 away, chase at 3.6 (the lizard walks at 5.5), a nip costs a heart.
- Jumping on one or biting it sends it off in a puff; it comes back after a while, like the tarantulas.
- Push-ups scare them home for a few seconds, like the kittens.
- A dropped tail distracts them.
- Model: `src/crocModel.js` loads `public/assets/croclizard.glb` (the Magnific model) and animates it in code. A simple one built from shapes is the stand-in if the file is missing, as with every other enemy.

## Where it shows up

- **Level list:** id 13, name "Blue World", label "Level 7". Not inverted, so no colour flip and no "harder" settings.
- **Title screen:** a third row under the Inverted World row, headed "Blue World", which says "beat the Inverted Mama Cat to open it" while locked. The button is blue.
- **Title picture:** `title.jpg` painted all in blues by the page's styling.
- **Title card on phones:** with three rows of levels the card is taller than a phone screen, so the title screen now scrolls (the picture stays put).
- **Win screen:** "Blue World is blue again! But something big is stirring beyond the hills... The final boss is coming soon. Do a victory push-up!" When the boss is added as level 14 this message is replaced automatically by the usual "The boss is unlocked" line.
- **Inverted Mama Cat's win screen** now says Blue World is unlocked.

## Checks

- Tests: the level order and labels with thirteen levels; Blue World stays locked until the Inverted Mama Cat is beaten; the hills are flat at the start, tall enough to be hills, and every pebble spot is inside the world; the crocodile lizards are slower than the lizard's walk.
- `npm test`, `npm run build`, and a play-through in the browser.

## Build steps

1. Level list, labels, picker row, win message, tests for them.
2. The hills level: ground, sky, props, pebbles.
3. Crocodile lizards: stand-in built from shapes, then the Magnific model.
4. Play it, fix what shows up, commit.
