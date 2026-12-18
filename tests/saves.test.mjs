import test from 'node:test';
import assert from 'node:assert/strict';
import { validPlayer, currentPlayer, scoped, handOver, openSaves, saves } from '../src/saves.js';
import { migrateUnlocks } from '../src/levels/index.js';

const fake = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m };
};
const KEYS = ['blueworld.unlocked', 'blueworld.difficulty', 'blueworld.l3open', 'blueworld.bossSecond', 'blueworld.falconFourth'];
const open = (s, search) => openSaves({ search, storage: () => s, game: 'blueworld', keys: KEYS });

test('the code in the address is the player, and is remembered', () => {
  const s = fake();
  assert.equal(currentPlayer('?p=k3x9q2', s, 'g.player'), 'k3x9q2');
  assert.equal(s.m.get('g.player'), 'k3x9q2');
});
test('with no code, the player from last time', () => {
  const s = fake({ 'g.player': 'k3x9q2' });
  assert.equal(currentPlayer('?level=2', s, 'g.player'), 'k3x9q2');
});
test('no code and nobody remembered: no player', () => {
  assert.equal(currentPlayer('?level=2', fake(), 'g.player'), null);
});
test('a code that is not letters and digits, or too long, is ignored', () => {
  for (const bad of ['?p=../x', '?p=', '?p=' + 'a'.repeat(17), '?p=a%20b']) {
    assert.equal(currentPlayer(bad, fake(), 'g.player'), null, bad);
    const s = fake({ 'g.player': 'zz' });
    assert.equal(currentPlayer(bad, s, 'g.player'), 'zz', bad);
    assert.equal(s.m.get('g.player'), 'zz');
  }
  assert.equal(validPlayer('a'.repeat(16)), true);
  assert.equal(validPlayer(null), false);
});
test('a player\'s keys end in their code; no player is the storage itself', () => {
  const s = fake();
  assert.equal(scoped(s, null), s);
  scoped(s, 'ab').setItem('k', '1');
  assert.equal(s.m.get('k.ab'), '1');
  assert.equal(scoped(s, 'ab').getItem('k'), '1');
  assert.equal(scoped(s, 'cd').getItem('k'), null);
});
test('the first player to arrive takes the old progress; the next starts fresh', () => {
  const s = fake({ 'blueworld.unlocked': '5', 'blueworld.difficulty': 'hard' });
  const a = open(s, '?p=aa');
  assert.equal(a.player, 'aa');
  assert.equal(a.store.getItem('blueworld.unlocked'), '5');
  assert.equal(a.store.getItem('blueworld.difficulty'), 'hard');
  const b = open(s, '?p=bb');
  assert.equal(b.store.getItem('blueworld.unlocked'), null);
  assert.equal(s.m.get('blueworld.unlocked'), '5'); // the old save is left alone
});
test('the hand-over happens once, even if the heir comes back later', () => {
  const s = fake({ 'blueworld.unlocked': '3' });
  open(s, '?p=aa').store.setItem('blueworld.unlocked', '6');
  assert.equal(open(s, '?p=aa').store.getItem('blueworld.unlocked'), '6');
});
test('no player: today\'s keys, and nothing new written', () => {
  const s = fake({ 'blueworld.unlocked': '5' });
  const o = open(s, '');
  assert.equal(o.player, null);
  assert.equal(o.store.getItem('blueworld.unlocked'), '5');
  assert.equal(s.m.size, 1);
});
test('storage that throws: the game still starts, with nothing saved', () => {
  const o = openSaves({ search: '?p=aa', storage: () => { throw new Error('denied'); }, game: 'blueworld', keys: KEYS });
  assert.equal(o.player, null);
  assert.equal(o.store.getItem('blueworld.unlocked'), null);
  o.store.setItem('blueworld.unlocked', '2');
  const s = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(open(s, '?p=aa').player, null);
});
test('a brand new player is not shifted by the old level-order fixes', () => {
  const s = fake({ 'blueworld.unlocked': '4', 'blueworld.l3open': '1', 'blueworld.bossSecond': '1', 'blueworld.falconFourth': '1' });
  open(s, '?p=aa');
  const b = open(s, '?p=bb').store;
  migrateUnlocks(b);
  assert.equal(s.m.has('blueworld.unlocked.bb'), false);
  assert.ok(s.m.get('blueworld.l3open.bb') && s.m.get('blueworld.falconFourth.bb'));
  migrateUnlocks(open(s, '?p=aa').store);
  assert.equal(s.m.get('blueworld.unlocked.aa'), '4'); // the heir's flags came with them
});
test('outside a browser there is no player and nothing breaks', () => {
  assert.equal(saves.player, null);
  assert.equal(saves.store.getItem('blueworld.unlocked'), null);
});
