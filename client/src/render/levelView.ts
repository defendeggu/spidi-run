import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  blockBounds, BLOCKS, DECOR, entitiesOf, platformPosition, rampPoints, type BlockLook, type DecorModel, type LevelDef, type MovingPlatformDef,
  type PhysicsWorld, type Vec3,
} from '@spidi/shared';
import { lowGraphics } from '../renderer';
import { blockTexture, signTexture } from './textures';
import { THEMES } from './themes';

/**
 * BoxGeometry whose UVs run in metres, so a 1 m texture keeps its size on every face.
 * Face order of BoxGeometry: +x, −x, +y, −y, +z, −z (4 vertices each).
 */
function meterBox(sx: number, sy: number, sz: number) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const scale: [number, number][] = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * scale[f][0], uv.getY(i) * scale[f][1]);
    }
  }
  uv.needsUpdate = true;
  return g;
}

const materials = new Map<string, THREE.Material>();
function material(look: BlockLook, face: 'top' | 'side' = 'top') {
  const key = `${look}:${face}`;
  let m = materials.get(key);
  if (!m) {
    // clouds glow a little, so they stay white on their shadow side
    m = new THREE.MeshLambertMaterial({ map: blockTexture(look, face), emissive: look === 'cloud' ? '#8394a8' : '#000000' });
    materials.set(key, m);
  }
  return m;
}

/** Materials of a block cell, in BoxGeometry face order: the top layer shows the top face (grass). */
function cellMaterials(look: BlockLook, cap: boolean): THREE.Material[] {
  const body = look === 'grass' ? material('dirt', 'side') : material(look, 'side');
  if (!cap) return [body, body, body, body, body, body];
  const side = material(look, 'side');
  return [side, side, material(look, 'top'), body, side, side];
}

/** A ramp wedge with UVs in metres; group 0 = the slope (top look), group 1 = the other faces. */
function wedgeGeometry(pts: Vec3[]) {
  // points: 4 bottom corners (x0z0, x1z0, x0z1, x1z1), then the 2 points of the high edge
  const [b00, b10, b01, b11, h0, h1] = pts;
  const highAt = (p: Vec3) => [h0, h1].some((h) => h.x === p.x && h.z === p.z);
  const bottom = [b00, b10, b11, b01];
  const low = bottom.filter((p) => !highAt(p));
  const highBottom = bottom.filter(highAt);
  const pos: number[] = [], uv: number[] = [];
  const tri = (a: Vec3, b: Vec3, c: Vec3) => {
    // planar UVs along the dominant axis of the face normal
    const n = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).cross(new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (const p of [a, b, c]) {
      pos.push(p.x, p.y, p.z);
      if (ay >= ax && ay >= az) uv.push(p.x, p.z);
      else if (ax >= az) uv.push(p.z, p.y);
      else uv.push(p.x, p.y);
    }
  };
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const g = new THREE.BufferGeometry();
  // slope: the two low bottom corners and the high edge, wound to face up
  const [l0, l1] = low, [t0, t1] = [h0, h1];
  const slope = [l0, l1, t1, t0];
  const up = new THREE.Vector3(l1.x - l0.x, l1.y - l0.y, l1.z - l0.z).cross(new THREE.Vector3(t0.x - l0.x, t0.y - l0.y, t0.z - l0.z)).y > 0;
  if (up) quad(slope[0], slope[1], slope[2], slope[3]);
  else quad(slope[0], slope[3], slope[2], slope[1]);
  const slopeCount = pos.length / 3;
  // bottom (facing down), the high vertical wall, the two triangular sides
  quad(b00, b10, b11, b01);
  const [hb0, hb1] = highBottom;
  const wall = [hb0, hb1, [h0, h1].find((h) => h.x === hb1.x && h.z === hb1.z)!, [h0, h1].find((h) => h.x === hb0.x && h.z === hb0.z)!];
  quad(wall[0], wall[1], wall[2], wall[3]);
  quad(wall[0], wall[3], wall[2], wall[1]);
  for (const lp of low) {
    const hb = highBottom.find((p) => p.x === lp.x || p.z === lp.z)!;
    const ht = [h0, h1].find((h) => h.x === hb.x && h.z === hb.z)!;
    tri(lp, hb, ht);
    tri(lp, ht, hb);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.addGroup(0, slopeCount, 0);
  g.addGroup(slopeCount, pos.length / 3 - slopeCount, 1);
  return g;
}

/** The decoration models, each loaded once. */
const loader = new GLTFLoader();
const decorCache = new Map<string, Promise<THREE.Object3D>>();
function loadDecor(model: DecorModel) {
  let p = decorCache.get(model);
  if (!p) {
    p = loader.loadAsync(`cc0/nature/${model}.glb`).then((g) => {
      g.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = mesh.receiveShadow = true;
        // Kenney models come with metallic materials; without an environment map they turn black
        for (const m of [mesh.material].flat()) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.metalness = 0;
            m.roughness = 1;
          }
        }
      });
      return g.scene;
    });
    decorCache.set(model, p);
  }
  return p;
}

