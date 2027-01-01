import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Extras } from '@spidi/shared';
import { noise3, tint } from '../geometry';
import type { Owned } from './motion';
import { islandSkin, racingHelmet, strawHat } from './spidiExtras';
import type { ToonRig, ToonStyle } from './toon';

type At = [number, number, number];

/** Small kit for the figures: rounded parts with a material, put into a group. */
function kit(o: Owned) {
  const put = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, at: At = [0, 0, 0], rot: At = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(o.keep(g), m);
    mesh.position.set(...at);
    mesh.rotation.set(...rot);
    parent.add(mesh);
    return mesh;
  };
  return {
    put,
    mat: (color: string, roughness = 0.6, more: THREE.MeshStandardMaterialParameters = {}) => o.keep(new THREE.MeshStandardMaterial({ color, roughness, ...more })),
    ball: (parent: THREE.Object3D, m: THREE.Material, r: At, at: At, rot?: At) => put(parent, new THREE.SphereGeometry(1, 28, 20).scale(...r), m, at, rot),
    /** a limb hanging down from the origin */
    limb: (parent: THREE.Object3D, m: THREE.Material, r: number, len: number) => put(parent, new THREE.CapsuleGeometry(r, len, 6, 14).translate(0, -len / 2, 0), m),
  };
}

/** Two eyes with a highlight on the front of a head. */
function eyes(k: ReturnType<typeof kit>, head: THREE.Object3D, r: number, [x, y, z]: At, white = true) {
  const w = k.mat('#ffffff', 0.12), b = k.mat('#15151a', 0.08), shine = k.mat('#ffffff', 0.3, { emissive: '#ffffff', emissiveIntensity: 0.8 });
  for (const s of [-1, 1]) {
    if (white) k.ball(head, w, [r, r * 1.2, r * 0.6], [s * x, y, z]);
    const f = white ? 0.5 : 0.85;
    k.ball(head, b, [r * f, r * f * 1.15, r * 0.4], [s * x * (white ? 0.92 : 1), y - r * 0.05, z - r * (white ? 0.36 : 0.1)]);
    k.ball(head, shine, [r * 0.15, r * 0.15, r * 0.1], [s * x * (white ? 0.92 : 1) + r * 0.17, y + r * 0.22, z - r * (white ? 0.72 : 0.44)]);
  }
}

/** Spidi: a red ball with an antenna, the same in all Spidi games; extras from the other games only change the looks. */
export const spidi = (extras: Extras = {}): ToonStyle => ({
  neck: [0, 0.6, 0], shoulder: [0.4, 0.66, 0], hip: [0.17, 0.26, 0], arm: 0.2, armOut: 0.45, stride: 0.95, cycle: 2.1,
  build({ body, head, arms, legs, loose }, o) {
    const k = kit(o);
    const red = k.mat('#e8433a', 0.35), skin = extras.skin === 'muster-insel' ? islandSkin(o) : red, belly = k.mat('#ffe9d2', 0.5), dark = k.mat('#3a2a22', 0.45), gold = k.mat('#ffc62e', 0.25, { metalness: 0.6, emissive: '#7a4a00', emissiveIntensity: 0.4 });
    k.ball(body, skin, [0.42, 0.45, 0.4], [0, 0.57, 0]);
    k.ball(body, belly, [0.23, 0.18, 0.15], [0, 0.38, -0.26]);
    eyes(k, head, 0.115, [0.15, 0.12, -0.33]);
    k.put(head, new THREE.TorusGeometry(0.07, 0.014, 8, 16, Math.PI), dark, [0, -0.04, -0.395], [-0.1, 0, Math.PI]);
    const stalk = new THREE.Group();
    stalk.position.set(0, 0.38, 0);
    k.put(stalk, new THREE.CylinderGeometry(0.014, 0.02, 0.2, 8), dark, [0, 0.1, 0]);
    k.ball(stalk, gold, [0.058, 0.058, 0.058], [0, 0.22, 0]);
    head.add(stalk);
    loose.push(stalk);
    if (extras.hat === 'hut-stroh') head.add(strawHat(o));
    if (extras.hat === 'helm-rennfahrer') head.add(racingHelmet(o));
    for (const a of arms) k.ball(a, red, [0.1, 0.1, 0.1], [0, -0.2, 0]);
    for (const l of legs) k.ball(l, dark, [0.125, 0.09, 0.175], [0, -0.17, -0.03]);
  },
});
export const BALL = spidi();

