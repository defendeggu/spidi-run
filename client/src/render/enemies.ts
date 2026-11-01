import * as THREE from 'three';
import { BOSS_SIZE, DEAD_TICKS, ENEMY_SIZE, type BossState, type EnemyKind, type EnemyState } from '@spidi/shared';

/**
 * Procedural enemy figures (own designs, concept 3.7): jelly blobs with big eyes.
 * Wackler = teal jelly that wobbles, Stachler = orange with spikes, Hüpfer = pink ball on springy
 * legs, Schütze = stone pot with a tube. König Wackler is a big Wackler with a crown.
 */
const LOOK: Record<EnemyKind, string> = { wackler: '#2ec4b6', stachler: '#ff8c32', huepfer: '#ff6fb5', schuetze: '#8d8f99' };

function eyes(body: THREE.Group, r: number, angry: boolean) {
  const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const black = new THREE.MeshBasicMaterial({ color: '#141414' });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 12, 8), white);
    eye.position.set(side * r * 0.34, r * 0.25, -r * 0.82);
    eye.scale.set(1, 1.2, 0.6);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 8, 6), black);
    pupil.position.set(side * r * 0.32, r * 0.22, -r * 0.98);
    body.add(eye, pupil);
    if (angry) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(r * 0.36, r * 0.07, r * 0.07), black);
      brow.position.set(side * r * 0.32, r * 0.52, -r * 0.92);
      brow.rotation.z = side * 0.4;
      body.add(brow);
    }
  }
}

export class EnemyModel {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private feet: THREE.Mesh[] = [];
  private t = Math.random() * 10;

  constructor(readonly kind: EnemyKind) {
    const { r, h } = ENEMY_SIZE[kind];
    const skin = new THREE.MeshLambertMaterial({ color: LOOK[kind] });
    const dark = new THREE.MeshLambertMaterial({ color: '#3a2a22' });
    this.group.add(this.body);
    if (kind === 'schuetze') {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h * 0.85, 14), skin);
      pot.position.y = h * 0.42;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.6, 10), new THREE.MeshLambertMaterial({ color: '#5a5c66' }));
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, h * 0.6, -r * 0.9);
      const head = new THREE.Group();
      head.position.y = h * 0.62;
      eyes(head, r * 0.8, true);
      this.body.add(pot, tube, head);
    } else {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), skin);
      blob.scale.set(1, (h * 0.55) / r, 1);
      blob.position.y = h * 0.5;
      this.body.add(blob);
      const head = new THREE.Group();
      head.position.y = h * 0.48;
      eyes(head, r, kind !== 'huepfer');
      this.body.add(head);
      if (kind === 'stachler') {
        const spike = new THREE.MeshLambertMaterial({ color: '#f4f1e6' });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const c = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 8), spike);
          const rr = i === 0 ? 0 : r * 0.55;
          c.position.set(Math.sin(a) * rr, h * 0.95 - (i === 0 ? -0.05 : 0.08), Math.cos(a) * rr);
          c.rotation.set(Math.cos(a) * (i ? 0.4 : 0), 0, -Math.sin(a) * (i ? 0.4 : 0));
          this.body.add(c);
        }
      }
      for (const side of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 10, 6), kind === 'huepfer' ? skin : dark);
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

export class BossModel {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private stars = new THREE.Group();
  private skin: THREE.MeshLambertMaterial;
  private t = 0;
  private flash = 0;
  private lastHp = 3;

  constructor() {
    const { r, h } = BOSS_SIZE;
    this.skin = new THREE.MeshLambertMaterial({ color: '#23a99c' });
    const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), this.skin);
    blob.scale.set(1.05, (h * 0.5) / r, 1.05);
    blob.position.y = h * 0.5;
    const head = new THREE.Group();
    head.position.y = h * 0.52;
    eyes(head, r, true);
    // a golden crown with jewels
    const gold = new THREE.MeshLambertMaterial({ color: '#ffcf3a', emissive: '#4a3200' });
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.35, 16, 1, true), new THREE.MeshLambertMaterial({ color: '#ffcf3a', emissive: '#4a3200', side: THREE.DoubleSide }));
    crown.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 6), gold);
      tip.position.set(Math.sin(a) * 0.75, 0.35, Math.cos(a) * 0.75);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshLambertMaterial({ color: i % 2 ? '#e8433a' : '#2f7fe0' }));
      gem.position.set(Math.sin(a) * 0.79, 0, Math.cos(a) * 0.79);
      crown.add(tip, gem);
    }
    crown.position.y = h + 0.05;
    this.body.add(blob, head, crown);
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshLambertMaterial({ color: '#3a2a22' }));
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
      else if (b.mode === 'dizzy') sy = BOSS_SIZE.hDizzy / BOSS_SIZE.h;
      else sy = 1 + Math.sin(this.t * 7) * 0.05;
      sxz = 1 / Math.sqrt(sy);
    }
    this.body.scale.set(sxz, sy, sxz);
    this.stars.visible = b.mode === 'dizzy';
    this.stars.position.y = BOSS_SIZE.hDizzy + 0.6;
    this.stars.rotation.y = this.t * 4;
    this.skin.color.set(this.flash > 0 && Math.floor(this.flash * 20) % 2 ? '#ff5a5a' : '#23a99c');
  }
}
