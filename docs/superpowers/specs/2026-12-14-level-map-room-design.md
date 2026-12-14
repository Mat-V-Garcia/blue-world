# The map room: a blueprint room instead of the level buttons

Date: 2026-12-14

## What Mathew asked for

A sketch (blue grid floor, blue grid back wall, a house, a shop block and a desert on the
floor, a purple ball and a blue ball on the wall) and:

"Instead of having a selection menu there will be a layout of each level on a sort of
blueprint grid style background. Blue World and Inverted World will have their own portals
that you can enter in on the back wall."

Settled with him before building:

| Choice | His answer |
|---|---|
| Picture or place | A walkable room. Jeremy walks onto a level to choose it and into a portal to go through it. |
| The rest of the design below | Approved as proposed ("If I were designing this myself..."). |

## Goals

- The three rows of level buttons on the title screen are gone.
- The game opens in a blueprint room: blue floor with a white grid, the same on the back wall, pale paper beyond it.
- The three places (Desert, Fullerton Shops, Back Yard) stand on the floor as small models, front to back in playing order, each with its boss marker beside it.
- Walking up to a level shows its name and story with a Play button. A locked level shows a padlock and what opens it.
- Two portals on the back wall: purple (Inverted World) and blue (Blue World). Each is dim and closed until it is unlocked (after Mama Cat; after the Inverted Mama Cat).
- The purple portal leads to a second, colour-flipped room with the six inverted levels. The blue portal leads to a small third room with Blue World and Papa Gator. Each has a portal back.
- Difficulty is chosen at a signpost in the first room.
- After a win, Continue goes back to the room, beside the level just beaten.
- Works on a phone as well as with keyboard and mouse.

## Not in this piece of work

- New levels, new enemies, new 3D model files or Magnific art.
- Changing how progress is saved, or the order levels unlock in.
- Enemies, pebbles or a life bar in the room.

## What would make it a failure

- A locked level or portal that can be entered.
- Saved progress lost, or an old `?level=N` link that stops working.
- A room so big that choosing a level is a walk.
- A phone player who cannot press Play.

## Approaches

1. **One scene holding all three rooms; a portal moves the lizard (chosen).** The rooms are
   built far apart in one scene. Walking into a portal flashes the screen and puts the lizard
   in the other room; the colour flip switches on for the inverted room. Portals are instant.
2. **One room per page load.** Simpler bounds, but every portal is a reload and a wait, which
   spoils "portals you can enter".
3. **A picture of the room with things to click.** Ruled out: he asked for a walkable room.

My call, as he left the how to me: the room is one more "level" as far as `main.js` is
concerned (a module with `build(scene)` returning colliders and solids), with no pebbles and
no enemies. Levels themselves still load by reloading the page with `?level=N&go=1`, as now.

## How it works

**Addresses.** No `level` in the address: the map room. `?room=1|2|3` picks the room and
`?at=<level id>` stands the lizard beside that level (used by Continue). `?level=N` still
opens that level's own title card as before (old links work), now with a "Map" button in
place of the level rows.

**Arriving.** A small title card over the room: "Blue World", one line of how it works, Play.
(A click is needed anyway before sound and mouse-look can start.) Coming back from a level
skips the card.

**The rooms.** Each about 28 wide and 34 deep, back wall at the far end, open edges (the
lizard is kept on the floor).

| Room | On the floor | On the back wall |
|---|---|---|
| 1 Blue print | Desert, Giant Tarantula, Shops, Falcon, Back Yard, Mama Cat; difficulty signpost | purple portal (left), blue portal (right) |
| 2 Inverted (colour-flipped) | the six inverted levels, same layout | portal back |
| 3 Blue World | Blue World, Papa Gator | portal back |

Places are laid out as in the sketch: Desert front left, Shops middle right, Back Yard back
left; each boss a few steps further on. A dotted white line on the floor joins them in order.

**A level's spot.** A round pad on the floor. Places have a small toon model (mesa, cactus
and sun; a shop block; a house and tree; blue hills). Bosses have their emoji icon floating
over the pad. Locked: grey pad, padlock over it. The next level to play has a bouncing arrow.

**Choosing.** Standing on a pad shows a card at the bottom of the screen: "Level 2 · Fullerton
Shops", the story, and Play. Enter or a tap on Play starts it. Locked: the card says what to
beat first and has no Play. The signpost's card has the three difficulty buttons (keys 1, 2, 3).
On Hard, Papa Gator's pad reads "Inverted Papa Gator", as the title screen does now.

**Portals.** A glowing ring with a swirling disc, standing on the floor against the back wall.
Open: walk in, the screen flashes, the lizard steps out of the matching portal in the other
room. Closed: grey, a padlock, and walking up shows "Beat Mama Cat to open it".

**In a level.** The win screen's "Next level" becomes "Continue" (to the room, beside the
level just won; the newly opened pad is lit). "Play again" stays. A small "Map" button in the
top right corner goes back to the room at any time.

**Testing door.** Three clicks on the "B" still unlock everything; the room lights up at once.

## The parts

- `src/hubLayout.js`: no three.js. Where each room, pad, sign and portal is; which room a level
  is in; what is locked and why; what the lizard is standing on; where to stand for `?at`.
  Tested with `node --test`.
- `src/levels/hub.js`: builds the three rooms from the layout (grid textures, pads, models,
  portals), returns the usual world plus `hub` handles (`refresh(open)`, `update`).
- `src/main.js`: picks the room when there is no `?level`, hides the pebble counter, life bar
  and tail, shows the card, handles Enter / Play, portals and Continue / Map.
- `index.html`, `src/style.css`: the card, the Map button, the title card without level rows.

## Left to the builder

Exact sizes, colours, model shapes, and the wording of the one-line cards.
