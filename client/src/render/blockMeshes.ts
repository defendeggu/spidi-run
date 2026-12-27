import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { blockBounds, BLOCKS, rampPoints, type BlockLook, type BlockPlacement, type Bounds, type LevelDef, type Vec3 } from '@spidi/shared';
import { boxUv, merge, noise3, randomizer } from './geometry';
import { siteParts } from './city/siteParts';
import { fringeTexture, surface, surfaceMaterial, type SurfaceName } from './textures';

/**
 * Meshes of the building blocks. The collision shapes stay plain boxes (geometry.ts in shared/); what is
 * drawn follows their walkable tops exactly and may bulge a few centimetres at the sides.
 * All blocks of one material become one mesh.
 */
class Builder {
  private parts = new Map<string, { material: THREE.Material; list: THREE.BufferGeometry[] }>();

  add(key: string, material: THREE.Material, g: THREE.BufferGeometry) {
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const p = this.parts.get(key);
    if (p) p.list.push(g);
    else this.parts.set(key, { material, list: [g] });
  }

  /** Geometry standing at `at`, with the pattern of a surface in world metres. */
  surface(name: SurfaceName, g: THREE.BufferGeometry, at: THREE.Vector3, turn = false) {
    this.add(name, surfaceMaterial(name), boxUv(g, surface(name).size, at, turn).translate(at.x, at.y, at.z));
  }

  meshes() {
    return [...this.parts].map(([key, p]) => {
      const mesh = new THREE.Mesh(merge(p.list), p.material);
      mesh.castShadow = key !== 'fringe';
      mesh.receiveShadow = true;
      return mesh;
    });
  }
}

const size = (b: Bounds) => ({ w: b.x1 - b.x0, h: b.y1 - b.y0, d: b.z1 - b.z0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, cz: (b.z0 + b.z1) / 2 });

/** Box with uneven side walls; top and bottom stay flat. */
function cliff(w: number, h: number, d: number, at: THREE.Vector3, rough: number) {
  const seg = (l: number) => Math.min(60, Math.max(1, Math.round(l / 0.45)));
  const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const out = (noise3((x + at.x) * 0.9, (y + at.y) * 1.3, (z + at.z) * 0.9) * 0.6 + noise3((x + at.x) * 2.4, (y + at.y) * 2.8, (z + at.z) * 2.4, 4) * 0.4 - 0.45) * rough;
    const ex = Math.abs(x) > w / 2 - 1e-4 ? Math.sign(x) : 0, ez = Math.abs(z) > d / 2 - 1e-4 ? Math.sign(z) : 0;
    p.setXYZ(i, x + ex * out, y, z + ez * out);
  }
  g.computeVertexNormals();
  return g;
}

/** Ragged rock hanging below a floating island. */
function underside(w: number, d: number, at: THREE.Vector3) {
  const deep = Math.min(11, 2 + Math.min(w, d) * 0.55);
  const seg = (l: number) => Math.min(36, Math.max(4, Math.round(l / 0.8)));
  const g = new THREE.BoxGeometry(w, 1, d, seg(w), 12, seg(d));
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i);
    const x = p.getX(i), z = p.getZ(i);
    const n = noise3((x + at.x) * 0.45, t * 3, (z + at.z) * 0.45, 8), f = noise3((x + at.x) * 1.4, t * 8, (z + at.z) * 1.4, 9);
    // round off the corners on the way down
    const nx = x / (w / 2), nz = z / (d / 2), corner = Math.max(0, Math.hypot(nx, nz) - 1);
    const k = (1 - t) ** 0.75 * (1 - 0.32 * corner * Math.min(1, t * 3)) * 0.98 + 0.02;
    const spikes = 1 - 0.55 * Math.min(1, Math.hypot(nx, nz)) + n * 0.35;
    p.setXYZ(i, x * k + (n * 0.7 + f * 0.25) * Math.min(1, t * 4), -t * deep * Math.max(0.25, spikes) + f * 0.25 * Math.min(1, t * 4), z * k + (n * 0.5 - f * 0.3) * Math.min(1, t * 4));
  }
  g.computeVertexNormals();
  return g;
}

