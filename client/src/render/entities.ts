import * as THREE from 'three';
import { DT, type EnemyKind, type Sim, type StarId } from '@spidi/shared';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BaggerModel } from './bagger';
import { EnemyModel, BossModel } from './enemies';
import { boxUv, merge } from './geometry';
import { surface, surfaceMaterial } from './textures';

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
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 4 });
  g.center();
  return g;
}

function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3);
  s.bezierCurveTo(-0.45, 0.0, -0.32, 0.38, 0, 0.18);
  s.bezierCurveTo(0.32, 0.38, 0.45, 0.0, 0, -0.3);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 });
  g.center();
  return g;
}

/** A thick coin: raised rim and a star on both faces. */
function coinGeometry() {
  const r = 0.32, profile = [[0, 0.028], [0.235, 0.028], [0.25, 0.05], [0.3, 0.052], [r, 0.034], [r, -0.034], [0.3, -0.052], [0.25, -0.05], [0.235, -0.028], [0, -0.028]];
  const disc = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 28);
  // hard edges between the rings of the profile
  const flat = disc.toNonIndexed();
  flat.computeVertexNormals();
  flat.rotateX(Math.PI / 2);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.075 : 0.17;
    if (i) star.lineTo(Math.sin(a) * rr, Math.cos(a) * rr);
    else star.moveTo(0, rr);
  }
  const relief = new THREE.ExtrudeGeometry(star, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1 });
  relief.translate(0, 0, -0.045);
  return merge([flat, relief]);
}

/** A crate out of boards with a frame and a diagonal brace on every side. */
function crateGeometry() {
  const size = surface('planks').size, parts: THREE.BufferGeometry[] = [];
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, turn = false, m?: THREE.Matrix4) => {
    const g = boxUv(new RoundedBoxGeometry(w, h, d, 1, 0.015), size, new THREE.Vector3(x * 3 + parts.length * 0.37, y, z * 3), turn).translate(x, y, z);
    if (m) g.applyMatrix4(m);
    parts.push(g);
  };
  add(0.9, 0.9, 0.9, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Matrix4().makeRotationY((i * Math.PI) / 2);
    add(0.13, 1, 0.13, 0.435, 0, 0.435, true, m);
    for (const y of [-0.435, 0.435]) add(0.76, 0.13, 0.1, 0, y, 0.44, false, m);
    const tilt = m.clone().multiply(new THREE.Matrix4().makeRotationZ(i % 2 ? 0.78 : -0.78));
    add(0.98, 0.11, 0.06, 0, 0, 0.445, false, tilt);
  }
  return merge(parts);
}

const FLAG = { on: '#2fc552', off: '#d8d3c8' };

