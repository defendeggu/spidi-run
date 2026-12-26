import type { LevelDef, TerrainDef, V3 } from '../levelSchema';
import type { Surface } from './geometry';

/**
 * Natural ground of a level: trails (smooth curves with a width) wind through hills. One height function
 * for everything – physics, reachability, level data and drawing – sampled on a fixed grid, so all of
 * them see the same triangles.
 *
 * `edge` is the signed distance to the border of the walkable ground: negative on the trail, positive
 * in the hills. Right behind the border a steep bank rises.
 */

/** grid of the ground mesh (m) */
export const TERRAIN_CELL = 0.5;
/** distance between two samples of a curve (m) */
const STEP = 0.5;
const DEFAULT_WIDTH = 8;
/** the ground mesh of the physics reaches this far into the bank, the invisible wall stands at WALL_EDGE */
const GROUND_EDGE = 3;
const WALL_EDGE = 0.45;
const WALL_HEIGHT = 30;
/** the bank rises this high within about BANK_WIDTH, then the hills go on gently */
const BANK_HEIGHT = 2.6;
const BANK_WIDTH = 1.9;
/** cells of the walkable surfaces for the reachability test (m) */
const SURFACE_CELL = 2;

interface Sample {
  x: number;
  y: number;
  z: number;
  /** half the width */
  w: number;
  /** distance from the start of the curve */
  s: number;
}

/** Catmull-Rom curve through the points, sampled about every STEP metres. */
function sampleCurve(points: readonly (readonly (number | undefined)[])[], width: number): Sample[] {
  const p = points.map((q) => [q[0]!, q[1]!, q[2]!, (q[3] ?? width) / 2]);
  const out: Sample[] = [];
  let s = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[2] - b[2]) / STEP));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const u = k / n;
      const v = [0, 1, 2, 3].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u));
      const last = out.at(-1);
      if (last) s += Math.hypot(v[0] - last.x, v[2] - last.z);
      out.push({ x: v[0], y: v[1], z: v[2], w: v[3], s });
    }
  }
  return out;
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Smooth value noise −1..1 with cells of 1 (integer hash: the same on every machine). */
export function noise2(x: number, z: number, seed = 0): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed + 1, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 2 ** 31 - 1;
  };
  const u = smooth(x - xi), v = smooth(z - zi);
  const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export interface TerrainMesh {
  vertices: Float32Array;
  indices: Uint32Array;
}

export class Terrain {
  readonly trails: Sample[][];
  readonly brooks: { samples: Sample[]; depth: number }[];
  private all: Sample[];
  /** scratch: distance to every sample */
  private dist: Float64Array;
  private seed: number;
  /** grid vertices computed so far: height and edge */
  private grid = new Map<number, { h: number; e: number }>();

  constructor(readonly def: TerrainDef) {
    this.trails = def.trails.map((t) => sampleCurve(t, DEFAULT_WIDTH));
    this.brooks = (def.brooks ?? []).map((b) => ({ samples: sampleCurve(b.points, b.width), depth: b.depth }));
    this.all = this.trails.flat();
    this.dist = new Float64Array(this.all.length);
    this.seed = def.seed ?? 1;
  }

  length(trail = 0) {
    return this.trails[trail].at(-1)!.s;
  }