/** A strip of hanging grass along the four sides of a top. */
function fringe(b: Bounds, y: number, out: number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const side = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), rows: [number, number, number][] = [[x0, z0, 0], [x1, z1, len]];
    const v = (k: number, low: boolean) => {
      const [x, z, u] = rows[k];
      pos.push(x + nx * (low ? 0.05 : 0), low ? y - 0.52 : y, z + nz * (low ? 0.05 : 0));
      nor.push(nx * 0.75, 0.66, nz * 0.75);
      uv.push((u + x0 + z0) / 1.3, low ? 0 : 1);
    };
    v(0, true); v(1, true); v(1, false); v(0, true); v(1, false); v(0, false);
  };
  const { x0, x1, z0, z1 } = b;
  side(x0, z1 + out, x1, z1 + out, 0, 1);
  side(x1, z0 - out, x0, z0 - out, 0, -1);
  side(x1 + out, z1, x1 + out, z0, 1, 0);
  side(x0 - out, z0, x0 - out, z1, -1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
let fringeMat: THREE.Material | null = null;
const fringeMaterial = () => (fringeMat ??= new THREE.MeshStandardMaterial({ map: fringeTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));

/** Planks across the shorter side on two beams; also for the moving platforms. */
export function plankParts(w: number, h: number, d: number, seed: number): { g: THREE.BufferGeometry; at: THREE.Vector3; turn: boolean }[] {
  const rnd = randomizer(seed);
  const out: { g: THREE.BufferGeometry; at: THREE.Vector3; turn: boolean }[] = [];
  const alongX = w >= d, len = alongX ? w : d, across = alongX ? d : w;
  const n = Math.max(1, Math.round(len / 0.42)), step = len / n, thick = Math.min(0.14, h * 0.5);
  for (let i = 0; i < n; i++) {
    const a = across + 0.06 + rnd() * 0.12, down = rnd() * 0.012;
    const g = new RoundedBoxGeometry(alongX ? step - 0.022 : a, thick, alongX ? a : step - 0.022, 1, 0.022);
    const c = -len / 2 + (i + 0.5) * step, off = (rnd() - 0.5) * 0.07;
    g.rotateY((rnd() - 0.5) * 0.012);
    out.push({ g, at: new THREE.Vector3(alongX ? c : off, h / 2 - thick / 2 - down, alongX ? off : c), turn: alongX });
  }
  const beam = Math.max(0.06, h - thick);
  for (const s of [-1, 1]) {
    const o = s * across * 0.36;
    out.push({ g: new RoundedBoxGeometry(alongX ? len - 0.1 : 0.2, beam, alongX ? 0.2 : len - 0.1, 1, 0.03), at: new THREE.Vector3(alongX ? 0 : o, h / 2 - thick - beam / 2, alongX ? o : 0), turn: !alongX });
  }
  return out;
}

/** A platform out of planks around its own centre. */
export function plankMesh(w: number, h: number, d: number) {
  const s = surface('planks').size;
  const g = merge(plankParts(w, h, d, 5).map((p) => boxUv(p.g, s, p.at.clone().add(new THREE.Vector3(p.at.x * 3.7, 0, p.at.z * 3.7)), p.turn).translate(p.at.x, p.at.y, p.at.z)));
  const mesh = new THREE.Mesh(g, surfaceMaterial('planks'));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Slope (first) and the other faces of a wedge. */
function wedge(pts: Vec3[]) {
  const [b00, b10, b01, b11, h0, h1] = pts;
  const highAt = (p: Vec3) => [h0, h1].some((h) => h.x === p.x && h.z === p.z);
  const topOf = (p: Vec3) => [h0, h1].find((h) => h.x === p.x && h.z === p.z)!;
  const centre = new THREE.Vector3();
  for (const p of [b00, b10, b01, b11]) centre.add(new THREE.Vector3(p.x, p.y, p.z).multiplyScalar(0.25));
  centre.y += (h0.y - b00.y) * 0.3;
  const slope: number[] = [], rest: number[] = [];
  // every triangle is wound away from the middle of the wedge
  const tri = (to: number[], a: Vec3, b: Vec3, c: Vec3) => {
    const n = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).cross(new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z));
    const out = n.dot(new THREE.Vector3(a.x, a.y, a.z).sub(centre)) > 0;
    for (const p of out ? [a, b, c] : [a, c, b]) to.push(p.x, p.y, p.z);
  };
  const bottom = [b00, b10, b11, b01];
  const low = bottom.filter((p) => !highAt(p)), high = bottom.filter(highAt);
  const mate = (l: Vec3) => high.find((p) => p.x === l.x || p.z === l.z)!;
  const [l0, l1] = low, t0 = topOf(mate(l0)), t1 = topOf(mate(l1));
  tri(slope, l0, l1, t1);
  tri(slope, l0, t1, t0);
  tri(rest, high[0], high[1], topOf(high[1]));
  tri(rest, high[0], topOf(high[1]), topOf(high[0]));
  for (const l of low) tri(rest, l, mate(l), topOf(mate(l)));
  return [slope, rest].map((pos) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  });
}

