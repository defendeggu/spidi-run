import * as THREE from 'three';
import { EV, PLAYER_HEIGHT, type PlayerMode } from '@spidi/shared';

/** Colour variants for players 1–4 (concept 3.1). */
export const SPIDI_COLORS = ['#e8433a', '#2f7fe0', '#3cb44b', '#f2b705'];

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
}

/**
 * Spidi as a procedural low-poly figure (a round body with eyes, hands and feet) until a Kenney
 * character is chosen (concept 14). The animation is procedural too: run cycle, squash & stretch,
 * salto on the triple jump, spin before the ground pound, roll and dive.
 */
export class SpidiModel {
  readonly group = new THREE.Group();
  private pivot = new THREE.Group();
  private body: THREE.Group;
  private feet: THREE.Mesh[] = [];
  private hands: THREE.Mesh[] = [];
  private phase = 0;
  private squash = 1;
  private squashVel = 0;
  private spin = 0;

  constructor(color = SPIDI_COLORS[0]) {
    const skin = new THREE.MeshLambertMaterial({ color });
    const belly = new THREE.MeshLambertMaterial({ color: '#ffe9d2' });
    const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const black = new THREE.MeshBasicMaterial({ color: '#111111' });
    const dark = new THREE.MeshLambertMaterial({ color: '#3a2a22' });
    const h = PLAYER_HEIGHT;

    // the pivot sits in the middle of the body: flips and rolls turn around it
    this.pivot.position.y = h * 0.45;
    this.group.add(this.pivot);
    this.body = new THREE.Group();
    this.pivot.add(this.body);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), skin);
    torso.scale.set(1, 1.08, 0.95);
    const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), belly);
    tummy.position.set(0, -0.2, -0.22);
    tummy.scale.set(1, 0.85, 0.6);
    this.body.add(torso, tummy);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), white);
      eye.position.set(side * 0.15, 0.14, -0.33);
      eye.scale.set(1, 1.25, 0.7);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), black);
      pupil.position.set(side * 0.15, 0.15, -0.42);
      this.body.add(eye, pupil);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), skin);
      hand.position.set(side * 0.45, -0.08, 0);
      this.body.add(hand);
      this.hands.push(hand);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), dark);
      foot.scale.set(1, 0.7, 1.4);
      foot.position.set(side * 0.17, -h * 0.45 + 0.08, -0.03);
      this.pivot.add(foot);
      this.feet.push(foot);
    }
    // a small antenna with a ball: Spidi's trademark
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.22, 6), dark);
    stalk.position.set(0, 0.52, 0.02);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshLambertMaterial({ color: '#ffd23f' }));
    ball.position.set(0, 0.64, 0.02);
    this.body.add(stalk, ball);

    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  /** Places and animates the figure for a frame. */
  update(dt: number, pos: { x: number; y: number; z: number }, yaw: number, s: SpidiPose) {
    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.rotation.y = yaw;

    // squash & stretch: kicked by events, springs back to 1
    if (s.events & (EV.jump | EV.doubleJump | EV.tripleJump)) this.squash = 1.3;
    if (s.events & EV.land) this.squash = 0.72;
    if (s.events & EV.poundLand) this.squash = 0.55;
    const k = 180, damp = 14;
    this.squashVel += ((1 - this.squash) * k - this.squashVel * damp) * dt;
    this.squash += this.squashVel * dt;
    const sq = THREE.MathUtils.clamp(this.squash, 0.5, 1.5);
    this.pivot.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));

    // run cycle: feet and hands swing with the distance covered
    const run = s.grounded && (s.mode === 'run' || s.mode === 'idle' || s.mode === 'land') ? Math.min(1, s.speed / 8) : 0;
    this.phase += s.speed * dt * 2.4;
    const swing = Math.sin(this.phase) * run;
    this.feet[0].position.z = -0.03 + swing * 0.22;
    this.feet[1].position.z = -0.03 - swing * 0.22;
    this.feet[0].position.y = -PLAYER_HEIGHT * 0.45 + 0.08 + Math.max(0, Math.cos(this.phase)) * 0.12 * run;
    this.feet[1].position.y = -PLAYER_HEIGHT * 0.45 + 0.08 + Math.max(0, -Math.cos(this.phase)) * 0.12 * run;
    this.hands[0].position.z = -swing * 0.18;
    this.hands[1].position.z = swing * 0.18;
    // a little bobbing while running, breathing while standing
    this.body.position.y = run > 0 ? Math.abs(Math.sin(this.phase)) * 0.06 * run : Math.sin(performance.now() / 600) * 0.012;
    // in the air the hands go up
    const air = s.grounded ? 0 : 1;
    for (const hand of this.hands) hand.position.y = -0.08 + air * 0.22;

    // whole-body rotations of the special moves
    let pitch = 0;
    let lean = Math.min(0.25, s.speed * 0.02) * (s.grounded ? 1 : 0.4);
    const ticks = s.modeTicks;
    if (s.mode === 'jump' && s.chain === 3) pitch = -Math.min(1, ticks / 40) * Math.PI * 2; // salto
    if (s.mode === 'roll') pitch = -Math.min(1, ticks / s.rollTicks) * Math.PI * 2;
    if (s.mode === 'dive') {
      pitch = -Math.PI * 0.42;
      lean = 0;
    }
    if (s.mode === 'groundPound') {
      // spin while hanging in the air, then drop
      this.spin += dt * 30 * (ticks < 12 ? 1 : 0);
      lean = 0;
    } else this.spin = 0;
    this.pivot.rotation.set(pitch - lean, this.spin, 0);
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
}
