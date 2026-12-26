/**
 * Who plays with what. Alone, all devices belong to player 1. In split screen each player gets one:
 * the left or the right half of the keyboard, or one of the gamepads.
 */
export const DEVICES = ['left', 'right', 'pad0', 'pad1'] as const;
export type Device = (typeof DEVICES)[number];

export const DEVICE_NAMES: Record<Device, string> = {
  left: 'Tastatur links (WASD)',
  right: 'Tastatur rechts (Pfeile)',
  pad0: 'Gamepad 1',
  pad1: 'Gamepad 2',
};

/** What controls() reads for a player. */
export interface DeviceSlot {
  /** halves of the keyboard; 'solo' = the layout with both WASD and the arrow keys */
  keys: ('solo' | 'left' | 'right')[];
  mouse: boolean;
  /** index of the gamepad, −1 = none */
  pad: number;
  touch: boolean;
}

export const SOLO_SLOT: DeviceSlot = { keys: ['solo'], mouse: true, pad: 0, touch: true };

/** Two gamepads: one each. One: player 1 gets it, player 2 the keyboard. None: they share the keyboard. */
export function defaultDevices(pads: number): [Device, Device] {
  return pads >= 2 ? ['pad0', 'pad1'] : pads === 1 ? ['pad0', 'left'] : ['left', 'right'];
}

/** Only devices that are there, and not the same one twice. */
export function usableDevices(want: readonly Device[], pads: number): [Device, Device] {
  const there = (d: Device) => d === 'left' || d === 'right' || Number(d.slice(3)) < pads;
  const [a, b] = want;
  return a && b && a !== b && there(a) && there(b) ? [a, b] : defaultDevices(pads);
}

/** The next device for player `who`; the other player swaps if it is taken. */
export function cycleDevice(now: readonly [Device, Device], who: 0 | 1, step: 1 | -1, pads: number): [Device, Device] {
  const list = DEVICES.slice(0, 2 + Math.min(2, pads));
  const out: [Device, Device] = [...now];
  const next = list[(list.indexOf(now[who]) + step + list.length) % list.length];
  if (now[1 - who] === next) out[1 - who] = now[who];
  out[who] = next;
  return out;
}

/** Slots for the input manager. A single keyboard player may use both halves. */
export function slotsFor(devices: readonly Device[]): DeviceSlot[] {
  const boards = devices.filter((d) => d === 'left' || d === 'right').length;
  return devices.map((d) => {
    const pad = d === 'pad0' ? 0 : d === 'pad1' ? 1 : -1;
    if (pad >= 0) return { keys: [], mouse: false, pad, touch: false };
    return { keys: boards === 1 ? ['solo', 'right'] : [d as 'left' | 'right'], mouse: boards === 1 || d === 'left', pad: -1, touch: false };
  });
}

/** Name of the button that calls the bubble. */
export const bubbleButton = (d: Device, kind: 'playstation' | 'xbox' | null) =>
  d === 'left' ? 'Tab' : d === 'right' ? 'Rücktaste' : kind === 'playstation' ? 'L1' : 'LB';
