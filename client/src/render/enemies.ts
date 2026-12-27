import * as THREE from 'three';
import { BOSS_SIZE, DEAD_TICKS, ENEMY_SIZE, type BossState, type EnemyKind, type EnemyState } from '@spidi/shared';
import { surfaceMaterial } from './textures';

/**
 * Procedural enemy figures (own designs, concept 3.7): glossy jelly blobs with big eyes.
 * Wackler = teal jelly that wobbles, Stachler = orange with spikes, Hüpfer = pink ball on springy
 * legs, Schütze = stone pot with a tube. König Wackler is a big Wackler with a crown.
 */
const LOOK: Record<EnemyKind, string> = { wackler: '#2ec4b6', stachler: '#ff8c32', huepfer: '#ff6fb5', schuetze: '#8d8f99' };

/** Glossy jelly: a clear coat over a soft, slightly glowing body. */
const jelly = (color: string) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12, emissive: color, emissiveIntensity: 0.14 });
const solid = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Blob: wide at the bottom like a drop of jelly. */
function blobGeometry(r: number, half: number, wide = 0.1) {
  const g = new THREE.SphereGeometry(r, 36, 26), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / r, k = 1 - y * wide;
    p.setXYZ(i, p.getX(i) * k, y * half, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function eyes(body: THREE.Group, r: number, angry: boolean, mouth: 'teeth' | 'smile' | 'none' = 'none') {
  const white = solid('#ffffff', 0.12), black = solid('#101014', 0.08), shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x * r, y * r, z * r);
    body.add(o);
    return o;
  };
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(r * 0.27, 22, 16), white, side * 0.33, 0.25, -0.82).scale.set(1, 1.2, 0.62);
    add(new THREE.SphereGeometry(r * 0.135, 16, 12), black, side * 0.3, 0.22, -0.95).scale.set(1, 1.15, 0.55);
    add(new THREE.SphereGeometry(r * 0.04, 8, 6), shine, side * 0.3 + 0.05, 0.3, -1.025);
    if (angry) {
      const brow = add(new THREE.CapsuleGeometry(r * 0.05, r * 0.3, 4, 8).rotateZ(Math.PI / 2), black, side * 0.32, 0.56, -0.9);
      brow.rotation.z = side * 0.42;
    }
  }
  if (mouth === 'none') return;
  const dark = solid('#4a0f1c', 0.5);
  if (mouth === 'smile') {
    add(new THREE.TorusGeometry(r * 0.2, r * 0.035, 8, 18, Math.PI).rotateZ(Math.PI), dark, 0, -0.14, -0.985);
    return;
  }
  add(new THREE.SphereGeometry(r * 0.2, 18, 12), dark, 0, -0.24, -0.96).scale.set(1.35, 0.62, 0.55);
  for (const x of [-0.13, 0.13]) add(new THREE.ConeGeometry(r * 0.055, r * 0.14, 10).rotateX(Math.PI), white, x, -0.18, -1.06);
}

export class EnemyModel {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private feet: THREE.Mesh[] = [];
  private t = Math.random() * 10;

  constructor(readonly kind: EnemyKind) {
    const { r, h } = ENEMY_SIZE[kind];
    const skin = kind === 'schuetze' ? surfaceMaterial('masonry') : jelly(LOOK[kind]);
    const dark = solid('#3a2a22', 0.5);
    this.group.add(this.body);
    if (kind === 'schuetze') {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h * 0.85, 28), skin);
      pot.position.y = h * 0.42;
      const iron = solid('#4b4f5a', 0.35, 0.85);
      for (const [y, k] of [[0.08, 0.99], [0.8, 0.83]]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * k, 0.045, 10, 32).rotateX(Math.PI / 2), iron);
        hoop.position.y = h * y;
        this.body.add(hoop);
      }
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.6, 20), iron);
      const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 10, 24).rotateX(Math.PI / 2), iron);
      muzzle.position.y = -0.3;
      tube.add(muzzle);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, h * 0.6, -r * 0.9);
      const head = new THREE.Group();
      head.position.y = h * 0.62;
      eyes(head, r * 0.8, true);
      this.body.add(pot, tube, head);
    } else {
      const blob = new THREE.Mesh(blobGeometry(r, h * 0.55, kind === 'huepfer' ? 0 : 0.1), skin);
      blob.position.y = h * 0.5;
      this.body.add(blob);
      const head = new THREE.Group();
      head.position.y = h * 0.48;
      eyes(head, r, kind !== 'huepfer', kind === 'huepfer' ? 'smile' : 'teeth');
      this.body.add(head);
      if (kind === 'stachler') {
        const spike = solid('#f6efdc', 0.3);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const c = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 16), spike);
          const rr = i === 0 ? 0 : r * 0.55;
          c.position.set(Math.sin(a) * rr, h * 0.95 - (i === 0 ? -0.05 : 0.08), Math.cos(a) * rr);
          c.rotation.set(Math.cos(a) * (i ? 0.4 : 0), 0, -Math.sin(a) * (i ? 0.4 : 0));
          this.body.add(c);
        }
      }
      for (const side of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 18, 12), kind === 'huepfer' ? skin : dark);
        foot.scale.set(1, 0.6, 1.3);
        foot.position.set(side * r * 0.45, r * 0.12, 0);
        this.group.add(foot);
        this.feet.push(foot);
      }
    }
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  update(e: EnemyState, dt: number) {
    this.t += dt;
    this.group.visible = e.alive;
    if (!e.alive) return;
    this.group.position.set(e.pos.x, e.pos.y, e.pos.z);
    this.group.rotation.y = e.yaw;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    let sy = 1, sxz = 1, tilt = 0;
    if (e.mode === 'dead') {
      // squashed flat, then gone
      sy = Math.max(0.15, 1 - (e.modeTicks / DEAD_TICKS) * 3);
      sxz = 1 + (1 - sy) * 0.5;
    } else if (e.mode === 'stun') {
      tilt = Math.sin(this.t * 20) * 0.3;
    } else if (this.kind === 'huepfer') {
      // crouches before the jump, stretches in the air
      sy = e.mode === 'hop' ? 1.15 : 1 - Math.max(0, Math.sin(this.t * 6)) * 0.12;
      sxz = 1 / Math.sqrt(sy);
    } else if (this.kind !== 'schuetze') {
      // jelly wobble, faster when walking
      const w = Math.sin(this.t * (6 + speed * 3)) * 0.08;
      sy = 1 + w;
      sxz = 1 - w * 0.5;
    }
    this.body.scale.set(sxz, sy, sxz);
    this.body.rotation.z = tilt;
    this.feet.forEach((f, i) => {
      f.position.z = Math.sin(this.t * 9 + i * Math.PI) * 0.12 * Math.min(1, speed);
    });
  }
}