/** Murmeli: a marmot with chubby cheeks, front teeth and a red scarf. */
export const MARMOT: ToonStyle = {
  neck: [0, 0.68, 0], shoulder: [0.25, 0.6, -0.03], hip: [0.15, 0.24, 0], arm: 0.27, armOut: 0.3, stride: 0.9, cycle: 1.9,
  build({ body, head, arms, legs, loose }, o) {
    const k = kit(o);
    const fur = k.mat('#a8713f', 0.95), light = k.mat('#e6c08c', 0.95), dark = k.mat('#4f3221', 0.8), nose = k.mat('#2a1a16', 0.25), tooth = k.mat('#fffbe8', 0.3), red = k.mat('#d8322c', 0.85);
    k.ball(body, fur, [0.3, 0.33, 0.27], [0, 0.42, 0.01]);
    k.ball(body, light, [0.22, 0.26, 0.13], [0, 0.4, -0.17]);
    k.ball(head, fur, [0.27, 0.245, 0.255], [0, 0.17, -0.01]);
    k.ball(head, dark, [0.2, 0.09, 0.18], [0, 0.36, 0.03]);
    for (const s of [-1, 1]) {
      k.ball(head, light, [0.115, 0.1, 0.1], [s * 0.085, 0.09, -0.2]);
      k.ball(head, fur, [0.075, 0.08, 0.035], [s * 0.2, 0.36, 0.02]);
      k.ball(head, light, [0.045, 0.05, 0.03], [s * 0.2, 0.36, -0.005]);
      k.put(head, new RoundedBoxGeometry(0.042, 0.08, 0.02, 2, 0.008), tooth, [s * 0.024, 0.01, -0.275]);
    }
    k.ball(head, nose, [0.045, 0.034, 0.03], [0, 0.145, -0.295]);
    eyes(k, head, 0.055, [0.115, 0.215, -0.215], false);
    k.put(body, new THREE.TorusGeometry(0.19, 0.055, 12, 28).rotateX(Math.PI / 2), red, [0, 0.68, -0.01]);
    const scarf = new THREE.Group();
    scarf.position.set(0.1, 0.68, 0.19);
    k.put(scarf, new RoundedBoxGeometry(0.11, 0.3, 0.035, 2, 0.015), red, [0, -0.14, 0.03], [-0.25, 0, 0.15]);
    const tail = new THREE.Group();
    tail.position.set(0, 0.26, 0.24);
    k.ball(tail, fur, [0.075, 0.08, 0.17], [0, 0.02, 0.12], [0.45, 0, 0]);
    k.ball(tail, dark, [0.06, 0.065, 0.09], [0, 0.09, 0.25], [0.45, 0, 0]);
    body.add(scarf, tail);
    loose.push(scarf, tail);
    for (const a of arms) {
      k.limb(a, fur, 0.07, 0.17);
      k.ball(a, dark, [0.065, 0.06, 0.065], [0, -0.25, 0]);
    }
    for (const l of legs) {
      k.limb(l, fur, 0.095, 0.06);
      k.ball(l, dark, [0.09, 0.06, 0.15], [0, -0.18, -0.05]);
    }
  },
};

/** Blechbert: a tin robot with a glowing face. */
export const ROBOT: ToonStyle = {
  neck: [0, 0.76, 0], shoulder: [0.31, 0.68, 0], hip: [0.13, 0.32, 0], arm: 0.34, armOut: 0.14, stride: 0.8, cycle: 2.1,
  build({ body, head, arms, legs, loose }, o) {
    const k = kit(o);
    const tin = k.mat('#8fc3cf', 0.32, { metalness: 0.55 }), steel = k.mat('#dfe5ea', 0.25, { metalness: 0.85 }), dark = k.mat('#2b323d', 0.4, { metalness: 0.4 }), orange = k.mat('#ff8a2a', 0.35);
    const glow = k.mat('#7dfcff', 0.4, { emissive: '#39e6ff', emissiveIntensity: 1.3 }), screen = k.mat('#0d1b26', 0.08), red = k.mat('#ff4434', 0.3, { emissive: '#ff2a18', emissiveIntensity: 0.8 });
    k.put(body, new RoundedBoxGeometry(0.48, 0.42, 0.36, 4, 0.07), tin, [0, 0.53, 0]);
    k.put(body, new RoundedBoxGeometry(0.3, 0.2, 0.03, 3, 0.014), steel, [0, 0.56, -0.18]);
    [glow, orange, red].forEach((m, i) => k.ball(body, m, [0.028, 0.028, 0.018], [(i - 1) * 0.085, 0.6, -0.2]));
    k.put(body, new RoundedBoxGeometry(0.2, 0.03, 0.02, 2, 0.008), dark, [0, 0.52, -0.198]);
    k.put(body, new THREE.CylinderGeometry(0.09, 0.11, 0.08, 20), dark, [0, 0.76, 0]);
    k.put(body, new THREE.CylinderGeometry(0.17, 0.13, 0.08, 24), dark, [0, 0.31, 0]);
    k.put(head, new RoundedBoxGeometry(0.46, 0.33, 0.36, 4, 0.09), tin, [0, 0.2, 0]);
    k.put(head, new RoundedBoxGeometry(0.36, 0.22, 0.03, 4, 0.014), screen, [0, 0.2, -0.175]);
    for (const s of [-1, 1]) {
      k.put(head, new THREE.CapsuleGeometry(0.03, 0.045, 6, 12), glow, [s * 0.085, 0.225, -0.183]);
      k.put(head, new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20).rotateZ(Math.PI / 2), orange, [s * 0.245, 0.2, 0]);
    }
    k.put(head, new THREE.TorusGeometry(0.045, 0.011, 8, 16, Math.PI), glow, [0, 0.16, -0.19], [0, 0, Math.PI]);
    const antenna = new THREE.Group();
    antenna.position.set(0, 0.36, 0);
    k.put(antenna, new THREE.CylinderGeometry(0.009, 0.013, 0.13, 8), steel, [0, 0.06, 0]);
    k.ball(antenna, red, [0.036, 0.036, 0.036], [0, 0.14, 0]);
    head.add(antenna);
    loose.push(antenna);
    for (const a of arms) {
      k.ball(a, orange, [0.085, 0.085, 0.085], [0, 0, 0]);
      k.limb(a, steel, 0.042, 0.26);
      k.put(a, new THREE.TorusGeometry(0.06, 0.026, 10, 20, Math.PI * 1.5), dark, [0, -0.34, 0], [0, Math.PI / 2, Math.PI * 0.75]);
    }
    for (const l of legs) {
      k.limb(l, steel, 0.05, 0.2);
      k.put(l, new RoundedBoxGeometry(0.17, 0.1, 0.27, 3, 0.04), orange, [0, -0.27, -0.03]);
    }
  },
};

