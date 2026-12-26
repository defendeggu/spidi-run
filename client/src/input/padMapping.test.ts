import { beforeEach, describe, expect, it } from 'vitest';
import { applyDeadZone, circleToSquare, readPad, resetTriggers, type PadLike } from './padMapping';

/** A pad with n buttons and m axes; `press` sets buttons (value 1), `axes` overrides axis values. */
function pad(id: string, mapping: string, n: number, m: number, press: number[] = [], axes: Record<number, number> = {}): PadLike {
  return {
    id, mapping, index: 0,
    buttons: Array.from({ length: n }, (_, i) => ({ pressed: press.includes(i), value: press.includes(i) ? 1 : 0 })),
    axes: Array.from({ length: m }, (_, i) => axes[i] ?? 0),
  };
}

const XBOX = 'Microsoft X-Box 360 pad (STANDARD GAMEPAD Vendor: 045e Product: 028e)';
const XBOX_RAW = '045e-028e-Microsoft X-Box 360 pad';
const PS3 = 'Sony PLAYSTATION(R)3 Controller (STANDARD GAMEPAD Vendor: 054c Product: 0268)';
const PS3_RAW = '054c-0268-Sony PLAYSTATION(R)3 Controller';
const CHILL_LINUX = '046d-cad1-Logitech Logitech Chillstream Controller';
const CHILL_WIN = 'Logitech Chillstream Controller (Vendor: 046d Product: cad1)';

beforeEach(() => resetTriggers());

const REST = { moveX: 0, moveY: 0, camX: 0, camY: 0, jump: false, attack: false, roll: false, item: false, stomp: false, lock: false, camBehind: false, pause: false, map: false };

describe('Xbox / standard gamepad', () => {
  const at = (press: number[], axes: Record<number, number> = {}) => readPad(pad(XBOX, 'standard', 17, 4, press, axes));

  it('nothing happens at rest', () => {
    expect(at([])).toMatchObject({ ...REST, kind: 'xbox' });
  });

  it('A jumps, X attacks, B rolls, Y item, LT/RT stomp, LB lock-on, RB camera, Start pause, Back map', () => {
    expect(at([0]).jump).toBe(true);
    expect(at([2]).attack).toBe(true);
    expect(at([1]).roll).toBe(true);
    expect(at([3]).item).toBe(true);
    expect(at([6]).stomp).toBe(true);
    expect(at([7]).stomp).toBe(true);
    expect(at([4]).lock).toBe(true);
    expect(at([5]).camBehind).toBe(true);
    expect(at([9]).pause).toBe(true);
    expect(at([8]).map).toBe(true);
  });

  it('left stick moves (up = forward), right stick turns the camera, d-pad moves digitally', () => {
    expect(at([], { 0: 0, 1: -1 }).moveY).toBeCloseTo(1);
    expect(at([], { 0: 1, 1: 0 }).moveX).toBeCloseTo(1);
    expect(at([], { 2: -1 }).camX).toBeCloseTo(-1);
    expect(at([], { 3: 1 }).camY).toBeCloseTo(-1);
    expect(at([12])).toMatchObject({ moveY: 1, dpadY: 1 });
    expect(at([14])).toMatchObject({ moveX: -1, dpadX: -1 });
  });

  it('raw evdev layout (Firefox on Linux): triggers are axes resting at -1', () => {
    const raw = (press: number[], axes: Record<number, number>) => readPad(pad(XBOX_RAW, '', 11, 8, press, axes));
    expect(raw([], { 2: -1, 5: -1 })).toMatchObject(REST);
    expect(raw([], { 2: -1, 5: 1 }).stomp).toBe(true);
    expect(raw([], { 2: -1, 5: -1, 3: 0.9 }).camX).toBeGreaterThan(0.8);
    expect(raw([], { 2: -1, 5: -1, 7: -1 }).moveY).toBe(1);
    expect(raw([7], { 2: -1, 5: -1 }).pause).toBe(true);
    expect(raw([6], { 2: -1, 5: -1 }).map).toBe(true);
  });

  it('raw triggers reported as 0 before the first touch do not count as pressed', () => {
    expect(readPad(pad(XBOX_RAW, '', 11, 8)).stomp).toBe(false);
  });
});

