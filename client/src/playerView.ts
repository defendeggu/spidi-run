import * as THREE from 'three';
import { angleDiff, EV, makeInput, makeSteerInput, stickToWorld, ticks, type LevelDef, type PlayerInput, type PlayerState, type Extras, type Sim, type StarId, type Vec3 } from '@spidi/shared';
import { audio } from './audio/audio';
import { FollowCamera, type FollowTarget } from './camera/followCamera';
import type { Controls } from './input/input';
import { BubbleView, GuideArrow } from './render/assist';
import { figureById } from './render/figures';
import type { Figure, SpidiPose } from './render/figures/motion';
import { blobTexture } from './render/textures';
import type { Viewport } from './renderer';
import { Hud } from './ui/hud';

/** Snapshot of a player for interpolating between two ticks. */
interface Snap {
  pos: Vec3;
  yaw: number;
}

const snap = (p: PlayerState): Snap => ({ pos: { ...p.pos }, yaw: p.yaw });

/** all six game buttons */
const ALL_BUTTONS = 63;
/** the offer of the bubble appears when the partner is this far away (m) */
const PARTNER_FAR = 18;

export interface PlayerViewOptions {
  level: LevelDef;
  before: readonly StarId[];
  /** id of the figure */
  figure: string;
  /** colour of the profile */
  color?: string;
  /** what Spidi wears from the other Spidi games */
  extras?: Extras;
  /** Burghof: all collected stars */
  total?: number;
  hint: string;
  /** button that calls the bubble to the partner (split screen) */
  bubbleButton?: string;
}

