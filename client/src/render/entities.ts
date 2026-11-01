import * as THREE from 'three';
import { DT, type EnemyKind, type Sim, type StarId } from '@spidi/shared';
import { EnemyModel, BossModel } from './enemies';

/** A five-pointed star, extruded. */
function starGeometry(r = 0.55) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rr = i % 2 ? r * 0.45 : r;
    const x = Math.sin(a) * rr, y = Math.cos(a) * rr;
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 });
  g.center();
  return g;
}

function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3);
  s.bezierCurveTo(-0.45, 0.0, -0.32, 0.38, 0, 0.18);
  s.bezierCurveTo(0.32, 0.38, 0.45, 0.0, 0, -0.3);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  g.center();
  return g;
}

function crateTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c98d4b';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#8e5a2b';
  g.fillRect(0, 0, 64, 7);
  g.fillRect(0, 57, 64, 7);
  g.fillRect(0, 0, 7, 64);
  g.fillRect(57, 0, 7, 64);
  g.save();
  g.translate(32, 32);
  g.rotate(Math.PI / 4);
  g.fillRect(-40, -4, 80, 8);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** collected pickups shrink and rise for this long (s) */
const POP = 0.3;

/**
 * Pickups, springs, crates, checkpoints, enemies, the boss, shots and shockwaves of a running
 * simulation. Static ones are built once; update() follows the simulation state every frame.
 */
export class EntityView {
  readonly group = new THREE.Group();
  private coins: THREE.InstancedMesh;
  private reds: THREE.InstancedMesh;
  private coinIdx: number[] = [];
  private redIdx: number[] = [];
  private takenAt = new Map<number, number>();
  private items = new Map<number, THREE.Object3D>();
  private springs: THREE.Group[] = [];
  private crates: THREE.Mesh[] = [];
  private flags: THREE.Mesh[] = [];
  private enemies: EnemyModel[] = [];
  private boss: BossModel | null = null;
  private shots: THREE.Mesh[] = [];
  private waves: THREE.Mesh[] = [];
  private time = 0;
  private m = new THREE.Matrix4();

  constructor(
    private sim: Sim,
    /** stars collected in earlier runs are drawn glassy */
    collected: readonly StarId[] = [],
  ) {
    const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20);
    coinGeo.rotateX(Math.PI / 2);
    const gold = new THREE.MeshLambertMaterial({ color: '#ffd23f', emissive: '#6b4b00' });
    const red = new THREE.MeshLambertMaterial({ color: '#ff3b3b', emissive: '#5a0000' });
    sim.pickups.forEach((p, i) => {
      if (p.kind === 'coin') this.coinIdx.push(i);
      else if (p.kind === 'redcoin') this.redIdx.push(i);
    });
    this.coins = new THREE.InstancedMesh(coinGeo, gold, Math.max(1, this.coinIdx.length));
    this.reds = new THREE.InstancedMesh(coinGeo, red, Math.max(1, this.redIdx.length));
    this.coins.count = this.coinIdx.length;
    this.reds.count = this.redIdx.length;
    this.coins.castShadow = this.reds.castShadow = true;
    this.coins.frustumCulled = this.reds.frustumCulled = false;
    this.group.add(this.coins, this.reds);

    const star = starGeometry();
    const heart = heartGeometry();
    sim.pickups.forEach((p, i) => {
      let o: THREE.Mesh | null = null;
      if (p.kind === 'star') {
        const old = !!p.star && collected.includes(p.star);
        o = new THREE.Mesh(star, new THREE.MeshLambertMaterial(old ? { color: '#8fc8ff', emissive: '#1d3b66', transparent: true, opacity: 0.6 } : { color: '#ffe066', emissive: '#a07000' }));
        o.scale.setScalar(1.3);
      } else if (p.kind === 'heart') o = new THREE.Mesh(heart, new THREE.MeshLambertMaterial({ color: '#ff4d6d', emissive: '#4a0010' }));
      if (!o) return;
      o.castShadow = true;
      o.position.set(p.pos.x, p.pos.y, p.pos.z);
      this.items.set(i, o);
      this.group.add(o);
    });

