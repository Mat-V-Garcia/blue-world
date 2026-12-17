# Game menu: pick a game with a controller or a tablet

Date: 2026-12-16. Approved in conversation ("Sounds right").

## Intent

A home screen on Vercel, in the style of a console home menu, where the player slides
sideways between game cards and starts one. Today there are two games: Blue World and
Simecle (the slime game, in the `Deepwell` folder). It must work from the sofa with a
Bluetooth Xbox controller and on a tablet with fingers. The point (Claude's reading): the
kids pick a game without typing an address, and can then play it on the same device they
picked it with.

## Goals

- One address that shows every game as a card; slide left and right, start the centred one.
- Menu works with a controller, touch, and keyboard.
- Both games are playable with a controller and with touch, start to finish.
- A way back to the menu from inside each game.
- Adding a third game later is one entry in a list.

## Non-goals

- Accounts, saves shared between devices, scores on the menu.
- An installable Android app. This is a web page.
- Rebinding controls. One fixed layout per game.
- Two-player.

## Anti-goals

- Losing the kids' Blue World progress (saved in the browser under Blue World's own address).
- A menu a controller can open but a game the controller cannot play.
- Controller support that changes how keyboard or touch play feels today.

## Constraints

- Blue World: Vite + Three.js, on Vercel as project `blue-world`, pushes to `main` deploy.
  Keyboard and touch (`src/touch.js`) today, no controller.
- Simecle: Vite, plain canvas, in `/Users/matvg/Claude/Projects/Deepwell`. Local git only,
  never published. Keyboard only (`src/input.js`).
- A browser only shows a controller to a page after a button is pressed on that page. So
  after the menu opens a game, the first controller press wakes the controller there.
- Full screen ends when the page changes. Each game keeps its own full-screen button.

## Approaches

1. **Three small sites, linked (chosen).** The menu is its own Vercel site. Each game stays
   at its own address and the menu's cards are links. Blue World's address does not change,
   so saved progress survives. Each game deploys on its own.
2. **One site with the games under paths** (`/blue-world`, `/simecle`). One address, but
   both games use paths that start at `/`, so each needs rework to live in a subfolder, and
   Blue World's saves would be lost at the new address. This is what Claude first described;
   dropped for those two reasons.
3. **Menu inside the Blue World site.** No new site, but Blue World would own a menu that
   is not about Blue World, and Simecle still needs its own home.

Claude's call (the user handed over the how): approach 1.

## The menu

A new project, folder `/Users/matvg/Claude/Projects/Arcade`, Vite, no libraries. Vercel
project name `mat-arcade` (Claude's call; easy to rename).

What you see: a dark starry backdrop that drifts slowly. A row of large cards across the
middle. The centred card is bigger, bright and outlined; its neighbours are smaller and
dimmed and peek in from the sides. Under the row: the game's name and one line about it.
Along the bottom: a hint strip that shows the controls for whatever was used last
("Ⓐ Play" for a controller, "Tap to play" for touch, "Enter" for keys). Dots show which
card you are on.

```
        ·    *        ·           *      ·
   ┌──────┐   ┌────────────────┐   ┌──────┐
   │      │   │                │   │      │
   │ dim  │   │   BLUE WORLD   │   │ dim  │
   │      │   │    (picture)   │   │      │
   └──────┘   └────────────────┘   └──────┘
                  Blue World
       A tiny lizard, ten golden pebbles.
                    ● ○
              Ⓐ Play   ◀ ▶ Choose
```

Rules:

- Games come from one list (`src/games.js`): id, name, one line, picture, address.
- Controller: left stick or D-pad left/right moves one card (hold to repeat after a short
  pause); A or Start opens the game. Any connected controller works.
- Touch: swipe to slide (the row follows the finger and snaps), tap a side card to centre
  it, tap the centred card to play.
- Keyboard: arrow keys, Enter or Space.
- The row stops at each end (no wrap) with a small bump.
- The last game picked is remembered and centred next time.
- A soft tick on move and a chime on play, after the first input (browsers need that).
- Card pictures: Blue World's `title.jpg`; Simecle's `art/slimecle.jpg`. Copied into the menu.

The pure parts (which card is centred after an input, stick-to-step with repeat timing) are
plain functions with `node --test` tests, like both games already do.

## Controller in the games

Each game gets a small `gamepad.js` that reads the first connected controller each frame and
feeds the same inputs the keyboard does. Stick dead zone 0.2.

Blue World:

| Controller | Does |
| --- | --- |
| Left stick | Move; pushed nearly all the way = run |
| Right stick | Look around |
| A | Jump; also Play / Continue on screens and in the map room |
| X | Bite |
| B | Drop tail |
| Y (hold) | Push-ups |
| Start | Back to the map room |
| View/Back | Home (the game menu) |

Simecle:

| Controller | Does |
| --- | --- |
| Left stick or D-pad | Move, climb, aim up; left/right picks the level on the title |
| A | Jump |
| X | Torch |
| Y | Music on/off |
| View/Back | Home (the game menu) |

## Touch in Simecle

Simecle gets on-screen controls, shown only once a finger is used: left/right/up/down pad
bottom-left, Jump (large) and Torch bottom-right, small Home and music buttons top corners.
Pointer events, so several fingers work at once. They feed the same input object as the keys.

## Back to the menu

Each game has the menu's address as one constant. Blue World: a small Home button beside
the existing Map button, and View/Back on the controller. Simecle: the Home touch button,
View/Back, and the Escape key. Leaving asks nothing; progress is already saved as you go.

## Publishing

- Simecle: its own Vercel project `simecle`, deployed from the folder. A GitHub repo is not
  needed for that and is left for the user to decide.
- Menu: Vercel project `mat-arcade`.
- Blue World: push to `main` as usual.
- Order: games first (so the links work), then the menu with the real addresses.

## Left to the builder

- Exact card sizes, colours and timings, in keeping with a cosy, chunky look.
- How Blue World's screens (title, win, map room) take the A button, following how Enter
  and the Play buttons are wired today.
- Repeat timing for held directions.

## Open

- The user mentioned a "Galaxy menu on the Android" as the look to follow. It was not
  identified; the design follows the console-home-row reading. Easy to restyle later.
