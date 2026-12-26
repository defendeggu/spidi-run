import { BTN } from '@spidi/shared';
import { loadPrefs } from '../ui/prefs';
import { circleToSquare, isPlayStation, readPad, type PadKind, type PadState } from './padMapping';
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

const BLOCKED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F1']);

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
  private latched = 0;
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

  isDown(codes: string[]) {
    return codes.some((c) => this.down.has(c));
  }

  /** True once per key press. */
  consume(codes: string[]) {
    let hit = false;
    for (const c of codes) if (this.pressed.delete(c)) hit = true;
    return hit;
  }

  clearPressed() {
    this.pressed.clear();
    this.latched = 0;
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

  /** Reads all devices of player `slot` for a frame of `dt` seconds. */
  controls(slot: number, dt: number): Controls {
    const k = (codes: string[]) => (this.isDown(codes) ? 1 : 0);
    const kb = slot === 0;
    let moveX = kb ? k(KEYS.right) - k(KEYS.left) : 0;
    let moveY = kb ? k(KEYS.up) - k(KEYS.down) : 0;
    const speed = this.prefs.camSpeed;
    const inv = this.prefs.invertY ? -1 : 1;
    let camX = kb ? (k(KEYS.camRight) - k(KEYS.camLeft)) * CAM_YAW_SPEED * speed * dt : 0;
    let camY = kb ? (k(KEYS.camUp) - k(KEYS.camDown)) * CAM_PITCH_SPEED * speed * dt * inv : 0;
    let held = 0;
    if (kb) {
      const bits: [keyof typeof KEYS, number][] = [['jump', BTN.jump], ['attack', BTN.attack], ['roll', BTN.roll], ['item', BTN.item], ['stomp', BTN.stomp], ['lock', BTN.lock]];
      for (const [name, bit] of bits) {
        if (this.isDown(KEYS[name])) held |= bit;
        if (this.consume(KEYS[name])) this.latched |= bit;
      }
      // mouse: left = attack, right = lock-on, movement turns the camera (up = look up)
      if (this.mouseButtons & 1) held |= BTN.attack;
      if (this.mouseButtons & 4) held |= BTN.lock;
      camX += this.mouseDX * MOUSE_RAD * speed;
      camY -= this.mouseDY * MOUSE_RAD * speed * inv;
      this.mouseDX = this.mouseDY = 0;
    }
    let camBehind = kb && this.consume(KEYS.camBehind);
    let pause = kb && this.consume(KEYS.pause);
    let usesPad = false;

    const pad = padState(slot, this.prefs.deadZone);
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
        if (this.consumePad(slot, name)) this.latched |= bit;
      }
      if (this.consumePad(slot, 'camBehind')) camBehind = true;
      if (this.consumePad(slot, 'pause')) pause = true;
    }

    const t = slot === 0 ? this.touch : null;
    if (t) {
      if (t.moveX || t.moveY) {
        moveX = t.moveX;
        moveY = t.moveY;
      }
      const swipe = t.takeCamera();
      camX += swipe.x * TOUCH_RAD * speed;
      camY -= swipe.y * TOUCH_RAD * speed * inv;
      held |= t.buttons;
      this.latched |= t.latched;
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
    return { moveX, moveY, camX, camY, held, tapped: this.latched, camBehind, pause, usesPad };
  }

  /** The simulation consumed the latched presses. */
  tickDone() {
    this.latched = 0;
  }
}

/**
 * Real gamepads in connection order. Skips sensor-only devices such as the
 * "Motion Sensors" node the Linux hid-sony driver creates for PS3/PS4 pads.
 */
export function gamepads(): Gamepad[] {
  const list = navigator.getGamepads?.() ?? [];
  return list.filter((p): p is Gamepad => !!p && p.connected && p.buttons.length >= 8 && !/motion sensors/i.test(p.id));
}

export function padState(slot: number, deadZone = 0.15): PadState | null {
  const p = gamepads()[slot];
  return p ? readPad(p, deadZone) : null;
}

export const input = new InputManager();

/** Layout of the n-th gamepad, or null if none is connected (for showing gamepad instead of keyboard hints). */
export function padKindAt(slot: number): PadKind | null {
  const p = gamepads()[slot];
  return p ? (isPlayStation(p) ? 'playstation' : 'xbox') : null;
}
