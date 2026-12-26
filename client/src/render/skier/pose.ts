import * as THREE from 'three';

/**
 * Skeleton of the figure and its poses. Bones, measures and the limb solver come from Spidi Ski
 * (client/src/render/skierPose.ts, same author, MIT); the poses for running, jumping and fighting are new.
 *
 * A pose is a flat list of targets (Pose): hips, spine, where feet and hands go. Knees and elbows follow
 * by inverse kinematics, so poses can simply be blended number by number.
 */

/** Bones of the body. Limb bones: local +Y runs down the limb, +Z points to the outside of the joint (knee, elbow). */
export const BONES = [
  'pelvis', 'belly', 'chest', 'head',
  'thighL', 'thighR', 'shinL', 'shinR',
  'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR',
] as const;
export type BoneName = (typeof BONES)[number];

export interface Joint {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}
/** Everything in the frame of the figure: x right, y up, −z forwards, origin between the feet. */
export interface Rig {
  bones: Record<BoneName, Joint>;
  feet: [Joint, Joint];
}

/** Body measures in metres (an adult of about 1.78 m; the model is scaled down as a whole). */
export const BODY = {
  /** ankle joint above the sole */
  ankle: 0.14,
  shin: 0.43,
  thigh: 0.44,
  hip: 0.1,
  belly: 0.08,
  chest: 0.16,
  shoulder: 0.178,
  shoulderY: 0.24,
  neckY: 0.31,
  neck: 0.09,
  upperArm: 0.29,
  forearm: 0.25,
};

/** Pitch: positive = forwards / toes down. Hands are relative to the middle of the shoulders. */
export interface Pose {
  hipY: number;
  hipZ: number;
  hipPitch: number;
  hipYaw: number;
  chestPitch: number;
  chestYaw: number;
  chestRoll: number;
  headPitch: number;
  headYaw: number;
  footLX: number;
  footLY: number;
  footLZ: number;
  footLP: number;
  footRX: number;
  footRY: number;
  footRZ: number;
  footRP: number;
  handLX: number;
  handLY: number;
  handLZ: number;
  handRX: number;
  handRY: number;
  handRZ: number;
}

export const STAND: Readonly<Pose> = Object.freeze({
  hipY: 0.97, hipZ: 0.01, hipPitch: 0.06, hipYaw: 0, chestPitch: 0.06, chestYaw: 0, chestRoll: 0, headPitch: 0, headYaw: 0,
  footLX: -0.13, footLY: 0, footLZ: 0, footLP: 0, footRX: 0.13, footRY: 0, footRZ: 0, footRP: 0,
  handLX: -0.27, handLY: -0.47, handLZ: -0.1, handRX: 0.27, handRY: -0.47, handRZ: -0.1,
});

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);

/** pitch forwards, then roll, then yaw */
function turn(pitch: number, roll = 0, yaw = 0) {
  const q = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll));
  return q.multiply(new THREE.Quaternion().setFromAxisAngle(X, -pitch));
}

/**
 * Two-bone IK in space: position of the middle joint between `a` and `b` for bones of length l1 and l2,
 * bending towards `bend`. Out of reach: the limb stretches towards `b`.
 */
