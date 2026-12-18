// Makes a controller shake (an Xbox pad and most others can). A buzz is [strong, weak, ms]:
// the heavy motor in the left grip, the light one in the right (each 0 to 1), and how long.
// A controller, browser or tablet that can't shake is simply left alone.
//
//
// How hard it shakes is the player's choice, made in the menu's settings: a level from 0 (off) to 5,
// 3 being as the buzzes are written. The menu hands the level to a game in its address (?r=4); the
// game remembers it, as its own pages lose the address when a level changes.
//
// The same file lives in the menu and in each game; only the table of buzzes at the call site differs.

export const MAX_LEVEL = 5, DEFAULT_LEVEL = 3;
const SCALE = [0, 0.35, 0.6, 1, 1.45, 2]; // what each level does to a buzz's strength
export function validLevel(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return false;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= MAX_LEVEL;
}
// The level in the address wins and is remembered; without one, the level from last time.
export function chosenLevel(search, storage, key) {
  try {
    const asked = new URLSearchParams(search).get('r');
    if (validLevel(asked)) { storage.setItem(key, String(Number(asked))); return Number(asked); }
    const last = storage.getItem(key);
    return validLevel(last) ? Number(last) : DEFAULT_LEVEL;
  } catch { return DEFAULT_LEVEL; } // (private mode: storage can't be touched)
}

const unit = (n) => Math.min(1, Math.max(0, Number(n) || 0));

export function createRumble(getPads = () => navigator.getGamepads(), now = () => performance.now()) {
  let until = 0, power = 0; // the buzz that is playing: when it ends and how hard it is
  let level = DEFAULT_LEVEL;
  return {
    get level() { return level; },
    setLevel(n) { level = validLevel(n) ? Number(n) : DEFAULT_LEVEL; },
    // True if a controller was told to shake. A weaker buzz does not cut a stronger one short,
    // unless `always` is set (the settings screen, so each change of level can be felt).
    buzz(strong, weak, ms, always = false) {
      const s = unit(unit(strong) * SCALE[level]), w = unit(unit(weak) * SCALE[level]), time = Math.min(2000, Math.max(0, Number(ms) || 0));
      const force = Math.max(s, w);
      if (!force || !time) return false;
      const at = now();
      if (!always && at < until && force < power) return false;
      const motor = findMotor(getPads);
      if (!motor) return false;
      try { motor(s, w, time); } catch { return false; }
      until = at + time; power = force;
      return true;
    },
    // 'yes': a controller here can be told to shake. 'no': there is a controller, but this browser
    // gives no way to shake it. 'none': no controller is connected (or it has not been pressed yet).
    can() {
      if (findMotor(getPads)) return 'yes';
      try { for (const p of getPads() || []) if (p && p.connected !== false) return 'no'; } catch { /* none */ }
      return 'none';
    },
  };
}

// The first connected controller's way of shaking, as a function (strong, weak, ms), or null.
// Most browsers have vibrationActuator.playEffect; some older ones have hapticActuators[].pulse.
function findMotor(getPads) {
  try {
    for (const p of getPads() || []) {
      if (!p || p.connected === false) continue;
      const v = p.vibrationActuator;
      if (v?.playEffect) {
        return (s, w, ms) => { v.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: s, weakMagnitude: w })?.catch?.(() => {}); };
      }
      const h = [v, ...(p.hapticActuators || [])].find((m) => m?.pulse);
      if (h) return (s, w, ms) => { h.pulse(Math.max(s, w), ms)?.catch?.(() => {}); };
    }
  } catch { /* no controllers here */ }
  return null;
}

// The same sounds, each with its buzz: `table` is { name: [strong, weak, ms] }. Sounds not in the
// table are passed through untouched.
export function withRumble(sounds, table, rumble) {
  const out = {};
  for (const name of Object.keys(sounds)) {
    const play = sounds[name];
    out[name] = typeof play !== 'function' ? play
      : table[name] ? (...args) => { rumble.buzz(...table[name]); return play.apply(sounds, args); }
        : (...args) => play.apply(sounds, args);
  }
  return out;
}
