import * as THREE from 'three';
import { PLAYER_HEIGHT } from '@spidi/shared';
import { lowGraphics } from '../renderer';
import { swordAndShield } from './figures/items';
import { Motion, Owned, PIVOT, type Figure, type SpidiPose } from './figures/motion';
import { buildBody, type BodyGeometry } from './skier/body';
import { cuffGeometry, footGeometry, headGeometry, type GearColors } from './skier/gear';
import { blend, BODY, BONES, POSES, runPose, solvePose, STAND, type Joint, type Pose } from './skier/pose';
import { bibTexture, suitMaterial } from './skier/suit';

/** Helmet colours for players 1–4 (concept 3.1): everybody wears the cheese suit. */
export const SPIDI_COLORS = ['#e8433a', '#2f7fe0', '#3cb44b', '#8d4bd6'];
const CHEESE_YELLOW = '#ffc61a';

/** the figure is modelled life-size and drawn as tall as the capsule of the simulation */
const SCALE = PLAYER_HEIGHT / 1.92;
/** a slightly bigger head reads better from afar */
const HEAD = 1.22;
/** distance covered in one run cycle at full speed (m) */
const STRIDE = 2.5;

let sharedBody: BodyGeometry | null = null;

/**
 * Spidi: the ski racer from Spidi Ski in his cheese suit, with helmet, goggles, start number and boots.
 * One smooth body bends with its bones; the poses (skier/pose.ts) are blended into each other. Sword and
 * shield only appear while they are used.
 */
export class SpidiModel implements Figure {
  // he is no rubber ball: only gently squeezed
  private motion = new Motion({ jump: 1.12, land: 0.9, pound: 0.78 });
  private figure = new THREE.Group();
  private bones = BONES.map(() => new THREE.Bone());
  private feet: THREE.Group[] = [];
  private skeleton: THREE.Skeleton;
  private pose: Pose = { ...STAND };
  private phase = 0;
  private sword: THREE.Group;
  private shieldMesh: THREE.Group;
  private own = new Owned();

