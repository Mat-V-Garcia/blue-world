// Tiny synthesized sound effects (no audio files needed).
//
// A browser keeps a page's sound switched off until the player touches, clicks or presses a
// key, and every change of level loads a fresh page (see goToLevel in main.js). Some browsers
// (Safari, on the iPad too) only switch it on from inside that touch, so unlockOnInput listens
// for the touch itself. Until then sounds are dropped: saved up, they would all burst out at once.
let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); // 'suspended', or 'interrupted' (a phone call, another app)
  return ctx;
}
// Call once when the page loads: any touch, click or key press switches the sound on.
export function unlockOnInput(target = window) {
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown']) {
    target.addEventListener(ev, ac, { capture: true, passive: true });
  }
}

function tone(freq, start, dur, type = 'sine', gain = 0.2, slideTo = null) {
  const a = ac();
  if (a.state !== 'running') return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + start + dur);
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

// A burst of filtered noise (hisses, thunder).
function noise(start, dur, gain = 0.15, freq = 800, type = 'lowpass') {
  const a = ac();
  if (a.state !== 'running') return;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.03);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + start);
}

export const sfx = {
  screech() { tone(2300, 0, 0.22, 'sawtooth', 0.07, 1500); tone(2500, 0.2, 0.35, 'sawtooth', 0.07, 1200); },
  meow() { tone(520, 0, 0.18, 'sawtooth', 0.06, 900); tone(900, 0.16, 0.4, 'sawtooth', 0.06, 420); },
  bellow() { tone(110, 0, 0.5, 'sawtooth', 0.1, 70); tone(165, 0.1, 0.6, 'triangle', 0.1, 90); noise(0, 0.5, 0.06, 300); }, // Papa Gator calling his babies
  grunt() { tone(150, 0, 0.16, 'sawtooth', 0.08, 95); },
  hiss() { noise(0, 0.5, 0.1, 3500, 'highpass'); },
  web() { noise(0, 0.18, 0.08, 2000, 'bandpass'); tone(900, 0, 0.18, 'sine', 0.05, 300); },
  webbed() { tone(500, 0, 0.12, 'triangle', 0.1, 250); tone(250, 0.1, 0.2, 'triangle', 0.08, 120); },
  stuck() { tone(140, 0, 0.18, 'square', 0.08, 60); noise(0, 0.2, 0.1, 500); },
  bossHit() { tone(180, 0, 0.2, 'sawtooth', 0.12, 60); tone(520, 0.05, 0.25, 'triangle', 0.12, 880); },
  thunder() { noise(0, 1.3, 0.22, 220); noise(0.12, 0.9, 0.12, 90); },
  unlock() { ac(); },
  pickup(n) {
    const base = 660 * Math.pow(2, (n % 5) / 12);
    tone(base, 0, 0.25, 'triangle', 0.18);
    tone(base * 1.5, 0.07, 0.3, 'triangle', 0.15);
    tone(base * 2, 0.14, 0.4, 'sine', 0.12);
  },
  loveOut() { tone(880, 0, 0.1, 'sine', 0.08, 1320); }, // a love bug pops out
  love() { tone(523, 0, 0.18, 'sine', 0.16); tone(784, 0.1, 0.25, 'sine', 0.14); tone(1047, 0.2, 0.4, 'triangle', 0.1); }, // a love bug: three soft rising notes
  jump() { tone(300, 0, 0.15, 'sine', 0.08, 520); },
  land() { tone(120, 0, 0.08, 'triangle', 0.08, 70); },
  scare() { tone(700, 0, 0.09, 'square', 0.06, 1400); tone(1400, 0.08, 0.16, 'triangle', 0.08, 500); },
  tail() { tone(520, 0, 0.07, 'triangle', 0.1, 260); tone(180, 0.05, 0.12, 'sine', 0.1, 90); },
  pushup() { tone(200, 0, 0.06, 'square', 0.03, 260); },
  bite() { tone(900, 0, 0.05, 'square', 0.06, 300); tone(500, 0.04, 0.05, 'square', 0.05, 200); },
  stomp() { tone(220, 0, 0.12, 'triangle', 0.15, 80); tone(660, 0.08, 0.15, 'sine', 0.1, 990); },
  hurt() { tone(420, 0, 0.18, 'sawtooth', 0.08, 180); tone(300, 0.1, 0.2, 'triangle', 0.08, 140); },
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.35, 'triangle', 0.16));
  },
};

