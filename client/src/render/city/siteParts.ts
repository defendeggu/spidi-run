import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BlockLook, Bounds, PropDef } from '@spidi/shared';
import { boxUv, merge } from '../geometry';
import { barrierTexture, surface, surfaceMaterial } from '../textures';

/**
 * Building site and harbour: lattice of the cranes, steel beams, containers, ship, and the scenery of the
 * streets. Everything that carries Spidi keeps the outline of its collision box.
 */
export interface Part {
  key: string;
  material: THREE.Material;
  /** in world coordinates */
  g: THREE.BufferGeometry;
}

const paints = new Map<string, THREE.MeshStandardMaterial>();
const paint = (color: string, roughness = 0.5, metalness = 0.25) => {
  const key = `${color}|${roughness}|${metalness}`;
  let m = paints.get(key);
  if (!m) paints.set(key, (m = new THREE.MeshStandardMaterial({ color, roughness, metalness })));
  return m;
};

const YELLOW = '#f2b51d', RED = '#c8432c';
const CONTAINERS = ['#c4492f', '#2f73b8', '#3b9258', '#e0a02a', '#7a4fa0', '#d9d5cb'];

/** A bar between two points. */
function bar(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a), g = new THREE.BoxGeometry(r * 2, d.length(), r * 2);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** Lattice: four chords with a zigzag on every side; a lying one gets a grating to walk on. */
function truss(r: Bounds): THREE.BufferGeometry {
  const size = [r.x1 - r.x0, r.y1 - r.y0, r.z1 - r.z0], main = size.indexOf(Math.max(...size)), [u, v] = [0, 1, 2].filter((k) => k !== main);
  const min = [r.x0, r.y0, r.z0], c = 0.07, parts: THREE.BufferGeometry[] = [];
  const at = (m: number, a: number, b: number) => {
    const p = [0, 0, 0];
    p[main] = min[main] + m;
    p[u] = min[u] + (a ? size[u] - c : c);
    p[v] = min[v] + (b ? size[v] - c : c);
    return new THREE.Vector3(...p);
  };
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]], n = Math.max(1, Math.round(size[main] / Math.max(size[u], size[v]))), step = size[main] / n;
  corners.forEach(([a, b], k) => {
    parts.push(bar(at(0, a, b), at(size[main], a, b), c));
    const [e, f] = corners[(k + 1) % 4];
    for (let i = 0; i < n; i++) {
      parts.push(i % 2 ? bar(at(i * step, a, b), at((i + 1) * step, e, f), 0.04) : bar(at((i + 1) * step, a, b), at(i * step, e, f), 0.04));
      parts.push(bar(at(i * step, a, b), at(i * step, e, f), 0.04));
    }
  });
  if (main !== 1) parts.push(new THREE.BoxGeometry(size[0], 0.05, size[2]).translate((r.x0 + r.x1) / 2, r.y1 - 0.025, (r.z0 + r.z1) / 2));
  return merge(parts);
}

