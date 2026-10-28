import * as THREE from 'three';
import { platformPosition, type BoxLook, type PhysicsWorld, type TestLevelDef, type Vec3 } from '@spidi/shared';
import { lowGraphics } from '../renderer';
import { gridTexture, signTexture } from './textures';

/**
 * BoxGeometry whose UVs run in metres, so the 1 m grid texture keeps its size on every face.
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

const materials = new Map<BoxLook, THREE.Material>();
function material(look: BoxLook) {
  let m = materials.get(look);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ map: gridTexture(look) });
    materials.set(look, m);
  }
  return m;
}

/** Scene of a level: sky, light, grey boxes, moving platforms and sign boards. */
export class LevelView {
  readonly scene = new THREE.Scene();
  private platforms: THREE.Mesh[] = [];
  private sun: THREE.DirectionalLight;
  private debugGroup: THREE.Group | null = null;

  constructor(readonly level: TestLevelDef) {
    const s = this.scene;
    const sky = new THREE.Color('#8fd3ff');
    s.background = sky;
    s.fog = new THREE.Fog(sky, 60, 180);
    s.add(new THREE.HemisphereLight('#dff4ff', '#7a6a55', 1.6));
    this.sun = new THREE.DirectionalLight('#fff4e0', 2.2);
    this.sun.position.set(12, 25, 8);
    if (!lowGraphics) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const c = this.sun.shadow.camera;
      c.left = c.bottom = -22;
      c.right = c.top = 22;
      c.near = 1;
      c.far = 80;
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.03;
    }
    s.add(this.sun, this.sun.target);

    for (const b of level.boxes) {
      const mesh = new THREE.Mesh(meterBox(...b.size), material(b.look ?? 'floor'));
      mesh.position.set(...b.at);
      if (b.rot) mesh.rotation.set(...(b.rot.map((d) => THREE.MathUtils.degToRad(d)) as [number, number, number]));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      s.add(mesh);
    }
    for (const p of level.platforms) {
      const mesh = new THREE.Mesh(meterBox(...p.size), material('platform'));
      mesh.castShadow = mesh.receiveShadow = true;
      s.add(mesh);
      this.platforms.push(mesh);
    }
    for (const sign of level.signs) s.add(makeSign(sign.at, sign.text));
    this.update(0, { x: level.spawn[0], y: level.spawn[1], z: level.spawn[2] });
  }

  /** Platforms at simulation time `t` (seconds, may lie between ticks) and the sun around `focus`. */
  update(t: number, focus: Vec3) {
    this.level.platforms.forEach((def, i) => {
      const p = platformPosition(def, t);
      this.platforms[i].position.set(p.x, p.y, p.z);
    });
    // the shadow camera travels with the player: sharp shadows near Spidi on a small shadow map
    this.sun.target.position.set(focus.x, focus.y, focus.z);
    this.sun.position.set(focus.x + 12, focus.y + 25, focus.z + 8);
    if (this.debugGroup) this.updateDebug(t);
  }

  /** Debug overlay: wireframes of the collision shapes. */
  showCollision(physics: PhysicsWorld | null) {
    if (this.debugGroup) {
      this.scene.remove(this.debugGroup);
      this.debugGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      this.debugGroup = null;
    }
    if (!physics) return;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#ff00ff', wireframe: true, depthTest: false, transparent: true, opacity: 0.6 });
    for (const sh of physics.shapes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sh.half.x * 2, sh.half.y * 2, sh.half.z * 2), mat);
      m.position.set(sh.at.x, sh.at.y, sh.at.z);
      m.quaternion.set(sh.rot.x, sh.rot.y, sh.rot.z, sh.rot.w);
      m.userData.dynamic = sh.dynamic;
      m.renderOrder = 10;
      g.add(m);
    }
    this.debugGroup = g;
    this.scene.add(g);
  }

  private updateDebug(t: number) {
    // dynamic shapes are the platforms, in the same order
    let i = 0;
    for (const m of this.debugGroup!.children) {
      if (!m.userData.dynamic) continue;
      const def = this.level.platforms[i++];
      if (!def) break;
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

function makeSign(at: [number, number, number], text: string) {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: '#7a5532' });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), wood);
  post.position.y = 0.7;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.08), [wood, wood, wood, wood, new THREE.MeshLambertMaterial({ map: signTexture(text) }), wood]);
  board.position.y = 1.55;
  post.castShadow = board.castShadow = true;
  g.add(post, board);
  g.position.set(...at);
  return g;
}
