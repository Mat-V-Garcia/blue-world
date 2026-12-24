// Reads a game controller (an Xbox pad over Bluetooth, or anything the browser gives the
// "standard" layout). No game logic here: it turns the browser's numbers into named sticks
// and buttons, and says which buttons were pressed since the last look.
//
// The same file lives in the menu and in each game (three separate sites).

export const DEADZONE = 0.2;

const BUTTONS = { a: 0, b: 1, x: 2, y: 3, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15, guide: 16 }; // guide is the Xbox button: not every system passes it on to a page
export const BUTTON_NAMES = Object.keys(BUTTONS);
const DIRECTION_AT = 0.5; // stick pushed this far counts as a D-pad direction

// A stick value with the resting wobble removed: 0 inside the dead zone, then growing to 1.
export function axis(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  const m = Math.abs(v);
  if (m < DEADZONE) return 0;
  return Math.sign(v) * Math.min(1, (m - DEADZONE) / (1 - DEADZONE));
}

const down = (gp, i) => {
  const b = gp.buttons?.[i];
  return !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5);
};

// One look at a controller. `ly` and `ry` are positive for up (browsers say down is positive).
// No controller, or one with parts missing: those parts read as let go.
export function readPad(gp) {
  const s = { connected: false, lx: 0, ly: 0, rx: 0, ry: 0 };
  for (const name of BUTTON_NAMES) s[name] = false;
  if (!gp) return s;
  s.connected = gp.connected !== false;
  const ax = gp.axes || [];
  s.lx = axis(ax[0]); s.ly = -axis(ax[1]) || 0;
  s.rx = axis(ax[2]); s.ry = -axis(ax[3]) || 0;
  for (const name of BUTTON_NAMES) s[name] = down(gp, BUTTONS[name]);
  s.left = s.left || s.lx < -DIRECTION_AT;
  s.right = s.right || s.lx > DIRECTION_AT;
  s.up = s.up || s.ly > DIRECTION_AT;
  s.down = s.down || s.ly < -DIRECTION_AT;
  return s;
}

// Call poll() once a frame. `pressed.a` is true only on the frame A went down. A button that
// is already down when the controller first shows up (held across a page change) does not
// count until it is let go and pressed again.
export function createPad(getPads = () => navigator.getGamepads()) {
  let prev = null;
  return {
    poll() {
      let gp = null;
      try {
        for (const p of getPads() || []) if (p && p.connected !== false) { gp = p; break; }
      } catch { gp = null; }
      const s = readPad(gp);
      s.pressed = {};
      for (const name of BUTTON_NAMES) s.pressed[name] = !!prev && s[name] && !prev[name];
      prev = s.connected ? s : null;
      return s;
    },
  };
}
