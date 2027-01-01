import { BOSS_NAMES, countStars, DT, enemyTuningDefaults, EV, GEV, isOpen, maxHealth, Sim, STAR_NAMES, tuningDefaults, type Extras, type LevelDef, type Profile, type StarId } from '@spidi/shared';
import { audio } from './audio/audio';
import { bubbleButton, SOLO_SLOT, slotsFor, type Device } from './input/devices';
import { input, KEYS, padKindAt, type Controls } from './input/input';
import { PlayerView } from './playerView';
import { renderer, renderViewports, setRenderScale, targetFps } from './renderer';
import { LevelView } from './render/levelView';
import { EntityView } from './render/entities';
import { HubView } from './render/hub';
import { RenderScale } from './render/renderScale';
import { DebugOverlay } from './ui/debug';

export type GameMode = 'adventure' | 'timetrial';

export interface GameOptions {
  level: LevelDef;
  /** `?debug=1`: overlay with tuning sliders, collision shapes and free camera */
  debug: boolean;
  mode: GameMode;
  /** stars of this level collected in earlier runs */
  before: readonly StarId[];
  /** all collected stars: they open the portals of the Burghof */
  stars: Profile['stars'];
  /** one player, or two in split screen */
  players: PlayerSetup[];
}

export interface PlayerSetup {
  /** id of the chosen figure */
  figure: string;
  assist: boolean;
  color?: string;
  /** what Spidi wears from the other Spidi games */
  extras?: Extras;
  /** split screen: what this player plays with */
  device?: Device;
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
  players: number;
  /** somebody used the assist mode: the time counts for a board of its own */
  assist: boolean;
}

/** after the goal Spidi cheers this long before the result screen comes (s) */
const CHEER_TIME = 2.2;
/** the light of a portal closes around Spidi for this long (s) */
const PORTAL_TIME = 0.55;

/**
 * A running level: the simulation at a fixed 60 Hz, rendering in between with interpolation,
 * the follow camera, HUD, sounds and (optionally) the debug overlay.
 */
export class Game {
  sim: Sim;
  readonly view: LevelView;
  readonly players: PlayerView[];
  /** lowers the resolution while the frame rate is too low */
  readonly renderScale = new RenderScale(targetFps);
  private acc = 0;
  private raf = 0;
  private last = 0;
  private entities: EntityView;
  private hub: HubView | null = null;
  /** seconds since somebody went through a portal, −1 = nobody */
  private leaving = -1;
  private shake = 0;
  private cheer = -1;
  private debug: DebugOverlay | null = null;
  /** free-fly camera of the debug overlay (F1) */
  private freeCam = false;
  private freeYaw = 0;
  private freePitch = 0;
  paused = false;
  onPause: () => void = () => {};
  onFinish: (r: RunResult) => void = () => {};
  /** somebody went through a portal of the Burghof */
  onPortal: (levelId: string) => void = () => {};

  constructor(
    private hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = this.newSim();
    this.view = new LevelView(opts.level);
    this.entities = new EntityView(this.sim, opts.before);
    this.view.scene.add(this.entities.group);
    if (opts.level.kind === 'hub') {
      this.hub = new HubView(this.sim, opts.stars);
      this.view.scene.add(this.hub.group);
    }
    const total = this.hub ? countStars(opts.stars) : undefined;
    const devices = opts.players.flatMap((p) => p.device ?? []);
    const split = opts.players.length > 1;
    input.setSlots(split ? slotsFor(devices) : [SOLO_SLOT]);
    this.players = opts.players.map((setup, i) => {
      const hint = i > 0 ? '' : `${opts.debug ? 'Debug: F1 Freiflug · ' : ''}Esc / Start: Pause`;
      const d = setup.device;
      const button = split && d ? bubbleButton(d, d === 'pad0' || d === 'pad1' ? padKindAt(Number(d.slice(3))) : null) : undefined;
      return new PlayerView(this.view.scene, hudLayer, this.sim, i, opts.players.length, { level: opts.level, before: opts.before, figure: setup.figure, color: setup.color, extras: setup.extras, total, hint, bubbleButton: button });
    });
    if (opts.debug) this.debug = new DebugOverlay(hudLayer, this);
  }

