import { DECOR_FOOTPRINTS } from '../blockFootprints';
import { BLOCKS, DECOR, type BlockLook } from '../blocks';
import { entitiesOf, type BlockPlacement, type LevelDef, type Rot } from '../levelSchema';
import { buildingBounds, buildingRoofs, buildingShapes } from '../city/buildingShapes';
import { terrainOf } from './terrain';
import { quatFromEulerDeg, type Quat, type Vec3 } from '../math';

/**
 * Static geometry of a level: what the physics builds colliders from (Sim), what the validation and
 * the reachability test reason about. Shared so that all of them see exactly the same level.
 */
export type StaticShape =
  | { kind: 'box'; at: Vec3; half: Vec3; rot: Quat; look: BlockLook }
  | { kind: 'hull'; points: Vec3[]; look: BlockLook }
  | { kind: 'cylinder'; at: Vec3; halfHeight: number; radius: number; look: BlockLook }
  /** natural ground, or (invisible) the wall that keeps Spidi on the trail */
  | { kind: 'mesh'; vertices: Float32Array; indices: Uint32Array; invisible: boolean };

export interface Bounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** An axis-aligned walkable rectangle at height y (top of a block, slice of a ramp). */
export interface Surface {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
}

/** Space a block fills. */
export function blockBounds(b: BlockPlacement): Bounds {
  const [kind, x, y, z, , size] = b;
  const [dw, dh, dd] = BLOCKS[kind].size;
  return { x0: x, x1: x + (size?.w ?? dw), y0: y, y1: y + (size?.h ?? dh), z0: z, z1: z + (size?.d ?? dd) };
}

/** Corner points of a ramp wedge; the high edge lies on the side given by the rotation. */
export function rampPoints(b: Bounds, rot: Rot): Vec3[] {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const bottom: Vec3[] = [{ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }];
  const high: Vec3[][] = [
    [{ x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 }],
    [{ x: x0, y: y1, z: z0 }, { x: x0, y: y1, z: z1 }],
    [{ x: x0, y: y1, z: z1 }, { x: x1, y: y1, z: z1 }],
    [{ x: x1, y: y1, z: z0 }, { x: x1, y: y1, z: z1 }],
  ];
  return [...bottom, ...high[rot]];
}

/** Collision box of a decoration: its base (trunk) footprint, as high as the whole model. */
export function decorBox(model: keyof typeof DECOR_FOOTPRINTS, at: readonly number[], yaw = 0, scale?: number) {
  const fp = DECOR_FOOTPRINTS[model];
  const s = scale ?? (DECOR as Record<string, { scale: number }>)[model]?.scale ?? 1;
  const [bx0, bx1, bz0, bz1] = fp.base;
  const cx = ((bx0 + bx1) / 2) * s, cz = ((bz0 + bz1) / 2) * s;
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  const h = fp.max[1] * s;
  return {
    // a model turned by yaw: (x, z) → (x cos + z sin, −x sin + z cos), like THREE's rotation.y
    at: { x: at[0] + cx * c + cz * sn, y: at[1] + h / 2, z: at[2] - cx * sn + cz * c },
    half: { x: ((bx1 - bx0) / 2) * s, y: h / 2, z: ((bz1 - bz0) / 2) * s },
    rot: quatFromEulerDeg(0, (yaw * 180) / Math.PI, 0),
  };
}

/** height of the invisible walls: higher than any spring throws (m) */
const BOUNDS_TOP = 70;

/** The invisible walls around a level. */
function boundsWall({ x0, x1, z0, z1 }: NonNullable<LevelDef['bounds']>, y0: number): StaticShape {
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], vertices: number[] = [], indices: number[] = [];
  corners.forEach(([x, z], i) => {
    const n = i * 2, m = ((i + 1) % 4) * 2;
    vertices.push(x, y0, z, x, BOUNDS_TOP, z);
    indices.push(n, m, m + 1, n, m + 1, n + 1);
  });
  return { kind: 'mesh', vertices: new Float32Array(vertices), indices: new Uint32Array(indices), invisible: true };
}