// ---- 8-bit boss music: a tune for each boss, played on four chip-style voices ----
// (two square waves for the lead and the arpeggio, a triangle for the bass, noise for the drums).
// A tune is eight bars (or more: one for each chord). `chords` is the chord of each bar and `lead` the melody in eighth
// notes, both as steps of the scale (the minor, unless the tune has its own `scale`) from `root` (a MIDI note; 7 is an octave up):
// a number plays that step, "-" holds the note before it, "." is a rest.
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const EXPLORE = '4 . 2 4 7 - 4 . | 5 . 3 5 7 - 5 . | 3 . 5 7 8 - 7 5 | 4 - 6 - 8 6 4 . | 7 . 9 7 11 - 9 7 | 9 . 7 5 9 - 7 5 | 10 - 8 - 7 5 3 5 | 4 - 6 8 11 - . .';
const TUNES = {
  // The regular levels: a sunny wandering tune in a major key, quiet and light on the drums
  // (`light`), so it can run for a whole level. The inverted levels play the very same tune
  // in the minor, a little slower: the world's colours are flipped, and so is its music.
  explore: { bpm: 112, root: 60, scale: MAJOR, light: true, volume: 0.36, chords: [0, 5, 3, 4, 0, 5, 3, 4], lead: EXPLORE },
  exploreDark: { bpm: 104, root: 57, light: true, volume: 0.36, chords: [0, 5, 3, 4, 0, 5, 3, 4], lead: EXPLORE },
  tarantula: { // creeping
    bpm: 140, root: 57, chords: [0, 0, 5, 6, 0, 0, 5, 4],
    lead: '0 . 0 2 4 - 2 . | 0 . 0 2 4 5 4 2 | 5 . 5 7 9 - 7 . | 6 . 6 8 10 - 8 6 | 7 - 4 7 9 - 7 4 | 7 - 4 7 11 9 7 4 | 5 7 9 7 5 7 9 12 | 11 - 8 - 6 4 3 1',
  },
  falcon: { // fast and soaring
    bpm: 168, root: 62, chords: [0, 6, 5, 4, 0, 6, 5, 6],
    lead: '7 - - 4 7 - 9 - | 8 - - 6 8 - 10 - | 9 - 7 5 9 - 7 5 | 8 - 6 4 8 6 4 6 | 7 - - 9 11 - 9 - | 10 - - 8 13 - 10 - | 12 11 9 7 12 11 9 7 | 13 - 10 - 8 10 13 15',
  },
  cat: { // sneaky and bouncy
    bpm: 132, root: 64, chords: [0, 0, 3, 4, 0, 0, 5, 4],
    lead: '0 . 2 . 4 . 2 . | 0 2 4 7 . 4 . . | 3 . 5 . 7 . 5 . | 4 6 8 6 4 . 3 . | 7 . 9 . 11 . 9 . | 7 9 11 14 . 11 . . | 12 . 9 . 7 . 5 . | 4 . 6 . 8 6 4 1',
  },
  // Before the boss: something is coming. Slow and bare, a heartbeat in the bass under a few
  // long notes. It fills in as the pebbles are found (see music.build): first a ticking,
  // then the arpeggio, then a drum, and all the while it gets quicker.
  wait: {
    bpm: 96, root: 57, suspense: true, leading: [3], chords: [0, 0, 5, 4],
    lead: '4 - - - . . 3 - | 4 - - - . . 5 - | 7 - - - . . 5 - | 6 - - - - - . .',
  },
  // Papa Gator, the final boss: twice as long as the others, at a gallop. A driving first
  // half that climbs, then a soaring second half with a second voice singing a third below.
  // `leading`: the bars on the fifth chord, where the scale's seventh note is raised (the
  // pull back to the start that makes it sound like a last battle).
  papa: {
    bpm: 172, root: 60, low: true, gallop: true, harmonyFrom: 8, leading: [7, 14, 15],
    chords: [0, 0, 5, 6, 0, 0, 5, 4, 2, 6, 0, 0, 5, 6, 4, 4],
    lead: '7 - 4 7 9 - 7 4 | 7 - 4 7 11 - 9 7 | 12 - 9 12 14 - 12 9 | 13 - 10 13 15 - 13 10 | 14 - 11 14 16 - 14 11 | 14 13 11 9 7 9 11 14 | 12 - 9 - 12 14 16 14 | 15 - 13 - 11 13 15 18 | '
      + '9 - - - 11 - 9 - | 8 - - - 10 - 13 - | 14 - - 11 14 - 16 - | 14 - - - . 11 14 16 | 16 - 14 - 12 - 14 16 | 17 - 15 - 13 - 15 17 | 18 - - 15 13 - 15 18 | 20 18 15 13 11 13 15 18',
  },
};
// the lead as [eighth it starts on, scale step, how many eighths it lasts]
function parseLead(text) {
  const notes = [];
  text.split(/[\s|]+/).filter(Boolean).forEach((tok, i) => {
    if (tok === '-') { if (notes.length) notes[notes.length - 1][2]++; }
    else if (tok !== '.') notes.push([i, Number(tok), 1]);
  });
  return notes;
}
// raise: the scale's seventh note is played a semitone higher
const pitch = (scale, root, step, raise = false) => { const d = ((step % 7) + 7) % 7; return 440 * Math.pow(2, (root + 12 * Math.floor(step / 7) + scale[d] + (raise && d === 6 ? 1 : 0) - 69) / 12); };