describe('PlayStation controller', () => {
  it('standard mapping: ✕ jump, □ attack, ○ roll, △ item, L1 lock-on', () => {
    const at = (press: number[]) => readPad(pad(PS3, 'standard', 17, 4, press));
    expect(at([]).kind).toBe('playstation');
    expect(at([0]).jump).toBe(true);
    expect(at([2]).attack).toBe(true);
    expect(at([1]).roll).toBe(true);
    expect(at([3]).item).toBe(true);
    expect(at([4]).lock).toBe(true);
  });

  it('raw DualShock 3 layout: △ is button 2, □ button 3, right stick on axes 3/4, d-pad 13–16', () => {
    const at = (press: number[], axes: Record<number, number> = {}) => readPad(pad(PS3_RAW, '', 17, 6, press, axes));
    expect(at([0]).jump).toBe(true);
    expect(at([3]).attack).toBe(true);
    expect(at([2]).item).toBe(true);
    expect(at([16]).moveX).toBe(1);
    expect(at([13]).moveY).toBe(1);
    expect(at([], { 3: 1 }).camX).toBeCloseTo(1);
    expect(at([], { 4: -1 }).camY).toBeCloseTo(1);
  });
});

describe('Logitech Chillstream (PS3-style)', () => {
  const HAT_REST = 1.2857;
  it('is a PlayStation pad with DirectInput order: □0 ✕1 ○2 △3', () => {
    const at = (press: number[]) => readPad(pad(CHILL_LINUX, '', 12, 6, press));
    expect(at([])).toMatchObject({ ...REST, kind: 'playstation' });
    expect(at([1]).jump).toBe(true);
    expect(at([0]).attack).toBe(true);
    expect(at([2]).roll).toBe(true);
    expect(at([3]).item).toBe(true);
    expect(at([7]).stomp).toBe(true);
    expect(at([9]).pause).toBe(true);
  });

  it('d-pad via hat axes on Linux and the single hat axis 9 on Windows', () => {
    expect(readPad(pad(CHILL_LINUX, '', 12, 6, [], { 4: 1 })).moveX).toBe(1);
    expect(readPad(pad(CHILL_LINUX, '', 12, 6, [], { 5: -1 })).moveY).toBe(1);
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: HAT_REST }))).toMatchObject({ moveX: 0, moveY: 0 });
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: -1 + (2 / 7) * 2 })).moveX).toBe(1);
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: -1 + (2 / 7) * 4 })).moveY).toBe(-1);
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: -1 })).moveY).toBe(1);
  });
});

describe('dead zone', () => {
  it('ignores small deflections and rescales the rest to 0..1', () => {
    expect(applyDeadZone(0.1, 0.05, 0.15)).toEqual([0, 0]);
    const [x] = applyDeadZone(0.575, 0, 0.15);
    expect(x).toBeCloseTo(0.5);
    expect(applyDeadZone(1, 0, 0.15)[0]).toBeCloseTo(1);
    // y is returned upwards
    expect(applyDeadZone(0, -1, 0.15)[1]).toBeCloseTo(1);
  });

  it('a larger dead zone set in the menu is respected', () => {
    expect(readPad(pad(XBOX, 'standard', 17, 4, [], { 0: 0.3 }), 0.35).moveX).toBe(0);
    expect(readPad(pad(XBOX, 'standard', 17, 4, [], { 0: 0.3 }), 0.15).moveX).toBeGreaterThan(0);
  });
});

describe('arcade stick mapping', () => {
  it('a full diagonal gives full throttle and full turn', () => {
    const d = circleToSquare(Math.SQRT1_2, Math.SQRT1_2);
    expect(d.x).toBeCloseTo(1, 6);
    expect(d.y).toBeCloseTo(1, 6);
  });

  it('keeps straight and partial deflections, and keys stay at 1', () => {
    expect(circleToSquare(0, 0.5)).toEqual({ x: 0, y: 0.5 });
    expect(circleToSquare(1, 1)).toEqual({ x: 1, y: 1 });
    expect(circleToSquare(0, 0)).toEqual({ x: 0, y: 0 });
  });
});
