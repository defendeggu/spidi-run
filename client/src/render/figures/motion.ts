import * as THREE from 'three';
import { EV, PLAYER_HEIGHT, type PlayerMode } from '@spidi/shared';

/** What a figure shows, taken from the player state of the simulation. */
export interface SpidiPose {
  mode: PlayerMode;
  modeTicks: number;
  /** horizontal speed (m/s) */
  speed: number;
  vy: number;
  grounded: boolean;
  chain: number;
  events: number;
  /** length of a roll in ticks (from the tuning) */
  rollTicks: number;
  /** remaining ticks of the slash / spin, the shield is up, blinking after a hit */
  attackTicks?: number;
  attackLen?: number;
  spinTicks?: number;
  shield?: boolean;
  invuln?: number;
  /** the level is done: arms up */
  cheer?: boolean;
  /** running backwards (arcade steering) */
  reverse?: boolean;
}

/** A playable figure. All of them share the capsule of the simulation, they only look different. */
export interface Figure {
  readonly group: THREE.Group;
  /** Places and animates the figure for a frame. */
  update(dt: number, pos: { x: number; y: number; z: number }, yaw: number, s: SpidiPose): void;
  dispose(): void;
}

/** height of the point flips and rolls turn around */
export const PIVOT = PLAYER_HEIGHT * 0.45;

/** how strongly jump, landing and ground pound squeeze the figure (1 = not at all) */
export interface Bounce {
  jump: number;
  land: number;
  pound: number;
}

/** Movement of the whole body that all figures share: place, blinking, squash, leaning, salto, roll, dive, spin. */
export class Motion {
  readonly group = new THREE.Group();
  /** turns around the middle of the body; the figure hangs in it, shifted down by PIVOT */
  readonly pivot = new THREE.Group();
  time = 0;
  private squash = 1;
  private squashVel = 0;
  private spin = 0;
  private lean = 0;
  private lastYaw: number | null = null;

  constructor(private bounce: Bounce) {
    this.pivot.position.y = PIVOT;
    this.group.add(this.pivot);
  }

  update(dt: number, pos: { x: number; y: number; z: number }, yaw: number, s: SpidiPose) {
    this.time += dt;
    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.rotation.y = yaw;
    // blinking while invulnerable after a hit
    this.group.visible = !(s.invuln && s.invuln > 0 && Math.floor(this.time * 14) % 2 === 0);

    // squash & stretch: kicked by events, springs back to 1
    if (s.events & (EV.jump | EV.doubleJump | EV.tripleJump)) this.squash = this.bounce.jump;
    if (s.events & EV.land) this.squash = this.bounce.land;
    if (s.events & EV.poundLand) this.squash = this.bounce.pound;
    const k = 180, damp = 16;
    this.squashVel += ((1 - this.squash) * k - this.squashVel * damp) * Math.min(dt, 0.03);
    this.squash += this.squashVel * Math.min(dt, 0.03);
    const sq = THREE.MathUtils.clamp(this.squash, 0.5, 1.4);
    this.pivot.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    // the feet stay on the ground while the body is squeezed
    this.pivot.position.y = PIVOT * (s.grounded ? sq : 1);

    // leans into a bend like on skis
    const turn = this.lastYaw === null || dt <= 0 ? 0 : Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / dt;
    this.lastYaw = yaw;
    const want = s.grounded && s.mode === 'run' ? THREE.MathUtils.clamp(turn * s.speed * 0.012, -0.32, 0.32) : 0;
    this.lean += (want - this.lean) * (1 - Math.exp(-9 * dt));

    // whole-body rotations of the special moves
    let pitch = 0;
    const ticks = s.modeTicks;
    if (s.mode === 'jump' && s.chain === 3) pitch = -Math.min(1, ticks / 40) * Math.PI * 2; // salto
    if (s.mode === 'roll') pitch = -Math.min(1, ticks / s.rollTicks) * Math.PI * 2;
    if (s.mode === 'dive') pitch = -Math.PI * THREE.MathUtils.clamp(0.44 - s.vy * 0.025, 0.36, 0.6);
    // sways in the bubble
    const sway = s.mode === 'bubble' ? Math.sin(this.time * 2.6) * 0.3 : 0;
    if (s.mode === 'groundPound') this.spin += dt * 30 * (ticks < 12 ? 1 : 0); // spin while hanging in the air, then drop
    else if (s.spinTicks) this.spin += dt * 26;
    else this.spin = 0;
    this.pivot.rotation.set(pitch + sway * 0.6, this.spin, this.lean + sway);
  }
}

/** Remembers what has to be freed together with a figure. */
export class Owned {
  private list: { dispose(): void }[] = [];
  keep = <T extends { dispose(): void }>(x: T) => {
    this.list.push(x);
    return x;
  };
  dispose() {
    for (const o of this.list) o.dispose();
  }
}
