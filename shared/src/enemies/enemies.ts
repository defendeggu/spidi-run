import type { EnemyKind, V3 } from '../levelSchema';
import { angleDiff, clamp, type Vec3 } from '../math';
import { DT, ticks } from '../player/player';
import type { EnemyTuning } from '../player/tuning';

/**
 * Enemies of world 1 (concept 3.7) as small deterministic state machines:
 * - Wackler: patrols along its path, runs at Spidi when he comes close (along the path, so it stays
 *   on its platform). Jump on it or hit it.
 * - Stachler: like the Wackler, with spikes on top: jumping on it hurts, only the sword helps.
 * - Hüpfer: waits, then jumps towards Spidi. Jump on it; the sword only stuns it.
 * - Schütze: stands still, turns to Spidi and shoots. The shield sends the shot back; jumping on it works too.
 */
export type EnemyMode = 'walk' | 'chase' | 'wait' | 'hop' | 'aim' | 'stun' | 'dead';

export interface EnemyState {
  kind: EnemyKind;
  /** feet position */
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  mode: EnemyMode;
  modeTicks: number;
  alive: boolean;
  /** patrol path (feet positions) and the distance travelled along it */
  path: Vec3[];
  s: number;
  dir: 1 | -1;
  home: Vec3;
  /** hop: start and target of the current jump */
  from: Vec3;
  to: Vec3;
  /** last sword swing that hit it (one hit per swing) */
  lastSwing: number;
}

/** size of the enemy body: radius and height (m) */
export const ENEMY_SIZE: Record<EnemyKind, { r: number; h: number }> = {
  wackler: { r: 0.55, h: 0.9 },
  stachler: { r: 0.55, h: 1.0 },
  huepfer: { r: 0.5, h: 0.8 },
  schuetze: { r: 0.6, h: 1.3 },
};

/** a dead enemy stays visible this long (squashed) */
export const DEAD_TICKS = 30;
/** height of a hüpfer jump (m) */
const HOP_HEIGHT = 1.8;

const v = (a: V3 | Vec3): Vec3 => (Array.isArray(a) ? { x: a[0], y: a[1], z: a[2] } : { ...a });

export function createEnemy(kind: EnemyKind, at: V3, path?: V3[]): EnemyState {
  const pts = path && path.length >= 2 ? path.map(v) : [v(at)];
  const start = pts[0];
  return {
    kind,
    pos: { ...start },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    mode: kind === 'wackler' || kind === 'stachler' ? 'walk' : kind === 'huepfer' ? 'wait' : 'aim',
    modeTicks: 0,
    alive: true,
    path: pts,
    s: 0,
    dir: 1,
    home: { ...start },
    from: { ...start },
    to: { ...start },
    lastSwing: -1,
  };
}

function pathLength(path: Vec3[]) {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z);
  return len;
}

function pathPoint(path: Vec3[], s: number): Vec3 {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (s <= d || i === path.length - 1) {
      const f = d > 0 ? clamp(s / d, 0, 1) : 0;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
    }
    s -= d;
  }
  return { ...path[0] };
}

/** Distance along the path of the point closest to p (horizontally). */
function projectOnPath(path: Vec3[], p: Vec3) {
  let best = 0, bestD = Infinity, acc = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const f = len2 > 0 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / len2, 0, 1) : 0;
    const d = Math.hypot(a.x + dx * f - p.x, a.z + dz * f - p.z);
    const seg = Math.hypot(dx, b.y - a.y, dz);
    if (d < bestD) {
      bestD = d;
      best = acc + f * seg;
    }
    acc += seg;
  }
  return best;
}

export interface EnemyEnv {
  et: EnemyTuning;
  /** feet position of the nearest player (null: nobody around) */
  target: Vec3 | null;
  /** height of the ground below a point (null: abyss) */
  groundBelow(p: Vec3): number | null;
  killY: number;
  /** the schütze fires: from, direction (unit, horizontal) */
  shoot(from: Vec3, dir: Vec3): void;
}

function setMode(e: EnemyState, m: EnemyMode) {
  e.mode = m;
  e.modeTicks = 0;
}

function face(e: EnemyState, x: number, z: number, rate = 8) {
  if (Math.hypot(x, z) < 1e-4) return;
  const want = Math.atan2(-x, -z);
  e.yaw += clamp(angleDiff(e.yaw, want), -rate * DT, rate * DT);
}