const SIZE = BOSS_SIZE['koenig-wackler'];

export class BossModel {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private stars = new THREE.Group();
  private skin: THREE.MeshPhysicalMaterial;
  private t = 0;
  private flash = 0;
  private lastHp = 3;

  constructor() {
    const { r, h } = SIZE;
    this.skin = jelly('#23a99c');
    const blob = new THREE.Mesh(blobGeometry(r, h * 0.5, 0.12), this.skin);
    blob.scale.set(1.05, 1, 1.05);
    blob.position.y = h * 0.5;
    const head = new THREE.Group();
    head.position.y = h * 0.52;
    eyes(head, r, true, 'teeth');
    // a golden crown with jewels
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc62e', metalness: 0.85, roughness: 0.22, emissive: '#6a4200', emissiveIntensity: 0.4 });
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.35, 40, 1, true), new THREE.MeshStandardMaterial({ color: '#ffc62e', metalness: 0.85, roughness: 0.22, emissive: '#6a4200', emissiveIntensity: 0.4, side: THREE.DoubleSide }));
    crown.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 14), gold);
      tip.position.set(Math.sin(a) * 0.75, 0.35, Math.cos(a) * 0.75);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), solid(i % 2 ? '#e8332a' : '#2f7fe0', 0.08));
      gem.position.set(Math.sin(a) * 0.79, 0, Math.cos(a) * 0.79);
      crown.add(tip, gem);
    }
    crown.position.y = h + 0.05;
    this.body.add(blob, head, crown);
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 22, 14), solid('#3a2a22', 0.5));
      foot.scale.set(1, 0.6, 1.4);
      foot.position.set(side * 0.8, 0.18, 0);
      this.body.add(foot);
    }
    const starMat = new THREE.MeshBasicMaterial({ color: '#fff06a' });
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), starMat);
      const a = (i / 5) * Math.PI * 2;
      s.position.set(Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1);
      this.stars.add(s);
    }
    this.group.add(this.body, this.stars);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  update(b: BossState, dt: number) {
    this.t += dt;
    if (b.hp < this.lastHp) this.flash = 0.6;
    this.lastHp = b.hp;
    this.flash = Math.max(0, this.flash - dt);
    this.group.position.set(b.pos.x, b.pos.y, b.pos.z);
    this.group.rotation.y = b.yaw;
    let sy = 1, sxz = 1;
    if (b.mode === 'defeated') {
      const s = Math.max(0, 1 - b.modeTicks / 60);
      this.group.scale.setScalar(s);
      this.group.visible = s > 0;
    } else {
      this.group.scale.setScalar(1);
      if (b.mode === 'windup') sy = 0.8;
      else if (b.mode === 'jump') sy = 1.12;
      else if (b.mode === 'dizzy') sy = SIZE.hDizzy / SIZE.h;
      else sy = 1 + Math.sin(this.t * 7) * 0.05;
      sxz = 1 / Math.sqrt(sy);
    }
    this.body.scale.set(sxz, sy, sxz);
    this.stars.visible = b.mode === 'dizzy';
    this.stars.position.y = SIZE.hDizzy + 0.6;
    this.stars.rotation.y = this.t * 4;
    this.skin.color.set(this.flash > 0 && Math.floor(this.flash * 20) % 2 ? '#ff5a5a' : '#23a99c');
    this.skin.emissive.copy(this.skin.color);
  }
}
