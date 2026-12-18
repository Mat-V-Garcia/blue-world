# Galaxy Menu, Players and Separate Saves Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The web menu looks and behaves like the tablet's Galaxy home screen, asks who is playing, and each player has their own saves in Blue World and Simecle.

**Architecture:** The menu keeps a list of players in its own browser storage and opens a game with `?p=<player code>`. Each game has a small `saves.js` that works out the current player and hands the rest of the game a storage object whose keys end in that code. The menu's page is rebuilt from the tablet launcher's page and style sheet around the menu's existing carousel rules, controller reader and touch dragging.

**Tech Stack:** Vite, plain ES modules, Web Audio, `node --test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-17-galaxy-menu-profiles-design.md` (in the Blue World repository)

## Global Constraints

- Three repositories: `/Users/matvg/Claude/Projects/Arcade` (menu), `/Users/matvg/Claude/Projects/Blue world`, `/Users/matvg/Claude/Projects/Deepwell` (Simecle). Work on a branch in each; do not push or deploy without Mathew's word.
- Reference to copy from, read-only: `/Users/matvg/StudioProjects/matias-console/web/launcher/`.
- A player code matches `/^[a-z0-9]{1,16}$/i`. The menu makes codes of six characters from `abcdefghjkmnpqrstuvwxyz23456789`.
- A player's name never goes in a web address.
- A game opened with no `p` and no remembered player reads and writes exactly today's keys.
- At most 8 players. Names are trimmed and cut to 12 characters.
- Every screen can be left with the controller (B), by touch (a Back button) and by keyboard (Escape).

## Review Focus

- Browser storage that throws (private mode): every game and the menu still start, with nothing saved.
- A `p` that is not a valid code (`?p=../x`, empty, 40 characters): ignored, falls back to the remembered player.
- Stored player list that is not valid JSON or has broken entries: the menu starts with the two ready-made players instead of a blank or crashed screen.
- Removing the player who is currently playing, or trying to remove the last one: the first sends you to "Who's playing?", the second is refused.
- Coming back with `#home` when no player was ever chosen (someone typed the address): start-up shows as normal.

Each has a test in the task that owns it (Tasks 1, 3).

---

### Task 1: The player rule for saves (Blue World)

**Files:**
- Create: `src/saves.js`, `tests/saves.test.mjs`
- Modify: `src/levels/index.js` (`unlockedLevel`, `unlockLevel`, `migrateUnlocks` default store), `src/levels/difficulty.js` (default store), `src/home.js`

**Interfaces:**
- Produces, in `src/saves.js`:
  - `validPlayer(id) -> boolean`
  - `currentPlayer(search: string, storage, lastKey: string) -> string | null` — a valid `p` in `search` wins and is written to `lastKey`; otherwise the value at `lastKey` if valid; otherwise `null`.
  - `scoped(storage, id) -> { getItem(k), setItem(k, v) }` — with an id, key `k` becomes `` `${k}.${id}` ``; with `null`, returns `storage` itself.
  - `handOver(storage, id, keys: string[], heirKey: string) -> void` — if `id` and nothing at `heirKey`: copy each of `keys` that has a value to its scoped key, then write `id` at `heirKey`. Otherwise nothing.
  - `openSaves({ search, storage, game, keys }) -> { player, store }` — uses `` `${game}.player` `` and `` `${game}.heir` ``; if anything throws, `{ player: null, store: { getItem: () => null, setItem() {} } }`.
  - `export const saves` — `openSaves` called once with `location.search`, `localStorage`, `'blueworld'` and the five Blue World keys (guarded so importing under `node --test` does not throw).

- [ ] **Step 1: Write failing tests** in `tests/saves.test.mjs` with a `Map`-backed fake storage:
  - address wins: `currentPlayer('?p=k3x9q2', s, 'g.player') === 'k3x9q2'` and `s.getItem('g.player') === 'k3x9q2'`
  - falls back: after that, `currentPlayer('', s, 'g.player') === 'k3x9q2'`
  - none: fresh storage, `currentPlayer('?level=2', s, 'g.player') === null`
  - bad codes ignored: `'?p=../x'`, `'?p='`, `'?p=' + 'a'.repeat(17)` all return the remembered player (or `null`)
  - `scoped(s, null) === s`; `scoped(s, 'ab').setItem('k', '1')` writes `k.ab`
  - hand-over once: storage with `blueworld.unlocked = '5'`; `openSaves` for player `aa` gives `store.getItem('blueworld.unlocked') === '5'`; then for player `bb` gives `null`; `blueworld.unlocked` itself is still `'5'`
  - no player: `openSaves({ search: '', ... }).store.getItem('blueworld.unlocked') === '5'` and nothing new is written
  - throwing storage: `openSaves` with a storage whose methods throw returns `player === null` and a store whose `getItem` returns `null`
  - a new player gets the three one-time flags without a shift: `migrateUnlocks(scoped(s, 'bb'))` leaves `blueworld.unlocked.bb` unset and sets `blueworld.l3open.bb`
- [ ] **Step 2:** `npm test` — the new file fails (module missing).
- [ ] **Step 3:** Write `src/saves.js`; make `saves.store` the default store in `levels/index.js` and `levels/difficulty.js` in place of `localStorage`.
- [ ] **Step 4:** `src/home.js`: `HOME_URL = 'https://mat-arcade.vercel.app/#home'`.
- [ ] **Step 5:** `npm test` — everything passes, including the existing `unlock` and `difficulty` tests.
- [ ] **Step 6:** Commit on branch `player-saves`.

### Task 2: The same rule in Simecle

