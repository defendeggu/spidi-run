import * as THREE from 'three';
import { angleDiff, DT, EV, GEV, makeInput, makeSteerInput, Sim, STAR_NAMES, stickToWorld, ticks, type LevelDef, type PlayerState, type StarId, type Vec3 } from '@spidi/shared';
import { audio } from './audio/audio';
import { FollowCamera, type FollowTarget } from './camera/followCamera';
import { input, KEYS } from './input/input';
import { renderer, renderViewports } from './renderer';
import { LevelView } from './render/levelView';
import { figureById } from './render/figures';
import type { Figure, SpidiPose } from './render/figures/motion';
import { EntityView } from './render/entities';
import { blobTexture } from './render/textures';
import { DebugOverlay } from './ui/debug';
import { Hud } from './ui/hud';

export type GameMode = 'adventure' | 'timetrial';

export interface GameOptions {
  level: LevelDef;
  /** `?debug=1`: overlay with tuning sliders, collision shapes and free camera */
  debug: boolean;
  mode: GameMode;
  /** stars of this level collected in earlier runs */
  before: readonly StarId[];
  /** id of the chosen figure */
  figure: string;
}

/** What the result screen shows. */
export interface RunResult {
  level: LevelDef;
  mode: GameMode;
  timeMs: number;
  /** time to the first star (board level:<id>:any) */
  firstStarMs: number;
  coins: number;
  redCoins: number;
  stars: StarId[];
  hits: number;
}

