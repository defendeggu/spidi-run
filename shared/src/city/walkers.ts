import type { V3, WalkerDef } from '../levelSchema';
import type { Vec3 } from '../math';

/**
 * Passers-by of the Spidi town (idea and timing from Spidi Race, shared/src/townPeople.ts). Where somebody is
 * follows from the time alone: nothing has to be simulated, stored or sent.
 */
export interface WalkerPose extends Vec3 {
  /** direction of the face, 0 = +Z */
  yaw: number;
  moving: boolean;
}

export const walkerSpeed = (w: WalkerDef) => w.speed ?? (w.kind === 'child' ? 1.8 : w.kind === 'pram' ? 1.1 : 1.3);

const dist = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[2] - a[2]);

function along(pts: V3[], d: number): WalkerPose {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = dist(a, b);
    if (d <= l || i === pts.length - 2) {
      const f = l > 0 ? Math.min(1, d / l) : 0;
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), moving: true };
    }
    d -= l;
  }
  return { x: pts[0][0], y: pts[0][1], z: pts[0][2], yaw: 0, moving: false };
}

/** Where a passer-by is at time t (s). */
export function walkerAt(w: WalkerDef, t: number): WalkerPose {
  if (w.kind === 'sitter' || w.path.length < 2) return { ...along([w.path[0]], 0), yaw: w.yaw ?? 0 };
  const pts = w.loop ? [...w.path, w.path[0]] : w.path, speed = walkerSpeed(w), pause = w.pause ?? 4;
  const len = pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0), walk = len / speed;
  // everybody starts somewhere else
  const at = t + w.look * 7.3;
  if (w.loop) return along(pts, (at % walk) * speed);
  const u = at % (2 * (walk + pause));
  if (u < walk) return along(pts, u * speed);
  if (u < walk + pause) return { ...along(pts, len), moving: false };
  const back = [...pts].reverse();
  if (u < 2 * walk + pause) return along(back, (u - walk - pause) * speed);
  return { ...along(back, len), moving: false };
}
