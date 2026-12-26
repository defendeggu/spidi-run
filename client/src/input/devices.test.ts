import { describe, expect, it } from 'vitest';
import { cycleDevice, defaultDevices, slotsFor, usableDevices } from './devices';

describe('devices in split screen', () => {
  it('gives every player something of their own', () => {
    for (const pads of [0, 1, 2, 3]) {
      const [a, b] = defaultDevices(pads);
      expect(a).not.toBe(b);
    }
    expect(defaultDevices(0)).toEqual(['left', 'right']);
    expect(defaultDevices(2)).toEqual(['pad0', 'pad1']);
  });

  it('falls back when a gamepad is gone or both want the same', () => {
    expect(usableDevices(['left', 'pad1'], 1)).toEqual(['pad0', 'left']);
    expect(usableDevices(['left', 'pad0'], 1)).toEqual(['left', 'pad0']);
    expect(usableDevices(['left', 'left'], 0)).toEqual(['left', 'right']);
    expect(usableDevices([], 0)).toEqual(['left', 'right']);
  });

  it('cycles through the connected devices and swaps a taken one', () => {
    expect(cycleDevice(['left', 'right'], 0, 1, 0)).toEqual(['right', 'left']);
    expect(cycleDevice(['left', 'right'], 1, 1, 1)).toEqual(['left', 'pad0']);
    expect(cycleDevice(['left', 'right'], 0, -1, 2)).toEqual(['pad1', 'right']);
  });

  it('a single keyboard player may use both halves, two share it', () => {
    expect(slotsFor(['pad0', 'left']).map((s) => s.keys)).toEqual([[], ['solo', 'right']]);
    expect(slotsFor(['right', 'left']).map((s) => s.keys)).toEqual([['right'], ['left']]);
    expect(slotsFor(['left', 'right']).map((s) => s.mouse)).toEqual([true, false]);
  });
});
