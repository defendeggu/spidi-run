import * as THREE from 'three';
import { angleDiff, DT, EV, makeInput, Sim, stickToWorld, ticks, type PlayerState, type TestLevelDef, type Vec3 } from '@spidi/shared';
import { audio } from './audio/audio';
import { FollowCamera, type FollowTarget } from './camera/followCamera';
import { input, KEYS } from './input/input';
import { renderer, renderViewports } from './renderer';
import { LevelView } from './render/levelView';
import { SpidiModel, type SpidiPose } from './render/spidi';
import { blobTexture } from './render/textures';
import { DebugOverlay } from './ui/debug';
import { html, setHtml } from './ui/html';

export interface GameOptions {
  level: TestLevelDef;
  /** `?debug=1`: overlay with tuning sliders, collision shapes and free camera */
  debug: boolean;
}

/** Snapshot of a player for interpolating between two ticks. */
interface Snap {
  pos: Vec3;
  yaw: number;
}

const snap = (p: PlayerState): Snap => ({ pos: { ...p.pos }, yaw: p.yaw });

/**
 * A running level: the simulation at a fixed 60 Hz, rendering in between with interpolation,
 * the follow camera, HUD, sounds and (optionally) the debug overlay.
 */
export class Game {
  sim: Sim;
  readonly view: LevelView;
  private spidi = new SpidiModel();
  private cam: FollowCamera;
  private camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
  private blob: THREE.Mesh;
  private prev: Snap;
  private acc = 0;
  private raf = 0;
  private last = 0;
  private hud: HTMLDivElement;
  private timeEl: HTMLElement;
  private debug: DebugOverlay | null = null;
  /** free-fly camera of the debug overlay (F1) */
  private freeCam = false;
  private freeYaw = 0;
  private freePitch = 0;
  /** buttons held when the game started or resumed (✕ in the menu) only count after a release */
  private mask = 63;
  paused = false;
  onPause: () => void = () => {};

  constructor(
    hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = new Sim(opts.level);
    this.view = new LevelView(opts.level);
    this.view.scene.add(this.spidi.group);
    const p = this.sim.players[0];
    this.prev = snap(p);
    this.cam = new FollowCamera(this.target(p.pos, p.yaw, p));

    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = 2;
    this.view.scene.add(this.blob);

    this.hud = document.createElement('div');
    this.hud.className = 'hud run-hud';
    setHtml(this.hud, html`
      <div class="hud-tl"><div class="hud-level">${opts.level.name}</div><div class="hud-time" data-h="time">0:00.0</div></div>
      <div class="hud-hint">${opts.debug ? 'Debug: F1 Freiflug · ' : ''}Esc / Start: Pause</div>`);
    this.timeEl = this.hud.querySelector<HTMLElement>('[data-h="time"]')!;
    hudLayer.appendChild(this.hud);
    if (opts.debug) this.debug = new DebugOverlay(hudLayer, this);
  }

  private target(pos: Vec3, yaw: number, p: PlayerState): FollowTarget {
    return { pos, yaw, vel: p.vel, grounded: p.grounded };
  }

