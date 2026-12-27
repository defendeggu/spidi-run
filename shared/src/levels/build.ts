import type { BlockKind } from '../blocks';
import { buildingBounds } from '../city/buildingShapes';
import type { BlockPlacement, BuildingDef, EntityDef, Rot, V3 } from '../levelSchema';
import type { Terrain } from './terrain';

/**
 * Small helpers for writing levels: ground slabs by their top height, ramps and coin lines.
 * They only produce plain level data (see levelSchema.ts).
 */

/** A slab from x0..x1, z0..z1 whose top is at `top`, `depth` metres thick. */
export const slab = (kind: BlockKind, x0: number, x1: number, z0: number, z1: number, top: number, depth = 2): BlockPlacement =>
  [kind, x0, top - depth, z0, 0, { w: x1 - x0, h: depth, d: z1 - z0 }];

/** A ramp filling x0..x1, z0..z1 from y0 to y1, its high side towards rot (0 = −Z, 1 = −X, 2 = +Z, 3 = +X). */
export const ramp = (kind: 'grass-ramp' | 'stone-ramp' | 'concrete-ramp', x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, rot: Rot): BlockPlacement =>
  [kind, x0, y0, z0, rot, { w: x1 - x0, h: y1 - y0, d: z1 - z0 }];

/** A tree-stump column standing on `bottom`, centre (x, z). */
export const stump = (x: number, z: number, bottom: number, top: number, diameter = 2): BlockPlacement =>
  ['stump', x - diameter / 2, bottom, z - diameter / 2, 0, { w: diameter, h: top - bottom, d: diameter }];

/** A round stone tower from `bottom` to `top`, centre (x, z). */
export const tower = (x: number, z: number, bottom: number, top: number, diameter: number): BlockPlacement =>
  ['tower', x - diameter / 2, bottom, z - diameter / 2, 0, { w: diameter, h: top - bottom, d: diameter }];

/** A cloud platform centred at (x, z) with its top at `top`. */
export const cloud = (x: number, z: number, top: number, w = 2.5, d = 2.5): BlockPlacement =>
  ['cloud', x - w / 2, top - 0.6, z - d / 2, 0, { w, h: 0.6, d }];

/** A building of the town on a plinth of height `y` (0 = on the ground): its block and its entity. */
export function raised(model: string, x: number, z: number, rot: Rot, y = 0, variant = 0): { blocks: BlockPlacement[]; entity: BuildingDef } {
  const entity: BuildingDef = { type: 'building', model, at: [x, y, z], rot, variant };
  const b = buildingBounds(entity);
  return { blocks: y > 0 ? [slab('stone', b.x0, b.x1, b.z0, b.z1, y, y)] : [], entity };
}

/** `count` coins from a to b. */
export const coins = (a: V3, b: V3, count: number): EntityDef => ({ type: 'coin', at: a, to: b, count });

/** A ring of coins. */
export const ring = (at: V3, radius: number, count: number): EntityDef => ({ type: 'coin', at, ring: radius, count });

/** `count` coins along a trail from s0 to s1 metres, `side` metres beside its middle; `arc` lifts the middle ones (a jump). */
export const trailCoins = (t: Terrain, s0: number, s1: number, count: number, side = 0, arc = 0, trail = 0): EntityDef[] =>
  Array.from({ length: count }, (_, i) => {
    const f = count > 1 ? i / (count - 1) : 0;
    const s = s0 + (s1 - s0) * f;
    const [x, y, z] = t.at(s, side, 0, trail);
    return { type: 'coin', at: [x, Math.max(y, t.level(s, trail) - 0.1) + 0.8 + arc * 4 * f * (1 - f), z] };
  });

/** An enemy walking across the trail from side a to side b. */
export const crossing = (t: Terrain, kind: 'wackler' | 'stachler', s: number, a: number, b: number, trail = 0): EntityDef =>
  ({ type: 'enemy', kind, at: t.at(s, a, 0, trail), path: [t.at(s, a, 0, trail), t.at(s, b, 0, trail)] });

/** A tree trunk lying across the trail: jump over it or run around it. */
export const fallenLog = (t: Terrain, s: number, side: number, trail = 0): EntityDef =>
  ({ type: 'decor', model: 'log_large', at: t.at(s, side, 0, trail), yaw: t.yaw(s, trail) });
