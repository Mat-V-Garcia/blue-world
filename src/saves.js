// Who is playing, and where their saves go.
//
// The menu of games opens this game with a player's code in the address (?p=k3x9q2). Each
// player's saves are kept under their own code, so one player finishing a level changes
// nothing for another. Opened with no code and no player ever seen (an old bookmark, the
// tablet app), the game reads and writes the same places it always has.
//
// The same file lives in each game; only the last lines differ.

const CODE = /^[a-z0-9]{1,16}$/i;
export const validPlayer = (id) => typeof id === 'string' && CODE.test(id);

// The code in the address wins and is remembered; without one, the player from last time.
export function currentPlayer(search, storage, lastKey) {
  const asked = new URLSearchParams(search).get('p');
  if (validPlayer(asked)) { storage.setItem(lastKey, asked); return asked; }
  const last = storage.getItem(lastKey);
  return validPlayer(last) ? last : null;
}

// Storage whose every key ends in the player's code. No player: the storage itself.
export function scoped(storage, id) {
  if (!id) return storage;
  return {
    getItem: (k) => storage.getItem(`${k}.${id}`),
    setItem: (k, v) => storage.setItem(`${k}.${id}`, v),
  };
}

// The progress from before there were players goes, once, to the first player to arrive.
// The old saves stay where they are.
export function handOver(storage, id, keys, heirKey) {
  if (!id || storage.getItem(heirKey)) return;
  const mine = scoped(storage, id);
  for (const k of keys) {
    const v = storage.getItem(k);
    if (v != null) mine.setItem(k, v);
  }
  storage.setItem(heirKey, id);
}

const NOTHING = { getItem: () => null, setItem() {} };

// Some browsers throw just for touching storage (private mode): then nothing is saved.
export function openSaves({ search, storage, game, keys }) {
  try {
    const player = currentPlayer(search, storage(), `${game}.player`);
    handOver(storage(), player, keys, `${game}.heir`);
    return { player, store: scoped(storage(), player) };
  } catch {
    return { player: null, store: NOTHING };
  }
}

// Looked up afresh each time it is used (a handful of times as a level loads), so there is
// no moment at which the answer can be stale.
const GAME = 'blueworld';
const KEYS = ['blueworld.unlocked', 'blueworld.difficulty', 'blueworld.l3open', 'blueworld.bossSecond', 'blueworld.falconFourth'];
const now = () => openSaves({
  search: globalThis.location?.search ?? '',
  storage: () => globalThis.localStorage,
  game: GAME,
  keys: KEYS,
});
export const saves = {
  get player() { return now().player; },
  store: {
    getItem: (k) => now().store.getItem(k),
    setItem: (k, v) => now().store.setItem(k, v),
  },
};