  start() {
    input.inGame = true;
    input.pointerTarget = renderer.domElement;
    input.clearPressed();
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Continues after the pause menu. */
  resume() {
    this.paused = false;
    this.mask = 63;
    this.last = performance.now();
    input.clearPressed();
  }

  /** Starts the level again from the spawn. */
  restart() {
    // a fresh simulation is the simplest and most reliable reset
    const fresh = new Sim(this.opts.level, 1, this.sim.tuning);
    this.sim.dispose();
    this.sim = fresh;
    const p = fresh.players[0];
    this.prev = snap(p);
    this.cam.snap(this.target(p.pos, p.yaw, p));
    this.acc = 0;
    this.debug?.simChanged();
  }

  private frame(dt: number) {
    this.debug?.frame(dt);
    if (this.paused) {
      this.render(0);
      return;
    }
    const c = input.controls(0, dt);
    if (c.pause) {
      this.onPause();
      return;
    }
    if (this.debug && input.consume(['F1'])) {
      this.freeCam = !this.freeCam;
      this.freeYaw = this.cam.yaw;
      this.freePitch = -this.cam.pitch;
    }
    this.mask &= c.held;
    const sim = this.sim;
    const p = sim.players[0];
    let events = 0;
    let first = true;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = snap(p);
      const free = this.freeCam;
      const w = free ? { x: 0, z: 0 } : stickToWorld(c.moveX, c.moveY, this.cam.yaw);
      const buttons = free ? 0 : (c.held | (first ? c.tapped : 0)) & ~this.mask;
      sim.step([makeInput(w.x, w.z, buttons)]);
      if (first) input.tickDone();
      first = false;
      events |= p.events;
      if (p.events & EV.respawn) this.prev = snap(p);
    }
    this.sound(events, p);

    const alpha = this.acc / DT;
    const pos = {
      x: this.prev.pos.x + (p.pos.x - this.prev.pos.x) * alpha,
      y: this.prev.pos.y + (p.pos.y - this.prev.pos.y) * alpha,
      z: this.prev.pos.z + (p.pos.z - this.prev.pos.z) * alpha,
    };
    const yaw = this.prev.yaw + angleDiff(this.prev.yaw, p.yaw) * alpha;
    if (events & EV.respawn) this.cam.snap(this.target(pos, yaw, p));

    const pose: SpidiPose = {
      mode: p.mode, modeTicks: p.modeTicks, speed: Math.hypot(p.vel.x, p.vel.z), vy: p.vel.y, grounded: p.grounded,
      chain: p.chain, events, rollTicks: ticks(sim.tuning.rollMs),
    };
    this.spidi.update(dt, pos, yaw, pose);
    this.placeBlob(pos);
    if (this.freeCam) this.flyFree(dt, c.camX, c.camY);
    else this.cam.update(dt, this.target(pos, yaw, p), { camX: c.camX, camY: c.camY, behind: c.camBehind }, (from, dir, max) => sim.rayDistance(from, dir, max));
    this.timeEl.textContent = formatTime(sim.time);
    this.render(alpha);
  }

  private render(alpha: number) {
    const t = (this.sim.tick - 1 + alpha) * DT;
    const p = this.sim.players[0];
    this.view.update(Math.max(0, t), p.pos);
    if (!this.freeCam) {
      const c = this.cam.position;
      this.camera.position.set(c.x, c.y, c.z);
      this.camera.lookAt(this.cam.focus.x, this.cam.focus.y, this.cam.focus.z);
    }
    renderViewports(this.view.scene, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
  }

  /** The blob shadow lies on the ground straight below Spidi and shrinks with the height. */
  private placeBlob(pos: Vec3) {
    const from = { x: pos.x, y: pos.y + 0.3, z: pos.z };
    const d = this.sim.groundDistance(from, 40);
    if (d === null) {
      this.blob.visible = false;
      return;
    }
    const groundY = from.y - d;
    const h = Math.max(0, pos.y - groundY);
    const s = 0.95 * (1 - Math.min(0.55, h / 14));
    this.blob.visible = true;
    this.blob.position.set(pos.x, groundY + 0.015, pos.z);
    this.blob.scale.set(s, s, 1);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 1 - Math.min(0.5, h / 20);
  }

  private flyFree(dt: number, camX: number, camY: number) {
    this.freeYaw -= camX;
    this.freePitch = Math.max(-1.5, Math.min(1.5, this.freePitch + camY));
    const k = (codes: string[]) => (input.isDown(codes) ? 1 : 0);
    const speed = 12 * dt * (input.isDown(KEYS.roll) ? 3 : 1);
    const f = { x: -Math.sin(this.freeYaw) * Math.cos(this.freePitch), y: Math.sin(this.freePitch), z: -Math.cos(this.freeYaw) * Math.cos(this.freePitch) };
    const r = { x: Math.cos(this.freeYaw), z: -Math.sin(this.freeYaw) };
    const fw = k(KEYS.up) - k(KEYS.down), side = k(KEYS.right) - k(KEYS.left), up = k(KEYS.jump) - k(KEYS.stomp);
    const cp = this.camera.position;
    cp.x += (f.x * fw + r.x * side) * speed;
    cp.y += (f.y * fw + up) * speed;
    cp.z += (f.z * fw + r.z * side) * speed;
    this.camera.lookAt(cp.x + f.x, cp.y + f.y, cp.z + f.z);
  }

  private sound(ev: number, p: PlayerState) {
    if (ev & (EV.jump | EV.doubleJump | EV.tripleJump)) audio.jump(p.chain || 1);
    if (ev & EV.land) audio.land();
    if (ev & EV.poundStart) audio.poundStart();
    if (ev & EV.poundLand) audio.pound();
    if (ev & EV.roll) audio.roll();
    if (ev & EV.dive) audio.dive();
    if (ev & EV.respawn) audio.respawn();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    input.inGame = false;
    input.releasePointer();
    input.pointerTarget = null;
    this.debug?.dispose();
    this.hud.remove();
    this.spidi.dispose();
    this.view.dispose();
    this.sim.dispose();
  }
}

export function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}