  constructor(color = SPIDI_COLORS[0], number = 1) {
    const { keep } = this.own;
    const suit = new THREE.Color(CHEESE_YELLOW);
    const colors: GearColors = { suit, dark: new THREE.Color(0x161b28), light: new THREE.Color(0xf4f6fa) };
    const boot = new THREE.Color(color).multiplyScalar(0.9);
    const body = (sharedBody ??= buildBody(lowGraphics ? 0.026 : 0.019));
    const skin = new THREE.SkinnedMesh(body.geometry, keep(suitMaterial(colors, keep(bibTexture(number, color)))));
    this.skeleton = keep(new THREE.Skeleton(this.bones, body.inverses));
    this.figure.add(...this.bones, skin);
    skin.bind(this.skeleton, new THREE.Matrix4());
    // the bounds of the bind pose do not fit the moving body
    skin.frustumCulled = false;

    const matte = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
    const glossy = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, side: THREE.DoubleSide }));
    const lens = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35, emissive: 0x2a1220, side: THREE.DoubleSide }));
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(keep(g), m);
      parent.add(mesh);
      return mesh;
    };
    const head = headGeometry({ ...colors, suit: new THREE.Color(color) });
    add(this.bone('head'), head.shell, glossy);
    add(this.bone('head'), head.matte, matte);
    add(this.bone('head'), head.lens, lens);
    this.bone('head').scale.setScalar(HEAD);
    for (const side of ['L', 'R'] as const) {
      add(this.bone(`shin${side}`), cuffGeometry(colors, boot, BODY.shin), glossy);
      const foot = new THREE.Group();
      add(foot, footGeometry(colors, boot), glossy);
      this.feet.push(foot);
      this.figure.add(foot);
    }

    // sword in the right hand, shield on the left forearm (world 1 items, concept 3.4)
    const items = swordAndShield(this.own);
    this.sword = items.sword;
    this.shieldMesh = items.shield;
    // +y of the hand bone runs along the arm: the blade continues it
    this.sword.position.set(0, 0.06, 0);
    this.bone('handR').add(this.sword);

    this.shieldMesh.position.set(0, 0.16, 0.08);
    this.shieldMesh.rotation.x = Math.PI / 2;
    this.bone('forearmL').add(this.shieldMesh);

    this.figure.position.y = -PIVOT;
    this.figure.scale.setScalar(SCALE);
    this.motion.pivot.add(this.figure);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.apply();
  }

  get group() {
    return this.motion.group;
  }

  private bone(n: (typeof BONES)[number]) {
    return this.bones[BONES.indexOf(n)];
  }

  private apply() {
    const rig = solvePose(this.pose);
    const put = (o: THREE.Object3D, j: Joint) => {
      o.position.copy(j.pos);
      o.quaternion.copy(j.quat);
    };
    BONES.forEach((n, i) => put(this.bones[i], rig.bones[n]));
    this.feet.forEach((f, i) => put(f, rig.feet[i]));
  }

  /** What the figure should look like right now, and how fast it gets there (1/s). */
  private target(s: SpidiPose): { pose: Pose; rate: number } {
    const onFeet = s.grounded && (s.mode === 'run' || s.mode === 'idle' || s.mode === 'land');
    let pose: Pose;
    let rate = 16;
    if (s.mode === 'groundPound') pose = { ...(s.modeTicks < 12 ? POSES.tuck : POSES.pound) };
    else if (s.mode === 'poundLand') {
      pose = { ...POSES.land };
      rate = 30;
    } else if (s.mode === 'roll') {
      pose = { ...POSES.tuck };
      rate = 26;
    } else if (s.mode === 'dive') pose = { ...POSES.dive };
    else if (s.mode === 'hurt') pose = { ...POSES.hurt };
    else if (!onFeet) {
      if (s.chain === 3 && s.mode === 'jump') pose = { ...POSES.tuck };
      else {
        // from the jump into the fall while the speed turns
        pose = { ...POSES.jump };
        blend(pose, POSES.fall, THREE.MathUtils.clamp(0.5 - s.vy / 7, 0, 1));
      }
      rate = 13;
    } else if (s.speed > 0.4) {
      pose = runPose(this.phase, Math.min(1, 0.25 + s.speed / 9));
      rate = 38;
    } else {
      // idle: breathing, shifting the weight, looking around
      const b = Math.sin(this.motion.time * 2.1), w = Math.sin(this.motion.time * 0.7);
      pose = { ...STAND, hipY: STAND.hipY - 0.012 + 0.006 * b, chestPitch: 0.05 + 0.02 * b, chestRoll: 0.03 * w, hipYaw: 0.04 * w, handLY: -0.46 + 0.01 * b, handRY: -0.46 + 0.01 * b, headYaw: 0.5 * Math.sin(this.motion.time * 0.45) * Math.max(0, Math.sin(this.motion.time * 0.23)) };
      rate = 12;
    }
    if (s.mode === 'land' && s.modeTicks < 5) blend(pose, POSES.land, 0.6);

    // fighting: the arms (and the turn of the chest) go over the movement
    if (s.shield) Object.assign(pose, { handLX: -0.02, handLY: -0.14, handLZ: -0.4, chestYaw: -0.25, headYaw: 0 });
    if (s.attackTicks && s.attackLen) {
      const f = 1 - s.attackTicks / s.attackLen, a = -1.3 + 2.9 * (1 - (1 - f) ** 2);
      Object.assign(pose, { chestYaw: -0.7 + 1.5 * f, handRX: Math.cos(a) * 0.5 - 0.05, handRY: -0.02 - 0.2 * f, handRZ: -0.2 - Math.abs(Math.sin(a)) * 0.35 + Math.max(0, -Math.cos(a)) * 0.1 });
      rate = 45;
    } else if (s.spinTicks) {
      Object.assign(pose, { handRX: 0.54, handRY: -0.06, handRZ: -0.04, handLX: -0.5, handLY: -0.1, handLZ: 0 });
      rate = 30;
    }
    if (s.cheer && s.grounded) {
      const hop = Math.abs(Math.sin(this.motion.time * 5));
      pose = { ...POSES.cheer, hipY: POSES.cheer.hipY - 0.1 * (1 - hop) };
      pose.handLY += 0.06 * hop;
      pose.handRY += 0.06 * hop;
    }
    return { pose, rate };
  }

  update(dt: number, pos: { x: number; y: number; z: number }, yaw: number, s: SpidiPose) {
    this.motion.update(dt, pos, yaw, s);
    this.phase += ((s.speed * dt) / (STRIDE * (0.55 + 0.45 * Math.min(1, s.speed / 8)))) * Math.PI * 2 * (s.reverse ? -1 : 1);
    const { pose, rate } = this.target(s);
    blend(this.pose, pose, 1 - Math.exp(-rate * dt));
    this.apply();
    this.sword.visible = !!(s.attackTicks || s.spinTicks);
    this.shieldMesh.visible = !!s.shield;
  }

  dispose() {
    // the body surface is shared by all figures and kept
    this.own.dispose();
  }
}
