// Makes a controller shake (an Xbox pad and most others can). A buzz is [strong, weak, ms]:
// the heavy motor in the left grip, the light one in the right (each 0 to 1), and how long.
// A controller, browser or tablet that can't shake is simply left alone.
//
// The same file lives in each game; only the table of buzzes at the call site differs.

const unit = (n) => Math.min(1, Math.max(0, Number(n) || 0));

export function createRumble(getPads = () => navigator.getGamepads(), now = () => performance.now()) {
  let until = 0, power = 0; // the buzz that is playing: when it ends and how hard it is
  return {
    // True if a controller was told to shake. A weaker buzz does not cut a stronger one short.
    buzz(strong, weak, ms) {
      const s = unit(strong), w = unit(weak), time = Math.min(2000, Math.max(0, Number(ms) || 0));
      const force = Math.max(s, w);
      if (!force || !time) return false;
      const at = now();
      if (at < until && force < power) return false;
      try {
        for (const p of getPads() || []) {
          const motor = p && p.connected !== false && p.vibrationActuator;
          if (!motor?.playEffect) continue;
          motor.playEffect('dual-rumble', { startDelay: 0, duration: time, strongMagnitude: s, weakMagnitude: w })?.catch?.(() => {});
          until = at + time; power = force;
          return true;
        }
      } catch { /* no controllers here */ }
      return false;
    },
  };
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
