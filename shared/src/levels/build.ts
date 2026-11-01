import type { BlockKind } from '../blocks';
import type { BlockPlacement, EntityDef, Rot, V3 } from '../levelSchema';

/**
 * Small helpers for writing levels: ground slabs by their top height, ramps and coin lines.
 * They only produce plain level data (see levelSchema.ts).
 */

/** A slab from x0..x1, z0..z1 whose top is at `top`, `depth` metres thick. */
export const slab = (kind: BlockKind, x0: number, x1: number, z0: number, z1: number, top: number, depth = 2): BlockPlacement =>
  [kind, x0, top - depth, z0, 0, { w: x1 - x0, h: depth, d: z1 - z0 }];

/** A ramp filling x0..x1, z0..z1 from y0 to y1, its high side towards rot (0 = −Z, 1 = −X, 2 = +Z, 3 = +X). */
export const ramp = (kind: 'grass-ramp' | 'stone-ramp', x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, rot: Rot): BlockPlacement =>
  [kind, x0, y0, z0, rot, { w: x1 - x0, h: y1 - y0, d: z1 - z0 }];

/** A tree-stump column standing on `bottom`, centre (x, z). */
export const stump = (x: number, z: number, bottom: number, top: number, diameter = 2): BlockPlacement =>
  ['stump', x - diameter / 2, bottom, z - diameter / 2, 0, { w: diameter, h: top - bottom, d: diameter }];

/** A cloud platform centred at (x, z) with its top at `top`. */
export const cloud = (x: number, z: number, top: number, w = 2.5, d = 2.5): BlockPlacement =>
  ['cloud', x - w / 2, top - 0.6, z - d / 2, 0, { w, h: 0.6, d }];

/** `count` coins from a to b. */
export const coins = (a: V3, b: V3, count: number): EntityDef => ({ type: 'coin', at: a, to: b, count });

/** A ring of coins. */
export const ring = (at: V3, radius: number, count: number): EntityDef => ({ type: 'coin', at, ring: radius, count });