function stumpColumn(out: Builder, r: Bounds, seed: number) {
  const { h, cx, cz } = size(r), radius = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2;
  const seg = Math.max(18, Math.round(radius * 22)), rows = Math.max(3, Math.round(h / 0.35));
  const g = new THREE.CylinderGeometry(radius, radius, h, seg, rows, true);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i)), y = p.getY(i) + h / 2;
    const root = Math.max(0, 1 - y / 0.7) ** 2 * (0.1 + 0.12 * Math.max(0, Math.sin(a * 5 + seed)));
    const top = y > h - 0.02 ? -0.02 : 0;
    const k = 1 + (root + top + 0.025 * Math.sin(a * 7 + y * 1.3 + seed)) / radius;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((radius * 6.28) / 1.6)), y / 1.6);
  }
  g.computeVertexNormals();
  out.add('bark', surfaceMaterial('bark'), g.toNonIndexed().translate(cx, r.y0 + h / 2, cz));
  const cap = new THREE.CircleGeometry(radius * 0.99, seg).rotateX(-Math.PI / 2);
  out.add('rings', surfaceMaterial('rings'), cap.toNonIndexed().translate(cx, r.y1, cz));
}

/** Round masonry: castle towers and the fountain. */
function stoneTower(out: Builder, r: Bounds) {
  const { h, cx, cz } = size(r), radius = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, metres = surface('masonry').size;
  const g = new THREE.CylinderGeometry(radius, radius, h, Math.max(20, Math.round(radius * 16)), 1, true);
  const uv = g.getAttribute('uv'), round = Math.max(1, Math.round((radius * 2 * Math.PI) / metres));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, (uv.getY(i) * h) / metres);
  out.add('masonry', surfaceMaterial('masonry'), g.toNonIndexed().translate(cx, r.y0 + h / 2, cz));
  out.surface('masonry', new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), new THREE.Vector3(cx, r.y1, cz));
}

function cloudPuffs(b: Bounds, seed: number) {
  const rnd = randomizer(seed);
  const { w, h, d, cx, cz } = size(b);
  const parts: THREE.BufferGeometry[] = [];
  const nx = Math.max(2, Math.round(w / 0.75)), nz = Math.max(2, Math.round(d / 0.75));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const u = (i + 0.5) / nx - 0.5, v = (j + 0.5) / nz - 0.5, rim = Math.max(Math.abs(u), Math.abs(v)) * 2;
      const r = 0.5 + rnd() * 0.32 * (1.2 - rim), x = u * w + (rnd() - 0.5) * 0.34, z = v * d + (rnd() - 0.5) * 0.34;
      // the tops line up with the walkable plane, bellies hang down in the middle
      const g = new THREE.IcosahedronGeometry(r, 3), flat = 0.62;
      g.scale(1.08, flat, 1.08).translate(cx + x, b.y1 - r * flat + 0.015, cz + z);
      parts.push(g);
      const q = 0.45 + rnd() * 0.25 * (1.3 - rim);
      parts.push(new THREE.IcosahedronGeometry(q, 3).scale(1.1, 0.9, 1.1).translate(cx + x * 0.86, b.y1 - h * 0.75 - rnd() * 0.18 * (1.4 - rim), cz + z * 0.86));
    }
  return merge(parts);
}

/** A round grass hill (the wide cylinders, e.g. the arena of the boss). */
function roundHill(out: Builder, r: Bounds, floating: boolean) {
  const { h, cx, cz } = size(r), radius = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, seg = 96;
  const lip = 0.08, cap = Math.min(0.34, h * 0.6);
  const rim = [[0, cap], [radius + lip - 0.12, cap], [radius + lip - 0.03, cap - 0.04], [radius + lip, cap - 0.12], [radius + lip, 0], [radius - 0.3, 0]];
  const top = new THREE.LatheGeometry(rim.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), seg);
  out.surface('grass', top, new THREE.Vector3(cx, r.y1 - cap, cz));
  const deep = floating ? Math.min(11, radius * 0.8) : 0, rows = 12;
  const side = new THREE.CylinderGeometry(radius, radius, h - cap / 2, seg, 3, true);
  const p = side.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 - (noise3(p.getX(i) * 0.9, p.getY(i) * 1.3, p.getZ(i) * 0.9) * 0.5 + 0.5) * 0.02;
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  side.computeVertexNormals();
  out.surface('soil', side, new THREE.Vector3(cx, r.y0 + (h - cap / 2) / 2, cz));
  if (deep) {
    const rock = new THREE.CylinderGeometry(radius * 1.005, 0.4, deep, seg, rows, true);
    const q = rock.getAttribute('position');
    for (let i = 0; i < q.count; i++) {
      const t = 0.5 - q.getY(i) / deep, x = q.getX(i), z = q.getZ(i);
      const n = noise3(x * 0.4, t * 4, z * 0.4, 8) * 0.22 * Math.min(1, t * 5);
      q.setXYZ(i, x * (1 + n), q.getY(i) + n * 3, z * (1 + n));
    }
    rock.computeVertexNormals();
    out.surface('rock', rock, new THREE.Vector3(cx, r.y0 + 0.02 - deep / 2, cz));
  }
  // hanging grass all around
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const at = (i: number, low: boolean) => {
    const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), k = radius + lip + (low ? 0.065 : 0.015);
    pos.push(cx + s * k, r.y1 - (low ? 0.64 : 0.12), cz + c * k);
    nor.push(s * 0.75, 0.66, c * 0.75);
    uv.push((i / seg) * Math.round((radius * 6.28) / 1.3), low ? 0 : 1);
  };
  for (let i = 0; i < seg; i++) {
    at(i, true); at(i + 1, true); at(i + 1, false);
    at(i, true); at(i + 1, false); at(i, false);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.add('fringe', fringeMaterial(), g);
}

