import { saves } from '../saves.js';

// The six regular levels, in order (the inverted six and the finale follow: see LEVELS). Each level module exports build(scene, { inverted }),
// which returns { colliders, solids, pebbleSpots, horizonColor, update(dt, t), enemies? }.
// hint / help / helpTouch: the controls reminders shown in play and on the title screen.
const REGULAR = [
  {
    id: 1,
    name: 'The Desert',
    intro: 'You are Jeremy Dibbels, a tiny western fence lizard. Somewhere out in the dunes, ten golden pebbles are glinting in the sun. Find them all!',
    title: '/assets/title.jpg',
    hint: 'WASD move · Mouse look · Space jump (land on enemies!) · F bite · Q drop tail · Shift sprint · E push-ups',
    help: 'Climb almost anything · Jump on enemies or bite them with F · Q drops your tail to distract them · Click the game to look around',
    helpTouch: 'Left thumb: move (push far to run) · Right thumb: drag to look · Jump on enemies or tap Bite · Tail distracts them',
    load: () => import('./desert.js'),
  },
  {
    id: 2,
    boss: true, // collecting the pebbles wakes the boss; the level is won by beating it
    icon: '🕷',
    name: 'The Giant Tarantula',
    intro: 'Ten golden pebbles lie in a quiet desert arena. But something huge is sleeping under the sand, and the last pebble will wake it. Only Jeremy Dibbels can send it back!',
    title: '/assets/title-boss.jpg',
    hint: 'Collect the 10 pebbles to wake the boss · Dodge its lunge · Jump on its back while its fangs are stuck · Q drop tail to trick it',
    help: 'Collect all ten pebbles and the giant tarantula comes out · Dodge its lunge, then jump on its back while its fangs are stuck · Q drops your tail to trick it · Rocks block its webs',
    helpTouch: 'Collect all ten pebbles and the giant tarantula comes out · Dodge its lunge, then Jump onto its back while its fangs are stuck · Tail tricks it',
    load: () => import('./boss.js'),
  },
  {
    id: 3,
    name: 'Fullerton Shops',
    intro: 'With the giant tarantula gone, you followed a breadcrumb trail into a sunny Fullerton shopping center. Ten golden pebbles got scattered among the shops, cars and planters. Watch out for the pigeons!',
    title: '/assets/title-mall.jpg',
    hint: 'WASD move · Mouse look · Space jump (land on enemies!) · F bite · Q drop tail · Shift sprint · E push-ups',
    help: 'Climb almost anything · Jump on enemies or bite them with F · Q drops your tail to distract them · Click the game to look around',
    helpTouch: 'Left thumb: move (push far to run) · Right thumb: drag to look · Jump on enemies or tap Bite · Tail distracts them',
    load: () => import('./mall.js'),
  },
  {
    id: 4,
    boss: true,
    icon: '🦅',
    name: 'The Peregrine Falcon',
    intro: 'The pigeons have all flown off, and the shops have gone very quiet. Ten golden pebbles lie out in the open. High on the clock tower, a peregrine falcon is watching, and the last pebble will bring it down!',
    title: '/assets/title-mall.jpg',
    hint: 'Collect the 10 pebbles to bring the falcon down · Run out of the red ring when it dives · Jump on its back while it is on the ground · Q drop tail to trick it',
    help: 'Collect all ten pebbles and the falcon leaves the clock tower · Watch its shadow and run out of the red ring when it dives · Jump on its back while it is on the ground · Q drops your tail to trick it · Under a car or a bench it cannot reach you',
    helpTouch: 'Collect all ten pebbles and the falcon leaves the clock tower · Run out of the red ring when it dives, then Jump onto its back while it is on the ground · Tail tricks it · Under a car it cannot reach you',
    load: () => import('./falcon.js'),
  },
  {
    id: 5,
    name: 'The Back Yard',
    intro: 'You slipped under the fence into a sunny back yard. Ten golden pebbles are hidden around the patio, the swings and the lemon tree. The alley kittens only want to play, but they play rough!',
    title: '/assets/title-yard.jpg',
    hint: 'WASD move · Mouse look · Space jump · E push-ups scare kittens · Q drop tail · Shift sprint',
    help: "Kittens can't be beaten · Do push-ups (E) to scare them or drop your tail (Q) to fool them · Climb or hide where they can't reach",
    helpTouch: 'Left thumb: move (push far to run) · Right thumb: drag to look · 💪 scares kittens · Tail fools them',
    load: () => import('./yard.js'),
  },
  {
    id: 6,
    boss: true,
    icon: '🐱',
    name: 'Mama Cat',
    intro: 'The kittens have gone in for their supper, and ten golden pebbles lie on the lawn. But their mama is on the other side of the fence, and the last pebble will bring her over to play!',
    title: '/assets/title-yard.jpg',
    hint: 'Collect the 10 pebbles to bring Mama Cat · Dodge her paw and her pounce · Jump on her back when she flops · Q drop tail to trick her',
    help: 'Collect all ten pebbles and Mama Cat jumps the fence · Back away from her paw or jump over it · Run out of the ring when she pounces, then jump on her back while she is flopped over · Q drops your tail: jump on her back while she plays with it · She can reach under the table, so do not hide for long · Tire her out and she falls asleep',
    helpTouch: 'Collect all ten pebbles and Mama Cat jumps the fence · Back away from her paw or Jump over it · Run out of the ring when she pounces, then Jump onto her back while she is flopped over · Tail tricks her: Jump on her back while she plays with it · Tire her out and she falls asleep',
    load: () => import('./cat.js'),
  },
];