/** Everything one player sees and hears: figure, camera, HUD, blob shadow, bubble and arrow. */
export class PlayerView {
  readonly figure: Figure;
  readonly cam: FollowCamera;
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.15, 1100);
  readonly hud: Hud;
  /** interpolated place of the figure */
  pos: Vec3;
  /** EV bits since the last frame */
  events = 0;
  private yaw: number;
  private blob: THREE.Mesh;
  private bubble = new BubbleView();
  private arrow: GuideArrow;
  private prev: Snap;
  /** buttons held when the game started or resumed (✕ in the menu) only count after a release */
  private mask = ALL_BUTTONS;
  private layer: HTMLElement;

  constructor(
    private scene: THREE.Scene,
    hudLayer: HTMLElement,
    private sim: Sim,
    readonly index: number,
    readonly count: number,
    private opts: PlayerViewOptions,
  ) {
    const p = sim.players[index];
    this.figure = figureById(opts.figure).make(index, opts.color, opts.extras);
    this.prev = snap(p);
    this.pos = { ...p.pos };
    this.yaw = p.yaw;
    this.cam = new FollowCamera(this.target(p));
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = 2;
    // layer 0 is for everybody, 1 + index only for this camera
    this.arrow = new GuideArrow(1 + index);
    this.camera.layers.enable(1 + index);
    scene.add(this.figure.group, this.blob, this.bubble.mesh, this.arrow.group);

    if (count > 1) {
      this.layer = document.createElement('div');
      this.layer.className = 'hud-view';
      this.layer.style.top = `${(index / count) * 100}%`;
      this.layer.style.height = `${100 / count}%`;
      hudLayer.appendChild(this.layer);
    } else this.layer = hudLayer;
    this.hud = new Hud(this.layer, opts.level, opts.hint, opts.before, index, opts.total);
    this.hud.root.classList.toggle('compact', count > 1);
  }

  get player() {
    return this.sim.players[this.index];
  }

  private target(p: PlayerState): FollowTarget {
    // in the bubble the camera follows as on the ground, otherwise it would lag behind vertically
    return { pos: this.pos, yaw: this.yaw, vel: p.vel, grounded: p.grounded || p.mode === 'bubble' };
  }

  /** The game created a new simulation (restart). */
  reset(sim: Sim) {
    this.sim = sim;
    const p = this.player;
    this.prev = snap(p);
    this.pos = { ...p.pos };
    this.yaw = p.yaw;
    this.events = 0;
    this.cam.snap(this.target(p));
  }

  /** Buttons still held from the menu do not count until they are let go of. */
  holdOff() {
    this.mask = ALL_BUTTONS;
  }

  released(held: number) {
    this.mask &= held;
  }

  /** Input for the next tick; `first` = first tick of this frame (short taps count once). */
  input(c: Controls, first: boolean, arcade: boolean, still: boolean): PlayerInput {
    this.prev = snap(this.player);
    if (still) return arcade ? makeSteerInput(0, 0) : makeInput(0, 0);
    const buttons = (c.held | (first ? c.tapped : 0)) & ~this.mask;
    if (arcade) return makeSteerInput(c.moveX, c.moveY, buttons);
    const w = stickToWorld(c.moveX, c.moveY, this.cam.yaw);
    return makeInput(w.x, w.z, buttons);
  }

  afterTick() {
    const p = this.player;
    this.events |= p.events;
    // no gliding across the level
    if (p.events & EV.respawn) this.prev = snap(p);
  }

  /** Moves everything to the state `alpha` between the last two ticks. `controls` null: free camera. */
  frame(dt: number, alpha: number, controls: Controls | null, cheer: boolean) {
    const { sim, events } = this;
    this.events = 0;
    const p = this.player;
    const a = this.prev.pos, b = p.pos;
    this.pos = { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha, z: a.z + (b.z - a.z) * alpha };
    this.yaw = this.prev.yaw + angleDiff(this.prev.yaw, p.yaw) * alpha;
    this.sound(events, p);
    if (events & EV.respawn) this.cam.snap(this.target(p));

    const pose: SpidiPose = {
      mode: p.mode, modeTicks: p.modeTicks, speed: Math.hypot(p.vel.x, p.vel.z), vy: p.vel.y, grounded: p.grounded,
      chain: p.chain, events, rollTicks: ticks(sim.tuning.rollMs),
      attackTicks: p.attackTicks, attackLen: ticks(sim.tuning.attackMs), spinTicks: p.spinTicks, shield: p.shield, invuln: p.mode === 'bubble' ? 0 : p.invuln, cheer,
      reverse: p.vel.x * -Math.sin(p.yaw) + p.vel.z * -Math.cos(p.yaw) < -0.3,
    };
    this.figure.update(dt, this.pos, this.yaw, pose);
    this.bubble.update(dt, this.pos, p.mode === 'bubble');
    this.arrow.update(dt, this.pos, p.assist && p.mode !== 'bubble' ? sim.guide(this.index) : null);
    this.placeBlob();
    if (controls) this.cam.update(dt, this.target(p), { camX: controls.camX, camY: controls.camY, behind: controls.camBehind }, (from, dir, max) => sim.rayDistance(from, dir, max));
    this.offerBubble(p);
  }

  /** Split screen: the hint names the button of the bubble while the partner is far away. */
  private offerBubble(p: PlayerState) {
    if (!this.opts.bubbleButton) return;
    const mate = this.sim.players.find((_, i) => i !== this.index);
    const far = !!mate && p.mode !== 'bubble' && !this.sim.run.finished && Math.hypot(mate.pos.x - p.pos.x, mate.pos.y - p.pos.y, mate.pos.z - p.pos.z) > PARTNER_FAR;
    this.hud.hint(far ? `${this.opts.bubbleButton}: in der Blase zum anderen` : this.opts.hint, far);
  }

  /** The view of this player, `shake` = strength of the camera shake (m). */
  viewport(shake: number, freeCam: boolean, prepare: () => void): Viewport {
    if (!freeCam) {
      const c = this.cam.position, t = this.sim.tick;
      this.camera.position.set(c.x + Math.sin(t * 1.7) * shake, c.y + Math.sin(t * 2.3) * shake, c.z);
      this.camera.lookAt(this.cam.focus.x, this.cam.focus.y, this.cam.focus.z);
    }
    return { camera: this.camera, rect: [0, this.index / this.count, 1, 1 / this.count], prepare };
  }

  /** The blob shadow lies on the ground straight below the figure and shrinks with the height. */
  private placeBlob() {
    const { pos } = this;
    const from = { x: pos.x, y: pos.y + 0.3, z: pos.z };
    const d = this.sim.groundDistance(from, 40, this.index);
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
    if (ev & EV.bubble) audio.bubble();
    if (ev & EV.bubblePop) audio.bubblePop();
  }

  dispose() {
    this.scene.remove(this.figure.group, this.blob, this.bubble.mesh, this.arrow.group);
    this.hud.dispose();
    if (this.count > 1) this.layer.remove();
    this.figure.dispose();
    this.bubble.dispose();
    this.arrow.dispose();
    this.blob.geometry.dispose();
    (this.blob.material as THREE.Material).dispose();
  }
}
