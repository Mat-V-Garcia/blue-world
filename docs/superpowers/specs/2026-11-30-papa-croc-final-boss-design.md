# Papa Croc, the final boss — design

## Intent

Blue World (level 13) ends with "the final boss is coming soon". This is that boss: level
14, the last level of the game. It should feel like a finale and a family reunion, not a
battle: the babies from the blue hills, their enormous dad, and an ending for the whole game.

## Goals

- Level 14, a boss level in the Blue World row of the level picker, opened by beating
  Blue World. Blue World's win screen then says the boss is unlocked.
- A fight that is not "dodge, then jump on its back" like the other three: the babies are
  the fight.
- It can be won and lost fairly on a phone and with keyboard and mouse.
- A proper ending for the whole game once he is beaten.

## Non-goals

- No inverted Papa Croc. No change to the other bosses or to the Blue World level itself.

## Anti-goals

- Nobody gets hurt and nobody is a villain. He is guarding his babies' shiny pebbles.
- He must not be beatable by standing somewhere safe and waiting.

## What Mathew picked (2026-11-30)

| Question | Options offered | Picked |
|----------|-----------------|--------|
| Who | Papa Croc (the babies' dad) · Old Grandma Croc · the Great Blue Heron | **Papa Croc** |
| The fight | Trick him into the standing stones · Pond ambush · The whole family | **The whole family** |
| Art | New model + title picture (about 1,185 credits) · model only · none | **New model + title picture** |
| Ending | New friends · Guardian of Blue World · Nap time | **New friends** |

## Where

"The Hollow": a round, flat, blue-grass hollow about 34 across each way from the middle,
with far blue hills round the edge. A ring of eight tall standing stones (climbable, safe
to sit on, but nothing is gained up there). Five burrows at the edge, two babies in each, where the babies
live. Papa Croc is asleep in the middle from the start, in plain sight (crocodile lizards
are famous sleepers). Ten easy pebbles lie around him; the tenth wakes him.

## The fight

He has 12 "rounds" on his bar: twice the other bosses' six (Mathew, 2026-11-30; it was 5
with families of 2, 3, 3, 4, 4 in the first build). Each round:

| Step | What happens | The tell | What the lizard does |
|------|--------------|----------|----------------------|
| Call | He lifts his head and bellows. Ten babies pop out of the burrows, every round (Mathew's call) | The bellow, about 1 s | Get ready |
| Family time | The babies chase and nip (as on the blue hills). He stomps slowly after the lizard | — | Send every baby home: jump on it, bite it (F), or scare it with push-ups (E). A dropped tail (Q) keeps the babies busy for a few seconds |
| Snap | Up close he rears his head back, then snaps forward | Head back, about 0.7 s | Back away or get round his side |
| Fluster | The moment the last baby is home he stops, looks about for them and lies flat, about 3.5 s | "Where did they go?" | **Jump on his back: one round won** |
| Shake off | He gets up, about 1.5 s, and calls the next, bigger family | — | Breathe |

Rules that hold throughout:

- A nip, a snap, or walking into him while he is on his feet costs a heart. Five hearts;
  out of hearts starts the level again (as on every boss level).
- If the fluster runs out before the lizard lands on him, he gets up and calls the same
  number of babies again. Nothing is lost but time.
- Landing on his back while he is on his feet bounces the lizard off with a hint.
- From half way (round 7 on) he walks a little faster and snaps a little sooner.
- He does not fall for the tail (the babies do). Push-ups do not scare him.
- Up on a standing stone the babies cannot reach and he waits below: safe, no progress.
- Babies are slower than the lizard's walk, as everywhere.

## The ending

Last landing: he stands up and does push-ups at the lizard, lizard for "well played". All
the babies come out and bob along, harmless. The sky clears. Then the ending card:

> **The End**
> Papa Croc does a push-up back: that is lizard for "well played". The pebbles are home,
> the babies are safe, and you made a very big friend. Blue World is blue again. Thank
> you for playing!

## How (my calls)

- `src/papaCroc.js`: his rules, same outside shape as the other bosses so `main.js` drives
  him the same way. He is handed the baby manager ("family") and asks it to send babies
  out and how many are still out.
- `src/enemies.js` gains a "waves" option: babies wait in their burrows until sent, do
  not come back by themselves, and a scared one stays home.
- `src/levels/papaCroc.js`: the hollow, built from Blue World's grass, rocks and sky.
- `src/papaCrocModel.js` + `public/assets/papacroc.glb`: the new Magnific model (source
  kept in `art/magnific/`). If it fails to load, a big baby stands in.
- `public/assets/title-papa.jpg`: the title picture.
- Intro cutscene: one more entry in `src/bossIntro.js`; he wakes instead of arriving.
- Level list: a `boss: true, finale: true` entry with icon 🦎 after Blue World.
- Tests: level order, unlock, the hollow's layout, and his rules (calls, fluster only
  when the babies are home, the hit window, the repeat call, the snap, the win).

## Art note (2026-11-30)

The first concept picture came out as a real crocodile (long toothy snout) and the model
copied it. Mathew caught it: he is a crocodile **lizard**, not a crocodile. Neither file
was used. The second picture spelled the animal out (short, blunt, rounded lizard head,
closed mouth, no teeth showing) and was shown to Mathew before the model was made from it.
Total spent: 2,370 credits (two pictures, two models, two title pictures).

## Change (2026-12-05): he is a western alligator lizard

Mathew: "It is actually supposed to be a western alligator lizard." The boss is now
**Papa Gator** and his babies (here and on the Blue World level) are baby alligator
lizards. Everything above still holds with those names; "Papa Croc" and "crocodile
lizard" in this document are the old ones.

- New Magnific models for both (`papagator.glb`, `gatorlizard.glb`) and a new title picture.
- More than half of an alligator lizard is tail, so he is 11 long (was 8), is placed by the
  middle of his body, and lifts his chest and head to bellow instead of tipping up whole
  (his tail stays on the grass). The fight's rules and numbers are otherwise unchanged.
- Spent: 2,370 credits (three concept pictures, two models, one title picture).