  private along(s: number, trail: number) {
    const t = this.trails[trail];
    let i = 1;
    while (i < t.length - 1 && t[i].s < s) i++;
    const a = t[i - 1], b = t[i];
    const len = b.s - a.s || 1, f = Math.min(1, Math.max(0, (s - a.s) / len));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len };
  }

  /** Point `s` metres along a trail, `side` metres to the right of its middle, `up` metres above the ground. */
  at(s: number, side = 0, up = 0, trail = 0): V3 {
    const p = this.along(s, trail);
    const x = p.x - p.dz * side, z = p.z + p.dx * side;
    return [x, this.height(x, z) + up, z];
  }

  /** Height of the trail itself, without the streams cut into it (bridges, coins over a brook). */
  level(s: number, trail = 0) {
    return this.along(s, trail).y;
  }

  /** Facing along the trail (yaw as in the simulation: 0 = towards −Z). */
  yaw(s: number, trail = 0) {
    const p = this.along(s, trail);
    return Math.atan2(-p.dx, -p.dz);
  }

  /** The height function itself; everybody else asks for the grid (height()). */
  private compute(x: number, z: number) {
    const { all, dist } = this;
    let near = Infinity, edge = Infinity;
    for (let i = 0; i < all.length; i++) {
      const q = all[i], dx = q.x - x, dz = q.z - z;
      const d = Math.sqrt(dx * dx + dz * dz);
      dist[i] = d;
      if (d < near) near = d;
      if (d - q.w < edge) edge = d - q.w;
    }
    // height of the trail: the samples close by, melted together (so forks have no step)
    let sum = 0, y = 0;
    for (let i = 0; i < all.length; i++) {
      const o = dist[i] - near;
      if (o > 9) continue;
      const w = 1 / (1 + o * o * o * o);
      sum += w;
      y += all[i].y * w;
    }
    y /= sum;
    let h = y;
    if (edge > 0) {
      const wide = BANK_WIDTH * (1 + 0.25 * noise2(x / 7, z / 7, this.seed));
      const tall = BANK_HEIGHT * (1 + 0.35 * noise2(x / 11, z / 11, this.seed + 7));
      const far = Math.max(0, edge - wide);
      h += tall * smooth(edge / wide) + far * 0.3 * (1 + 0.6 * noise2(x / 23, z / 23, this.seed + 3)) + noise2(x / 6, z / 6, this.seed + 5) * Math.min(0.9, far * 0.15);
    }
    // streams cut into everything, also through the hills beside the trail
    for (const b of this.brooks) {
      let bd = Infinity, by = 0, bw = 1;
      for (const q of b.samples) {
        const dx = q.x - x, dz = q.z - z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < bd) {
          bd = d;
          by = q.y;
          bw = q.w;
        }
      }
      const f = bd / bw;
      if (f < 1) h = Math.min(h, by - b.depth * (1 - f * f));
      else if (edge > 0) h = Math.min(h, by + (bd - bw) * 1.1);
    }
    for (const p of this.def.ponds ?? []) {
      const f = Math.hypot(p.at[0] - x, p.at[2] - z) / p.r;
      if (f < 1) h = Math.min(h, p.at[1] - p.depth * (1 - f * f));
    }
    // rounded: tiny differences of the maths libraries must not reach the physics
    return { h: Math.round(h * 512) / 512, e: Math.round(edge * 512) / 512 };
  }

  /** A grid vertex (indices in TERRAIN_CELL steps). */
  vertex(i: number, j: number) {
    const key = (i + 32768) * 65536 + (j + 32768);
    let v = this.grid.get(key);
    if (!v) this.grid.set(key, (v = this.compute(i * TERRAIN_CELL, j * TERRAIN_CELL)));
    return v;
  }

  private interpolate(x: number, z: number, key: 'h' | 'e') {
    const gx = x / TERRAIN_CELL, gz = z / TERRAIN_CELL;
    const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    // the same diagonal as in the mesh: from (0, 1) to (1, 0)
    const b = this.vertex(i + 1, j)[key], c = this.vertex(i, j + 1)[key];
    if (u + v <= 1) {
      const a = this.vertex(i, j)[key];
      return a + (b - a) * u + (c - a) * v;
    }
    const d = this.vertex(i + 1, j + 1)[key];
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  /** Height of the ground (exactly on the triangles of the mesh). */
  height(x: number, z: number) {
    return this.interpolate(x, z, 'h');
  }

  /** Signed distance to the border of the walkable ground (negative = on the trail). */
  edge(x: number, z: number) {
    return this.interpolate(x, z, 'e');
  }

  /** Bounding rectangle of the trails, `margin` metres larger. */
  bounds(margin = 0) {
    const w = (q: Sample) => q.w + margin;
    return {
      x0: Math.min(...this.all.map((q) => q.x - w(q))), x1: Math.max(...this.all.map((q) => q.x + w(q))),
      z0: Math.min(...this.all.map((q) => q.z - w(q))), z1: Math.max(...this.all.map((q) => q.z + w(q))),
    };
  }

  /** Grid cells whose nearest corner to the trail is closer than `edge` to it. */
  private cells(edge: number): [number, number][] {
    const seen = new Set<number>();
    const out: [number, number][] = [];
    for (const q of this.all) {
      const r = q.w + edge + 1;
      for (let i = Math.floor((q.x - r) / TERRAIN_CELL); i <= (q.x + r) / TERRAIN_CELL; i++) {
        for (let j = Math.floor((q.z - r) / TERRAIN_CELL); j <= (q.z + r) / TERRAIN_CELL; j++) {
          const key = (i + 32768) * 65536 + (j + 32768);
          if (seen.has(key)) continue;
          seen.add(key);
          if (Math.min(this.vertex(i, j).e, this.vertex(i + 1, j).e, this.vertex(i, j + 1).e, this.vertex(i + 1, j + 1).e) < edge) out.push([i, j]);
        }
      }
    }
    return out;
  }

  private meshes: { ground?: TerrainMesh; wall?: TerrainMesh } = {};

  /** Triangles of the ground for the physics. */
  groundMesh(): TerrainMesh {
    return (this.meshes.ground ??= this.meshUpTo(GROUND_EDGE));
  }

  /** Upright wall along the line edge = WALL_EDGE: keeps Spidi on the trail, however high he jumps. */
  wallMesh(): TerrainMesh {
    return (this.meshes.wall ??= this.buildWall());
  }

  /** Triangles of the ground up to `edge` metres beyond the border. */
  meshUpTo(edge: number): TerrainMesh {
    const ids = new Map<number, number>();
    const vertices: number[] = [], indices: number[] = [];
    const id = (i: number, j: number) => {
      const key = (i + 32768) * 65536 + (j + 32768);
      let n = ids.get(key);
      if (n === undefined) {
        ids.set(key, (n = vertices.length / 3));
        vertices.push(i * TERRAIN_CELL, this.vertex(i, j).h, j * TERRAIN_CELL);
      }
      return n;
    };
    for (const [i, j] of this.cells(edge)) {
      const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);
    }
    return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
  }

  private buildWall(): TerrainMesh {
    const vertices: number[] = [], indices: number[] = [];
    const wall = (p: number[], q: number[]) => {
      const n = vertices.length / 3;
      const y0 = Math.min(p[1], q[1]) - 3;
      vertices.push(p[0], y0, p[2], q[0], y0, q[2], q[0], y0 + WALL_HEIGHT, q[2], p[0], y0 + WALL_HEIGHT, p[2]);
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const tri = (...c: [number, number][]) => {
      const v = c.map(([i, j]) => ({ x: i * TERRAIN_CELL, z: j * TERRAIN_CELL, ...this.vertex(i, j) }));
      const cut: number[][] = [];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        if (a.e < WALL_EDGE === b.e < WALL_EDGE) continue;
        const f = (WALL_EDGE - a.e) / (b.e - a.e);
        cut.push([a.x + (b.x - a.x) * f, a.h + (b.h - a.h) * f, a.z + (b.z - a.z) * f]);
      }
      if (cut.length === 2) wall(cut[0], cut[1]);
    };
    for (const [i, j] of this.cells(WALL_EDGE + 0.1)) {
      tri([i, j], [i + 1, j], [i, j + 1]);
      tri([i + 1, j], [i + 1, j + 1], [i, j + 1]);
    }
    return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
  }

  /** The trails as flat squares for the reachability test. */
  surfaces(): Surface[] {
    const b = this.bounds();
    const out: Surface[] = [];
    const c = SURFACE_CELL;
    for (let x = Math.floor(b.x0 / c) * c; x < b.x1; x += c)
      for (let z = Math.floor(b.z0 / c) * c; z < b.z1; z += c)
        if (this.edge(x + c / 2, z + c / 2) < -0.3) out.push({ x0: x, x1: x + c, z0: z, z1: z + c, y: this.height(x + c / 2, z + c / 2) });
    return out;
  }
}

const cache = new WeakMap<TerrainDef, Terrain>();

/** The ground for a definition, built once. */
export function buildTerrain(def: TerrainDef): Terrain {
  let t = cache.get(def);
  if (!t) cache.set(def, (t = new Terrain(def)));
  return t;
}

export const terrainOf = (level: LevelDef): Terrain | null => (level.terrain ? buildTerrain(level.terrain) : null);