  private newSim(tuning = tuningDefaults(), enemyTuning = enemyTuningDefaults()) {
    const sim = new Sim(this.opts.level, this.opts.players.length, tuning, enemyTuning, this.opts.players.map((p) => p.assist));
    const { stars, debug } = this.opts;
    sim.setPortals((to) => ({ open: debug || isOpen(to, stars), done: !!stars[to]?.some((s) => s === 'goal' || s === 'boss') }));
    return sim;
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
    for (const v of this.players) v.holdOff();
    this.last = performance.now();
    input.clearPressed();
  }

  /** Starts the level again from the spawn. */
  restart() {
    // a fresh simulation is the simplest and most reliable reset
    const fresh = this.newSim(this.sim.tuning, this.sim.enemyTuning);
    fresh.invincible = this.sim.invincible;
    this.sim.dispose();
    this.sim = fresh;
    this.view.scene.remove(this.entities.group);
    this.entities.dispose();
    this.entities = new EntityView(fresh, this.opts.before);
    this.view.scene.add(this.entities.group);
    this.cheer = -1;
    this.leaving = -1;
    this.hudLayer.classList.remove('leaving');
    for (const v of this.players) v.reset(fresh);
    this.acc = 0;
    this.debug?.simChanged();
  }

  private frame(dt: number) {
    this.debug?.frame(dt);
    const scale = this.renderScale.frame(dt);
    if (scale !== null) setRenderScale(scale);
    if (this.paused) {
      this.render(0);
      return;
    }
    const controls = this.players.map((v) => input.controls(v.index, dt));
    if (controls.some((c) => c.pause)) {
      this.onPause();
      return;
    }
    if (this.debug && input.consume(['F1'])) {
      this.freeCam = !this.freeCam;
      this.freeYaw = this.players[0].cam.yaw;
      this.freePitch = -this.players[0].cam.pitch;
    }
    const { sim } = this;
    const arcade = input.prefs.steering === 'arcade';
    this.players.forEach((v, i) => {
      v.released(controls[i].held);
      v.cam.chase = arcade;
    });
    let worldEvents = 0;
    let first = true;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      // after the goal everybody stands still and cheers
      const still = this.freeCam || sim.run.finished || !!sim.run.portal;
      sim.step(this.players.map((v, i) => v.input(controls[i], first, arcade, still)));
      if (first) input.tickDone();
      first = false;
      worldEvents |= sim.events;
      for (const v of this.players) v.afterTick();
    }
    this.worldEvents(worldEvents, dt);
    const alpha = this.acc / DT;
    this.players.forEach((v, i) => v.frame(dt, alpha, this.freeCam && i === 0 ? null : controls[i], this.cheer >= 0));
    if (this.freeCam) this.flyFree(dt, controls[0]);
    this.entities.update(dt);
    this.hub?.update(dt);
    for (const v of this.players) v.hud.update(sim, formatTime(sim.runMs / 1000), performance.now());
    this.render(alpha);
    if (this.cheer >= 0 && (this.cheer += dt) > CHEER_TIME) {
      this.cheer = -1;
      this.paused = true;
      this.onFinish(this.result());
    }
    if (this.leaving >= 0 && (this.leaving += dt) > PORTAL_TIME) {
      this.leaving = -1;
      this.paused = true;
      this.onPortal(this.sim.run.portal!);
    }
  }

  /** Switches the assist mode of a player on or off (pause menu of the Burghof). */
  setAssist(player: number, on: boolean) {
    this.opts.players[player].assist = this.sim.players[player].assist = on;
    this.sim.players[player].health = maxHealth(this.sim.players[player], this.sim.tuning);
  }

  result(): RunResult {
    const r = this.sim.run;
    return {
      level: this.opts.level, mode: this.opts.mode, timeMs: this.sim.runMs, firstStarMs: Math.round(r.firstStarTick * DT * 1000),
      coins: r.coins, redCoins: r.redCoins, stars: [...r.stars], hits: r.hits,
      players: this.players.length, assist: this.sim.assisted,
    };
  }

  private message(text: string, seconds?: number) {
    for (const v of this.players) v.hud.message(text, performance.now(), seconds);
  }

  /** Sounds, messages and camera shake of the world events. */
  private worldEvents(ev: number, dt: number) {
    const run = this.sim.run;
    if (ev & GEV.coin) audio.coin();
    if (ev & GEV.redCoin) {
      audio.redCoin();
      this.message(`Rote Münze ${run.redCoins} / 8`, 1.4);
    }
    if (ev & GEV.redStar) this.message('Alle roten Münzen! Ein Stern ist erschienen.', 3);
    if (ev & GEV.heart || ev & GEV.heal) audio.heart();
    if (ev & GEV.checkpoint) {
      audio.checkpoint();
      this.message('Checkpoint!');
    }
    if (ev & GEV.portal) {
      audio.portal();
      this.leaving = 0;
      this.hudLayer.classList.add('leaving');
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
      if (hp > 0) this.message(hp === 1 ? 'Noch ein Treffer!' : `Treffer! Noch ${hp}.`);
    }
    if (ev & GEV.bossDown) this.message(`${BOSS_NAMES[this.sim.boss!.kind]} ist besiegt! Hol dir den Stern.`, 3);
    if (ev & GEV.ko) {
      audio.ko();
      const text = run.checkpoint >= 0 ? 'Zurück zum Checkpoint' : 'Nochmal von vorn';
      for (const v of this.players) if (v.events & EV.respawn) v.hud.message(text, performance.now());
    }
    if (ev & GEV.star) {
      const id = run.stars[run.stars.length - 1];
      if (ev & GEV.finish) {
        audio.finish();
        this.cheer = 0;
      } else audio.star();
      this.message(`★ ${STAR_NAMES[id]}`, 2.6);
    }
    this.shake = Math.max(0, this.shake - dt);
  }

  private render(alpha: number) {
    const t = Math.max(0, (this.sim.tick - 1 + alpha) * DT);
    const shake = this.shake * 0.5;
    this.view.city?.update(t, this.players.map((v) => v.pos));
    // sky and shadows are set up around the player of each view
    renderViewports(this.view.scene, this.players.map((v, i) => v.viewport(shake, this.freeCam && i === 0, () => this.view.update(t, v.pos))));
  }

  private flyFree(dt: number, { camX, camY }: Controls) {
    this.freeYaw -= camX;
    this.freePitch = Math.max(-1.5, Math.min(1.5, this.freePitch + camY));
    const k = (codes: string[]) => (input.isDown(codes) ? 1 : 0);
    const speed = 12 * dt * (input.isDown(KEYS.roll) ? 3 : 1);
    const f = { x: -Math.sin(this.freeYaw) * Math.cos(this.freePitch), y: Math.sin(this.freePitch), z: -Math.cos(this.freeYaw) * Math.cos(this.freePitch) };
    const r = { x: Math.cos(this.freeYaw), z: -Math.sin(this.freeYaw) };
    const fw = k(KEYS.up) - k(KEYS.down), side = k(KEYS.right) - k(KEYS.left), up = k(KEYS.jump) - k(KEYS.stomp);
    const camera = this.players[0].camera;
    const cp = camera.position;
    cp.x += (f.x * fw + r.x * side) * speed;
    cp.y += (f.y * fw + up) * speed;
    cp.z += (f.z * fw + r.z * side) * speed;
    camera.lookAt(cp.x + f.x, cp.y + f.y, cp.z + f.z);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    // the menu is drawn at full resolution again
    setRenderScale(1);
    input.inGame = false;
    input.releasePointer();
    input.pointerTarget = null;
    this.debug?.dispose();
    for (const v of this.players) v.dispose();
    input.setSlots([SOLO_SLOT]);
    this.entities.dispose();
    this.hub?.dispose();
    this.hudLayer.classList.remove('leaving');
    this.view.dispose();
    this.sim.dispose();
  }
}

export function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}