export function solveLimb(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3) {
  const dir = b.clone().sub(a);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
  dir.normalize();
  const side = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
  const along = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  const mid = a.clone().addScaledVector(dir, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  return { mid, end: a.clone().addScaledVector(dir, d) };
}

/** orientation of a limb bone: +Y from a to b, +Z towards the bend */
function limbQuat(a: THREE.Vector3, b: THREE.Vector3, bend: THREE.Vector3) {
  const y = b.clone().sub(a).normalize();
  const z = bend.clone().addScaledVector(y, -bend.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
}

/** The skeleton for a pose. */
export function solvePose(p: Pose): Rig {
  const pelvis: Joint = { pos: v(0, p.hipY, p.hipZ), quat: turn(p.hipPitch, 0, p.hipYaw) };
  const belly: Joint = { pos: v(0, BODY.belly, 0).applyQuaternion(pelvis.quat).add(pelvis.pos), quat: turn((p.hipPitch + p.chestPitch) / 2, p.chestRoll / 2, (p.hipYaw + p.chestYaw) / 2) };
  const chest: Joint = { pos: v(0, BODY.chest, 0).applyQuaternion(belly.quat).add(belly.pos), quat: turn(p.chestPitch, p.chestRoll, p.chestYaw) };
  const neck = v(0, BODY.neckY, 0).applyQuaternion(chest.quat).add(chest.pos);
  const head: Joint = { pos: v(0, BODY.neck, 0).applyQuaternion(turn(p.chestPitch * 0.72, p.chestRoll)).add(neck), quat: turn(p.headPitch, p.chestRoll * 0.3, p.headYaw) };

  const leg = (side: -1 | 1, x: number, y: number, z: number, pitch: number) => {
    const foot: Joint = { pos: v(x, y, z), quat: turn(pitch, 0, -side * 0.12) };
    const hip = v(side * BODY.hip, -0.03, 0).applyQuaternion(pelvis.quat).add(pelvis.pos);
    let ankle = v(0, BODY.ankle, 0.02).applyQuaternion(foot.quat).add(foot.pos);
    // a foot out of reach is pulled along by the leg
    const reach = BODY.shin + BODY.thigh - 0.004, d = ankle.distanceTo(hip);
    if (d > reach) {
      const pull = hip.clone().sub(ankle).multiplyScalar(1 - reach / d);
      ankle = ankle.add(pull);
      foot.pos.add(pull);
    }
    const bend = v(side * 0.12, 0.15, -1).normalize();
    const { mid: knee } = solveLimb(ankle, hip, BODY.shin, BODY.thigh, bend);
    return { foot, thigh: { pos: hip, quat: limbQuat(hip, knee, bend) }, shin: { pos: knee, quat: limbQuat(knee, ankle, bend) } };
  };
  const legs = [leg(-1, p.footLX, p.footLY, p.footLZ, p.footLP), leg(1, p.footRX, p.footRY, p.footRZ, p.footRP)];

  const arm = (side: -1 | 1, x: number, y: number, z: number) => {
    const at = (a: THREE.Vector3) => a.applyQuaternion(chest.quat).add(chest.pos);
    const shoulder = at(v(side * BODY.shoulder, BODY.shoulderY, 0));
    const hand = at(v(x, BODY.shoulderY + y, z));
    // elbows point back and down, sideways when the hands are raised
    const up = Math.max(0, Math.min(1, (y + 0.15) / 0.5));
    const bend = v(side * (0.35 + up), -0.6 + up * 0.3, 0.9 - up * 0.5).applyQuaternion(chest.quat).normalize();
    const { mid: elbow, end } = solveLimb(shoulder, hand, BODY.upperArm, BODY.forearm, bend);
    const forearm: Joint = { pos: elbow, quat: limbQuat(elbow, end, bend) };
    return { upper: { pos: shoulder, quat: limbQuat(shoulder, elbow, bend) } as Joint, forearm, hand: { pos: end, quat: forearm.quat.clone() } as Joint };
  };
  const arms = [arm(-1, p.handLX, p.handLY, p.handLZ), arm(1, p.handRX, p.handRY, p.handRZ)];

  return {
    bones: {
      pelvis, belly, chest, head,
      thighL: legs[0].thigh, thighR: legs[1].thigh, shinL: legs[0].shin, shinR: legs[1].shin,
      upperArmL: arms[0].upper, upperArmR: arms[1].upper, forearmL: arms[0].forearm, forearmR: arms[1].forearm,
      handL: arms[0].hand, handR: arms[1].hand,
    },
    feet: [legs[0].foot, legs[1].foot],
  };
}

/** The pose the body surface is modelled in: arms and legs spread and slightly bent, close to all others. */
export const bindRig = () => solvePose({ ...STAND, hipY: 0.9, hipPitch: 0.2, chestPitch: 0.25, footLX: -0.24, footRX: 0.24, handLX: -0.45, handLY: -0.3, handLZ: -0.16, handRX: 0.45, handRY: -0.3, handRZ: -0.16 });

const TAU = Math.PI * 2;

/** Run cycle at `phase` (radians, one turn = two steps); amount 0 (standing) .. 1 (sprint). */
export function runPose(phase: number, amount: number): Pose {
  const k = Math.min(1, amount), reach = 0.14 + 0.34 * k, lift = 0.12 + 0.36 * k;
  const foot = (a: number) => {
    const f = (((a % TAU) + TAU) % TAU) / TAU;
    if (f < 0.42) {
      // on the ground: from front to back
      const g = f / 0.42;
      return { y: 0, z: -reach + 2 * reach * g, p: Math.max(0, g - 0.6) * 1.6 * k - Math.max(0, 0.2 - g) * 1.2 * k };
    }
    // swings forwards: the heel comes up first
    const g = (f - 0.42) / 0.58;
    return { y: lift * Math.sin(g * Math.PI) * (1.25 - 0.5 * g), z: reach * Math.cos(g * Math.PI), p: (0.64 * (1 - g) + 0.7 * Math.sin(g * Math.PI) - 0.24 * g) * k };
  };
  const l = foot(phase), r = foot(phase + Math.PI);
  const s = Math.cos(phase);
  // arms bent, opposite to the legs
  const hand = (w: number) => ({ y: -0.47 + k * (0.17 + 0.1 * w), z: -0.1 - k * (0.08 + 0.24 * w) });
  const hl = hand(-s), hr = hand(s);
  return {
    hipY: 0.96 - 0.07 * k + 0.045 * k * Math.cos(phase * 2 - 2.2), hipZ: 0.02 * k, hipPitch: 0.06 + 0.2 * k, hipYaw: 0.16 * k * s,
    chestPitch: 0.06 + 0.24 * k, chestYaw: -0.26 * k * s, chestRoll: 0, headPitch: 0.03 * k, headYaw: 0,
    footLX: -0.13 + 0.05 * k, footLY: l.y, footLZ: l.z, footLP: l.p, footRX: 0.13 - 0.05 * k, footRY: r.y, footRZ: r.z, footRP: r.p,
    handLX: -0.27 + 0.03 * k, handLY: hl.y, handLZ: hl.z, handRX: 0.27 - 0.03 * k, handRY: hr.y, handRZ: hr.z,
  };
}

/** Fixed poses; run() and idle are computed. */
export const POSES = {
  /** rising: one knee up, one fist in the air */
  jump: { ...STAND, hipY: 1.0, hipPitch: 0.1, chestPitch: 0.02, chestYaw: 0.2, headPitch: -0.2, footLY: 0.4, footLZ: -0.2, footLP: 0.4, footRY: 0.0, footRZ: 0.2, footRP: 0.8, handLX: -0.36, handLY: -0.3, handLZ: 0.12, handRX: 0.2, handRY: 0.42, handRZ: -0.2 },
  /** falling: arms out, legs ready for the landing */
  fall: { ...STAND, hipY: 1.0, hipPitch: 0.22, chestPitch: 0.2, headPitch: 0.25, footLX: -0.2, footLY: 0.2, footLZ: -0.12, footLP: 0.3, footRX: 0.18, footRY: 0.12, footRZ: 0.14, footRP: 0.5, handLX: -0.52, handLY: 0.06, handLZ: -0.08, handRX: 0.52, handRY: 0.06, handRZ: -0.08 },
  land: { ...STAND, hipY: 0.72, hipZ: 0.1, hipPitch: 0.5, chestPitch: 0.6, headPitch: 0.1, footLX: -0.18, footRX: 0.18, handLX: -0.42, handLY: -0.25, handLZ: -0.15, handRX: 0.42, handRY: -0.25, handRZ: -0.15 },
  /** curled up: roll, salto, before the ground pound */
  tuck: { ...STAND, hipY: 0.72, hipZ: 0.12, hipPitch: 0.7, chestPitch: 1.15, headPitch: 1.1, footLX: -0.11, footLY: 0.3, footLZ: -0.12, footLP: 0.3, footRX: 0.11, footRY: 0.3, footRZ: -0.12, footRP: 0.3, handLX: -0.2, handLY: -0.38, handLZ: -0.26, handRX: 0.2, handRY: -0.38, handRZ: -0.26 },
  /** dropping onto the ground with the feet first */
  pound: { ...STAND, hipY: 0.84, hipZ: 0.06, hipPitch: 0.3, chestPitch: 0.35, headPitch: 0.4, footLX: -0.12, footLY: 0.06, footRX: 0.12, footRY: 0.06, handLX: -0.4, handLY: 0.32, handLZ: 0.05, handRX: 0.4, handRY: 0.32, handRZ: 0.05 },
  /** stretched out, arms ahead (the model lies in the air) */
  dive: { ...STAND, hipY: 0.98, hipPitch: 0.05, chestPitch: -0.05, headPitch: -0.75, footLX: -0.08, footLY: -0.02, footLZ: 0.06, footLP: 1.1, footRX: 0.08, footRY: 0.04, footRZ: 0.12, footRP: 1.1, handLX: -0.13, handLY: 0.5, handLZ: -0.06, handRX: 0.13, handRY: 0.5, handRZ: -0.06 },
  hurt: { ...STAND, hipY: 0.92, hipZ: -0.08, hipPitch: -0.25, chestPitch: -0.3, headPitch: -0.4, footLX: -0.2, footLY: 0.2, footLZ: -0.3, footLP: -0.3, footRX: 0.18, footRY: 0.1, footRZ: -0.22, footRP: -0.2, handLX: -0.5, handLY: 0.2, handLZ: -0.2, handRX: 0.5, handRY: 0.12, handRZ: -0.25 },
  cheer: { ...STAND, hipY: 0.98, chestPitch: -0.08, headPitch: -0.2, footLX: -0.2, footRX: 0.2, handLX: -0.4, handLY: 0.42, handLZ: -0.04, handRX: 0.4, handRY: 0.42, handRZ: -0.04 },
} satisfies Record<string, Pose>;

/** Moves `p` towards `to`; f = 1 takes it over completely. */
export function blend(p: Pose, to: Readonly<Pose>, f: number) {
  for (const k of Object.keys(p) as (keyof Pose)[]) p[k] += (to[k] - p[k]) * f;
}
