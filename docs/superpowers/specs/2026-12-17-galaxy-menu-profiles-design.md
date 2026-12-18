# The web menu becomes Galaxy: the tablet's home screen, players, and separate saves

Date: 2026-12-17. Approved in conversation ("Yes, build it").

## Intent

The menu of games at https://mat-arcade.vercel.app should look and behave like the Galaxy home
screen on the Android tablet, carry the Galaxy logo, and ask who is playing. Each player then
has their own saved progress in Blue World and Simecle. The point (Claude's reading): the kids
meet one familiar console whether they are on the tablet app or in a browser, and one child
finishing a level no longer changes what another child sees.

## Goals

- Start-up screen with the Galaxy logo, then "Who's playing?", then the home screen, in the
  tablet's look.
- Players can be added and removed on the device, with a controller alone.
- Each player has their own progress in Blue World and in Simecle.
- Controller, touch and keyboard all work on every screen.
- Nobody loses the progress they have today.

## Non-goals

- Sign-in, passwords, or saves that follow a player to another device. A player exists on one
  device and browser.
- Changing the Android app. It keeps working exactly as it does now.
- Changing how either game plays.
- Typing a name with the controller (no on-screen keyboard).

## Anti-goals

- Losing or hiding existing Blue World or Simecle progress.
- A player's name appearing in a web address.
- A screen the controller can enter but not leave.
- A game opened without the menu (a bookmark, the Android app) behaving differently from today.

## Constraints

- Three separate sites, each with its own browser storage. The menu cannot read or write a
  game's saves.
  - Menu: `/Users/matvg/Claude/Projects/Arcade`, Vite, plain modules, `node --test` tests in
    `tests/`. Local git only. Deployed by hand:
    `npx vercel deploy --prod --yes --scope mathews-projects-b0ec1f40`.
  - Blue World: this repository. A push to `main` deploys. Saves: `blueworld.unlocked`
    (`src/levels/index.js`), `blueworld.difficulty` (`src/levels/difficulty.js`), and three
    one-time flags (`blueworld.l3open`, `blueworld.bossSecond`, `blueworld.falconFourth`).
  - Simecle: `/Users/matvg/Claude/Projects/Deepwell`. A push to `main` deploys. One save:
    `simecle.save` (`src/main.js`).
- The look to copy is `/Users/matvg/StudioProjects/matias-console/web/launcher/`
  (`index.html`, `style.css`, `app.js`, `sound.js`, `games.json`). The logo is `icon.png` there
  (512 x 512: yellow ball, black G, purple swirl, blue background).
- The menu already has touch dragging, a controller reader (`src/gamepad.js`) and carousel
  rules with tests (`src/carousel.js`). Keep them. The controller reader knows only A, B, X,
  Y, View, Menu and directions; the menu's copy grows to cover LB/RB, triggers, stick clicks
  and the right stick. The games' copies stay as they are.
- The tablet app only lets its web view open its own home screen and the games' addresses
  (`shouldOverrideUrlLoading` in `MainActivity.kt`), so a game's Home link cannot open the web
  menu inside the app, and a game there never receives a player code.

## Approaches

How a game learns who is playing:

1. **The menu passes a player code in the link** (picked). The menu opens
   `https://blue-world-tau.vercel.app/?p=k3x9q2`; the game keeps that player's saves under
   their code. Small change in each game, nothing moves, existing progress stays where it is.
   Costs: each game needs a few lines, and deleting a player on the menu leaves their saves
   behind in the games (harmless, invisible).
2. **Put every game under the menu's address** so they share storage and the menu owns the
   saves. Rejected: a game's address changes, so the browser treats today's progress as
   belonging to a different site and it is lost. This is the reason the games kept separate
   addresses in the first place.
3. **Real accounts with saves in a database.** Would also carry progress between devices.
   Rejected for now: sign-in for children, a database, and a privacy surface, for something
   nobody asked for.

How the menu gets its new look: rebuild the menu's page from the tablet's page and style
sheet, and keep the menu's own touch, controller and carousel code. The other way round
(restyling the current flat row) would not get the tilted covers, the screens or the dock.

## The menu

Screens, as on the tablet (`app.js` there is the reference for behaviour):

- **Start-up.** Logo, the name "Galaxy", "Press A to start" (touch: "Tap to start"). Also what
  unlocks sound in a browser.
- **Who's playing?** A row of round faces, one per player, plus a last circle "+" to add one.
  The player chosen last time is in front. A or tap chooses.
- **Add player.** Pick a face from about twelve animals, pick one of the six colours. The name
  starts as the animal ("Fox") and can be changed by tapping it and typing; a controller alone
  keeps the animal name. At most eight players.
- **Home.** Tilted 3D covers with the centre one framed, the centre game's picture blurred
  behind everything, player's face and name top left, clock top right, title, one line about
  the game, "Last played ..." for this player, a dock (Controller test, Players, Settings), and
  button hints bottom right. Down moves to the dock; Y opens Players; Menu opens Settings;
  LB/RB also move between games.
- **Controller test** and **Settings** (Music, Sound effects, Volume, Colour, Full screen,
  Remove a player, About) as on the tablet. Removing a player asks first.
- **Opening a game.** The cover flies forward, a short loading screen, then the game.

Kept from today's menu: dragging the row with a finger and tapping a cover, keyboard control,
remembering the last game, the hint text switching between controller, touch and keys, and
coming back to a working menu when a game fails to open.

Sound: the tablet's blips and start-up chime, and each game's tune when its cover is in
front: Blue World's as on the tablet, and Simecle's title tune (`morph` in
`Deepwell/src/music.js`, which is written in a different format from the tablet's tunes;
how it gets to the menu is the builder's choice). [Claude's call.]

A browser only allows sound after a touch or a key press; a controller button does not count.
So a player using only the controller hears nothing until someone taps or presses a key once.
While sound is still locked the top bar shows a crossed-out speaker, and a tap anywhere turns
it on. No pop-up. [Claude's call.]

Touch: the tablet's Settings, Players, Add player and Controller test screens can only be
left with B. Each gets a Back button on screen.

Data: games stay in `src/games.js` (gaining what the tablet's list has: colour and tune).
Players, settings, last game and each player's last-played times live in the menu's browser
storage. A player is `{ id, name, face, color }`; `id` is six random letters and digits made
when the player is added, and it never changes.

The first time the menu runs on a device there are two players ready, Matias (lizard, blue)
and Dad (cap, orange), the same as the tablet. [Claude's call; see "To check".]

The logo is also the browser tab icon and the icon when the page is added to a home screen
(a web manifest, as the tablet page has). The page title becomes "Galaxy".

Coming back from a game: the games' Home link goes to the menu's address with `#home`; the
menu then skips start-up and "Who's playing?" and shows Home with the same player.

## The games

Both games get the same small rule, each in its own module so it can be tested:

- On load, read `p` from the address. If it is there (letters and digits only, at most 16),
  it is the current player, and it is remembered in that game's storage as the last player.
- If `p` is not there, the current player is the last one remembered. If there has never been
  one, there is no player and the game uses today's storage keys untouched. This is the
  Android app and old bookmarks.
- With a player, every save key gets the player's code on the end
  (`blueworld.unlocked.k3x9q2`, `simecle.save.k3x9q2`). In Blue World that covers progress,
  difficulty and the three one-time flags.
- **Existing progress** goes to the first player who opens that game on that device: their
  keys are filled from today's keys once, and the game notes that it has been handed over.
  Everyone after starts fresh. Today's keys are left in place. [Claude's call; see "To check".]
- A new player's Blue World save is born in the current level order, so the three one-time
  flags are set for them at once and the old shifts never run on a fresh save.
- The Home link carries `#home`.

Blue World reloads the page between rooms and levels. The player must survive that, which the
remembered last player covers; no link inside the game needs to change.

## Left to the builder

- File and function names, how the menu's code is split into modules, and which of the
  current menu's CSS survives.
- The list of animal faces and the exact wording on screens.
- How "Remove a player" is laid out in Settings.
- Whether the tablet's sound code is copied as is or tidied into a module.
- Simecle's colour on the menu.
- Tests: the player rule in each game (address wins, falls back to last, none means today's
  keys, hand-over happens once), and the menu's player list (add, remove, cap, ids unique).

## To check

Calls Claude made that Mathew has not confirmed:

1. Existing progress goes to whichever player opens the game first on that device.
2. Matias and Dad are ready-made on first run. The site is public, so a visitor who finds the
   address sees those two names.
3. The tablet app is left alone, so on the tablet both players still share one save.
4. Typeface and colours follow the tablet, replacing the current starry sky and rounded font.
5. Simecle's title tune plays on the menu.
6. With only a controller the menu is silent until one tap or key press, shown by a crossed-out
   speaker.
