/**
 * Reads a gamepad into the controls of Spidi Run. Pure (no DOM access) so it can be unit-tested.
 * Taken from Spidi Race (same layouts), with the actions of a jump'n'run.
 *
 * Browsers report pads in two ways:
 * - mapping 'standard' (Chrome; Firefox for known pads): fixed button/axis order, triggers are buttons 6/7.
 * - no mapping (Firefox on Linux for some pads, Chrome for unknown pads): the raw order of the driver.
 *   Three layouts are known here: the DualShock 3 (hid-sony), the Logitech Chillstream (a PS3-style pad
 *   with Logitech's DirectInput order) and the Xbox layout (xpad and most generic pads), whose triggers
 *   are axes that rest at -1.
 */

export interface PadLike {
  id: string;
  mapping: string;
  index: number;
  buttons: readonly { pressed: boolean; value: number }[];
  axes: readonly number[];
}

export type PadKind = 'xbox' | 'playstation';

export interface PadState {
  index: number;
  kind: PadKind;
  /** left stick or d-pad: x right, y up (= forward), each −1..1 after the dead zone */
  moveX: number;
  moveY: number;
  /** right stick: x right, y up */
  camX: number;
  camY: number;
  /** ✕ / A */
  jump: boolean;
  /** □ / X */
  attack: boolean;
  /** ○ / B */
  roll: boolean;
  /** △ / Y */
  item: boolean;
  /** L2 / R2, LT / RT */
  stomp: boolean;
  /** L1 / LB */
  lock: boolean;
  /** R1 / RB */
  camBehind: boolean;
  pause: boolean;
  /** Select / Back */
  map: boolean;
  /** d-pad alone (menus) */
  dpadX: number;
  dpadY: number;
}

/** Logitech Chillstream (046d:cad1): shaped like a DualShock 3, so it gets the PlayStation buttons and labels. */
const isChillstream = (p: PadLike) => /046d.*cad1|chillstream/i.test(p.id);

export const isPlayStation = (p: PadLike) =>
  /054c|playstation|sony|dualshock|dualsense|wireless controller/i.test(p.id) || isChillstream(p);

/** Raw Linux evdev layout of a DualShock 3 (Firefox reports it without the standard mapping). */
const isRawPs3 = (p: PadLike) => p.mapping !== 'standard' && /054c.*0268|PLAYSTATION\(R\)3/i.test(p.id);

/**
 * D-pad of a raw HID pad: either one "hat" axis (Chrome on Windows: axis 9, -1 = up, clockwise in steps
 * of 2/7, about 1.29 at rest) or two hat axes after the sticks (Linux: axes 4 = x, 5 = y).
 */
function rawHat(p: PadLike): { x: number; y: number } {
  const h = p.axes[9];
  if (h !== undefined && Math.abs(h) <= 1.05) {
    const k = Math.round((h + 1) / (2 / 7)) & 7; // 0 up, 1 up-right, 2 right, … 7 up-left
    return { x: k >= 1 && k <= 3 ? 1 : k >= 5 ? -1 : 0, y: k === 7 || k <= 1 ? 1 : k >= 3 && k <= 5 ? -1 : 0 };
  }
  const x = p.axes[4] ?? 0, y = p.axes[5] ?? 0;
  return { x: Math.abs(x) > 0.5 ? Math.sign(x) : 0, y: Math.abs(y) > 0.5 ? -Math.sign(y) : 0 };
}

/** Lowest value seen per trigger axis: raw triggers only count once they were seen resting at -1. */
const triggerRest = new Map<string, number>();

function triggerAxis(p: PadLike, axis: number) {
  const v = p.axes[axis] ?? 0;
  const key = `${p.index}:${p.id}:${axis}`;
  const min = Math.min(triggerRest.get(key) ?? v, v);
  triggerRest.set(key, min);
  // before the first touch some browsers report 0 instead of -1: that must not count as pressed
  return min <= -0.5 ? Math.max(0, (v + 1) / 2) : 0;
}

/** For tests: forget the trigger rest positions. */
export function resetTriggers() {
  triggerRest.clear();
}

/**
 * Radial dead zone: inside `dead` nothing, beyond it the deflection is rescaled to 0..1, so small
 * movements stay possible right after the dead zone. Returns x right, y up.
 */