export function levelShapes(level: LevelDef): StaticShape[] {
  const out: StaticShape[] = [];
  const terrain = terrainOf(level);
  if (terrain) out.push({ kind: 'mesh', ...terrain.groundMesh(), invisible: false }, { kind: 'mesh', ...terrain.wallMesh(), invisible: true });
  if (level.bounds) out.push(boundsWall(level.bounds, level.killY));
  for (const b of level.boxes ?? []) {
    out.push({
      kind: 'box',
      at: { x: b.at[0], y: b.at[1], z: b.at[2] },
      half: { x: b.size[0] / 2, y: b.size[1] / 2, z: b.size[2] / 2 },
      rot: quatFromEulerDeg(...(b.rot ?? [0, 0, 0])),
      look: b.look ?? 'floor',
    });
  }
  for (const b of level.blocks ?? []) {
    const def = BLOCKS[b[0]];
    const r = blockBounds(b);
    const centre = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, z: (r.z0 + r.z1) / 2 };
    if (def.shape === 'box') {
      out.push({ kind: 'box', at: centre, half: { x: (r.x1 - r.x0) / 2, y: (r.y1 - r.y0) / 2, z: (r.z1 - r.z0) / 2 }, rot: { x: 0, y: 0, z: 0, w: 1 }, look: def.look });
    } else if (def.shape === 'ramp') {
      out.push({ kind: 'hull', points: rampPoints(r, b[4] ?? 0), look: def.look });
    } else {
      out.push({ kind: 'cylinder', at: centre, halfHeight: (r.y1 - r.y0) / 2, radius: Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, look: def.look });
    }
  }
  for (const b of entitiesOf(level, 'building')) out.push(...buildingShapes(b));
  for (const d of entitiesOf(level, 'decor')) {
    if (!DECOR[d.model].solid) continue;
    out.push({ kind: 'box', ...decorBox(d.model, d.at, d.yaw, d.scale), look: 'bark' });
  }
  return out;
}

/** Plots of the buildings: no grass grows there, nobody walks through. */
export const buildingPlots = (level: LevelDef): Bounds[] => entitiesOf(level, 'building').map(buildingBounds);

/** slice length of ramps in the surface list (m) */
const RAMP_SLICE = 0.5;

/** Walkable surfaces of the static geometry (rotated free boxes are left out). */
export function levelSurfaces(level: LevelDef): Surface[] {
  const out: Surface[] = terrainOf(level)?.surfaces() ?? [];
  for (const b of level.boxes ?? []) {
    if (b.rot && b.rot.some((v) => v !== 0)) continue;
    out.push({ x0: b.at[0] - b.size[0] / 2, x1: b.at[0] + b.size[0] / 2, z0: b.at[2] - b.size[2] / 2, z1: b.at[2] + b.size[2] / 2, y: b.at[1] + b.size[1] / 2 });
  }
  for (const b of level.blocks ?? []) {
    const def = BLOCKS[b[0]];
    const r = blockBounds(b);
    if (def.shape === 'box') out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y: r.y1 });
    else if (def.shape === 'cylinder') {
      // the square inside the circle
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, h = (Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2) * Math.SQRT1_2;
      out.push({ x0: cx - h, x1: cx + h, z0: cz - h, z1: cz + h, y: r.y1 });
    } else {
      const rot = b[4] ?? 0;
      const alongZ = rot === 0 || rot === 2;
      const len = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
      const n = Math.max(1, Math.ceil(len / RAMP_SLICE));
      for (let i = 0; i < n; i++) {
        // i = 0 is the low end
        const f0 = i / n, f1 = (i + 1) / n;
        const y = r.y0 + (r.y1 - r.y0) * ((f0 + f1) / 2);
        if (rot === 0) out.push({ x0: r.x0, x1: r.x1, z1: r.z1 - f0 * len, z0: r.z1 - f1 * len, y });
        else if (rot === 2) out.push({ x0: r.x0, x1: r.x1, z0: r.z0 + f0 * len, z1: r.z0 + f1 * len, y });
        else if (rot === 1) out.push({ z0: r.z0, z1: r.z1, x1: r.x1 - f0 * len, x0: r.x1 - f1 * len, y });
        else out.push({ z0: r.z0, z1: r.z1, x0: r.x0 + f0 * len, x1: r.x0 + f1 * len, y });
      }
    }
  }
  for (const b of entitiesOf(level, 'building')) out.push(...buildingRoofs(b));
  for (const d of entitiesOf(level, 'decor')) {
    if (!DECOR[d.model].solid) continue;
    const box = decorBox(d.model, d.at, d.yaw, d.scale);
    // only flat-topped rocks and stumps are useful to stand on; the box is what the physics uses
    const r = Math.min(box.half.x, box.half.z);
    out.push({ x0: box.at.x - r, x1: box.at.x + r, z0: box.at.z - r, z1: box.at.z + r, y: box.at.y + box.half.y });
  }
  return out;
}

/** Height of the highest walkable surface at (x, z) not above `maxY`, or null. */
export function groundAt(surfaces: Surface[], x: number, z: number, maxY = Infinity): number | null {
  let best: number | null = null;
  for (const s of surfaces) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1 || s.y > maxY + 1e-6) continue;
    if (best === null || s.y > best) best = s.y;
  }
  return best;
}
