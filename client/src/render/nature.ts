import * as THREE from 'three';
import { DECOR, DECOR_FOOTPRINTS, type DecorModel } from '@spidi/shared';
import { lowGraphics } from '../renderer';
import { boxUv, merge, noise3, randomizer, tint } from './geometry';
import { leavesTexture, needlesTexture, surface } from './textures';

/** Time for everything that sways in the wind (s); set once per frame. */
export const wind = { value: 0 };

type Bend = 'crown' | 'blade';
/**
 * Leaves and blades: they sway, are lit like the round crown they belong to (not like flat cards) and
 * dissolve right in front of the camera, so a tree never covers the whole picture.
 */
function swaying(m: THREE.MeshStandardMaterial, bend: Bend) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 root = vec3(0.0);
  #ifdef USE_INSTANCING
    root = instanceMatrix[3].xyz;
  #endif
  float gust = 0.6 + 0.4 * sin(uTime * 0.7 + root.x * 0.08 + root.z * 0.06);
  ${bend === 'crown'
    ? `float a = uTime * 1.6 + root.x * 0.7 + root.z * 0.9;
  transformed.xz += vec2(sin(a + position.y * 0.9 + position.x), cos(a * 0.83 + position.z)) * 0.035 * gust * max(position.y - 0.4, 0.0) * 0.5;`
    : `float a = uTime * 2.1 + root.x * 0.6 + root.z * 0.45;
  transformed.xz += vec2(sin(a), cos(a * 0.77)) * gust * position.y * position.y * 0.45;`}
}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  float near = length(vViewPosition);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (near < 3.4 && grain > (near - 1.6) / 1.8) discard;
}`);
  };
  m.customProgramCacheKey = () => `sway-${bend}`;
  return m;
}

const lazy = <T,>(make: () => T) => {
  let v: T | undefined;
  return () => (v ??= make());
};
const leafMat = lazy(() => swaying(new THREE.MeshStandardMaterial({ map: leavesTexture(), alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), 'crown'));
const needleMat = lazy(() => swaying(new THREE.MeshStandardMaterial({ map: needlesTexture(), alphaTest: 0.4, vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), 'crown'));
const bladeMat = lazy(() => swaying(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), 'blade'));
const barkMat = lazy(() => {
  const s = surface('bark');
  return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: 1 });
});
const rockMat = lazy(() => {
  const s = surface('rock');
  return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: 0.95 });
});
const plainMat = lazy(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));

/** A model as geometry per material, in metres at its default scale, standing on y = 0. */
export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Tapered, slightly crooked branch or trunk with UVs in metres. */
function limb(points: THREE.Vector3[], r0: number, r1: number, flare = 0) {
  const curve = new THREE.CatmullRomCurve3(points);
  const rows = points.length * 3, seg = r0 > 0.12 ? 10 : 6;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  const len = curve.getLength();
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, a = Math.atan2(p.getX(i), p.getZ(i));
    const c = curve.getPoint(t), d = curve.getTangent(t);
    const side = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), front = new THREE.Vector3().crossVectors(side, d);
    const r = (r0 + (r1 - r0) * t) * (1 + flare * Math.max(0, 1 - t * 6) ** 2 * (1 + 0.35 * Math.sin(a * 5))) * (1 + 0.06 * Math.sin(a * 3 + t * 9));
    c.addScaledVector(side, Math.sin(a) * r).addScaledVector(front, -Math.cos(a) * r);
    p.setXYZ(i, c.x, c.y, c.z);
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((r0 * 6.3) / 1.6)), (t * len) / 1.6);
  }
  g.computeVertexNormals();
  return g;
}

/** Leaf cards on the surface of balls; normals point away from the ball, the lower side is darker. */
function crown(balls: [number, number, number, number][], cards: number, size: number, dark: string, light: string, seed: number) {
  const rnd = randomizer(seed);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const total = balls.reduce((s, b) => s + b[3] ** 2, 0);
  const y0 = Math.min(...balls.map((b) => b[1] - b[3])), y1 = Math.max(...balls.map((b) => b[1] + b[3]));
  const cd = new THREE.Color(dark), cl = new THREE.Color(light), c = new THREE.Color();
  for (const [bx, by, bz, r] of balls) {
    const n = Math.round((cards * r * r) / total);
    for (let i = 0; i < n; i++) {
      // evenly over the ball (golden angle)
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + rnd() * 0.6, q = Math.sqrt(1 - y * y);
      const d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
      const at = d.clone().multiplyScalar(r * (0.8 + 0.22 * rnd())).add(new THREE.Vector3(bx, by, bz));
      // the card lies roughly on the ball, tilted at random
      const face = d.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.1)).normalize();
      const u = new THREE.Vector3(0, 1, 0).cross(face);
      if (u.lengthSq() < 1e-3) u.set(1, 0, 0);
      u.normalize().applyAxisAngle(face, rnd() * 6.3);
      const v = face.clone().cross(u), s = size * (0.75 + 0.5 * rnd());
      const n3 = d.clone().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.35, 0)).normalize();
      const shade = THREE.MathUtils.clamp((at.y - y0) / (y1 - y0), 0, 1) * 0.65 + 0.35 * rnd();
      c.copy(cd).lerp(cl, shade);
      for (const [i1, i2] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        pos.push(at.x + (u.x * i1 + v.x * i2) * s, at.y + (u.y * i1 + v.y * i2) * s, at.z + (u.z * i1 + v.z * i2) * s);
        nor.push(n3.x, n3.y, n3.z);
        uv.push(i1 * 0.5 + 0.5, i2 * 0.5 + 0.5);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  return attributes(pos, nor, uv, col);
}

function attributes(pos: number[], nor: number[], uv: number[], col: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function broadleaf(h: number, r: number, trunk: number, dark: string, light: string, seed: number): Part[] {
  const rnd = randomizer(seed);
  const fork = h * 0.42;
  const wood = [limb([V(0, -0.3, 0), V(0.05, fork * 0.5, 0.03), V(-0.03, fork, -0.04), V(0.04, h * 0.72, 0.02)], trunk, trunk * 0.35, 0.7)];
  const balls: [number, number, number, number][] = [[0, h - r * 0.82, 0, r * 0.82]];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.7, d = r * (0.62 + 0.2 * rnd()), y = fork + r * 0.55 + rnd() * r * 0.6;
    const p = V(Math.cos(a) * d, y, Math.sin(a) * d);
    wood.push(limb([V(0, fork * (0.75 + 0.25 * rnd()), 0), V(p.x * 0.5, y * 0.82, p.z * 0.5), p], trunk * 0.38, trunk * 0.12));
    balls.push([p.x, p.y, p.z, r * (0.5 + 0.14 * rnd())]);
  }
  return [
    { geometry: merge(wood), material: barkMat() },
    { geometry: crown(balls, lowGraphics ? 130 : 300, r * (lowGraphics ? 0.4 : 0.3), dark, light, seed + 1), material: leafMat() },
  ];
}

/** Fir: whorls of drooping branches, shorter towards the top. */
function fir(h: number, r: number, trunk: number, seed: number): Part[] {
  const rnd = randomizer(seed);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const dark = new THREE.Color('#1d4a2c'), light = new THREE.Color('#5f9a45'), c = new THREE.Color();
  const rows = lowGraphics ? 8 : 13;
  for (let k = 0; k < rows; k++) {
    const f = k / (rows - 1), y = h * (0.2 + 0.74 * f ** 0.92), len = r * (1.06 - f) ** 0.85 + 0.1;
    const n = Math.max(4, Math.round((lowGraphics ? 6 : 10) * (1 - f * 0.55)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.9 + rnd() * 0.35, l = len * (0.85 + 0.3 * rnd());
      const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
      const w = l * 0.62, drop = l * (0.42 + 0.14 * rnd());
      // two halves of a branch, folded like a roof
      const root = V(0, y, 0), mid = root.clone().addScaledVector(out, l * 0.55).add(V(0, -drop * 0.32, 0)), tip = root.clone().addScaledVector(out, l).add(V(0, -drop, 0));
      const at = (p: THREE.Vector3, s: number) => p.clone().addScaledVector(side, s * w * 0.5).add(V(0, -Math.abs(s) * w * 0.2, 0));
      const put = (p: THREE.Vector3, u: number, v: number) => {
        pos.push(p.x, p.y, p.z);
        const nn = V(p.x, 0, p.z).multiplyScalar(0.5 / (len + 0.01)).add(V(0, 0.75, 0)).normalize();
        nor.push(nn.x, nn.y, nn.z);
        uv.push(u, 1 - v);
        c.copy(dark).lerp(light, THREE.MathUtils.clamp(0.1 + v * 0.55 + f * 0.25 + (rnd() - 0.5) * 0.1, 0, 1));
        col.push(c.r, c.g, c.b);
      };
      for (const s of [-1, 1]) {
        const u = 0.5 + s * 0.5;
        put(root, 0.5, 0); put(at(root, s), u, 0); put(at(mid, s), u, 0.55);
        put(root, 0.5, 0); put(at(mid, s), u, 0.55); put(mid, 0.5, 0.55);
        put(mid, 0.5, 0.55); put(at(mid, s), u, 0.55); put(at(tip, s), u, 1);
        put(mid, 0.5, 0.55); put(at(tip, s), u, 1); put(tip, 0.5, 1);
      }
    }
  }
  return [
    { geometry: limb([V(0, -0.3, 0), V(0.02, h * 0.5, 0), V(0, h * 0.97, 0)], trunk, 0.03, 0.6), material: barkMat() },
    { geometry: attributes(pos, nor, uv, col), material: needleMat() },
  ];
}

/** Weathered boulder filling w × h × d. */
function boulder(w: number, h: number, d: number, seed: number): Part[] {
  const g = new THREE.IcosahedronGeometry(1, lowGraphics ? 3 : 5);
  const p = g.getAttribute('position');
  const v = V(0, 0, 0);
  // flat facets: cut by random planes, then roughened
  const rnd = randomizer(seed);
  const planes = Array.from({ length: 11 }, () => ({ n: V(rnd() * 2 - 1, rnd() * 1.6 - 0.6, rnd() * 2 - 1).normalize(), d: 0.68 + 0.2 * rnd() }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1;
    for (const q of planes) {
      const c = q.n.dot(v);
      if (c > 0.01) r = Math.min(r, q.d / c);
    }
    v.multiplyScalar(r * (1 + 0.05 * noise3(v.x * 3, v.y * 3, v.z * 3, seed)));
    p.setXYZ(i, v.x * w * 0.58, Math.max(-0.25, (v.y * 0.62 + 0.36) * h), v.z * d * 0.58);
  }
  // normals across the seams of the ball: from the moved, joined triangles
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return [{ geometry: boxUv(g, 2.2), material: rockMat() }];
}

function mushrooms(cap: string, seed: number): Part[] {
  const rnd = randomizer(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z, h] of [[0, 0, 0.62], [0.24, 0.14, 0.4], [-0.2, 0.2, 0.32], [0.08, -0.24, 0.27]]) {
    const r = h * 0.46;
    const stalk = [new THREE.Vector2(r * 0.42, -0.05), new THREE.Vector2(r * 0.34, h * 0.2), new THREE.Vector2(r * 0.27, h * 0.72)];
    parts.push(tint(new THREE.LatheGeometry(stalk, 14).translate(x, 0, z), '#f3e8d3'));
    const dome = [[0.02, 0.97], [0.45, 0.93], [0.8, 0.76], [1, 0.5], [0.96, 0.44], [0.3, 0.55]].map(([a, b]) => new THREE.Vector2(a * r, h * 0.42 + b * r * 0.95));
    parts.push(tint(new THREE.LatheGeometry(dome.reverse(), 22).translate(x, 0, z), cap));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + rnd(), t = 0.25 + 0.75 * (i / 9), q = Math.sin(t * 1.25);
      parts.push(tint(new THREE.SphereGeometry(r * (0.1 + 0.06 * rnd()), 8, 5).scale(1, 0.4, 1).translate(x + Math.cos(a) * q * r * 0.97, h * 0.42 + r * 0.93 * Math.cos(t * 1.05), z + Math.sin(a) * q * r * 0.97), '#fff8ea'));
    }
  }
  return [{ geometry: merge(parts), material: plainMat() }];
}

function trunkPiece(len: number, r: number, axis: 'x' | 'z'): Part[] {
  const side = limb([V(0, -len / 2, 0), V(0.03, 0, 0.02), V(0, len / 2, 0)], r, r * 0.94);
  const ends = [-1, 1].map((s) => {
    const g = new THREE.CircleGeometry(r * 0.97, 20).rotateX(-s * Math.PI / 2).translate(0, (s * len) / 2, 0);
    return g;
  });
  // a stub of a branch
  const stub = limb([V(0, len * 0.18, 0), V(0, len * 0.22, -r * 1.5)], r * 0.24, r * 0.17);
  const all = [side, stub, ...ends];
  for (const g of all) {
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    g.translate(0, r * 0.92, 0);
  }
  const s = surface('rings');
  return [
    { geometry: merge([side, stub]), material: barkMat() },
    { geometry: merge(ends), material: new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: 0.9 }) },
  ];
}

function build(model: DecorModel): Part[] {
  const fp = DECOR_FOOTPRINTS[model], k = DECOR[model].scale;
  const w = (fp.max[0] - fp.min[0]) * k, h = fp.max[1] * k, d = (fp.max[2] - fp.min[2]) * k;
  switch (model) {
    case 'tree_oak': return broadleaf(h * 1.12, 2, 0.42, '#2c6b26', '#8fc63f', 3);
    case 'tree_default': return broadleaf(h, 1.9, 0.3, '#33782f', '#a5d24a', 8);
    case 'tree_fat': return broadleaf(h * 1.12, 2.1, 0.34, '#2f7434', '#9ccf52', 14);
    case 'tree_pineDefaultA': return fir(h * 1.1, 1.75, 0.24, 5);
    case 'rock_largeA': return boulder(w, h, d, 4);
    case 'rock_largeB': return boulder(w, h, d, 9);
    case 'rock_tallA': return boulder(w, h, d, 15);
    case 'log_large': return trunkPiece(w, h * 0.52, 'x');
    case 'log': return trunkPiece(d, h * 0.52, 'z');
    case 'stump_round': return [...trunkPiece(h, w * 0.45, 'z')].map((p) => ({ ...p, geometry: p.geometry.translate(0, -w * 0.414, 0).rotateX(-Math.PI / 2).translate(0, h / 2, 0) }));
    case 'plant_bushLarge': return [{ geometry: crown([[0, 0.34, 0, 0.42], [0.36, 0.26, 0.14, 0.3], [-0.32, 0.26, 0.2, 0.32], [0.05, 0.25, -0.34, 0.3]], lowGraphics ? 40 : 90, 0.17, '#2d6f2b', '#93cb4b', 6), material: leafMat() }];
    case 'mushroom_redGroup': return mushrooms('#d8322a', 2);
    case 'mushroom_tanGroup': return mushrooms('#c98d4f', 7);
    case 'fence_simple': {
      const parts = [-0.85, 0, 0.85].map((x) => new THREE.CylinderGeometry(0.06, 0.07, 0.9, 7).translate(x, 0.4, -0.93));
      for (const y of [0.35, 0.65]) parts.push(new THREE.CylinderGeometry(0.045, 0.045, 2, 7).rotateZ(Math.PI / 2 + 0.02).translate(0, y, -0.93));
      return [{ geometry: merge(parts), material: barkMat() }];
    }
  }
}

const models = new Map<DecorModel, Part[]>();
/** The parts of a decoration; kept for the whole session. */
export function decorParts(model: DecorModel) {
  let m = models.get(model);
  if (!m) models.set(model, (m = build(model)));
  return m;
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** relative to the default size */
  scale: number;
}

const kept = new WeakSet<THREE.BufferGeometry>();
/** Geometries that outlive a level must not be disposed with it. */
export const isShared = (g: THREE.BufferGeometry) => kept.has(g) || g.userData.shared === true;

/** Draws many copies of a model; `spread` splits them into tiles, so only those in view are drawn. */
export function scatter(parts: Part[], list: Placement[], shadow = true, tile = 40): THREE.InstancedMesh[] {
  const tiles = new Map<string, Placement[]>();
  for (const p of list) {
    const key = `${Math.floor(p.x / tile)},${Math.floor(p.z / tile)}`;
    const t = tiles.get(key);
    if (t) t.push(p);
    else tiles.set(key, [p]);
  }
  const out: THREE.InstancedMesh[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const t of tiles.values()) {
    for (const part of parts) {
      kept.add(part.geometry);
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, t.length);
      t.forEach((p, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(p.scale, p.scale, p.scale))));
      mesh.computeBoundingSphere();
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
  }
  return out;
}

/** A tuft of grass blades, about 0.3 m high. */
export const grassTuft = lazy((): Part[] => {
  const rnd = randomizer(21);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const dark = new THREE.Color('#3f8f2c'), light = new THREE.Color('#a9db5c'), c = new THREE.Color();
  for (let i = 0; i < 7; i++) {
    const a = rnd() * 6.3, x = (rnd() - 0.5) * 0.3, z = (rnd() - 0.5) * 0.3, h = 0.17 + 0.17 * rnd(), w = 0.021;
    const lean = 0.05 + 0.1 * rnd(), dx = Math.cos(a), dz = Math.sin(a);
    const row = (f: number, s: number) => [x + dz * w * s * (1 - f * 0.75) + dx * lean * f * f, h * f, z - dx * w * s * (1 - f * 0.75) + dz * lean * f * f];
    const quad: [number, number][] = [[0, -1], [0, 1], [0.55, 1], [0, -1], [0.55, 1], [0.55, -1], [0.55, -1], [0.55, 1], [1, 0]];
    for (const [f, s] of quad) {
      pos.push(...row(f, s));
      nor.push(dx * 0.2, 0.96, dz * 0.2);
      uv.push(0, f);
      c.copy(dark).lerp(light, f * (0.75 + 0.25 * rnd()));
      col.push(c.r, c.g, c.b);
    }
  }
  return [{ geometry: attributes(pos, nor, uv, col), material: bladeMat() }];
});

/** Meadow flowers: a stalk with a small blossom. */
export const flowers = lazy((): Part[][] =>
  [['#ffffff', '#f7c531'], ['#f7d02c', '#d98a12'], ['#7f63d9', '#f5e26b'], ['#ff7fae', '#ffe28a']].map(([petal, heart], k) => {
    const rnd = randomizer(40 + k);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const x = (rnd() - 0.5) * 0.4, z = (rnd() - 0.5) * 0.4, h = 0.2 + rnd() * 0.16;
      parts.push(tint(new THREE.CylinderGeometry(0.007, 0.009, h, 4, 1, true).translate(x, h / 2, z), '#4f9a35'));
      for (let j = 0; j < 6; j++) {
        const g = new THREE.CircleGeometry(0.034, 5).scale(1.35, 0.8, 1).translate(0.042, 0, 0).rotateX(-Math.PI / 2 + 0.25).rotateY((j / 6) * Math.PI * 2);
        parts.push(tint(g.translate(x, h, z), petal));
      }
      parts.push(tint(new THREE.SphereGeometry(0.024, 6, 4).translate(x, h + 0.004, z), heart));
    }
    return [{ geometry: merge(parts), material: bladeMat() }];
  }));