let playing = null; // { timer, bus }
// The music can be turned off (Pause has the switch); the sounds of the game stay. It is remembered.
let musicOn = true, tap = null; // tap: every tune goes through this on its way out
try { musicOn = localStorage.getItem('blueworld.music') !== 'off'; } catch { /* private mode */ }
function musicOut(a) {
  if (!tap) { tap = a.createGain(); tap.gain.value = musicOn ? 1 : 0; tap.connect(a.destination); }
  return tap;
}
let hissBuf = null;
export const music = {
  get on() { return musicOn; },
  toggle() {
    musicOn = !musicOn;
    if (tap) tap.gain.value = musicOn ? 1 : 0;
    try { localStorage.setItem('blueworld.music', musicOn ? 'on' : 'off'); } catch { /* private mode */ }
    return musicOn;
  },
  // kind: a boss kind ('tarantula', 'falcon', 'cat', 'papa'), 'wait' for before the boss comes out, or
  // 'explore' / 'exploreDark' for a level with no boss. Starting the tune already playing does nothing.
  start(kind) {
    const tune = TUNES[kind] ?? TUNES.tarantula;
    if (playing?.tune === tune) return;
    music.stop();
    const a = ac();
    const bus = a.createGain();
    bus.gain.value = tune.volume ?? 0.55;
    bus.connect(musicOut(a));
    if (!hissBuf) {
      hissBuf = a.createBuffer(1, a.sampleRate * 0.2, a.sampleRate);
      const d = hissBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const lead = new Map(parseLead(tune.lead).map((n) => [n[0], n]));
    const me = { tune, bus, timer: 0, fast: 1, build: 0 };
    const hz = (root, step, raise) => pitch(tune.scale ?? MINOR, root, step, raise);
    // one note: a plain wave that starts at once and is cut off, the way a sound chip does it
    const note = (type, freq, at, dur, gain, dropTo = 0) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      if (dropTo) o.frequency.exponentialRampToValueAtTime(dropTo, at + dur);
      g.gain.setValueAtTime(gain, at);
      g.gain.setValueAtTime(gain * 0.7, at + dur * 0.6);
      g.gain.linearRampToValueAtTime(0, at + dur);
      o.connect(g).connect(bus);
      o.start(at); o.stop(at + dur + 0.02);
    };
    const hit = (at, dur, gain, freq) => {
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = hissBuf; f.type = 'highpass'; f.frequency.value = freq;
      g.gain.setValueAtTime(gain, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + dur);
      s.connect(f).connect(g).connect(bus);
      s.start(at); s.stop(at + dur);
    };
    let step = 0, next = a.currentTime + 0.1; // step: sixteenth notes, sixteen to the bar
    const loop = tune.chords.length * 16;
    const bassRoot = tune.root - (tune.low ? 36 : 24);
    const tick = () => {
      if (document.hidden) return;
      if (next < a.currentTime) next = a.currentTime + 0.05; // back from a hidden tab: carry on from now
      while (next < a.currentTime + 0.2) {
        const s16 = 60 / (tune.bpm * me.fast) / 4, s = step % loop, bar = s >> 4, inBar = s % 16, chord = tune.chords[bar];
        const up = tune.leading?.includes(bar);
        if (tune.suspense) {
          const b = me.build, q = 60 / (tune.bpm * (1 + 0.3 * b)) / 4;
          const n = s % 2 === 0 && lead.get(s / 2);
          if (n) note('square', hz(tune.root, n[1], up), next, n[2] * q * 2 * 0.95, 0.05);
          if (inBar % 8 === 0 || inBar % 8 === 3) note('triangle', hz(tune.root - 24, chord), next, q * 2.2, 0.3); // the heartbeat
          if (b >= 0.3 && s % 2 === 0) hit(next, 0.03, 0.03, 7000);
          if (b >= 0.6) note('square', hz(tune.root - 12, chord + [0, 2, 4, 2][s % 4], up), next, q * 0.8, 0.022);
          if (b >= 0.9 && inBar % 4 === 0) hit(next, 0.1, 0.07, 1500);
          next += q; step++;
          continue;
        }
        if (s % 2 === 0) {
          const n = lead.get(s / 2);
          if (n) {
            note('square', hz(tune.root, n[1], up), next, n[2] * s16 * 2 * 0.92, 0.07);
            if (bar >= (tune.harmonyFrom ?? Infinity)) note('square', hz(tune.root, n[1] - 2, up), next, n[2] * s16 * 2 * 0.92, 0.035);
          }
          // bass: the chord's root in eighths, jumping the octave on the off-beats
          if (!tune.gallop) note('triangle', hz(bassRoot, chord + (inBar % 4 === 2 ? 7 : 0)), next, s16 * 1.7, 0.22);
          hit(next, 0.03, 0.035, 7000); // hi-hat
        }
        // a galloping bass: long, short-short on every beat, the last one an octave up
        if (tune.gallop && inBar % 4 !== 1) {
          note('triangle', hz(bassRoot, chord + (inBar % 4 === 3 ? 7 : 0)), next, s16 * (inBar % 4 === 0 ? 1.8 : 0.85), 0.24);
        }
        // arpeggio: the chord's notes one after another, in sixteenths
        note('square', hz(tune.root - 12, chord + [0, 2, 4, 7][s % 4], up), next, s16 * 0.8, 0.028);
        if (inBar === 0 || (!tune.light && inBar === 8) || (tune.low && inBar === 10)) note('triangle', 150, next, 0.11, 0.3, 45); // kick
        if (inBar === 4 || inBar === 12) hit(next, tune.light ? 0.05 : 0.12, tune.light ? 0.04 : 0.09, tune.light ? 4000 : 1800);  // snare (a light tune: just a tap)
        if (!tune.light && s >= loop - 8 && (s % 2 === 0 || tune.gallop)) hit(next, 0.07, 0.07, 1200);                                 // a fill into the next time round
        next += s16; step++;
      }
    };
    me.timer = setInterval(tick, 50);
    tick();
    playing = me;
  },
  // how far along the wait is, 0 to 1 (the share of the pebbles found): the waiting tune fills in and quickens
  build(v) { if (playing) playing.build = Math.max(0, Math.min(1, v)); },
  // the boss is down to half: the tune speeds up a little
  hurry(on) { if (playing) playing.fast = on ? 1.1 : 1; },
  stop() {
    if (!playing) return;
    const { bus, timer } = playing;
    playing = null;
    clearInterval(timer);
    const a = ac();
    bus.gain.setValueAtTime(bus.gain.value, a.currentTime);
    bus.gain.linearRampToValueAtTime(0, a.currentTime + 0.4);
    setTimeout(() => bus.disconnect(), 700);
  },
};