/** The drawing of a block of the building site or the harbour, null for all other looks. */
export function siteParts(look: BlockLook, r: Bounds): Part[] | null {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, d = r.z1 - r.z0, at = new THREE.Vector3((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2);
  const box = (bw: number, bh: number, bd: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(bw, bh, bd).translate(at.x + x, at.y + y, at.z + z);
  if (look === 'truss') return [{ key: 'truss', material: paint(YELLOW), g: truss(r) }];
  if (look === 'girder') {
    // I-beam: two flanges and a web
    const alongX = w >= d, t = 0.07;
    return [{ key: 'girder', material: paint(RED), g: merge([box(w, t, d, 0, h / 2 - t / 2), box(w, t, d, 0, -h / 2 + t / 2), alongX ? box(w, h, 0.1) : box(0.1, h, d)]) }];
  }
  if (look === 'container') {
    const color = CONTAINERS[Math.abs(Math.round(r.x0 * 3 + r.y0 * 5 + r.z0 * 2)) % CONTAINERS.length], c = 0.14, parts: THREE.BufferGeometry[] = [];
    // frame of the edges around the ribbed walls
    for (const y of [-1, 1]) for (const s of [-1, 1]) parts.push(box(w, c, c, 0, (y * (h - c)) / 2, (s * (d - c)) / 2), box(c, c, d, (s * (w - c)) / 2, (y * (h - c)) / 2, 0));
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(box(c, h, c, (x * (w - c)) / 2, 0, (z * (d - c)) / 2));
    // doors at one end: locking bars
    const alongX = w >= d;
    for (const k of [-0.32, -0.12, 0.12, 0.32]) parts.push(alongX ? box(0.06, h * 0.86, 0.06, w / 2 - 0.03, 0, k * d) : box(0.06, h * 0.86, 0.06, k * w, 0, d / 2 - 0.03));
    const wall = boxUv(new THREE.BoxGeometry(w - 0.08, h - 0.02, d - 0.08), surface('ribs').size, at).translate(at.x, at.y, at.z);
    return [{ key: `container${color}`, material: surfaceMaterial('ribs', color), g: wall }, { key: `frame${color}`, material: paint(color, 0.55, 0.2), g: merge(parts) }];
  }
  if (look === 'hull') {
    // walls bulge to a bow at the far end; the deck stays exactly the box
    const deck = box(w, 0.12, d, 0, h / 2 - 0.06), y = h / 2, rail: THREE.BufferGeometry[] = [];
    const shape = new THREE.Shape([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [0, d / 2 + 5], [-w / 2, d / 2]].map(([a, b]) => new THREE.Vector2(a, b)));
    const body = new THREE.ExtrudeGeometry(shape, { depth: h - 0.14, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(at.x, r.y0, at.z);
    const stripe = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(1.006, 1, 1.004).translate(at.x, r.y1 - 0.75, at.z);
    for (let z = -d / 2 + 0.5; z < d / 2; z += 2) if (Math.abs(at.z + z + 46) > 2) rail.push(box(0.05, 0.7, 0.05, w / 2 - 0.05, y + 0.35, z));
    for (let z = -d / 2 + 0.5; z < d / 2; z += 2) rail.push(box(0.05, 0.7, 0.05, -w / 2 + 0.05, y + 0.35, z));
    return [
      { key: 'deck', material: surfaceMaterial('concrete', '#7d9a86'), g: boxUv(deck, surface('concrete').size) },
      { key: 'body', material: paint('#1f3d5c', 0.45), g: body },
      { key: 'stripe', material: paint('#e9e4d8', 0.5), g: stripe },
      { key: 'rail', material: paint('#e9e4d8', 0.5), g: merge(rail) },
    ];
  }
  return null;
}

let stripes: THREE.Material | null = null;
/** Red and white barrier: one of the free boxes of a level. */
export function barrierMesh(w: number, h: number, d: number) {
  if (!stripes) {
    const map = barrierTexture();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    stripes = new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
  }
  return new THREE.Mesh(boxUv(new RoundedBoxGeometry(w, h, d, 2, 0.06), 1.2), stripes);
}

/** A platform as the load of a crane: steel tray on four ropes with the hook block above. */
export function hookPlatform(w: number, h: number, d: number) {
  const g = new THREE.Group(), y = h / 2, up = 6.4;
  const add = (parts: THREE.BufferGeometry[], m: THREE.Material) => {
    const mesh = new THREE.Mesh(merge(parts), m);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  add([boxUv(new THREE.BoxGeometry(w - 0.06, h - 0.04, d - 0.06), surface('ribs').size)], surfaceMaterial('ribs', '#9fa8ae'));
  const c = 0.12, edge: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) edge.push(new THREE.BoxGeometry(w, h, c).translate(0, 0, (s * (d - c)) / 2), new THREE.BoxGeometry(c, h, d).translate((s * (w - c)) / 2, 0, 0));
  add(edge, paint(YELLOW));
  const top = new THREE.Vector3(0, y + 3.4, 0), ropes = [bar(top, new THREE.Vector3(0, y + up, 0), 0.035)];
  for (const x of [-1, 1]) for (const z of [-1, 1]) ropes.push(bar(new THREE.Vector3((x * w) / 2 - x * 0.1, y, (z * d) / 2 - z * 0.1), top, 0.02));
  add(ropes, paint('#33363b', 0.6, 0.4));
  add([new THREE.CylinderGeometry(0.26, 0.26, 0.5, 14).rotateX(Math.PI / 2).translate(0, y + 3.6, 0)], paint(RED));
  return g;
}

/** A little ferry: the deck is the platform, the hull hangs below it. */
export function boatPlatform(w: number, h: number, d: number) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  add(boxUv(new THREE.BoxGeometry(w, 0.12, d).translate(0, h / 2 - 0.06, 0), surface('planks').size), surfaceMaterial('planks'));
  const hull = new THREE.BoxGeometry(w, 1.5, d, 6, 4, 6), p = hull.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 0.72 + 0.28 * ((p.getY(i) + 0.75) / 1.5) ** 0.6;
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  hull.computeVertexNormals();
  add(hull.translate(0, h / 2 - 0.87, 0), paint('#d8402f', 0.4));
  const rope = new THREE.TorusGeometry(0.28, 0.1, 8, 18);
  // old tyres as fenders
  add(merge([-1, 1].flatMap((s) => [-0.28, 0.28].map((k) => rope.clone().rotateY(Math.PI / 2).translate(s * (w / 2 + 0.03), h / 2 - 0.45, k * d)))), paint('#24262a', 0.9, 0));
  return g;
}

const CLOTHES = ['#e8f0f6', '#f2c14e', '#d8604a', '#5a8fc8', '#7fae6a', '#e8b8c8'];

/** Street lamps, traffic cones and washing lines. */
export function propMeshes(list: PropDef[]): THREE.Mesh[] {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (m: THREE.Material, ...g: THREE.BufferGeometry[]) => parts.set(m, [...(parts.get(m) ?? []), ...g.map((q) => (q.index ? q.toNonIndexed() : q))]);
  const iron = paint('#2f3a40', 0.5, 0.5), glow = lampGlass(), orange = paint('#ff6a1f', 0.6, 0), white = paint('#f6f4ee', 0.6, 0);
  for (const { model, at, to } of list) {
    const [x, y, z] = at;
    if (model === 'lamp') {
      add(iron, new THREE.CylinderGeometry(0.06, 0.09, 3.6, 10).translate(x, y + 1.8, z), new THREE.CylinderGeometry(0.16, 0.2, 0.4, 12).translate(x, y + 0.2, z), new THREE.ConeGeometry(0.34, 0.24, 12).translate(x, y + 4.22, z));
      add(glow, new THREE.CylinderGeometry(0.22, 0.14, 0.5, 12).translate(x, y + 3.85, z));
    } else if (model === 'cone') {
      add(orange, new THREE.ConeGeometry(0.2, 0.7, 14).translate(x, y + 0.39, z), new THREE.BoxGeometry(0.5, 0.06, 0.5).translate(x, y + 0.03, z));
      add(white, new THREE.CylinderGeometry(0.105, 0.145, 0.14, 14).translate(x, y + 0.42, z));
    } else if (model === 'lighthouse') {
      // red and white bands around the shaft, gallery, lantern and roof
      const red = paint(RED, 0.5, 0), r = 2.24;
      for (let i = 0; i < 6; i++) add(i % 2 ? white : red, new THREE.CylinderGeometry(r, r, 10.4 / 6, 36, 1, true).translate(x, y + (10.4 / 6) * (i + 0.5), z));
      add(iron, new THREE.CylinderGeometry(2.7, 2.4, 0.3, 32).translate(x, y + 10.55, z), new THREE.TorusGeometry(2.6, 0.05, 8, 40).rotateX(Math.PI / 2).translate(x, y + 11.5, z));
      for (let i = 0; i < 14; i++) add(iron, new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6).translate(x + Math.sin((i / 14) * 6.283) * 2.6, y + 11.1, z + Math.cos((i / 14) * 6.283) * 2.6));
      add(glow, new THREE.CylinderGeometry(1.3, 1.3, 1.9, 20).translate(x, y + 11.6, z));
      add(red, new THREE.ConeGeometry(1.8, 1.5, 28).translate(x, y + 13.3, z));
    } else if (to) {
      // the line sags, the clothes hang from it
      const a = new THREE.Vector3(...at), b = new THREE.Vector3(...to), len = a.distanceTo(b);
      const on = (f: number) => a.clone().lerp(b, f).add(new THREE.Vector3(0, -0.6 * 4 * f * (1 - f) * (len / 14), 0));
      for (let i = 0; i < 12; i++) add(iron, bar(on(i / 12), on((i + 1) / 12), 0.012));
      const turn = Math.atan2(-(b.z - a.z), b.x - a.x), n = Math.floor(len / 1.3);
      for (let i = 1; i < n; i++) {
        const p = on(i / n), h = 0.6 + ((i * 37) % 5) * 0.12, w = 0.55 + ((i * 23) % 4) * 0.12;
        const cloth = new THREE.BoxGeometry(w, h, 0.025, 4, 1, 1), q = cloth.getAttribute('position');
        for (let k = 0; k < q.count; k++) q.setZ(k, q.getZ(k) + Math.sin(q.getX(k) * 9 + i) * 0.05 * (0.5 - q.getY(k) / h));
        cloth.computeVertexNormals();
        add(paint(CLOTHES[(i * 5 + Math.round(at[1] * 3)) % CLOTHES.length], 0.9, 0), cloth.rotateY(turn).translate(p.x, p.y - h / 2, p.z));
      }
    }
  }
  return [...parts].map(([m, g]) => {
    const mesh = new THREE.Mesh(merge(g), m);
    mesh.castShadow = true;
    return mesh;
  });
}

let glass: THREE.Material | null = null;
const lampGlass = () => (glass ??= new THREE.MeshStandardMaterial({ color: '#fff3c8', emissive: '#ffd98a', emissiveIntensity: 0.7, roughness: 0.3 }));

/** Open water around the harbour; `drift` moves its waves. */
export class Water {
  readonly mesh: THREE.Mesh;
  private waves: THREE.Texture;

  constructor(y: number, centre: { x: number; z: number }, radius: number) {
    this.waves = surface('swell').normalMap.clone();
    this.waves.needsUpdate = true;
    this.waves.repeat.setScalar((radius * 2) / surface('swell').size);
    const m = new THREE.MeshStandardMaterial({ color: '#1d6f86', roughness: 0.16, metalness: 0.1, normalMap: this.waves, normalScale: new THREE.Vector2(0.55, 0.55), transparent: true, opacity: 0.94 });
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 64).rotateX(-Math.PI / 2), m);
    this.mesh.position.set(centre.x, y, centre.z);
    this.mesh.receiveShadow = true;
  }

  drift(t: number) {
    this.waves.offset.set(t * 0.012, t * 0.02);
  }

  dispose() {
    this.waves.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
