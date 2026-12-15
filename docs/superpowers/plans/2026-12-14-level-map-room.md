# The Map Room Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the level buttons with a walkable blueprint room: levels are pads on the floor, the Inverted World and Blue World are portals on the back wall.

**Architecture:** The room is one more level module as far as `main.js` is concerned (`build(scene)` returns colliders, solids, no pebbles, no enemies). All three rooms are built in one scene, far apart, one visible at a time; a portal moves the lizard. Everything about where things are and what is locked lives in a three.js-free module that is unit tested.

**Tech Stack:** three.js 0.170, Vite, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-14-level-map-room-design.md`

## Global Constraints

- No new model files, art or dependencies.
- Saved progress (`blueworld.unlocked`, `blueworld.difficulty`) is read and written only through the existing functions in `src/levels/index.js` and `src/levels/difficulty.js`.
- `?level=N` and `?level=N&go=1` keep working exactly as now.
- Everything pressable works by keyboard and by touch (buttons at least 44px tall).
- Comments in the plain style of the rest of the code.

## Review Focus

- `?room=2` or `?room=3` typed in by someone who has not unlocked it: they arrive in room 1. (Task 1 test.)
- `?at=` with a locked level, a number out of range or rubbish: arrive at the room's entrance, no error. (Task 1 test.)
- Holding forward through a portal: the lizard must not bounce straight back. The exit spot is outside the portal's own trigger circle. (Task 1 test.)
- Mouse-look has the pointer locked, so Play cannot be clicked: Enter must start the level. (Task 3 browser check.)
- Three clicks on the "B" while standing in the room: pads and portals light up without a reload. (Task 3 browser check.)

---

### Task 1: The layout (`src/hubLayout.js`)

**Files:**
- Create: `src/hubLayout.js`
- Test: `tests/hubLayout.test.mjs`

**Interfaces (produces):**

```js
export const ROOM = { HALF_X: 14, HALF_Z: 17, PAD_R: 2.2, PORTAL_R: 1.6, GAP: 600 };
export const ROOMS; // [{ id: 1|2|3, x: (id-1)*GAP, z: 0, flipped: id === 2 }]
export function roomOf(level);            // LEVELS entry -> 1 (regular), 2 (inverted), 3 (finale)
export function spotsIn(roomId);          // world coords: [{ kind:'level', levelId, x, z } | { kind:'sign', x, z } | { kind:'portal', to, color, x, z }]
export function spotAt(roomId, x, z);     // the spot the point is on (within PAD_R / PORTAL_R), or null
export function lockOf(spot, open);       // null when open, else the sentence saying what opens it
export function arrival({ room, at }, open); // -> { room, x, z, yaw }
export function through(fromRoomId, portal); // -> { room, x, z, yaw: 0 }: 3.5 in front of the portal in room `portal.to` that leads back
export function bounds(roomId);           // { x0, x1, z0, z1 } for setGround
```

Values, in room-local coordinates (back wall at z = -17, entrance at z = +13, yaw π faces the wall):

| Spot | x, z |
|---|---|
| place 1 (Desert / Inverted Desert) | -7, 9 |
| its boss | -2, 6 |
| place 2 (Shops) | 7, 2 |
| its boss | 3, -2 |
| place 3 (Back Yard) | -7, -5 |
| its boss | -2, -9 |
| difficulty sign (room 1 only) | 9, 11 |
| purple portal to room 2 (room 1) | -7, -15.5, color 0x9b3fe0 |
| blue portal to room 3 (room 1) | 7, -15.5, color 0x2a63e0 |
| portal back to room 1 (rooms 2, 3) | 0, -15.5, color 0x5fc4f0 |
| Blue World (room 3) | -5, 2 |
| Papa Gator (room 3) | 5, -4 |

Lock sentences: a level whose id is above `open` says `Beat <previous level's name> to open it` when the previous level is a boss, else `Find the ten pebbles in <previous level's name> to open it`. Portal to 2 below `INVERTED_FROM`: `Beat Mama Cat to open it`. Portal to 3 below `FINALE_FROM`: `Beat the Inverted Mama Cat to open it`. Portals to 1 and the sign are never locked.

`arrival`: a valid, unlocked `at` wins: that level's room, 3 units toward the entrance from its pad, yaw π. Otherwise `room` if it is 1, or 2/3 with its portal unlocked; anything else is room 1. Entrance: room centre x, local z 13, yaw π.

- [ ] **Step 1: Write the failing tests** in `tests/hubLayout.test.mjs`:
  - every one of the 14 levels appears on exactly one pad, in the room `roomOf` says; room 1 has 6 pads, a sign and two portals; room 2 six pads and one portal; room 3 two pads and one portal
  - no two spots in a room are closer than 4.4; every spot is inside `bounds(room)` by at least 1.5
  - `spotAt(1, -7, 9)` is level 1; `spotAt(1, 0, 0)` is null; `spotAt(2, 600 - 7, 9)` is level 7
  - `lockOf` for level 2 at open 1 is `Find the ten pebbles in The Desert to open it`; level 3 at open 2 is `Beat The Giant Tarantula to open it`; null at open 3
  - portal to 2 is locked at open 6 and open at 7; portal to 3 locked at 12, open at 13
  - `arrival({ room: 2 }, 1).room === 1`; `arrival({ room: 2 }, 7).room === 2`
  - `arrival({ at: 9 }, 14)` is in room 2, 3 units in front of level 9's pad; `arrival({ at: 9 }, 3)`, `arrival({ at: 99 }, 14)` and `arrival({ at: NaN }, 14)` are the room 1 entrance
  - `through(1, purplePortal)` lands in room 2 and `spotAt` of the landing point is null; `through(2, backPortal)` lands in front of the purple portal in room 1; from room 3, in front of the blue one
- [ ] **Step 2:** `npm test` — the new file fails (module missing).
- [ ] **Step 3:** Implement `src/hubLayout.js` (imports `LEVELS, INVERTED_FROM, FINALE_FROM` from `./levels/index.js`).
- [ ] **Step 4:** `npm test` — all pass.
- [ ] **Step 5:** Commit.

### Task 2: The rooms (`src/levels/hub.js`)

**Files:**
- Create: `src/levels/hub.js`

**Interfaces:**
- Consumes: Task 1; `setGround` from `../world.js`; `toon` from `../materials.js`.
- Produces: `export async function build(scene, { open, room })` returning
  `{ colliders, solids, pebbleSpots: [], horizonColor, enemies: { kind: 'tarantula', count: 0 }, update(dt, t), hub: { show(roomId), refresh(open, difficulty) } }`.
  `show` makes only that room's group visible and calls `setGround` with its bounds. `refresh` sets each pad and portal to open, locked or next-up, and the Papa Gator pad's name.

Decisions:
- Floor and wall: a canvas texture, blue `#2f9fdc`, thin white lines every 1 unit, bolder every 4. Wall 14 high. Scene background and fog colour: paper `#f1eee6`.
- Colliders: the back wall (a box), each place model's footprint (circle, climbable), each portal's two posts. Pads are flat (no collider).
- Place models from primitives with `toon`: Desert (mesa, cactus, sun disc), Shops (two blocks with an awning), Back Yard (house, roof, round tree), Blue World (three blue hills). About 3 units across, set at the far side of the pad so the pad centre is free to stand on.
- Boss pads: the level's `icon` drawn to a canvas, as a sprite 2.2 above the pad. Locked: a `🔒` sprite and a grey pad. Next-up (id equal to `open`): a bouncing `▼` sprite.
- Portal: a torus of radius 1.7 standing on the floor, a disc inside with a slowly spinning swirl texture, a point light of its colour. Locked: grey, no spin, no light, padlock sprite.
- A dotted white line on the floor from pad to pad in level order.

