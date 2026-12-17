import { test } from 'node:test';
import assert from 'node:assert/strict';

// A stand-in for the browser's sound: it starts switched off (as every freshly loaded page
// does) and only switches on when resume() is called while `allowed` (a touch or key press).
let made = 0;
class FakeContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 100; this.destination = {}; FakeContext.last = this; }
  resume() { if (FakeContext.allowed) this.state = 'running'; return Promise.resolve(); }
  createOscillator() { made++; return { frequency: param(), connect: (n) => n, start() {}, stop() {} }; }
  createGain() { return { gain: param(), connect: (n) => n }; }
}
const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
globalThis.window = { AudioContext: FakeContext };

const { sfx, unlockOnInput } = await import('../src/audio.js');

test('a level opened with no touch or key press: sounds are dropped, not saved up', () => {
  FakeContext.allowed = false;
  sfx.jump(); sfx.jump(); sfx.jump();
  assert.equal(FakeContext.last.state, 'suspended');
  assert.equal(made, 0, 'nothing is queued to burst out later');
});

test('the first touch or key press switches the sound on', () => {
  const page = new EventTarget();
  unlockOnInput(page);
  FakeContext.allowed = true; // the browser allows it from inside a touch or key press
  page.dispatchEvent(new Event('keydown'));
  assert.equal(FakeContext.last.state, 'running');
  sfx.jump();
  assert.equal(made, 1);
});

test('a touch switches it back on after the browser cut it off (a phone call, another app)', () => {
  const page = new EventTarget();
  unlockOnInput(page);
  FakeContext.last.state = 'interrupted';
  page.dispatchEvent(new Event('pointerdown'));
  assert.equal(FakeContext.last.state, 'running');
});