// The inverted levels: the same six again, colour-flipped and harder, played after Mama
// Cat. Same places, new pebble spots (in the three regular levels), tougher enemies and
// bosses (see ./inverted.js). Only the name and the story differ here.
const INVERTED_INTROS = [
  'Mama Cat is asleep, but Blue World has turned inside out! The sky is the wrong colour, the tarantulas glow red, and they are quicker than before. Ten golden pebbles are hiding in new places. Find them all!',
  'The inverted arena is quiet, but the giant tarantula under the sand has turned red and angry. It is faster, it shakes its fangs loose sooner, and it takes more to send it back. The last pebble will wake it!',
  'The shops have flipped too. The pigeons are red, there are more of them, and they spot a lizard from further away. Ten golden pebbles are hiding in new places among the cars and planters.',
  'The red falcon is watching from the clock tower. It dives sooner and faster, and it is back in the air quicker than before. The last pebble will bring it down!',
  'The back yard has turned inside out, and the red kittens are faster and there are more of them. They still only want to play. Ten golden pebbles are hiding in new places.',
  'One last game. Red Mama Cat is quicker with her paw and her pounce, she gets up sooner, and she takes longer to tire out. The last pebble will bring her over the fence!',
];
const INVERTED = REGULAR.map((l, i) => ({
  ...l, id: l.id + REGULAR.length, inverted: true,
  name: `Inverted ${l.name.replace(/^The /, '')}`,
  intro: INVERTED_INTROS[i],
}));

// The finale: what comes after the Inverted Mama Cat. Blue World is the last pebble level,
// back in its right colours, and Papa Gator, the final boss, is the last level of the game.
// (`outro` is what Blue World's win screen would say if nothing came after it.)
const FINALE = [
  {
    id: 13,
    finale: true,
    name: 'Blue World',
    intro: 'Red Mama Cat is fast asleep and the colours are the right way round again. Past the back fence lie the blue hills that Blue World is named for. Ten golden pebbles are scattered over them, and the baby alligator lizards who live there are very nosy and a little bit nippy!',
    title: '/assets/title.jpg',
    titleTint: 'blue', // the desert picture, tinted blue (see #title .art.blue in style.css)
    outro: 'Blue World is blue again! But something big is stirring beyond the hills... The final boss is coming soon. Do a victory push-up!',
    hint: 'WASD move · Mouse look · Space jump (land on enemies!) · F bite · E push-ups scare them · Q drop tail · Shift sprint',
    help: 'Climb the hills, the boulders and the standing stones · Jump on the baby alligator lizards or bite them with F · Push-ups (E) scare them off · Q drops your tail to distract them',
    helpTouch: 'Left thumb: move (push far to run) · Right thumb: drag to look · Jump on the baby alligator lizards or tap Bite · 💪 scares them · Tail distracts them',
    load: () => import('./blueHills.js'),
  },
  {
    id: 14,
    finale: true,
    boss: true,
    icon: '🦎',
    name: 'Papa Gator',
    intro: "In a quiet hollow in the blue hills, the baby alligator lizards' enormous dad is fast asleep, with ten golden pebbles scattered all round him. He is not mean, but he is very big, and the last pebble will wake him. Then the whole family comes out to play!",
    title: '/assets/title-papa.jpg',
    hint: 'Collect the 10 pebbles to wake Papa Gator · Send his babies home: jump on them, bite (F) or push-ups (E) · Then jump on his back while he looks for them',
    help: 'Collect all ten pebbles and Papa Gator wakes up · He calls his babies: send every one home by jumping on it, biting it (F) or scaring it with push-ups (E) · Back away when he opens his jaws to snap (if he catches you, bite with F to get free), and jump over his tail when he sweeps it round · When the last baby is home he lies down to look for them: jump on his back · Q drops your tail to keep the babies busy',
    helpTouch: 'Collect all ten pebbles and Papa Gator wakes up · He calls his babies: Jump on them, tap Bite, or 💪 to scare them home · Back away from his open jaws (caught? tap Bite to get free), and Jump over his tail when he sweeps it · When the last baby is home he lies down: Jump onto his back · Tail keeps the babies busy',
    load: () => import('./papaGator.js'),
  },
];

