/**
 * Input of one player for one simulation tick: the move direction in world space (already turned by
 * the camera on the client) quantized to 8 bit per axis, and the buttons as a bit field. Quantized
 * values keep the simulation deterministic and replays compact.
 *
 * With the BTN.steer flag the axes mean arcade steering instead (like a racing game): moveX turns
 * Spidi (right positive), moveZ is the throttle along the facing (forward positive, back = backwards).
 */
export interface PlayerInput {
  /** −127..127, world X (steer: turning, right positive) */
  moveX: number;
  /** −127..127, world Z (steer: throttle, forward positive) */
  moveZ: number;
  buttons: number;
}

export const BTN = {
  jump: 1,
  attack: 2,
  roll: 4,
  item: 8,
  stomp: 16,
  lock: 32,
  /** not a button: the move axes are arcade steering (see PlayerInput) */
  steer: 64,
} as const;

export const NO_INPUT: Readonly<PlayerInput> = Object.freeze({ moveX: 0, moveZ: 0, buttons: 0 });

const q8 = (v: number) => Math.max(-127, Math.min(127, Math.round(v * 127)));

/** Builds an input from a world-space direction (length ≤ 1) and pressed buttons. */
export function makeInput(x: number, z: number, buttons = 0): PlayerInput {
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return { moveX: q8(x), moveZ: q8(z), buttons: buttons & 63 };
}

/** Builds an arcade-steering input: turn (right positive) and throttle (forward positive), each −1..1. */
export function makeSteerInput(turn: number, throttle: number, buttons = 0): PlayerInput {
  return { moveX: q8(clamp1(turn)), moveZ: q8(clamp1(throttle)), buttons: (buttons & 63) | BTN.steer };
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * Turns a stick (x right, y up = forward, each −1..1) into a world direction for a camera looking
 * along `yaw` (0 = towards −Z, like the Three.js default camera, positive = turning left).
 */
export function stickToWorld(sx: number, sy: number, yaw: number) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return { x: rx * sx + fx * sy, z: rz * sx + fz * sy };
}
