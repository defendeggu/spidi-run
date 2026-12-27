import * as THREE from 'three';
import { DECOR, entitiesOf, levelSurfaces, platformPosition, terrainOf, type DecorModel, type LevelDef, type MovingPlatformDef, type PhysicsWorld, type Vec3 } from '@spidi/shared';
import { lowGraphics } from '../renderer';
import { barrierMesh, boatPlatform, hookPlatform, propMeshes, Water } from './city/siteParts';
import { CityView } from './city/cityView';
import { blockMeshes, plankMesh } from './blockMeshes';
import { boxUv } from './geometry';
import { groundMeshes, vegetation } from './ground';
import { decorParts, isShared, scatter, wind, type Placement } from './nature';
import { Sky } from './sky';
import { gridTexture, isGrey, signTexture, surface, surfaceMaterial } from './textures';
import { THEMES } from './themes';

/** Scene of a level: sky, light, blocks, free boxes, decoration, moving platforms and signs. */
export class LevelView {
  readonly scene = new THREE.Scene();
  private platforms: THREE.Object3D[] = [];
  private water: Water | null = null;
  private platformDefs: MovingPlatformDef[];
  private sun: THREE.DirectionalLight;
  private sunDir: [number, number, number];
  private debugGroup: THREE.Group | null = null;
  private debugPhysics: PhysicsWorld | null = null;

  private sky: Sky;
  /** buildings and passers-by, null in levels without any */
  readonly city: CityView | null;

  constructor(readonly level: LevelDef) {
    const s = this.scene;
    const th = THEMES[level.theme];
    const tops = levelSurfaces(level);
    const x0 = Math.min(...tops.map((q) => q.x0)), x1 = Math.max(...tops.map((q) => q.x1)), z0 = Math.min(...tops.map((q) => q.z0)), z1 = Math.max(...tops.map((q) => q.z1));
    const low = Math.min(...tops.map((q) => q.y));
    this.sky = new Sky(th, { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, Math.hypot(x1 - x0, z1 - z0) / 2, low - 13, level.water === undefined);
    s.add(this.sky.group);
    if (level.water !== undefined) {
      this.water = new Water(level.water, { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, Math.hypot(x1 - x0, z1 - z0) / 2 + 200);
      s.add(this.water.mesh);
    }
    s.environment = this.sky.environment;
    s.environmentIntensity = th.ambient;
    s.fog = new THREE.Fog(th.horizon, th.fogNear, th.fogFar);
    s.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemi));
    this.sun = new THREE.DirectionalLight(th.sun, th.sunIntensity);
    this.sunDir = th.sunDir;
    if (!lowGraphics) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const c = this.sun.shadow.camera;
      c.left = c.bottom = -SHADOW;
      c.right = c.top = SHADOW;
      c.near = 1;
      c.far = 110;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.05;
      this.sun.shadow.radius = 2.5;
    }
    s.add(this.sun, this.sun.target);

    for (const b of level.boxes ?? []) {
      const look = b.look ?? 'floor';
      const mesh = look === 'barrier' ? barrierMesh(...b.size)
        : new THREE.Mesh(boxUv(new THREE.BoxGeometry(...b.size), 1, new THREE.Vector3(...b.at)), isGrey(look) ? gridMaterial(look) : surfaceMaterial('masonry'));
      mesh.position.set(...b.at);
      if (b.rot) mesh.rotation.set(...(b.rot.map((d) => THREE.MathUtils.degToRad(d)) as [number, number, number]));
      mesh.castShadow = true;
      this.addStatic(mesh);
    }
    for (const m of blockMeshes(level)) this.addStatic(m);
    const terrain = terrainOf(level);
    if (terrain) s.add(...groundMeshes(level, terrain));
    if (level.theme !== 'grey') {
      const plants = vegetation(level, th);
      if (plants.length) s.add(...plants);
    }
    const decor = new Map<DecorModel, Placement[]>();
    for (const d of entitiesOf(level, 'decor')) {
      const list = decor.get(d.model) ?? [];
      decor.set(d.model, list);
      list.push({ x: d.at[0], y: d.at[1], z: d.at[2], yaw: d.yaw ?? 0, scale: (d.scale ?? DECOR[d.model].scale) / DECOR[d.model].scale });
    }
    for (const [model, list] of decor) s.add(...scatter(decorParts(model), list));

    this.city = CityView.of(level);
    if (this.city) s.add(this.city.group);
    const props = entitiesOf(level, 'prop');
    if (props.length) s.add(...propMeshes(props));