- [ ] **Step 1:** Build it.
- [ ] **Step 2:** Temporarily load it from the browser console / a scratch import and look at each room in the preview. (Wired in properly by Task 3.)
- [ ] **Step 3:** Commit.

### Task 3: Wiring (`src/main.js`, `index.html`, `src/style.css`, `src/levels/index.js`)

**Files:**
- Modify: `src/levels/index.js` (export `HUB`, a level-like entry: `{ id: 0, hub: true, name: 'Blue World', intro, hint, help, helpTouch, title: '/assets/title.jpg', load: () => import('./hub.js') }`; `currentLevelId` unchanged)
- Modify: `src/main.js`, `index.html`, `src/style.css`

Decisions:
- `IN_HUB` is true when the address has no `level`. Then `LEVEL = HUB`, never inverted; `body.hub` hides the counter, life bar, tail and boss bar; the title card shows no level rows and no difficulty buttons (those two elements are removed from the title card for good) and its picture is hidden so the room shows behind it. `?room` or `?at` present means coming back: skip the card (`start()`), as `?go` does.
- New element `#spot` (the card): name line, text, a Play button, and the difficulty buttons (shown only on the sign). Bottom centre, above the touch buttons' row on phones.
- Each frame in the hub: `spotAt` the lizard. Level pad: show the card; Enter (edge-triggered) or Play goes to `?level=id&go=1` if unlocked. Sign: keys 1/2/3 or the buttons call `setDifficulty`, then `hub.refresh`. Unlocked portal: `#flash` on, `through()`, `hub.show`, `setFlipped(room.flipped)`, move the player and camera, music `exploreDark` in room 2 and `explore` otherwise, flash off. Locked portal: card with the lock sentence.
- Win screen: `#next` reads "Continue" and goes to `?room=<room>&at=<LEVEL_ID>` (no `level`), for every level including the last. It is shown always.
- New `#map` button, top right of the HUD in levels (not in the hub): goes to the same address. On the level's own title card (reached by an old `?level=N` link) the level rows are replaced by a "Map" button.
- The three-clicks-on-B door calls `unlockAll()` then `hub.refresh`.
- `window.__game` gains `get hub()`.

- [ ] **Step 1:** Make the changes.
- [ ] **Step 2:** `npm test` — all pass (nothing existing should change).
- [ ] **Step 3:** Preview checks: fresh browser (only the Desert open, portals grey); walk onto the Desert, Enter starts it; three clicks on B lights everything; purple portal flips the colours and the way back returns in front of it; blue portal and Papa Gator's name on Hard; sign changes difficulty; `?level=3` title card has Map; win → Continue lands beside the pad; phone size: Play tappable; no console errors.
- [ ] **Step 4:** Update the README's paragraph on choosing levels. Commit.
