import * as THREE from 'three';
import { swordAndShield } from './items';
import { Motion, Owned, PIVOT, type Figure, type SpidiPose } from './motion';

/** Parts of a toon figure. Everything stands on y = 0, looks towards −Z and is about 1.2 m tall. */
export interface ToonRig {
  /** belly and everything fixed to it */
  body: THREE.Group;
  /** turns around its origin (the neck) */
  head: THREE.Group;
  /** left and right; the arm hangs down from the origin (the shoulder) */
  arms: [THREE.Group, THREE.Group];
  /** left and right; the leg hangs down from the origin (the hip) */
  legs: [THREE.Group, THREE.Group];
  /** wags: tail, scarf, antenna … */
  loose: THREE.Object3D[];
}

export interface ToonStyle {
  /** neck, shoulder and hip as [x, y, z] of the right side */
  neck: [number, number, number];
  shoulder: [number, number, number];
  hip: [number, number, number];
  /** from the shoulder to the hand */
  arm: number;
  /** how far the arms stand off the body at rest (rad) */
  armOut: number;
  /** how far the legs swing while running (rad) */
  stride: number;
  /** distance covered in one run cycle (m) */
  cycle: number;
  build(rig: ToonRig, o: Owned): void;
}

interface Limbs {
  /** x = forwards (up), y = across the body, z = sideways */
  armL: [number, number, number];
  armR: [number, number, number];
  legL: number;
  legR: number;
  headX: number;
  headY: number;
  bodyX: number;
  bob: number;
}

/** A figure made of simple rounded parts that swing around their joints. */
export class ToonFigure implements Figure {
  private motion = new Motion({ jump: 1.25, land: 0.76, pound: 0.6 });
  private own = new Owned();
  private rig: ToonRig;
  private now: Limbs;
  private phase = 0;
  private sword: THREE.Group;
  private shield: THREE.Group;

  constructor(private style: ToonStyle) {
    const g = () => new THREE.Group();
    const rig: ToonRig = (this.rig = { body: g(), head: g(), arms: [g(), g()], legs: [g(), g()], loose: [] });
    const { neck, shoulder, hip } = style;
    const figure = g();
    figure.position.y = -PIVOT;
    rig.head.position.set(...neck);
    [-1, 1].forEach((side, i) => {
      rig.arms[i].position.set(side * shoulder[0], shoulder[1], shoulder[2]);
      rig.arms[i].rotation.order = 'YXZ';
      rig.legs[i].position.set(side * hip[0], hip[1], hip[2]);
    });
    rig.body.add(rig.head, ...rig.arms);
    figure.add(rig.body, ...rig.legs);
    style.build(rig, this.own);

    const { sword, shield } = swordAndShield(this.own);
    this.sword = sword;
    this.shield = shield;
    // both continue the arm, which hangs down
    for (const [o, arm, reach] of [[sword, rig.arms[1], style.arm], [shield, rig.arms[0], style.arm + 0.06]] as const) {
      o.scale.setScalar(0.66);
      o.rotation.x = Math.PI;
      o.position.y = -reach;
      arm.add(o);
    }
    this.motion.pivot.add(figure);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.now = this.rest();
  }

  get group() {
    return this.motion.group;
  }

  private rest(): Limbs {
    const z = this.style.armOut;
    return { armL: [0, 0, -z], armR: [0, 0, z], legL: 0, legR: 0, headX: 0, headY: 0, bodyX: 0, bob: 0 };
  }