/** after the goal Spidi cheers this long before the result screen comes (s) */
const CHEER_TIME = 2.2;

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
  private spidi: Figure;
  private cam: FollowCamera;
  private camera = new THREE.PerspectiveCamera(55, 1, 0.15, 1100);
  private blob: THREE.Mesh;
  private prev: Snap;
  private acc = 0;
  private raf = 0;
  private last = 0;
  private hud: Hud;
  private entities: EntityView;
  private shake = 0;
  private cheer = -1;
  private debug: DebugOverlay | null = null;
  /** free-fly camera of the debug overlay (F1) */
  private freeCam = false;
  private freeYaw = 0;
  private freePitch = 0;
  /** buttons held when the game started or resumed (✕ in the menu) only count after a release */
  private mask = 63;
  paused = false;
  onPause: () => void = () => {};
  onFinish: (r: RunResult) => void = () => {};

  constructor(
    hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = new Sim(opts.level);
    this.view = new LevelView(opts.level);
    this.spidi = figureById(opts.figure).make();
    this.view.scene.add(this.spidi.group);
    this.entities = new EntityView(this.sim, opts.before);
    this.view.scene.add(this.entities.group);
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

    this.hud = new Hud(hudLayer, opts.level, `${opts.debug ? 'Debug: F1 Freiflug · ' : ''}Esc / Start: Pause`, opts.before);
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
    const fresh = new Sim(this.opts.level, 1, this.sim.tuning, this.sim.enemyTuning);
    fresh.invincible = this.sim.invincible;
    this.sim.dispose();
    this.sim = fresh;
    this.view.scene.remove(this.entities.group);
    this.entities.dispose();
    this.entities = new EntityView(fresh, this.opts.before);
    this.view.scene.add(this.entities.group);
    this.cheer = -1;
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
    let events = 0, worldEvents = 0;
    let first = true;
    const arcade = input.prefs.steering === 'arcade';
    this.cam.chase = arcade;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = snap(p);
      const free = this.freeCam;
      // after the goal Spidi stands still and cheers
      const still = free || sim.run.finished;
      const buttons = still ? 0 : (c.held | (first ? c.tapped : 0)) & ~this.mask;
      if (arcade) {
        sim.step([still ? makeSteerInput(0, 0) : makeSteerInput(c.moveX, c.moveY, buttons)]);
      } else {
        const w = still ? { x: 0, z: 0 } : stickToWorld(c.moveX, c.moveY, this.cam.yaw);
        sim.step([makeInput(w.x, w.z, buttons)]);
      }
      if (first) input.tickDone();
      first = false;
      events |= p.events;
      worldEvents |= sim.events;
      if (p.events & EV.respawn) this.prev = snap(p);
    }
    this.sound(events, p);
    this.worldEvents(worldEvents, dt);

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
      attackTicks: p.attackTicks, attackLen: ticks(sim.tuning.attackMs), spinTicks: p.spinTicks, shield: p.shield, invuln: p.invuln, cheer: this.cheer >= 0,
      reverse: p.vel.x * -Math.sin(p.yaw) + p.vel.z * -Math.cos(p.yaw) < -0.3,
    };
    this.spidi.update(dt, pos, yaw, pose);
    this.placeBlob(pos);
    if (this.freeCam) this.flyFree(dt, c.camX, c.camY);
    else this.cam.update(dt, this.target(pos, yaw, p), { camX: c.camX, camY: c.camY, behind: c.camBehind }, (from, dir, max) => sim.rayDistance(from, dir, max));
    this.entities.update(dt);
    this.hud.update(sim, formatTime(sim.runMs / 1000), performance.now());
    this.render(alpha);
    if (this.cheer >= 0 && (this.cheer += dt) > CHEER_TIME) {
      this.cheer = -1;
      this.paused = true;
      this.onFinish(this.result());
    }
  }

  result(): RunResult {
    const r = this.sim.run;
    return {
      level: this.opts.level, mode: this.opts.mode, timeMs: this.sim.runMs, firstStarMs: Math.round(r.firstStarTick * DT * 1000),
      coins: r.coins, redCoins: r.redCoins, stars: [...r.stars], hits: r.hits,
    };
  }

  /** Sounds, messages and camera shake of the world events. */
  private worldEvents(ev: number, dt: number) {
    const now = performance.now();
    const run = this.sim.run;
    if (ev & GEV.coin) audio.coin();
    if (ev & GEV.redCoin) {
      audio.redCoin();
      this.hud.message(`Rote Münze ${run.redCoins} / 8`, now, 1.4);
    }
    if (ev & GEV.redStar) this.hud.message('Alle roten Münzen! Ein Stern ist erschienen.', now, 3);
    if (ev & GEV.heart || ev & GEV.heal) audio.heart();
    if (ev & GEV.checkpoint) {
      audio.checkpoint();
      this.hud.message('Checkpoint!', now);
    }
    if (ev & GEV.crate) audio.crate();
    if (ev & GEV.enemyDown) audio.enemyDown();
    if (ev & GEV.reflect) audio.reflect();
    if (ev & GEV.shoot) audio.shoot();
    if (ev & GEV.slam) {
      audio.slam();
      this.shake = 0.45;
    }
    if (ev & GEV.bossHit) {
      audio.bossHit();
      const hp = this.sim.boss?.hp ?? 0;
      if (hp > 0) this.hud.message(hp === 1 ? 'Noch ein Treffer!' : `Treffer! Noch ${hp}.`, now);
    }
    if (ev & GEV.bossDown) this.hud.message('König Wackler ist besiegt! Hol dir den Stern.', now, 3);
    if (ev & GEV.ko) {
      audio.ko();
      this.hud.message(run.checkpoint >= 0 ? 'Zurück zum Checkpoint' : 'Nochmal von vorn', now);
    }
    if (ev & GEV.star) {
      const id = run.stars[run.stars.length - 1];
      if (ev & GEV.finish) {
        audio.finish();
        this.cheer = 0;
      } else audio.star();
      this.hud.message(`★ ${STAR_NAMES[id]}`, now, 2.6);
    }
    this.shake = Math.max(0, this.shake - dt);
  }

  private render(alpha: number) {
    const t = (this.sim.tick - 1 + alpha) * DT;
    const p = this.sim.players[0];
    this.view.update(Math.max(0, t), p.pos);
    if (!this.freeCam) {
      const c = this.cam.position;
      const k = this.shake * 0.5;
      this.camera.position.set(c.x + Math.sin(this.sim.tick * 1.7) * k, c.y + Math.sin(this.sim.tick * 2.3) * k, c.z);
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
    if (ev & EV.hurt) audio.hurt();
    if (ev & EV.attack) audio.attack();
    if (ev & EV.spin) audio.spin();
    if (ev & EV.spring) audio.spring();
    if (ev & EV.bounce) audio.jump(2);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    input.inGame = false;
    input.releasePointer();
    input.pointerTarget = null;
    this.debug?.dispose();
    this.hud.dispose();
    this.entities.dispose();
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