export const LEVELS = [...REGULAR, ...INVERTED, ...FINALE];

// The map room: where a level is chosen (what the game opens on). Not one of LEVELS, but
// main.js builds it like one. What is in it and where: ../hubLayout.js.
export const HUB = {
  id: 0,
  hub: true,
  name: 'Blue World',
  tagline: 'Starring Jeremy Dibbels, a tiny western fence lizard', // under the name on the title screen
  intro: 'Walk onto a level to choose it. The portals on the back wall lead to the Inverted World and to Blue World, once you have opened them.',
  title: '/assets/title.jpg',
  hint: 'WASD move · Mouse look · Stand on a level and press Enter to play · Walk into a portal to go through',
  help: 'Press Enter or click Play · In the map room, walk onto a level to choose it',
  helpTouch: 'Tap Play · In the map room, walk onto a level to choose it',
  load: () => import('./hub.js'),
};
// How many levels have to be open before each portal in the map room is: the Inverted World
// opens when Mama Cat (the last regular level) is beaten, Blue World after her red twin.
export const INVERTED_FROM = INVERTED[0].id, FINALE_FROM = FINALE[0].id;

// What a level is called on screen: the boss has no number, so the levels after it
// keep counting past each boss (Level 1, Boss, Level 2, Boss, Level 3, Boss, and on
// through the inverted levels: Level 4, Boss, Level 5, Boss, Level 6, Boss; then the
// finale, Level 7 and the final Boss).
export function levelLabel(level) {
  if (level.boss) return 'Boss';
  return `Level ${LEVELS.filter((l) => !l.boss && l.id <= level.id).length}`;
}

// Progress (highest level unlocked) is kept in this browser only, apart for each player
// (see ../saves.js).
const KEY = 'blueworld.unlocked';
export function unlockedLevel() {
  try { return Math.max(1, Number(saves.store.getItem(KEY)) || 1); } catch { return 1; }
}
export function unlockLevel(id) {
  try { if (id > unlockedLevel()) saves.store.setItem(KEY, String(id)); } catch { /* private mode etc. */ }
}
// For testing: every level open at once (three quick clicks on the "B" of the title).
export function unlockAll() { unlockLevel(LEVELS.length); }
// Level 3 arrived after people had already finished Level 2, and the game never recorded
// "Level 2 finished" (there was nothing to unlock). So, once per browser, anyone who has
// Level 2 open gets Level 3 too instead of having to replay Level 2.
const L3_FLAG = 'blueworld.l3open';
const ORDER_FLAG = 'blueworld.bossSecond';
const FALCON_FLAG = 'blueworld.falconFourth';
export function migrateUnlocks(store) {
  try {
    const storage = store ?? saves.store;
    if (!storage.getItem(L3_FLAG)) {
      if (Number(storage.getItem(KEY)) === 2) storage.setItem(KEY, '3');
      storage.setItem(L3_FLAG, '1');
    }
    // The boss then moved from last to second (Desert, Boss, Shops, Back Yard). Progress is
    // the highest level id open, so, once per browser, saves from the old order shift up by
    // one: whoever had the Shops or the Back Yard open keeps them (and gets the boss).
    if (!storage.getItem(ORDER_FLAG)) {
      const n = Number(storage.getItem(KEY));
      if (n >= 2) storage.setItem(KEY, String(Math.min(4, n + 1))); // there were four levels then
      storage.setItem(ORDER_FLAG, '1');
    }
    // Then the falcon boss arrived between the Shops and the Back Yard. Once per browser,
    // whoever already had the Back Yard open keeps it (and gets the falcon).
    if (!storage.getItem(FALCON_FLAG)) {
      const n = Number(storage.getItem(KEY));
      if (n >= 4) storage.setItem(KEY, '5'); // the Back Yard's new id
      storage.setItem(FALCON_FLAG, '1');
    }
  } catch { /* private mode etc. */ }
}
// Level chosen in the address (?level=2), limited to what's unlocked.
export function currentLevelId() {
  const want = Number(new URLSearchParams(location.search).get('level')) || 1;
  return Math.min(Math.max(1, want), unlockedLevel(), LEVELS.length);
}