/** tree stumps wider than this are hills */
export const HILL = 6;

/** plain surfaces of the stone-like blocks */
const SURFACES: Partial<Record<BlockLook, SurfaceName>> = { dirt: 'soil', asphalt: 'asphalt', paving: 'paving', concrete: 'concrete' };

/** All blocks of a level as a few meshes. */
export function blockMeshes(level: LevelDef): THREE.Mesh[] {
  const out = new Builder();
  const all = (level.blocks ?? []).map((b) => ({ b, r: blockBounds(b), def: BLOCKS[b[0]] }));
  const under = (r: Bounds) => all.some((o) => o.r !== r && Math.abs(o.r.y1 - r.y0) < 0.3 && o.r.x0 < r.x1 && o.r.x1 > r.x0 && o.r.z0 < r.z1 && o.r.z1 > r.z0);
  all.forEach(({ b, r, def }: { b: BlockPlacement; r: Bounds; def: (typeof BLOCKS)[keyof typeof BLOCKS] }, i) => {
    const { w, h, d, cx, cy, cz } = size(r);
    const at = new THREE.Vector3(cx, cy, cz);
    const floating = !level.terrain && level.water === undefined && !under(r) && w * d >= 6;
    const site = def.shape === 'box' ? siteParts(def.look, r) : null;
    if (site) for (const p of site) out.add(p.key, p.material, p.g);
    else if (def.shape === 'ramp') {
      const [slope, rest] = wedge(rampPoints(r, b[4] ?? 0));
      const zero = new THREE.Vector3();
      const plain = SURFACES[def.look] ?? 'masonry';
      out.surface(def.look === 'grass' ? 'grass' : plain, slope, zero);
      out.surface(def.look === 'grass' ? 'soil' : plain, rest, zero);
    } else if (def.shape === 'cylinder') {
      if (def.look === 'stone') stoneTower(out, r);
      else if (w > HILL) roundHill(out, r, floating);
      else stumpColumn(out, r, i);
    }
    else if (def.look === 'cloud') {
      out.add('cloud', cloudMaterial(), cloudPuffs(r, i + 3));
    } else if (def.look === 'wood') {
      for (const p of plankParts(w, h, d, i + 1)) out.surface('planks', p.g, p.at.add(at), p.turn);
    } else if (def.look === 'grass') {
      const cap = Math.min(0.34, h * 0.6), lip = 0.07;
      const top = new THREE.Vector3(cx, r.y1 - cap / 2, cz);
      out.surface('grass', new RoundedBoxGeometry(w + lip * 2, cap, d + lip * 2, 3, Math.min(0.13, cap * 0.45)), top);
      out.add('fringe', fringeMaterial(), fringe(r, r.y1 - 0.12, lip + 0.015));
      const body = h - cap * 0.5;
      const mid = new THREE.Vector3(cx, r.y0 + body / 2, cz);
      out.surface('soil', cliff(w, body, d, mid, 0.16), mid);
      if (floating) out.surface('rock', underside(w + 0.05, d + 0.05, at), new THREE.Vector3(cx, r.y0 + 0.02, cz));
    } else {
      out.surface(SURFACES[def.look] ?? 'masonry', new RoundedBoxGeometry(w + 0.02, h, d + 0.02, 2, Math.min(0.07, h * 0.3)), at);
      if (floating && !(level.blocks ?? []).some((o) => o !== b && touches(blockBounds(o), r))) out.surface('rock', underside(w, d, at), new THREE.Vector3(cx, r.y0 + 0.02, cz));
    }
  });
  return out.meshes();
}

const touches = (a: Bounds, b: Bounds) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0 && a.y0 < b.y1 && a.y1 > b.y0;

let cloudMat: THREE.Material | null = null;
const cloudMaterial = () => (cloudMat ??= new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#aebfd4', emissiveIntensity: 0.28 }));