**Files:**
- Create: `src/saves.js` (the same file as Task 1 except the last export: game `'simecle'`, keys `['simecle.save']`), `tests/saves.test.mjs` (the Task 1 tests that do not mention Blue World's levels, with `simecle.save`)
- Modify: `src/main.js` (read and write `SAVE_KEY` through `saves.store`), `src/home.js` (`#home` as in Task 1)

- [ ] **Step 1:** Tests, failing. **Step 2:** Implement. **Step 3:** `npm test` passes. **Step 4:** Commit on branch `player-saves`.

### Task 3: The menu's players (pure rules)

**Files:**
- Create: `src/players.js`, `tests/players.test.mjs`, `src/store.js`
- Modify: `src/gamepad.js`, `tests/gamepad.test.mjs`

**Interfaces:**
- Produces, in `src/players.js`:
  - `MAX_PLAYERS = 8`, `FACES` (12 `{ face, name }`, e.g. `{ face: '🦊', name: 'Fox' }`), `COLORS` (the tablet's six `[name, hex]`)
  - `newId(taken: string[], rand = Math.random) -> string`
  - `cleanName(text, fallback) -> string`
  - `readyMade(rand) -> Player[]` — Matias `🦎` `#3fa9ff`, Dad `🧢` `#ffb347`
  - `readPlayers(raw: string | null, rand) -> Player[]` — parses stored JSON, drops entries without a valid id, name or face, cuts to 8; if none are left, `readyMade`
  - `addPlayer(list, { face, color, name }, rand) -> { list, player } | null` (`null` at 8)
  - `removePlayer(list, id) -> list` (unchanged when it would leave none)
  - `gameUrl(url: string, playerId: string | null) -> string` — adds `p`, keeps any existing query
  - `Player` is `{ id, name, face, color }`
- Produces, in `src/store.js`: `get(key, fallback)`, `set(key, value)` over `localStorage` under the prefix `galaxy.`, JSON, never throwing.
- `src/gamepad.js`: `BUTTONS` gains `lb: 4, rb: 5, lt: 6, rt: 7, l3: 10, r3: 11, guide: 16`; `readPad` also returns `ltv` and `rtv` (0 to 1).

- [ ] **Step 1: Failing tests:** ids are six characters from the alphabet and never repeat one in `taken`; `cleanName('  ', 'Fox') === 'Fox'`, `cleanName('Bartholomew the Third', 'x').length === 12`; `readPlayers('not json')` and `readPlayers('[{"id":"../x"}]')` give Matias and Dad; ninth `addPlayer` returns `null`; `removePlayer` of the only player returns the same list; `gameUrl('https://a.b/?level=2', 'k3x9q2') === 'https://a.b/?level=2&p=k3x9q2'`; `gameUrl(u, null) === u`; pad reads `lb` and `ltv`.
- [ ] **Step 2:** Implement. **Step 3:** `npm test` passes. **Step 4:** Commit on branch `galaxy`.

### Task 4: Sound and tunes for the menu

**Files:**
- Rewrite: `src/sound.js` — the tablet's `sound.js` as a module: `sfx` (`move swoosh select back nope launch boot`), `music.play(game)`, `music.stop()`, `settings`, `setVolume(v)`, `unlock()`, `unlocked()`.
- Create: `src/tunes.js` — Simecle's `morph` track and the sequencer that plays it, taken from `Deepwell/src/music.js` (`playTrack(track, audioCtx, bus) -> stop()`), so `music.play` handles a game with `theme` (tablet format) or `track` (Simecle format).
- Modify: `src/games.js` — each game gains `color`; Blue World gains the `theme` from the tablet's `games.json`; Simecle gains `track: 'morph'`.

- [ ] **Step 1:** Port. **Step 2:** `npm test` and `npm run build` pass. **Step 3:** Commit.

### Task 5: The Galaxy screens

**Files:**
- Rewrite: `index.html`, `src/style.css`, `src/main.js`
- Create: `src/input.js` (one place that turns controller, keyboard into `nav(dir)` and `button(name)` calls, using `createPad` and `createRepeater`; keys as the tablet's `KEYBOARD` table; ignores keys while a text box has focus), `public/icon.png` (copy of the tablet's), `public/manifest.webmanifest`
- Modify: `README.md`

Behaviour is the spec's "The menu" section, with the tablet's `app.js` as the model. Decisions the spec leaves open:
- Screen ids: `boot`, `players`, `add`, `home`, `ctest`, `settings`, `loading`, plus a `confirm` overlay.
- Storage keys (through `store.js`): `players`, `player` (current id), `settings`, `lastGame` (falls back to the old `arcade.last`), `recent.<player id>`.
- `players` screen has two modes: choose, and remove ("Remove which player?", reached from Settings). Remove shows the confirm overlay with "Keep" in focus.
- `add` screen: three rows a controller moves between with up/down: faces, colours, Done. Left/right changes the pick. The name box is a real text input above them.
- Home carousel uses `settle()` for a finger drag with a pitch of 0.7 of a tile; while dragging, tiles follow the finger.
- Top bar shows 🔇 while `unlocked()` is false.
- `#home` in the address and a stored current player: go straight to `home`.
- A game opens with `gameUrl(game.url, player.id)`; six seconds later, if the page is still here, show `home` again.

- [ ] **Step 1:** Build the page. **Step 2:** `npm test`, `npm run build`.
- [ ] **Step 3:** In the browser at http://localhost:5190: start-up, choose a player, add a player, remove one, settings, controller test, drag the carousel, open each game and see `p` in its address; narrow phone size; no console errors.
- [ ] **Step 4:** Commit.

### Task 6: The three together

- [ ] Run each game locally with `?p=aaaaaa` then `?p=bbbbbb`: the first sees today's progress, the second starts fresh, and no `p` after that uses the last player.
- [ ] `npm test` in all three.
- [ ] Ask Mathew before pushing the games (a push to `main` publishes them) and deploying the menu.
