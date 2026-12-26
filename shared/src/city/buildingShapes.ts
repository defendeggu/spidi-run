import type { BuildingDef, Rot } from '../levelSchema';
import type { Bounds, StaticShape, Surface } from '../levels/geometry';
import type { Vec3 } from '../math';
import { buildingPlan, MANSARD, roofRise, wallHeight, wingTop, type BuildingPlan, type Wing } from './buildingPlans';

/**
 * Collision shapes of the buildings, from the same plans as the models: walls, roofs (flat ones can be
 * walked on), canopies, balconies, awnings, dormers, chimneys and the steps in front of the door. The test
 * client/src/render/city/buildingShapes.test.ts compares them with the models.
 */
type P = [number, number, number];
type Local = { box: [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number] } | { hull: P[] };

/** measures of the models (client/src/render/city/ownBuildings.ts) */
const OVER = 0.42, THICK = 0.16, RIM = 0.28;
const HOUSES = new Set(['classic', 'plain', 'modern', 'chalet', 'garage', 'timber', 'church']);
const parapet = (w: Wing) => (w.look === 'garage' || w.look === 'modern' ? 0.18 : 0.3);

function roofShapes(w: Wing, y: number): Local[] {
  const { x0, x1, z0, z1 } = w, rise = roofRise(w), pitch = w.pitch ?? 0.7;
  if (w.roof === 'flat') {
    const h = y + parapet(w), box = (a: number, b: number, c: number, d: number): Local => ({ box: [a, b, y, h, c, d] });
    return [box(x0, x1, z0, z0 + RIM), box(x0, x1, z1 - RIM, z1), box(x0, x0 + RIM, z0 + RIM, z1 - RIM), box(x1 - RIM, x1, z0 + RIM, z1 - RIM)];
  }
  if (w.roof === 'shed') {
    const lo = y - OVER * pitch + THICK, hi = y + rise + (OVER + 0.2) * pitch + THICK, out: P[] = [];
    for (const x of [x0 - OVER, x1 + OVER]) for (const t of [0, THICK]) out.push([x, lo - t, z0 - OVER], [x, hi - t, z1 + OVER + 0.2]);
    return [{ hull: out }, { hull: [x0, x1].flatMap((x): P[] => [[x, y, z0], [x, y, z1], [x, y + rise, z1]]) }];
  }
  // u along the ridge, v across it, as in the model
  const turned = w.roof === 'gableZ' || (w.roof !== 'gableX' && z1 - z0 > x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const L = (turned ? z1 - z0 : x1 - x0) / 2, B = (turned ? x1 - x0 : z1 - z0) / 2;
  const rect = (l: number, b: number, h: number): P[] => [[-l, -b], [l, -b], [l, b], [-l, b]].map(([u, v]) => (turned ? [cx + v, h, cz - u] : [cx + u, h, cz + v]));
  if (w.roof === 'hip') return [{ hull: [...rect(L + OVER, B + OVER, y + 0.08), ...rect(L - B, 0, y + rise + 0.08)] }];
  if (w.roof === 'mansard') {
    const i = MANSARD.inset, h = y + MANSARD.rise;
    return [{ hull: [...rect(L + 0.25, B + 0.25, y + 0.08), ...rect(L - i, B - i, h)] }, { hull: [...rect(L - i, B - i, h), ...rect(L - B, 0, y + rise)] }];
  }
  const l = L + OVER * 0.8;
  return [{ hull: [...rect(l, B + OVER, y - OVER * pitch + THICK), ...rect(l, 0, y + rise + THICK)] }];
}

/** place of the technical box: the same number as in the model (its seed comes from the name) */
function plantShift(plan: BuildingPlan) {
  const seed = [...plan.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) + (plan.wings.length - 1) * 17;
  const h = Math.sin(seed * 127.1) * 43758.5453;
  return h - Math.floor(h);
}

/** height of the front slope of a wing at z */
function slopeAt(w: Wing, z: number) {
  const y = wallHeight(w), t = w.z1 - z;
  if (w.roof === 'mansard') return y + (t / MANSARD.inset) * MANSARD.rise;
  return y + Math.min(t, (w.z1 - w.z0) / 2) * (w.pitch ?? 0.7);
}

/** All shapes in the coordinates of the plan (m). */
function planShapes(plan: BuildingPlan): Local[] {
  const out: Local[] = [], main = plan.wings[0];
  for (const w of plan.wings) {
    const y0 = w.y0 ?? 0, y1 = y0 + wallHeight(w), len = w.x1 - w.x0;
    out.push({ box: [w.x0, w.x1, y0, y1, w.z0, w.z1] }, ...roofShapes(w, y1));
    if (y0 === 0 && HOUSES.has(w.look) && w.door !== undefined && w.look !== 'garage') {
      // steps in front of the door
      const church = w.look === 'church', n = Math.max(1, Math.round(len / (w.look === 'modern' ? 3.4 : church ? 4.4 : 2.8)));
      const u = w.x0 + (church ? len / 2 : ((w.door + 0.5) * len) / n), r = church ? 1.35 : 0.85;
      out.push({ box: [u - r, u + r, 0, 0.28, w.z1, w.z1 + 1] }, { box: [u - r, u + r, 0, 0.14, w.z1 + 1, w.z1 + 1.35] });
    }
    // ledge above the shop windows
    if (y0 === 0 && !HOUSES.has(w.look) && w.look !== 'skyline') out.push({ box: [w.x0 - 0.18, w.x1 + 0.18, w.ground - 0.25, w.ground, w.z0 - 0.18, w.z1 + 0.18] });
    // cornice
    if (!HOUSES.has(w.look) && w.look !== 'glass' && w.look !== 'skyline') out.push({ box: [w.x0 - 0.25, w.x1 + 0.25, y1 - 0.35, y1 - 0.05, w.z0 - 0.25, w.z1 + 0.25] });
    if (y0 === 0 && (w.look === 'shop' || w.look === 'brick')) {
      // awnings along the front
      const top = w.ground - 0.95, a = w.x0 + 0.4, b = w.x1 - 0.4;
      out.push({ hull: [a, b].flatMap((x): P[] => [[x, top, w.z1], [x, top - 0.1, w.z1], [x, top - 0.6, w.z1 + 1.35], [x, top - 0.82, w.z1 + 1.35]]) });
    }
  }
  for (const c of plan.canopies ?? []) {
    const big = !HOUSES.has(main.look), p = big ? 0.22 : 0.08;
    out.push({ box: [c.x0, c.x1, c.y, c.y + (big ? 0.75 : 0.24), c.z0, c.z1] });
    for (const [x, z] of c.posts) out.push({ box: [x - p, x + p, 0, c.y, z - p, z + p] });
  }
  if (plan.balcony) {
    const [x0, x1] = plan.balcony, y = main.ground, z0 = main.z1, z1 = z0 + (main.look === 'chalet' ? 1 : 1.25), t = 0.1;
    out.push({ box: [x0, x1, y - 0.02, y + 0.18, z0, z1] });
    for (const [a, b, c, d] of [[x0, x1, z1 - t, z1], [x0, x0 + t, z0, z1 - t], [x1 - t, x1, z0, z1 - t]]) out.push({ box: [a, b, y + 0.18, y + 1.15, c, d] });
  }
  for (const x of plan.dormers ?? []) {
    const hw = 0.78, z1 = main.z1 - (main.roof === 'mansard' ? 0.15 : 0.75), y0 = slopeAt(main, z1) - 0.1, z0 = Math.max((main.z0 + main.z1) / 2, z1 - 1.7 / (main.pitch || 1));
    const w: Wing = { x0: x - hw, x1: x + hw, z0, z1, floors: 1, ground: 1, floor: 1, roof: 'gableZ', pitch: 0.75, look: 'garage' };
    out.push({ box: [w.x0, w.x1, y0, y0 + 1.5, z0, z1] }, ...roofShapes(w, y0 + 1.5));
  }
  const top = plan.wings[plan.wings.length - 1], a = top.x1 - top.x0, b = top.z1 - top.z0;
  if (top.roof === 'flat' && !HOUSES.has(top.look) && top.look !== 'skyline' && top.look !== 'clinic' && a >= 7 && b >= 7) {
    // technical boxes on the roof
    const y = wingTop(top), x = top.x0 + a * (0.3 + 0.1 * plantShift(plan)), z = top.z0 + b * 0.3;
    out.push({ box: [x - 1.6, x + 1.6, y, y + 2.6, z - 1.4, z + 1.4] });
    for (let i = 0; i < 2 + Math.floor(a / 14); i++) {
      const px = top.x0 + a * 0.55 + i * 2.1;
      if (px + 0.8 > top.x1 - 1) break;
      out.push({ box: [px - 0.75, px + 0.75, y, y + 1.1, z - 0.6, z + 0.6] });
    }
  }
  if (plan.chimney) {
    const [x, z] = plan.chimney;
    out.push({ box: [x - 0.36, x + 0.36, wallHeight(main), wingTop(main) + 0.67, z - 0.36, z + 0.36] });
  }
  return out;
}

/** quarter turns about the y axis, like THREE's rotation.y = rot · 90° */
const turn = (x: number, z: number, rot: Rot): [number, number] => (rot === 0 ? [x, z] : rot === 1 ? [z, -x] : rot === 2 ? [-x, -z] : [-z, x]);
const planOf = (b: BuildingDef) => {
  const plan = buildingPlan(b.model);
  if (!plan) throw new Error(`Gebäude unbekannt: ${b.model}`);
  return plan;
};
/** a rectangle of the plan in the level */
function place(b: BuildingDef, x0: number, x1: number, z0: number, z1: number) {
  const [ax, az] = turn(x0, z0, b.rot ?? 0), [bx, bz] = turn(x1, z1, b.rot ?? 0);
  return { x0: b.at[0] + Math.min(ax, bx), x1: b.at[0] + Math.max(ax, bx), z0: b.at[2] + Math.min(az, bz), z1: b.at[2] + Math.max(az, bz) };
}

export function buildingShapes(b: BuildingDef): StaticShape[] {
  return planShapes(planOf(b)).map((s): StaticShape => {
    if ('hull' in s) {
      const points = s.hull.map(([x, y, z]): Vec3 => {
        const [tx, tz] = turn(x, z, b.rot ?? 0);
        return { x: b.at[0] + tx, y: b.at[1] + y, z: b.at[2] + tz };
      });
      return { kind: 'hull', points, look: 'stone' };
    }
    const [x0, x1, y0, y1, z0, z1] = s.box, r = place(b, x0, x1, z0, z1);
    return {
      kind: 'box', look: 'stone', rot: { x: 0, y: 0, z: 0, w: 1 },
      at: { x: (r.x0 + r.x1) / 2, y: b.at[1] + (y0 + y1) / 2, z: (r.z0 + r.z1) / 2 }, half: { x: (r.x1 - r.x0) / 2, y: (y1 - y0) / 2, z: (r.z1 - r.z0) / 2 },
    };
  });
}

/** Flat roofs and canopies: places to stand on. */
export function buildingRoofs(b: BuildingDef): Surface[] {
  const plan = planOf(b), big = !HOUSES.has(plan.wings[0].look), y = b.at[1];
  return [
    ...plan.wings.filter((w) => w.roof === 'flat').map((w) => ({ ...place(b, w.x0 + RIM, w.x1 - RIM, w.z0 + RIM, w.z1 - RIM), y: y + wingTop(w) })),
    ...(plan.canopies ?? []).map((c) => ({ ...place(b, c.x0, c.x1, c.z0, c.z1), y: y + c.y + (big ? 0.75 : 0.24) })),
  ];
}

/** The plot with the whole height of the building. */
export function buildingBounds(b: BuildingDef): Bounds {
  const plan = planOf(b), w = (plan.w * plan.unit) / 2, d = (plan.d * plan.unit) / 2;
  return { ...place(b, -w, w, -d, d), y0: b.at[1], y1: b.at[1] + Math.max(...plan.wings.map(wingTop)) };
}