  private target(s: SpidiPose): { l: Limbs; rate: number } {
    const l = this.rest(), t = this.motion.time;
    let rate = 16;
    const onFeet = s.grounded && (s.mode === 'run' || s.mode === 'idle' || s.mode === 'land');
    if (s.mode === 'groundPound' || s.mode === 'roll') {
      Object.assign(l, { armL: [1.3, -0.5, 0], armR: [1.3, 0.5, 0], legL: 1.5, legR: 1.5, headX: -0.5 });
      rate = 26;
    } else if (s.mode === 'poundLand') Object.assign(l, { armL: [0, 0, -1.4], armR: [0, 0, 1.4] });
    else if (s.mode === 'dive') Object.assign(l, { armL: [3, 0, -0.2], armR: [3, 0, 0.2], legL: -0.3, legR: 0.1, headX: 0.7 });
    else if (s.mode === 'hurt') Object.assign(l, { armL: [0.8, 0, -1.2], armR: [0.8, 0, 1.2], legL: 0.6, legR: 0.3, headX: 0.35, bodyX: 0.35 });
    else if (!onFeet) {
      const up = THREE.MathUtils.clamp(0.5 + s.vy / 7, 0, 1);
      Object.assign(l, { armL: [0.6 * up, 0, -1.2 - 1.2 * up], armR: [0.6 * up, 0, 1.2 + 1.2 * up], legL: 0.9 * up + 0.2, legR: -0.5 * up - 0.15, headX: 0.15 * (up * 2 - 1) });
    } else if (s.speed > 0.4) {
      const k = Math.min(1, 0.3 + s.speed / 9), w = Math.sin(this.phase);
      l.legL = w * this.style.stride * k;
      l.legR = -l.legL;
      l.armL[0] = -w * 0.95 * k;
      l.armR[0] = w * 0.95 * k;
      l.bodyX = -0.16 * k * (s.reverse ? -0.6 : 1);
      l.headX = 0.1 * k;
      l.bob = Math.abs(Math.cos(this.phase)) * 0.07 * k;
      rate = 40;
    } else {
      l.bob = Math.sin(t * 2.2) * 0.008;
      l.armL[2] -= 0.05 * Math.sin(t * 2.2);
      l.armR[2] += 0.05 * Math.sin(t * 2.2);
      l.headY = 0.5 * Math.sin(t * 0.45) * Math.max(0, Math.sin(t * 0.23));
    }
    if (s.shield) l.armL = [1.45, -0.35, 0];
    if (s.attackTicks && s.attackLen) {
      const f = 1 - s.attackTicks / s.attackLen;
      l.armR = [1.45, -1.4 + 2.6 * (1 - (1 - f) ** 2), 0];
      rate = 45;
    } else if (s.spinTicks) {
      l.armL = [0, 0, -1.5];
      l.armR = [0, 0, 1.5];
      rate = 30;
    }
    if (s.cheer && s.grounded) {
      const hop = Math.abs(Math.sin(t * 5));
      l.armL = [0, 0, -2.5 - 0.3 * hop];
      l.armR = [0, 0, 2.5 + 0.3 * hop];
      l.headX = 0.15;
    }
    return { l, rate };
  }

  update(dt: number, pos: { x: number; y: number; z: number }, yaw: number, s: SpidiPose) {
    dt = Math.max(0, dt);
    this.motion.update(dt, pos, yaw, s);
    this.phase += ((s.speed * dt) / this.style.cycle) * Math.PI * 2 * (s.reverse ? -1 : 1);
    const { l, rate } = this.target(s), k = 1 - Math.exp(-rate * dt), n = this.now, r = this.rig;
    for (const key of ['legL', 'legR', 'headX', 'headY', 'bodyX', 'bob'] as const) n[key] += (l[key] - n[key]) * k;
    for (const key of ['armL', 'armR'] as const) for (let i = 0; i < 3; i++) n[key][i] += (l[key][i] - n[key][i]) * k;
    r.arms[0].rotation.set(...n.armL);
    r.arms[1].rotation.set(...n.armR);
    r.legs[0].rotation.x = n.legL;
    r.legs[1].rotation.x = n.legR;
    r.head.rotation.set(n.headX, n.headY, 0);
    r.body.rotation.x = n.bodyX;
    r.body.position.y = n.bob;
    const wag = Math.min(1, s.speed / 8);
    r.loose.forEach((o, i) => o.rotation.set(-0.35 * wag + Math.sin(this.motion.time * 9 + i) * 0.12 * wag, 0, Math.sin(this.motion.time * (3 + 6 * wag) + i) * 0.12));
    this.sword.visible = !!(s.attackTicks || s.spinTicks);
    this.shield.visible = !!s.shield;
  }

  dispose() {
    this.own.dispose();
  }
}