    this.platformDefs = entitiesOf(level, 'platform');
    for (const p of this.platformDefs) {
      const mesh = level.theme === 'grey' ? new THREE.Mesh(boxUv(new THREE.BoxGeometry(...p.size), 1), gridMaterial('platform')) : p.style === 'hook' ? hookPlatform(...p.size) : p.style === 'boat' ? boatPlatform(...p.size) : plankMesh(...p.size);
      mesh.castShadow = mesh.receiveShadow = true;
      s.add(mesh);
      this.platforms.push(mesh);
    }
    for (const sign of entitiesOf(level, 'sign')) s.add(makeSign(sign.at, sign.text, sign.yaw ?? 0));
    this.update(0, { x: level.spawn[0], y: level.spawn[1], z: level.spawn[2] });
  }

  private addStatic(mesh: THREE.Mesh) {
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);
  }

  /** Platforms at simulation time `t` (seconds, may lie between ticks) and the sun around `focus`. */
  update(t: number, focus: Vec3) {
    wind.value = t;
    this.sky.update(t, focus);
    this.water?.drift(t);
    this.platformDefs.forEach((def, i) => {
      const p = platformPosition(def, t);
      this.platforms[i].position.set(p.x, p.y, p.z);
    });
    // the shadow camera travels with the player: sharp shadows near Spidi on a small shadow map
    const [dx, dy, dz] = this.sunDir;
    // moved in steps, otherwise the edges of all shadows would crawl
    const [fx, fy, fz] = [focus.x, focus.y, focus.z].map((v) => Math.round(v * 2) / 2);
    this.sun.target.position.set(fx, fy, fz);
    this.sun.position.set(fx + dx * 1.6, fy + dy * 1.6, fz + dz * 1.6);
    if (this.debugGroup) this.updateDebug(t);
  }

  /** Debug overlay: wireframes of the collision shapes. */
  showCollision(physics: PhysicsWorld | null) {
    if (this.debugGroup) {
      this.scene.remove(this.debugGroup);
      this.debugGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      this.debugGroup = null;
    }
    this.debugPhysics = physics;
    if (!physics) return;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#ff00ff', wireframe: true, depthTest: false, transparent: true, opacity: 0.6 });
    const lineMat = new THREE.LineBasicMaterial({ color: '#ff00ff', depthTest: false, transparent: true, opacity: 0.6 });
    for (const sh of physics.shapes) {
      let o: THREE.Object3D;
      if (sh.kind === 'box') {
        o = new THREE.Mesh(new THREE.BoxGeometry(sh.half.x * 2, sh.half.y * 2, sh.half.z * 2), mat);
        o.position.set(sh.at.x, sh.at.y, sh.at.z);
        o.quaternion.set(sh.rot.x, sh.rot.y, sh.rot.z, sh.rot.w);
        o.userData.dynamic = sh.dynamic;
      } else if (sh.kind === 'cylinder') {
        o = new THREE.Mesh(new THREE.CylinderGeometry(sh.radius, sh.radius, sh.halfHeight * 2, 16, 1), mat);
        o.position.set(sh.at.x, sh.at.y, sh.at.z);
      } else if (sh.kind === 'mesh') {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(sh.vertices, 3));
        geo.setIndex(new THREE.BufferAttribute(sh.indices, 1));
        o = new THREE.Mesh(geo, mat);
      } else {
        const pts: number[] = [];
        for (let i = 0; i < sh.points.length; i++) for (let j = i + 1; j < sh.points.length; j++) pts.push(sh.points[i].x, sh.points[i].y, sh.points[i].z, sh.points[j].x, sh.points[j].y, sh.points[j].z);
        o = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), lineMat);
      }
      o.userData.id = sh.id;
      o.renderOrder = 10;
      g.add(o);
    }
    this.debugGroup = g;
    this.scene.add(g);
  }

  private updateDebug(t: number) {
    // dynamic shapes are the platforms, in the same order; switched-off colliders (crates) disappear
    let i = 0;
    for (const m of this.debugGroup!.children) {
      m.visible = this.debugPhysics?.isEnabled(m.userData.id) ?? true;
      if (!m.userData.dynamic) continue;
      const def = this.platformDefs[i++];
      if (!def) continue;
      const p = platformPosition(def, t);
      m.position.set(p.x, p.y, p.z);
    }
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      // instances free their matrices; trees and grass keep their geometry for the next level
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
      if (m.geometry && !isShared(m.geometry)) m.geometry.dispose();
    });
    this.sun.shadow.map?.dispose();
    this.sky.dispose();
    this.water?.dispose();
  }
}

/** half the width of the area with real shadows around Spidi (m) */
const SHADOW = 26;

const gridMaterials = new Map<string, THREE.Material>();
function gridMaterial(look: Parameters<typeof gridTexture>[0]) {
  let m = gridMaterials.get(look);
  if (!m) {
    const map = gridTexture(look);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    gridMaterials.set(look, (m = new THREE.MeshStandardMaterial({ map, roughness: 0.85 })));
  }
  return m;
}

/** Wooden sign: a board in a frame on two posts, slightly askew. */
function makeSign(at: [number, number, number], text: string, yaw: number) {
  const g = new THREE.Group();
  const wood = surfaceMaterial('planks', '#b98a5c'), size = surface('planks').size;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[] = wood) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  for (const x of [-0.62, 0.62]) add(boxUv(new THREE.CylinderGeometry(0.055, 0.07, 1.95, 8).translate(x, 0.9, -0.09), size, undefined, true));
  const board = new THREE.BoxGeometry(1.7, 0.85, 0.07).translate(0, 1.5, 0);
  add(board, [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: signTexture(text), roughness: 0.8 }), wood]);
  for (const [w, h, x, y] of [[1.84, 0.08, 0, 1.94], [1.84, 0.08, 0, 1.06], [0.08, 0.92, -0.88, 1.5], [0.08, 0.92, 0.88, 1.5]]) add(boxUv(new THREE.BoxGeometry(w, h, 0.12).translate(x, y, 0), size));
  g.position.set(...at);
  g.rotation.set(0, yaw, ((text.length % 5) - 2) * 0.008, 'YXZ');
  return g;
}