    const metal = new THREE.MeshLambertMaterial({ color: '#c9ced6' });
    const pad = new THREE.MeshLambertMaterial({ color: '#ff5a3c' });
    for (const s of sim.springs) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.1, 16), metal);
      base.position.y = 0.05;
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 10, 1, true), new THREE.MeshLambertMaterial({ color: '#7d8590', side: THREE.DoubleSide }));
      coil.position.y = 0.2;
      coil.name = 'coil';
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16), pad);
      top.position.y = 0.32;
      top.name = 'top';
      g.add(base, coil, top);
      g.position.set(s.pos.x, s.pos.y, s.pos.z);
      g.traverse((o) => (o.castShadow = true));
      this.springs.push(g);
      this.group.add(g);
    }

    const crateMat = new THREE.MeshLambertMaterial({ map: crateTexture() });
    const crateGeo = new THREE.BoxGeometry(1, 1, 1);
    for (const c of sim.crates) {
      const mesh = new THREE.Mesh(crateGeo, crateMat);
      mesh.position.set(c.pos.x, c.pos.y + 0.5, c.pos.z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.crates.push(mesh);
      this.group.add(mesh);
    }

    const pole = new THREE.MeshLambertMaterial({ color: '#e8e8e8' });
    for (const c of sim.checkpoints) {
      const g = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), pole);
      stick.position.y = 1.1;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshLambertMaterial({ color: '#b0b0b0', side: THREE.DoubleSide }));
      flag.position.set(0.42, 1.9, 0);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: '#ffd23f' }));
      knob.position.y = 2.25;
      g.add(stick, flag, knob);
      g.position.set(c.pos.x, c.pos.y, c.pos.z);
      g.traverse((o) => (o.castShadow = true));
      this.flags.push(flag);
      this.group.add(g);
    }

    for (const e of sim.enemies) this.addEnemy(e.kind);
    if (sim.boss) {
      this.boss = new BossModel();
      this.group.add(this.boss.group);
    }
  }

  private addEnemy(kind: EnemyKind) {
    const m = new EnemyModel(kind);
    this.enemies.push(m);
    this.group.add(m.group);
  }

  /** Follows the simulation state of the last tick. */
  update(dt: number) {
    const sim = this.sim;
    this.time += dt;
    const now = sim.tick * DT;
    const spin = this.time * 3;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin);
    const place = (mesh: THREE.InstancedMesh, idx: number[]) => {
      idx.forEach((pi, k) => {
        const p = sim.pickups[pi];
        let s = 1, lift = 0;
        if (p.taken) {
          if (!this.takenAt.has(pi)) this.takenAt.set(pi, this.time);
          const f = (this.time - this.takenAt.get(pi)!) / POP;
          s = Math.max(0, 1 - f);
          lift = f * 0.8;
        }
        if (p.hidden) s = 0;
        this.m.compose(new THREE.Vector3(p.pos.x, p.pos.y + lift + Math.sin(this.time * 2 + pi) * 0.05, p.pos.z), q, new THREE.Vector3(s, s, s));
        mesh.setMatrixAt(k, this.m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    place(this.coins, this.coinIdx);
    place(this.reds, this.redIdx);

    for (const [i, o] of this.items) {
      const p = sim.pickups[i];
      o.visible = !p.hidden && !p.taken;
      o.rotation.y = spin * (p.kind === 'star' ? 0.7 : 1);
      o.position.y = p.pos.y + Math.sin(this.time * 2 + i) * 0.1;
    }

    sim.springs.forEach((s, i) => {
      const age = now - s.firedAt * DT;
      // squeezed on launch, then wobbles back
      const k = age < 0.6 ? 1 + Math.sin(age * 30) * Math.exp(-age * 7) * 0.6 : 1;
      const g = this.springs[i];
      g.getObjectByName('coil')!.scale.y = k;
      g.getObjectByName('top')!.position.y = 0.12 + 0.2 * k;
    });
    sim.crates.forEach((c, i) => (this.crates[i].visible = !c.broken));
    this.flags.forEach((f, i) => {
      const active = sim.run.checkpoint === i;
      (f.material as THREE.MeshLambertMaterial).color.set(active ? '#3cd15a' : '#b0b0b0');
      f.rotation.y = Math.sin(this.time * 3 + i) * 0.25;
    });

    // phase 2 of the boss adds enemies to the simulation
    while (this.enemies.length < sim.enemies.length) this.addEnemy(sim.enemies[this.enemies.length].kind);
    sim.enemies.forEach((e, i) => this.enemies[i].update(e, dt));
    if (this.boss && sim.boss) this.boss.update(sim.boss, dt);

    this.pool(this.shots, sim.projectiles.filter((p) => p.alive).length, () => new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshLambertMaterial({ color: '#3a2d4f', emissive: '#000000' })));
    sim.projectiles.filter((p) => p.alive).forEach((p, i) => {
      const m = this.shots[i];
      m.position.set(p.pos.x, p.pos.y, p.pos.z);
      (m.material as THREE.MeshLambertMaterial).emissive.set(p.reflected ? '#3ab0ff' : '#000000');
    });
    const waves = sim.boss?.waves ?? [];
    this.pool(this.waves, waves.length, () => {
      const g = new THREE.RingGeometry(0.93, 1, 48);
      g.rotateX(-Math.PI / 2);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    });
    waves.forEach((w, i) => {
      const m = this.waves[i];
      m.position.set(w.centre.x, w.centre.y + 0.05, w.centre.z);
      m.scale.set(w.r, 1, w.r);
    });
  }

  /** Grows a pool of meshes and shows the first n. */
  private pool(list: THREE.Mesh[], n: number, make: () => THREE.Mesh) {
    while (list.length < n) {
      const m = make();
      list.push(m);
      this.group.add(m);
    }
    list.forEach((m, i) => (m.visible = i < n));
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
}
