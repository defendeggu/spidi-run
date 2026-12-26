import * as THREE from 'three';
import { buildingPlan, entitiesOf, walkerAt, walkerSpeed, type BuildingDef, type LevelDef, type Vec3, type WalkerDef } from '@spidi/shared';
import { merge } from '../geometry';
import { ownBuilding, ownMaterial } from './ownBuildings';
import { Dog, doctorLook, fireLook, Person, policeLook, randomLook } from './personModel';

/** only passers-by this close to a player are drawn and moved (m) */
const VIEW = 90;
/** passers-by step aside when a player comes closer than this (m) */
const DODGE = 1.3;
/** height of the seat of somebody sitting (m) */
const SEAT = 0.5;

const WALLS = ['#f3e2c0', '#f0b88a', '#b8d0e8', '#d9896a', '#bcd0a8', '#f2d77a', '#f4f4f0', '#e8b8c0'];
const ROOFS = ['#a5503a', '#565d68', '#7d4a34', '#4e6a58', '#8e3f36', '#5b5753', '#b0694a', '#48607c'];
const TOWER_WALLS = ['#d8dde4', '#c9b8a0', '#a8b8c8', '#e0d0c0', '#b0c4b8', '#c8c8d8', '#e8e2d8', '#9fb0c0'];
const BRICK_WALLS = ['#a65a45', '#b87058', '#8f4f3e', '#c08a68', '#9a6a55', '#b9a48a', '#7f4a3c', '#a8765a'];

/** Wall and roof colour of a building, the same palettes as in Spidi Race. */
export function buildingColors({ model, variant: v = 0 }: BuildingDef) {
  // the church is light stone with a slate roof
  if (model.startsWith('tpl-church')) return { wall: new THREE.Color('#e8e2d4'), roof: new THREE.Color('#4f5866') };
  const tower = /^(building-skyscraper|skyline|office)/.test(model) || /^building-[lmn]$/.test(model);
  const walls = model.startsWith('tpl-retro') ? BRICK_WALLS : tower ? TOWER_WALLS : WALLS;
  return { wall: new THREE.Color(walls[v % walls.length]), roof: new THREE.Color(ROOFS[(v * 3 + 1) % ROOFS.length]) };
}

/** One instanced mesh per model; every building has its own wall and roof colour. */
export function buildingMeshes(list: BuildingDef[]): THREE.InstancedMesh[] {
  const models = new Map<string, BuildingDef[]>();
  for (const b of list) models.set(b.model, [...(models.get(b.model) ?? []), b]);
  return [...models].map(([model, items]) => {
    const plan = buildingPlan(model)!, g = ownBuilding(plan), wall: number[] = [], roof: number[] = [];
    const mesh = new THREE.InstancedMesh(g, ownMaterial(), items.length), m = new THREE.Matrix4();
    items.forEach((b, i) => {
      const c = buildingColors(b);
      wall.push(...c.wall.toArray());
      roof.push(...c.roof.toArray());
      mesh.setMatrixAt(i, m.makeRotationY(((b.rot ?? 0) * Math.PI) / 2).scale(new THREE.Vector3().setScalar(plan.unit)).setPosition(...b.at));
    });
    g.setAttribute('iWall', new THREE.InstancedBufferAttribute(new Float32Array(wall), 3));
    g.setAttribute('iRoof', new THREE.InstancedBufferAttribute(new Float32Array(roof), 3));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}

const PRAM_COLORS = ['#3a5f8a', '#8a3a5a', '#4a7a4a', '#6a6a72'];

/** A pram: round tub with a folding hood on a frame with four wheels and a push bar (from Spidi Race). */
function pram(color: string) {
  const g = new THREE.Group(), std = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide });
  const add = (parts: THREE.BufferGeometry[], c: string) => {
    const mesh = new THREE.Mesh(merge(parts), std(c));
    mesh.castShadow = true;
    g.add(mesh);
  };
  const bar = (pts: [number, number, number][], r = 0.012) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1), 12, r, 5);
  add([
    new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.23, 0.27, 0.42).translate(0, 0.8, 0.02),
    new THREE.SphereGeometry(1, 14, 7, Math.PI, Math.PI).rotateX(-Math.PI / 2).scale(0.24, 0.3, 0.36).rotateY(Math.PI).translate(0, 0.8, -0.03),
  ], color);
  add([new THREE.SphereGeometry(1, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.225, 0.05, 0.41).translate(0, 0.795, 0.02)], '#f1ede4');
  const steel: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [bar([[-0.2, 1.03, -0.62], [0, 1.03, -0.62], [0.2, 1.03, -0.62]], 0.018)];
  for (const s of [-1, 1]) {
    steel.push(bar([[s * 0.2, 0.17, 0.32], [s * 0.2, 0.52, -0.06], [s * 0.2, 0.78, -0.42], [s * 0.19, 1.03, -0.62]]), bar([[s * 0.2, 0.17, -0.32], [s * 0.2, 0.5, 0], [s * 0.19, 0.66, 0.24]]));
    for (const z of [-0.32, 0.32]) {
      dark.push(new THREE.TorusGeometry(0.15, 0.018, 5, 16).rotateY(Math.PI / 2).translate(s * 0.23, 0.168, z));
      for (let k = 0; k < 3; k++) steel.push(new THREE.BoxGeometry(0.008, 0.29, 0.01).rotateX((k * Math.PI) / 3).translate(s * 0.23, 0.168, z));
    }
  }
  add(steel, '#b4bac0');
  add(dark, '#26282c');
  return g;
}