/** Axis of the wire of a spring. */
class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(private r: number, private h: number, private turns: number) {
    super();
  }
  override getPoint(t: number, to = new THREE.Vector3()) {
    const a = t * this.turns * Math.PI * 2;
    return to.set(Math.cos(a) * this.r, t * this.h, Math.sin(a) * this.r);
  }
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
  private boss: BossModel | BaggerModel | null = null;
  private shots: THREE.Mesh[] = [];
  private waves: THREE.Mesh[] = [];
  private time = 0;
  private m = new THREE.Matrix4();

  constructor(
    private sim: Sim,
    /** stars collected in earlier runs are drawn glassy */
    collected: readonly StarId[] = [],
  ) {
    const coinGeo = coinGeometry();
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcb35', metalness: 0.45, roughness: 0.25, emissive: '#b87400', emissiveIntensity: 0.6 });
    const red = new THREE.MeshStandardMaterial({ color: '#ff3a34', metalness: 0.35, roughness: 0.26, emissive: '#8a0806', emissiveIntensity: 0.7 });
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
        o = new THREE.Mesh(star, new THREE.MeshStandardMaterial(old ? { color: '#8fc8ff', emissive: '#1d3b66', transparent: true, opacity: 0.55, roughness: 0.05 } : { color: '#ffd23c', emissive: '#b06a00', emissiveIntensity: 0.6, metalness: 0.45, roughness: 0.18 }));
        o.scale.setScalar(1.3);
      } else if (p.kind === 'heart') o = new THREE.Mesh(heart, new THREE.MeshStandardMaterial({ color: '#ff3f62', emissive: '#6a0018', emissiveIntensity: 0.6, roughness: 0.15 }));
      if (!o) return;
      o.castShadow = true;
      o.position.set(p.pos.x, p.pos.y, p.pos.z);
      this.items.set(i, o);
      this.group.add(o);
    });

    const metal = new THREE.MeshStandardMaterial({ color: '#d4d9e0', metalness: 0.9, roughness: 0.3 });
    const pad = new THREE.MeshStandardMaterial({ color: '#f0432a', roughness: 0.4 });
    const padRing = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 });
    const turns = 4, wire = new THREE.TubeGeometry(new Helix(0.29, 0.22, turns), turns * 20, 0.032, 7).translate(0, -0.11, 0);
    for (const s of sim.springs) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, 0.1, 28), metal);
      base.position.y = 0.05;
      const coil = new THREE.Mesh(wire, metal);
      coil.position.y = 0.2;
      coil.name = 'coil';
      const top = new THREE.Group();
      top.position.y = 0.32;
      top.name = 'top';
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.1, 28), pad);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28).rotateX(Math.PI / 2), padRing);
      ring.position.y = 0.045;
      top.add(plate, ring);
      g.add(base, coil, top);
      g.position.set(s.pos.x, s.pos.y, s.pos.z);
      g.traverse((o) => (o.castShadow = o.receiveShadow = true));
      this.springs.push(g);
      this.group.add(g);
    }

    const crateMat = surfaceMaterial('planks', '#f0c08a');
    const crateGeo = crateGeometry();
    for (const c of sim.crates) {
      const mesh = new THREE.Mesh(crateGeo, crateMat);
      mesh.position.set(c.pos.x, c.pos.y + 0.5, c.pos.z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.crates.push(mesh);
      this.group.add(mesh);
    }

    const pole = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.35 });
    const knobMat = new THREE.MeshStandardMaterial({ color: '#ffc62e', metalness: 0.8, roughness: 0.25, emissive: '#6a4200', emissiveIntensity: 0.5 });
    for (const c of sim.checkpoints) {
      const g = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.14, 14), surfaceMaterial('rock'));
      foot.position.y = 0.06;
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 12), pole);
      stick.position.y = 1.1;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6, 12, 3).translate(0.475, 0, 0), new THREE.MeshStandardMaterial({ color: FLAG.off, side: THREE.DoubleSide, roughness: 0.75 }));
      flag.position.set(0.04, 1.85, 0);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), knobMat);
      knob.position.y = 2.25;
      g.add(foot, stick, flag, knob);
      g.position.set(c.pos.x, c.pos.y, c.pos.z);
      g.traverse((o) => (o.castShadow = true));
      this.flags.push(flag);
      this.group.add(g);
    }

    for (const e of sim.enemies) this.addEnemy(e.kind);
    if (sim.boss) {
      this.boss = sim.boss.kind === 'bagger' ? new BaggerModel() : new BossModel();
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
      (f.material as THREE.MeshStandardMaterial).color.set(active ? FLAG.on : FLAG.off);
      f.rotation.y = Math.sin(this.time * 1.3 + i) * 0.2;
      // the cloth waves, the more the farther from the pole
      const p = f.geometry.getAttribute('position');
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 7 - this.time * 6 + i) * 0.11 * p.getX(k));
      p.needsUpdate = true;
      f.geometry.computeVertexNormals();
    });

    // phase 2 of the boss adds enemies to the simulation
    while (this.enemies.length < sim.enemies.length) this.addEnemy(sim.enemies[this.enemies.length].kind);
    sim.enemies.forEach((e, i) => this.enemies[i].update(e, dt));
    if (this.boss && sim.boss) this.boss.update(sim.boss, dt);

    this.pool(this.shots, sim.projectiles.filter((p) => p.alive).length, () => new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), new THREE.MeshStandardMaterial({ color: '#33264a', emissive: '#000000', roughness: 0.25 })));
    sim.projectiles.filter((p) => p.alive).forEach((p, i) => {
      const m = this.shots[i];
      m.position.set(p.pos.x, p.pos.y, p.pos.z);
      (m.material as THREE.MeshStandardMaterial).emissive.set(p.reflected ? '#3ab0ff' : '#000000');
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