export function stepEnemy(e: EnemyState, env: EnemyEnv) {
  if (!e.alive) return;
  e.modeTicks++;
  const { et, target } = env;
  if (e.mode === 'dead') {
    if (e.modeTicks >= DEAD_TICKS) e.alive = false;
    return;
  }
  if (e.mode === 'stun') {
    // slides back from the hit and falls if there is no ground
    e.pos.x += e.vel.x * DT;
    e.pos.z += e.vel.z * DT;
    e.vel.x *= 0.85;
    e.vel.z *= 0.85;
    settle(e, env);
    if (e.modeTicks >= ticks(et.stunMs)) setMode(e, e.kind === 'huepfer' ? 'wait' : 'walk');
    return;
  }
  const near = target && Math.hypot(target.x - e.pos.x, target.z - e.pos.z);
  const sameLevel = target && Math.abs(target.y - e.pos.y) < 1.6;

  if (e.kind === 'wackler' || e.kind === 'stachler') {
    const len = pathLength(e.path);
    const before = { ...e.pos };
    if (target && near! < et.chaseRange && sameLevel && len > 0) {
      e.mode = 'chase';
      const want = projectOnPath(e.path, target);
      e.s += clamp(want - e.s, -et.chaseSpeed * DT, et.chaseSpeed * DT);
    } else if (len > 0) {
      e.mode = 'walk';
      e.s += e.dir * et.wacklerSpeed * DT;
      if (e.s >= len) {
        e.s = len;
        e.dir = -1;
      } else if (e.s <= 0) {
        e.s = 0;
        e.dir = 1;
      }
    }
    e.pos = pathPoint(e.path, e.s);
    e.vel = { x: (e.pos.x - before.x) / DT, y: 0, z: (e.pos.z - before.z) / DT };
    if (e.mode === 'chase' && target) face(e, target.x - e.pos.x, target.z - e.pos.z);
    else face(e, e.vel.x, e.vel.z);
    return;
  }

  if (e.kind === 'huepfer') {
    if (e.mode === 'wait') {
      if (target && near! < et.huepferRange) face(e, target.x - e.pos.x, target.z - e.pos.z);
      settle(e, env);
      if (e.modeTicks >= ticks(et.huepferWaitMs)) {
        // jump at Spidi, but never further than the leash from home; without Spidi a hop back home
        const aim = target && near! < et.huepferRange ? target : e.home;
        let dx = aim.x - e.home.x, dz = aim.z - e.home.z;
        const d = Math.hypot(dx, dz);
        if (d > et.huepferLeash) {
          dx *= et.huepferLeash / d;
          dz *= et.huepferLeash / d;
        }
        e.from = { ...e.pos };
        e.to = { x: e.home.x + dx, y: e.pos.y, z: e.home.z + dz };
        setMode(e, 'hop');
      }
      return;
    }
    // hop: a fixed-time arc from `from` to `to`; afterwards it falls until it finds ground
    const n = ticks(et.huepferAirMs);
    const f = Math.min(1, e.modeTicks / n);
    if (f < 1) {
      e.pos = {
        x: e.from.x + (e.to.x - e.from.x) * f,
        y: e.from.y + HOP_HEIGHT * 4 * f * (1 - f),
        z: e.from.z + (e.to.z - e.from.z) * f,
      };
      face(e, e.to.x - e.from.x, e.to.z - e.from.z, 12);
    } else if (settle(e, env)) setMode(e, 'wait');
    return;
  }

  // schütze
  if (target && near! < et.schuetzeRange && Math.abs(target.y - e.pos.y) < 4) {
    face(e, target.x - e.pos.x, target.z - e.pos.z, 3);
    if (e.modeTicks >= ticks(et.schuetzeFireMs)) {
      e.modeTicks = 0;
      const f = { x: -Math.sin(e.yaw), y: 0, z: -Math.cos(e.yaw) };
      env.shoot({ x: e.pos.x + f.x * 0.8, y: e.pos.y + 0.75, z: e.pos.z + f.z * 0.8 }, f);
    }
  } else e.modeTicks = Math.min(e.modeTicks, ticks(et.schuetzeFireMs) - ticks(500));
}

/** Gravity towards the ground below; true once standing on it. Falling into the abyss kills it. */
function settle(e: EnemyState, env: EnemyEnv): boolean {
  const g = env.groundBelow(e.pos);
  if (g !== null && e.pos.y - g < 0.05) {
    e.pos.y = g;
    e.vel.y = 0;
    return true;
  }
  e.vel.y = Math.max(e.vel.y - 30 * DT, -20);
  e.pos.y = g !== null ? Math.max(g, e.pos.y + e.vel.y * DT) : e.pos.y + e.vel.y * DT;
  if (e.pos.y < env.killY) e.alive = false;
  return false;
}

/** Defeated: squashes and disappears. */
export function killEnemy(e: EnemyState) {
  if (e.mode === 'dead') return;
  e.mode = 'dead';
  e.modeTicks = 0;
}

/** Hit with the sword without dying (hüpfer): stunned and knocked away from `from`. */
export function stunEnemy(e: EnemyState, from: Vec3, speed = 5) {
  const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
  e.vel = { x: (dx / d) * speed, y: 0, z: (dz / d) * speed };
  setMode(e, 'stun');
}

export const isHarmful = (e: EnemyState) => e.alive && e.mode !== 'dead' && e.mode !== 'stun';