interface Walker {
  def: WalkerDef;
  body: Person;
  dog?: Dog;
  leash?: THREE.Line;
  pram?: THREE.Group;
  /** step aside */
  dx: number;
  dz: number;
}

/** Buildings and passers-by of a level (Spidi town; models from Spidi Race). */
export class CityView {
  readonly group = new THREE.Group();
  readonly buildings: number;
  readonly walkers: Walker[];
  /** passers-by drawn right now (debug overlay) */
  visible = 0;
  private last = -1;

  /** null if the level has neither buildings nor passers-by */
  static of(level: LevelDef) {
    const buildings = entitiesOf(level, 'building'), walkers = entitiesOf(level, 'walker');
    return buildings.length || walkers.length ? new CityView(buildings, walkers) : null;
  }

  private constructor(buildings: BuildingDef[], walkers: WalkerDef[]) {
    this.buildings = buildings.length;
    if (buildings.length) this.group.add(...buildingMeshes(buildings));
    this.walkers = walkers.map((def) => {
      const { kind, look } = def, base = randomLook(look, look % 2 === 0, kind === 'child');
      const dressed = kind === 'police' ? policeLook(base) : kind === 'firefighter' ? fireLook(base) : kind === 'doctor' ? doctorLook(base) : base;
      const w: Walker = { def, body: new Person(dressed, kind === 'pram' ? 'pram' : kind === 'dog' ? 'leash' : 'free', look), dx: 0, dz: 0 };
      this.group.add(w.body.obj);
      if (kind === 'dog') {
        w.dog = new Dog(look, look);
        w.leash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#c0392b' }));
        w.leash.frustumCulled = false;
        this.group.add(w.dog.obj, w.leash);
      }
      if (kind === 'pram') this.group.add((w.pram = pram(PRAM_COLORS[look % PRAM_COLORS.length])));
      return w;
    });
  }

  /** Moves everybody to where time `t` (s) puts them. Once per frame, also in split screen; `all` = whole level in view. */
  update(t: number, players: readonly Vec3[], all = false) {
    const dt = this.last < 0 ? 0 : Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    this.visible = 0;
    for (const w of this.walkers) {
      const pose = walkerAt(w.def, t);
      const seen = all || players.some((p) => Math.hypot(p.x - pose.x, p.z - pose.z) < VIEW);
      for (const o of [w.body.obj, w.dog?.obj, w.leash, w.pram]) if (o) o.visible = seen;
      if (!seen) continue;
      this.visible++;

      // out of the way of a player, back again once he has passed
      let tx = 0, tz = 0;
      for (const p of players) {
        const ax = pose.x + w.dx - p.x, az = pose.z + w.dz - p.z, d = Math.hypot(ax, az);
        if (d >= DODGE || Math.abs(p.y - pose.y) > 1.8) continue;
        const [ux, uz] = d > 1e-3 ? [ax / d, az / d] : [1, 0];
        tx += w.dx + ux * (DODGE - d);
        tz += w.dz + uz * (DODGE - d);
      }
      const dodging = tx !== 0 || tz !== 0, k = Math.min(1, dt * (dodging ? 9 : 1.5));
      w.dx += (tx - w.dx) * k;
      w.dz += (tz - w.dz) * k;
      const off = Math.hypot(w.dx, w.dz);
      if (off > 1.6) {
        w.dx *= 1.6 / off;
        w.dz *= 1.6 / off;
      }

      const x = pose.x + w.dx, y = pose.y, z = pose.z + w.dz, speed = pose.moving ? walkerSpeed(w.def) : 0;
      w.body.obj.position.set(x, y, z);
      w.body.obj.rotation.y = pose.yaw;
      if (w.def.kind === 'sitter') w.body.sit(t, SEAT);
      else w.body.update(t, dt, speed);
      const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
      if (w.dog && w.leash) {
        // the dog trots ahead and a little to the side
        const gx = x + fx * 1.8 + fz * 0.5, gz = z + fz * 1.8 - fx * 0.5;
        w.dog.obj.position.set(gx, y, gz);
        w.dog.obj.rotation.y = pose.yaw;
        w.dog.update(t, dt, speed);
        const at = w.leash.geometry.attributes.position as THREE.BufferAttribute;
        at.setXYZ(0, x + fz * 0.22 + fx * 0.42, y + 1, z - fx * 0.22 + fz * 0.42);
        at.setXYZ(1, gx + fx * 0.25, y + 0.5, gz + fz * 0.25);
        at.needsUpdate = true;
      }
      if (w.pram) {
        w.pram.position.set(x + fx * 0.95, y, z + fz * 0.95);
        w.pram.rotation.y = pose.yaw;
      }
    }
  }
}