/** Fallback if a model cannot be loaded (concept 9): a simple tree or rock. */
function decorFallback(model: DecorModel) {
  const g = new THREE.Group();
  if (model.startsWith('tree')) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 6), new THREE.MeshLambertMaterial({ color: '#7a5232' }));
    trunk.position.y = 0.3;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), new THREE.MeshLambertMaterial({ color: '#3f9a3a' }));
    crown.position.y = 1.1;
    g.add(trunk, crown);
  } else {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3), new THREE.MeshLambertMaterial({ color: model.startsWith('rock') ? '#8b9096' : '#4f9a45' }));
    rock.position.y = 0.2;
    g.add(rock);
  }
  return g;
}

/** Scene of a level: sky, light, blocks, free boxes, decoration, moving platforms and signs. */
export class LevelView {
  readonly scene = new THREE.Scene();
  private platforms: THREE.Mesh[] = [];
  private platformDefs: MovingPlatformDef[];
  private sun: THREE.DirectionalLight;
  private sunDir: [number, number, number];
  private debugGroup: THREE.Group | null = null;
  private debugPhysics: PhysicsWorld | null = null;

  constructor(readonly level: LevelDef) {
    const s = this.scene;
    const th = THEMES[level.theme];
    s.background = skyTexture(th.sky, th.horizon);
    s.fog = new THREE.Fog(th.horizon, th.fogNear, th.fogFar);
    s.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemi));
    this.sun = new THREE.DirectionalLight(th.sun, th.sunIntensity);
    this.sunDir = th.sunDir;
    if (!lowGraphics) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const c = this.sun.shadow.camera;
      c.left = c.bottom = -24;
      c.right = c.top = 24;
      c.near = 1;
      c.far = 90;
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.03;
    }
    s.add(this.sun, this.sun.target);

    for (const b of level.boxes ?? []) {
      const mesh = new THREE.Mesh(meterBox(...b.size), material(b.look ?? 'floor'));
      mesh.position.set(...b.at);
      if (b.rot) mesh.rotation.set(...(b.rot.map((d) => THREE.MathUtils.degToRad(d)) as [number, number, number]));
      this.addStatic(mesh);
    }
    this.buildBlocks();
    for (const d of entitiesOf(level, 'decor')) {
      const holder = new THREE.Group();
      holder.position.set(...d.at);
      holder.rotation.y = d.yaw ?? 0;
      holder.scale.setScalar(d.scale ?? DECOR[d.model].scale);
      s.add(holder);
      loadDecor(d.model)
        .then((obj) => holder.add(obj.clone()))
        .catch(() => holder.add(decorFallback(d.model)));
    }
    this.platformDefs = entitiesOf(level, 'platform');
    const platLook: BlockLook = level.theme === 'grey' ? 'platform' : 'wood';
    for (const p of this.platformDefs) {
      const mesh = new THREE.Mesh(meterBox(...p.size), material(platLook, 'top'));
      mesh.castShadow = mesh.receiveShadow = true;
      s.add(mesh);
      this.platforms.push(mesh);
    }
    for (const sign of entitiesOf(level, 'sign')) s.add(makeSign(sign.at, sign.text, sign.yaw ?? 0));
    this.update(0, { x: level.spawn[0], y: level.spawn[1], z: level.spawn[2] });
  }

  private addStatic(mesh: THREE.Mesh) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);
  }

  /**
   * Grid blocks: boxes are split into 1 m cells (only the visible shell), one InstancedMesh per look
   * and layer (top layer with grass, the earth below); ramps and stumps are single meshes.
   */
  private buildBlocks() {
    const cells = new Map<string, THREE.Matrix4[]>();
    const m = new THREE.Matrix4();
    const add = (look: BlockLook, cap: boolean, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
      const key = `${look}|${cap ? 1 : 0}`;
      let list = cells.get(key);
      if (!list) cells.set(key, (list = []));
      list.push(m.clone().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
    };
    const steps = (a: number, b: number) => {
      const out: [number, number][] = [];
      for (let v = a; v < b - 1e-6; v += 1) out.push([v, Math.min(1, b - v)]);
      return out;
    };
    for (const b of this.level.blocks ?? []) {
      const def = BLOCKS[b[0]];
      const r = blockBounds(b);
      if (def.shape === 'box') {
        const xs = steps(r.x0, r.x1), zs = steps(r.z0, r.z1);
        // layers from the top down: the first one is the cap
        const ys: [number, number][] = [];
        for (let y = r.y1; y > r.y0 + 1e-6; y -= 1) ys.push([Math.max(r.y0, y - 1), Math.min(1, y - r.y0)]);
        ys.forEach(([y, h], iy) => {
          xs.forEach(([x, w], ix) => {
            zs.forEach(([z, d], iz) => {
              const shell = iy === 0 || iy === ys.length - 1 || ix === 0 || ix === xs.length - 1 || iz === 0 || iz === zs.length - 1;
              if (shell) add(def.look, iy === 0, x + w / 2, y + h / 2, z + d / 2, w, h, d);
            });
          });
        });
      } else if (def.shape === 'ramp') {
        const mesh = new THREE.Mesh(wedgeGeometry(rampPoints(r, b[4] ?? 0)), [material(def.look, 'top'), def.look === 'grass' ? material('dirt', 'side') : material(def.look, 'side')]);
        this.addStatic(mesh);
      } else {
        const radius = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, h = r.y1 - r.y0;
        const radial = Math.max(16, Math.round(radius * 10));
        const g = new THREE.CylinderGeometry(radius, radius, h, radial);
        // UVs in metres: the side around the circumference and upwards (its vertices come first),
        // the caps by position, so the rings of the stump keep a sensible size
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        const posA = g.getAttribute('position') as THREE.BufferAttribute;
        const side = (radial + 1) * 2;
        const around = Math.max(1, Math.round(2 * Math.PI * radius));
        for (let i = 0; i < uv.count; i++) {
          if (i < side) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * h);
          else uv.setXY(i, posA.getX(i) / (2 * radius) + 0.5, posA.getZ(i) / (2 * radius) + 0.5);
        }
        const mesh = new THREE.Mesh(g, [material(def.look, 'side'), material(def.look, 'top'), material(def.look, 'top')]);
        mesh.position.set((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2);
        this.addStatic(mesh);
      }
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    for (const [key, list] of cells) {
      const [look, cap] = key.split('|') as [BlockLook, string];
      const inst = new THREE.InstancedMesh(unit, cellMaterials(look, cap === '1'), list.length);
      list.forEach((mat, i) => inst.setMatrixAt(i, mat));
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = inst.receiveShadow = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
    }
  }

  /** Platforms at simulation time `t` (seconds, may lie between ticks) and the sun around `focus`. */
  update(t: number, focus: Vec3) {
    this.platformDefs.forEach((def, i) => {
      const p = platformPosition(def, t);
      this.platforms[i].position.set(p.x, p.y, p.z);
    });
    // the shadow camera travels with the player: sharp shadows near Spidi on a small shadow map
    const [dx, dy, dz] = this.sunDir;
    this.sun.target.position.set(focus.x, focus.y, focus.z);
    this.sun.position.set(focus.x + dx, focus.y + dy, focus.z + dz);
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
      if (m.geometry) m.geometry.dispose();
    });
  }
}

/** Vertical gradient for the background (zenith → horizon). */
function skyTexture(top: string, horizon: string) {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.75, horizon);
  grad.addColorStop(1, horizon);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSign(at: [number, number, number], text: string, yaw: number) {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: '#7a5532' });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), wood);
  post.position.y = 0.7;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.08), [wood, wood, wood, wood, new THREE.MeshLambertMaterial({ map: signTexture(text) }), wood]);
  board.position.y = 1.55;
  post.castShadow = board.castShadow = true;
  g.add(post, board);
  g.position.set(...at);
  g.rotation.y = yaw;
  return g;
}
