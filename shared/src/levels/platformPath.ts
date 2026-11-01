import type { Vec3 } from '../math';
import type { MovingPlatformDef } from '../levelSchema';

/**
 * Position of a moving platform at a simulation time: back and forth along its path with a pause at
 * both ends. A pure function of time, so it is deterministic and can be evaluated between ticks.
 */
export function platformPosition(def: MovingPlatformDef, t: number): Vec3 {
  const pts = def.path;
  const seg: number[] = [];
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    seg.push(d);
    len += d;
  }
  const at = (p: readonly number[]) => ({ x: p[0], y: p[1], z: p[2] });
  if (len <= 0 || def.speed <= 0) return at(pts[0]);
  const travel = len / def.speed;
  const wait = (def.waitMs ?? 0) / 1000;
  const period = 2 * (travel + wait);
  let u = t % period;
  // forward, wait, backward, wait
  let s: number;
  if (u < travel) s = u * def.speed;
  else if ((u -= travel) < wait) s = len;
  else if ((u -= wait) < travel) s = len - u * def.speed;
  else s = 0;
  for (let i = 0; i < seg.length; i++) {
    if (s <= seg[i] || i === seg.length - 1) {
      const f = seg[i] > 0 ? Math.min(1, s / seg[i]) : 0;
      const a = pts[i], b = pts[i + 1];
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f };
    }
    s -= seg[i];
  }
  return at(pts[pts.length - 1]);
}