/** Flöckli: a snowman with hat, carrot and scarf. */
export const SNOWMAN: ToonStyle = {
  neck: [0, 0.68, 0], shoulder: [0.24, 0.6, 0], hip: [0.13, 0.2, 0], arm: 0.32, armOut: 0.75, stride: 0.75, cycle: 1.6,
  build({ body, head, arms, legs, loose }, o) {
    const k = kit(o);
    const snow = k.mat('#f7fbff', 0.8, { emissive: '#9db8dc', emissiveIntensity: 0.12 }), coal = k.mat('#1d1d22', 0.35), carrot = k.mat('#ff8420', 0.55), wool = k.mat('#2a9d57', 0.9), stripe = k.mat('#f3f0e2', 0.9), stick = k.mat('#6a452b', 0.9), felt = k.mat('#2c2f3c', 0.75);
    k.ball(body, snow, [0.34, 0.31, 0.33], [0, 0.4, 0]);
    k.ball(head, snow, [0.245, 0.235, 0.24], [0, 0.17, 0]);
    for (const y of [0.32, 0.43, 0.54]) k.ball(body, coal, [0.028, 0.028, 0.02], [0, y, -0.33 * Math.sqrt(1 - ((y - 0.4) / 0.31) ** 2) - 0.004]);
    eyes(k, head, 0.045, [0.085, 0.215, -0.215], false);
    k.put(head, new THREE.ConeGeometry(0.038, 0.22, 16).rotateX(-Math.PI / 2), carrot, [0, 0.155, -0.33]);
    for (let i = -2; i <= 2; i++) k.ball(head, coal, [0.014, 0.014, 0.01], [i * 0.04, 0.075 + i * i * 0.008, -0.222 + i * i * 0.004]);
    k.put(head, new THREE.CylinderGeometry(0.235, 0.235, 0.025, 32), felt, [0, 0.355, 0.01], [0.08, 0, 0]);
    k.put(head, new THREE.CylinderGeometry(0.15, 0.14, 0.19, 28), felt, [0, 0.45, 0.02], [0.08, 0, 0]);
    k.put(head, new THREE.CylinderGeometry(0.147, 0.147, 0.045, 28), k.mat('#d8322c', 0.8), [0, 0.39, 0.013], [0.08, 0, 0]);
    k.put(body, new THREE.TorusGeometry(0.185, 0.05, 12, 28).rotateX(Math.PI / 2), wool, [0, 0.68, 0]);
    const scarf = new THREE.Group();
    scarf.position.set(-0.1, 0.67, 0.19);
    k.put(scarf, new RoundedBoxGeometry(0.1, 0.27, 0.035, 2, 0.015), wool, [0, -0.13, 0.05], [-0.35, 0, -0.12]);
    k.put(scarf, new RoundedBoxGeometry(0.104, 0.045, 0.039, 2, 0.015), stripe, [-0.012, -0.2, 0.078], [-0.35, 0, -0.12]);
    body.add(scarf);
    loose.push(scarf);
    for (const a of arms) {
      k.put(a, new THREE.CylinderGeometry(0.014, 0.022, 0.34, 8).translate(0, -0.17, 0), stick, [0, 0, 0]);
      k.put(a, new THREE.CylinderGeometry(0.009, 0.012, 0.1, 6).translate(0, -0.05, 0), stick, [0, -0.27, 0], [0, 0, 0.75]);
      k.put(a, new THREE.CylinderGeometry(0.009, 0.012, 0.1, 6).translate(0, -0.05, 0), stick, [0, -0.29, 0], [0, 0, -0.65]);
    }
    for (const l of legs) k.ball(l, snow, [0.125, 0.1, 0.16], [0, -0.1, -0.05]);
  },
};