export function applyDeadZone(x: number, yDown: number, dead: number): [number, number] {
  const len = Math.hypot(x, yDown);
  if (len <= dead) return [0, 0];
  const scaled = Math.min(1, (len - dead) / (1 - dead));
  return [(x / len) * scaled, (-yDown / len) * scaled];
}

export function readPad(p: PadLike, dead = 0.15): PadState {
  const b = (i: number) => p.buttons[i]?.pressed ?? false;
  const v = (i: number) => p.buttons[i]?.value ?? 0;
  const trig = (i: number) => Math.max(v(i), b(i) ? 1 : 0) > 0.3;
  const kind: PadKind = isPlayStation(p) ? 'playstation' : 'xbox';

  let south: boolean, east: boolean, west: boolean, north: boolean, l1: boolean, r1: boolean, l2: boolean, r2: boolean;
  let start: boolean, select: boolean;
  // left stick x/y, right stick x/y (y down positive, as the browsers report it)
  let axes: [number, number, number, number];
  let dpad: { x: number; y: number };
  if (p.mapping === 'standard') {
    [south, east, west, north, l1, r1, start, select] = [b(0), b(1), b(2), b(3), b(4), b(5), b(9), b(8)];
    [l2, r2] = [trig(6), trig(7)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[3] ?? 0];
    dpad = { x: (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y: (b(12) ? 1 : 0) - (b(13) ? 1 : 0) };
  } else if (isRawPs3(p)) {
    // cross, circle, triangle, square, L1, R1, L2, R2, select, start, …, dpad up/down/left/right 13–16
    [south, east, west, north, l1, r1, start, select] = [b(0), b(1), b(3), b(2), b(4), b(5), b(9), b(8)];
    [l2, r2] = [trig(6), trig(7)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[3] ?? 0, p.axes[4] ?? 0];
    dpad = { x: (b(16) ? 1 : 0) - (b(15) ? 1 : 0), y: (b(13) ? 1 : 0) - (b(14) ? 1 : 0) };
  } else if (isChillstream(p)) {
    // Logitech DirectInput order: □ ✕ ○ △ L1 R1 L2 R2 select start L3 R3; axes LX LY RX RY (+ hat)
    [south, east, west, north, l1, r1, start, select] = [b(1), b(2), b(0), b(3), b(4), b(5), b(9), b(8)];
    [l2, r2] = [trig(6), trig(7)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[3] ?? 0];
    dpad = rawHat(p);
  } else {
    // Xbox evdev order: A B X Y LB RB back start guide LS RS; axes LX LY LT RX RY RT hatX hatY
    [south, east, west, north, l1, r1, start, select] = [b(0), b(1), b(2), b(3), b(4), b(5), b(7), b(6)];
    [l2, r2] = [triggerAxis(p, 2) > 0.3, triggerAxis(p, 5) > 0.3];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[3] ?? 0, p.axes[4] ?? 0];
    const hx = p.axes[6] ?? 0, hy = p.axes[7] ?? 0;
    dpad = { x: Math.abs(hx) > 0.5 ? Math.sign(hx) : 0, y: Math.abs(hy) > 0.5 ? -Math.sign(hy) : 0 };
  }

  let [moveX, moveY] = applyDeadZone(axes[0], axes[1], dead);
  // the d-pad moves digitally (diagonals normalised)
  if (dpad.x || dpad.y) {
    const n = Math.hypot(dpad.x, dpad.y);
    [moveX, moveY] = [dpad.x / n, dpad.y / n];
  }
  const [camX, camY] = applyDeadZone(axes[2], axes[3], dead);

  return {
    index: p.index,
    kind,
    moveX,
    moveY,
    camX,
    camY,
    jump: south,
    attack: west,
    roll: east,
    item: north,
    stomp: l2 || r2,
    lock: l1,
    camBehind: r1,
    pause: start,
    map: select,
    dpadX: dpad.x,
    dpadY: dpad.y,
  };
}

/**
 * Arcade steering reads the axes separately: a full diagonal of a round stick (0.71, 0.71) becomes
 * full throttle and full turn (1, 1), so steering never slows Spidi down. Keys already give 1.
 */
export function circleToSquare(x: number, y: number) {
  const m = Math.max(Math.abs(x), Math.abs(y));
  if (m < 1e-6) return { x: 0, y: 0 };
  const k = Math.min(Math.hypot(x, y), 1) / m;
  return { x: Math.max(-1, Math.min(1, x * k)), y: Math.max(-1, Math.min(1, y * k)) };
}
