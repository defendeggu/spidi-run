import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOSS_SIZE, type BossState } from '@spidi/shared';

/**
 * Der Bagger, boss of the Spidi town (own design): a grumpy yellow digger. He looks along −Z like all
 * figures; the arm lifts before a slam, the shovel lies low while he charges, stuck in the wall the cab sags.
 */
export class BaggerModel {
  readonly group = new THREE.Group();
  private upper = new THREE.Group();
  private arm = new THREE.Group();
  private fore = new THREE.Group();
  private stars = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private smoke: THREE.Mesh[] = [];
  private lamp: THREE.MeshStandardMaterial;
  private skin = new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.42, metalness: 0.15 });
  private t = 0;
  private lift = 0;
  private flash = 0;
  private lastHp = 3;
  private last = { x: 0, z: 0 };

  constructor() {
    const { r, h } = BOSS_SIZE.bagger;
    const std = (color: string, roughness = 0.6, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const dark = std('#2b2e33', 0.8), steel = std('#8d949c', 0.35, 0.7), white = std('#ffffff', 0.15), black = std('#101014', 0.1), glass = std('#8fc9e8', 0.08, 0.2);
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };
    for (const s of [-1, 1]) {
      add(this.group, new RoundedBoxGeometry(0.75, 0.85, r * 1.9, 5, 0.38), dark, s * (r - 0.4), 0.43, 0);
      for (let i = 0; i < 4; i++) this.wheels.push(add(this.group, new THREE.CylinderGeometry(0.27, 0.27, 0.8, 6).rotateZ(Math.PI / 2), steel, s * (r - 0.4), 0.42, -1.1 + i * 0.73));
    }
    add(this.group, new THREE.CylinderGeometry(0.8, 0.9, 0.3, 24), dark, 0, 0.85, 0);
    this.upper.position.y = 0.95;
    this.group.add(this.upper);
    const top = h - 0.95;
    add(this.upper, new RoundedBoxGeometry(2.7, 0.85, 2.6, 4, 0.16), this.skin, 0, 0.42, 0.25);
    add(this.upper, new RoundedBoxGeometry(1.9, top - 0.6, 1.7, 4, 0.16), this.skin, -0.25, 0.6 + (top - 0.6) / 2, 0.1);
    // windscreen with eyes, eyebrows and a radiator grille for a mouth
    add(this.upper, new RoundedBoxGeometry(1.55, 0.72, 0.1, 3, 0.05), glass, -0.25, top - 0.55, -0.74);
    for (const s of [-1, 1]) {
      add(this.upper, new THREE.SphereGeometry(0.27, 22, 16), white, -0.25 + s * 0.36, top - 0.55, -0.78).scale.z = 0.5;
      add(this.upper, new THREE.SphereGeometry(0.13, 16, 12), black, -0.25 + s * 0.32, top - 0.58, -0.9).scale.z = 0.5;
      add(this.upper, new THREE.BoxGeometry(0.52, 0.11, 0.12), black, -0.25 + s * 0.36, top - 0.22, -0.88).rotation.z = s * 0.4;
    }
    for (let i = 0; i < 6; i++) add(this.upper, new THREE.BoxGeometry(0.12, 0.34, 0.08), black, -0.75 + i * 0.2, 0.42, -1.08);
    // the target: a red cross on the roof
    add(this.upper, new THREE.CylinderGeometry(0.55, 0.55, 0.05, 28), white, -0.25, top + 0.01, 0.1);
    for (const a of [0.78, -0.78]) add(this.upper, new THREE.BoxGeometry(0.85, 0.05, 0.17), std('#d8301f', 0.5), -0.25, top + 0.03, 0.1).rotation.y = a;
    this.lamp = std('#ff9a1f', 0.3);
    this.lamp.emissive.set('#ff7a00');
    add(this.upper, new THREE.CylinderGeometry(0.13, 0.15, 0.28, 14), this.lamp, 0.55, top + 0.12, 0.75);
    add(this.upper, new THREE.CylinderGeometry(0.09, 0.09, 0.9, 12), steel, 1.05, 1.2, 1.15);

    // boom, stick and shovel at his right side
    this.arm.position.set(1.0, 0.75, -0.7);
    this.upper.add(this.arm);
    add(this.arm, new RoundedBoxGeometry(0.34, 0.42, 2, 3, 0.08), this.skin, 0, 0, -0.9);
    this.fore.position.set(0, 0, -1.8);
    this.arm.add(this.fore);
    add(this.fore, new RoundedBoxGeometry(0.28, 1.35, 0.32, 3, 0.07), this.skin, 0, -0.5, 0);
    add(this.fore, new THREE.CylinderGeometry(0.62, 0.62, 1.5, 20, 1, false, Math.PI * 0.5, Math.PI * 1.15).rotateZ(Math.PI / 2), steel, -0.35, -1.25, -0.1);
    for (let i = 0; i < 5; i++) add(this.fore, new THREE.ConeGeometry(0.09, 0.32, 8).rotateX(-1.9), white, -0.98 + i * 0.31, -1.55, -0.68);

    const yellow = new THREE.MeshBasicMaterial({ color: '#fff06a' });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(this.stars, new THREE.OctahedronGeometry(0.18), yellow, Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1);
    }
    this.group.add(this.stars);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    const puff = new THREE.MeshStandardMaterial({ color: '#6a6d72', transparent: true, opacity: 0.6, roughness: 1 });
    for (let i = 0; i < 6; i++) this.smoke.push(add(this.group, new THREE.IcosahedronGeometry(0.28, 2), puff, 0, -5, 0));
  }

  update(b: BossState, dt: number) {
    this.t += dt;
    if (b.hp < this.lastHp) this.flash = 0.6;
    this.lastHp = b.hp;
    this.flash = Math.max(0, this.flash - dt);
    const { h, hDizzy } = BOSS_SIZE.bagger, dizzy = b.mode === 'dizzy', aim = b.mode === 'aim', charge = b.mode === 'charge';
    const drive = Math.min(1, Math.hypot(b.pos.x - this.last.x, b.pos.z - this.last.z) * 4);
    this.last = { x: b.pos.x, z: b.pos.z };
    // he rattles while he takes aim
    const shake = aim ? Math.sin(this.t * 70) * 0.05 : 0;
    this.group.position.set(b.pos.x + shake, b.pos.y, b.pos.z);
    this.group.rotation.y = b.yaw;
    const gone = b.mode === 'defeated' ? Math.max(0, 1 - b.modeTicks / 60) : 1;
    this.group.visible = gone > 0;
    this.group.scale.setScalar(Math.max(gone, 1e-3));
    // the cab sags onto the chassis when he is stuck
    const sag = dizzy ? (hDizzy - 0.95) / (h - 0.95) : 1 + Math.sin(this.t * 16) * 0.012;
    this.upper.scale.y += (sag - this.upper.scale.y) * Math.min(1, dt * 14);
    this.upper.rotation.x = charge ? 0.08 : aim ? -0.06 : 0;
    // shovel: up before the slam, then straight down; low and in front for the charge
    const want = b.mode === 'windup' ? 1.0 : b.mode === 'hit' ? 0.5 : charge ? 0.12 : dizzy ? -0.1 : 0.3 + Math.sin(this.t * 2) * 0.06;
    this.lift += (want - this.lift) * Math.min(1, dt * (b.mode === 'windup' ? 7 : 20));
    this.arm.rotation.x = this.lift;
    this.fore.rotation.x = -this.lift * 0.7 + (charge ? 0.5 : 0);
    for (const w of this.wheels) w.rotation.x -= drive * dt * 14;
    this.lamp.emissiveIntensity = aim || charge ? (Math.sin(this.t * 24) > 0 ? 3 : 0.2) : 0.5;
    this.smoke.forEach((s, i) => {
      const f = (this.t * (dizzy ? 1.1 : 0.7) + i / 6) % 1;
      s.position.set(1.05 + Math.sin(i * 9) * 0.2 * f, 2.6 + f * 1.8 - (dizzy ? 0.9 : 0), 1.15 + f * 0.5);
      s.scale.setScalar((dizzy || aim || charge ? 1.5 : 0.7) * Math.sin(f * Math.PI));
    });
    this.stars.visible = dizzy;
    this.stars.position.y = hDizzy + 0.7;
    this.stars.rotation.y = this.t * 4;
    this.skin.color.set(this.flash > 0 && Math.floor(this.flash * 20) % 2 ? '#ff5a5a' : YELLOW);
  }
}

const YELLOW = '#f5b81f';
