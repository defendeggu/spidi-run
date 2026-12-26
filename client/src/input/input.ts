import { BTN } from '@spidi/shared';
import { loadPrefs } from '../ui/prefs';
import { SOLO_SLOT, type DeviceSlot } from './devices';
import { circleToSquare, isPlayStation, readPad, type PadKind, type PadState } from './padMapping';
import { PadSlots } from './padSlots';
import type { TouchControls } from './touch';

/** Keyboard layout of player 1 (concept 5.1). Ctrl is left out: Ctrl+W would close the browser tab. */
export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  camLeft: ['KeyJ'],
  camRight: ['KeyL'],
  camUp: ['KeyI'],
  camDown: ['KeyK'],
  jump: ['Space'],
  attack: ['KeyF'],
  roll: ['ShiftLeft', 'ShiftRight'],
  item: ['KeyE'],
  stomp: ['KeyQ', 'KeyC'],
  lock: ['Tab'],
  camBehind: ['KeyR'],
  pause: ['Escape', 'KeyP'],
  map: ['KeyM'],
};

type KeyMap = Record<keyof typeof KEYS, string[]>;

/** Two players on one keyboard: the left half, and the arrow keys with everything around them (or the number pad). */
export const KEYS_LEFT: KeyMap = { ...KEYS, up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], roll: ['ShiftLeft'], camLeft: [], camRight: [], camUp: [], camDown: [] };
export const KEYS_RIGHT: KeyMap = {
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  camLeft: [],
  camRight: [],
  camUp: [],
  camDown: [],
  jump: ['Enter', 'Numpad0'],
  attack: ['Comma', 'Numpad1'],
  roll: ['ShiftRight', 'Numpad3'],
  item: ['Period', 'Numpad5'],
  stomp: ['Slash', 'Numpad2'],
  lock: ['Backspace', 'NumpadEnter'],
  camBehind: ['KeyO', 'Numpad4'],
  pause: [],
  map: [],
};
const KEYMAPS = { solo: KEYS as KeyMap, left: KEYS_LEFT, right: KEYS_RIGHT };

