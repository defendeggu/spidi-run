import { BTN } from '@spidi/shared';
import { html, setHtml } from '../ui/html';

export type TouchTap = 'pause' | 'camBehind';

/** A phone or tablet: the touch controls are shown in games. */
export function isTouchDevice() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
}

/**
 * On-screen controls for phones and tablets (landscape, concept 5.1): a virtual stick on the left
 * (it appears where the thumb touches down), camera by swiping the right half, buttons for jump,
 * attack, roll, item and stomp. Several fingers at once (pointer events per finger).
 */
export class TouchControls {
  moveX = 0;
  moveY = 0;
  buttons = 0;
  /** buttons tapped since the last tick (short taps must not get lost) */
  latched = 0;
  /** camera swipe in pixels since the last read */
  private camDX = 0;
  private camDY = 0;
  private taps = new Set<TouchTap>();
  private root: HTMLDivElement;
  private stickId: number | null = null;
  private stick0 = { x: 0, y: 0 };
  private camId: number | null = null;
  private cam0 = { x: 0, y: 0 };

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    setHtml(this.root, html`
      <div class="touch-stick-zone" data-t="stick"><div class="touch-base"><div class="touch-knob" data-t="knob"></div></div></div>
      <div class="touch-cam-zone" data-t="cam"></div>
      <div class="touch-right">
        <button class="touch-btn item" data-b="${BTN.item}">ITEM</button>
        <button class="touch-btn attack" data-b="${BTN.attack}">SCHLAG</button>
        <button class="touch-btn jump" data-b="${BTN.jump}">SPRUNG</button>
        <button class="touch-btn roll" data-b="${BTN.roll}">ROLLE</button>
        <button class="touch-btn stomp" data-b="${BTN.stomp}">STAMPF</button>
      </div>
      <div class="touch-top">
        <button class="touch-mini" data-tap="camBehind">🎥</button>
        <button class="touch-mini" data-tap="pause">⏸</button>
      </div>
      <div class="touch-rotate">Bitte das Gerät quer halten 🔄</div>`);
    parent.appendChild(this.root);
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-t="${k}"]`)!;
    const base = this.root.querySelector<HTMLElement>('.touch-base')!;
    const knob = q('knob');

    const zone = q('stick');
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      this.stickId = e.pointerId;
      this.stick0 = { x: e.clientX, y: e.clientY };
      zone.setPointerCapture(e.pointerId);
      const r = zone.getBoundingClientRect();
      base.style.left = `${e.clientX - r.left - 60}px`;
      base.style.top = `${e.clientY - r.top - 60}px`;
      base.classList.add('on');
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      const range = 55;
      let dx = (e.clientX - this.stick0.x) / range, dy = (e.clientY - this.stick0.y) / range;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      this.moveX = dx;
      this.moveY = -dy;
      knob.style.transform = `translate(${dx * range}px, ${dy * range}px)`;
    });
    const stickUp = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.moveX = this.moveY = 0;
      knob.style.transform = '';
      base.classList.remove('on');
    };
    zone.addEventListener('pointerup', stickUp);
    zone.addEventListener('pointercancel', stickUp);

    const cam = q('cam');
    cam.addEventListener('pointerdown', (e) => {
      if (this.camId !== null) return;
      this.camId = e.pointerId;
      this.cam0 = { x: e.clientX, y: e.clientY };
      cam.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    cam.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.camId) return;
      this.camDX += e.clientX - this.cam0.x;
      this.camDY += e.clientY - this.cam0.y;
      this.cam0 = { x: e.clientX, y: e.clientY };
    });
    const camUp = (e: PointerEvent) => {
      if (e.pointerId === this.camId) this.camId = null;
    };
    cam.addEventListener('pointerup', camUp);
    cam.addEventListener('pointercancel', camUp);

    this.root.querySelectorAll<HTMLElement>('[data-b]').forEach((el) => {
      const bit = Number(el.dataset.b);
      const set = (down: boolean) => {
        if (down) {
          this.buttons |= bit;
          this.latched |= bit;
        } else this.buttons &= ~bit;
        el.classList.toggle('on', down);
      };
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
        set(true);
      });
      el.addEventListener('pointerup', () => set(false));
      el.addEventListener('pointercancel', () => set(false));
    });
    this.root.querySelectorAll<HTMLElement>('[data-tap]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.taps.add(el.dataset.tap as TouchTap);
      });
    });
    // no context menu, no text selection on long presses
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Camera swipe since the last call, in pixels. */
  takeCamera() {
    const d = { x: this.camDX, y: this.camDY };
    this.camDX = this.camDY = 0;
    return d;
  }

  /** True once per tap of the button. */
  consume(t: TouchTap) {
    return this.taps.delete(t);
  }

  dispose() {
    this.root.remove();
  }
}