/** Lotti: an alpine cow with patches, horns and a bell. */
export const COW: ToonStyle = {
  neck: [0, 0.7, 0], shoulder: [0.26, 0.63, -0.02], hip: [0.15, 0.3, 0], arm: 0.3, armOut: 0.28, stride: 0.9, cycle: 2,
  build({ body, head, arms, legs, loose }: ToonRig, o) {
    const k = kit(o);
    const hide = o.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
    const white = new THREE.Color('#fbf6ee'), brown = new THREE.Color('#6b3f26');
    const patchy = (parent: THREE.Object3D, r: At, at: At, seed: number) => {
      const g = new THREE.SphereGeometry(1, 64, 44).scale(...r);
      return k.put(parent, tint(g, (p) => (noise3(p.x * 4.6, p.y * 4.6, p.z * 4.6, seed) > 0.12 ? brown : white)), hide, at);
    };
    const pink = k.mat('#f3a9a0', 0.55), dark = k.mat('#3a2620', 0.5), horn = k.mat('#efe0bd', 0.4), gold = k.mat('#e8b23a', 0.25, { metalness: 0.85 }), strap = k.mat('#b3262e', 0.7), pale = k.mat('#fbf6ee', 0.75), fur = k.mat('#6b3f26', 0.8);
    patchy(body, [0.3, 0.31, 0.27], [0, 0.48, 0.01], 5);
    k.ball(body, pink, [0.13, 0.09, 0.08], [0, 0.29, -0.17]);
    patchy(head, [0.235, 0.225, 0.22], [0, 0.18, 0], 9);
    k.ball(head, pink, [0.165, 0.11, 0.12], [0, 0.095, -0.18]);
    for (const s of [-1, 1]) {
      k.ball(head, dark, [0.022, 0.03, 0.015], [s * 0.06, 0.115, -0.293]);
      k.ball(head, fur, [0.115, 0.055, 0.035], [s * 0.285, 0.24, 0.01], [0, 0, s * -0.25]);
      k.put(head, new THREE.ConeGeometry(0.036, 0.15, 14), horn, [s * 0.13, 0.42, 0], [0, 0, s * -0.4]);
    }
    k.put(head, new THREE.TorusGeometry(0.05, 0.01, 8, 16, Math.PI), dark, [0, 0.06, -0.29], [0.3, 0, Math.PI]);
    eyes(k, head, 0.06, [0.095, 0.25, -0.19]);
    k.put(body, new THREE.TorusGeometry(0.185, 0.026, 10, 28).rotateX(Math.PI / 2), strap, [0, 0.7, -0.01]);
    const bell = new THREE.Group();
    bell.position.set(0, 0.68, -0.21);
    const profile = [[0.03, 0], [0.05, -0.02], [0.058, -0.08], [0.082, -0.125], [0.07, -0.125]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
    k.put(bell, new THREE.LatheGeometry(profile, 24), gold, [0, 0, -0.04]);
    k.ball(bell, dark, [0.024, 0.024, 0.024], [0, -0.13, -0.04]);
    const tail = new THREE.Group();
    tail.position.set(0, 0.5, 0.26);
    k.put(tail, new THREE.CapsuleGeometry(0.018, 0.24, 4, 8), pale, [0, -0.11, 0.05], [-0.4, 0, 0]);
    k.ball(tail, fur, [0.04, 0.065, 0.04], [0, -0.25, 0.11]);
    body.add(bell, tail);
    loose.push(bell, tail);
    for (const a of arms) {
      k.limb(a, pale, 0.07, 0.2);
      k.ball(a, dark, [0.072, 0.06, 0.072], [0, -0.28, 0]);
    }
    for (const l of legs) {
      k.limb(l, pale, 0.09, 0.12);
      k.put(l, new THREE.CylinderGeometry(0.095, 0.11, 0.1, 20), dark, [0, -0.25, 0]);
    }
  },
};