const BLOCKED = new Set([...Object.values(KEYS_RIGHT).flat().filter((c) => !c.startsWith('Shift')), 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F1']);

/** What a player does in one frame: stick, camera rotation (radians) and buttons. */
export interface Controls {
  /** x right, y forward (−1..1), relative to the camera */
  moveX: number;
  moveY: number;
  /** camera rotation this frame (radians), x = yaw to the right, y = pitch upwards */
  camX: number;
  camY: number;
  /** BTN bit fields: buttons held now, and buttons pressed since the last tick (also short taps) */
  held: number;
  tapped: number;
  camBehind: boolean;
  pause: boolean;
  /** keyboard and mouse vs. gamepad (for hints) */
  usesPad: boolean;
}

/** stick / key camera speed (rad/s) and mouse sensitivity (rad per pixel) at camSpeed 1 */
const CAM_YAW_SPEED = 3.2;
const CAM_PITCH_SPEED = 2.0;
const MOUSE_RAD = 0.0035;
const TOUCH_RAD = 0.008;

class InputManager {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private mouseDX = 0;
  private mouseDY = 0;
  private mouseButtons = 0;
  private padHeld = new Set<string>();
  /** buttons pressed since the last simulation tick (taps shorter than a tick count too) */
  private latched: number[] = [];
  /** devices of the players */
  private slots: readonly DeviceSlot[] = [SOLO_SLOT];
  readonly prefs = loadPrefs();
  /** on-screen controls on phones and tablets */
  touch: TouchControls | null = null;
  /** the game canvas: clicking it locks the mouse pointer for the camera */
  pointerTarget: HTMLElement | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (BLOCKED.has(e.code) && this.inGame) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.mouseButtons = 0;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked()) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.inGame) return;
      if (!this.pointerLocked()) {
        if (e.target === this.pointerTarget) this.pointerTarget?.requestPointerLock?.()?.catch?.(() => {});
        return;
      }
      this.mouseButtons |= 1 << e.button;
    });
    window.addEventListener('mouseup', (e) => (this.mouseButtons &= ~(1 << e.button)));
    window.addEventListener('contextmenu', (e) => {
      if (this.inGame) e.preventDefault();
    });
  }

  /** set by the game: arrow keys / space / tab are game keys, not page scrolling */
  inGame = false;

  pointerLocked() {
    return !!this.pointerTarget && document.pointerLockElement === this.pointerTarget;
  }

  releasePointer() {
    if (this.pointerLocked()) document.exitPointerLock();
  }

  /** Deals out the devices for a game. */
  setSlots(slots: readonly DeviceSlot[]) {
    this.slots = slots;
    this.clearPressed();
  }

  isDown(codes: readonly string[]) {
    return codes.some((c) => this.down.has(c));
  }

  /** True once per key press. */
  consume(codes: readonly string[]) {
    let hit = false;
    for (const c of codes) if (this.pressed.delete(c)) hit = true;
    return hit;
  }

  clearPressed() {
    this.pressed.clear();
    this.latched = [];
    this.mouseDX = this.mouseDY = 0;
  }

  /** True once per gamepad button press. */
  consumePad(slot: number, action: keyof PadState) {
    const pad = padState(slot, this.prefs.deadZone);
    const key = `${slot}:${action}`;
    const now = !!pad?.[action];
    const was = this.padHeld.has(key);
    if (now) this.padHeld.add(key);
    else this.padHeld.delete(key);
    return now && !was;
  }

  /** Reads all devices of a player for a frame of `dt` seconds. */
  controls(player: number, dt: number): Controls {
    const dev = this.slots[player];
    const maps = dev.keys.map((n) => KEYMAPS[n]);
    const codes = (name: keyof KeyMap) => maps.flatMap((m) => m[name]);
    const k = (name: keyof KeyMap) => (this.isDown(codes(name)) ? 1 : 0);
    const latch = (bits: number) => (this.latched[player] = (this.latched[player] ?? 0) | bits);
    let moveX = k('right') - k('left');
    let moveY = k('up') - k('down');
    const speed = this.prefs.camSpeed;
    const inv = this.prefs.invertY ? -1 : 1;
    let camX = (k('camRight') - k('camLeft')) * CAM_YAW_SPEED * speed * dt;
    let camY = (k('camUp') - k('camDown')) * CAM_PITCH_SPEED * speed * dt * inv;
    let held = 0;
    if (maps.length) {
      const bits: [keyof KeyMap, number][] = [['jump', BTN.jump], ['attack', BTN.attack], ['roll', BTN.roll], ['item', BTN.item], ['stomp', BTN.stomp], ['lock', BTN.lock]];
      for (const [name, bit] of bits) {
        if (this.isDown(codes(name))) held |= bit;
        if (this.consume(codes(name))) latch(bit);
      }
    }
    if (dev.mouse) {
      // mouse: left = attack, right = lock-on, movement turns the camera (up = look up)
      if (this.mouseButtons & 1) held |= BTN.attack;
      if (this.mouseButtons & 4) held |= BTN.lock;
      camX += this.mouseDX * MOUSE_RAD * speed;
      camY -= this.mouseDY * MOUSE_RAD * speed * inv;
      this.mouseDX = this.mouseDY = 0;
    }
    let camBehind = this.consume(codes('camBehind'));
    // whoever has the keyboard: Esc always pauses
    let pause = this.consume(KEYS.pause);
    let usesPad = false;

    // alone, any gamepad will do; in split screen everybody keeps his own
    const place = this.slots.length === 1 ? Math.max(0, padPlaces().findIndex((p) => p)) : dev.pad;
    const pad = place >= 0 ? padState(place, this.prefs.deadZone) : null;
    if (pad) {
      if (pad.moveX || pad.moveY) {
        moveX = pad.moveX;
        moveY = pad.moveY;
        usesPad = true;
      }
      camX += pad.camX * CAM_YAW_SPEED * speed * dt;
      camY += pad.camY * CAM_PITCH_SPEED * speed * dt * inv;
      const bits: [keyof PadState, number][] = [['jump', BTN.jump], ['attack', BTN.attack], ['roll', BTN.roll], ['item', BTN.item], ['stomp', BTN.stomp], ['lock', BTN.lock]];
      for (const [name, bit] of bits) {
        if (pad[name]) {
          held |= bit;
          usesPad = true;
        }
        if (this.consumePad(place, name)) latch(bit);
      }
      if (this.consumePad(place, 'camBehind')) camBehind = true;
      if (this.consumePad(place, 'pause')) pause = true;
    }

    const t = dev.touch ? this.touch : null;
    if (t) {
      if (t.moveX || t.moveY) {
        moveX = t.moveX;
        moveY = t.moveY;
      }
      const swipe = t.takeCamera();
      camX += swipe.x * TOUCH_RAD * speed;
      camY -= swipe.y * TOUCH_RAD * speed * inv;
      held |= t.buttons;
      latch(t.latched);
      t.latched = 0;
      if (t.consume('camBehind')) camBehind = true;
      if (t.consume('pause')) pause = true;
    }

    if (this.prefs.steering === 'arcade') ({ x: moveX, y: moveY } = circleToSquare(moveX, moveY));
    else {
      const len = Math.hypot(moveX, moveY);
      if (len > 1) {
        moveX /= len;
        moveY /= len;
      }
    }
    return { moveX, moveY, camX, camY, held, tapped: this.latched[player] ?? 0, camBehind, pause, usesPad };
  }

  /** The simulation consumed the latched presses. */
  tickDone() {
    this.latched = [];
  }
}

let places = new PadSlots();

/**
 * Real gamepads, each at its fixed place (null: gone at the moment). Skips sensor-only devices such as the
 * "Motion Sensors" node the Linux hid-sony driver creates for PS3/PS4 pads.
 */
export function padPlaces(): (Gamepad | null)[] {
  const list = navigator.getGamepads?.() ?? [];
  return places.update(list.filter((p): p is Gamepad => !!p && p.connected && p.buttons.length >= 8 && !/motion sensors/i.test(p.id)));
}

/** The gamepads that are connected right now. */
export const gamepads = () => padPlaces().filter((p) => p !== null);

/** Deals the places anew, without gaps (menu: before the players choose their devices). */
export function dealPads() {
  places = new PadSlots();
}

export function padState(slot: number, deadZone = 0.15): PadState | null {
  const p = padPlaces()[slot];
  return p ? readPad(p, deadZone) : null;
}

export const input = new InputManager();

/** Layout of the n-th gamepad, or null if none is connected (for showing gamepad instead of keyboard hints). */
export function padKindAt(slot: number): PadKind | null {
  const p = padPlaces()[slot];
  return p ? (isPlayStation(p) ? 'playstation' : 'xbox') : null;
}
