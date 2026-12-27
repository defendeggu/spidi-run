import { entitiesOf, type LevelDef, type V3 } from '../levelSchema';
import { PLAYER_HEIGHT } from '../player/player';
import { DEFAULT_TUNING, type Tuning } from '../player/tuning';
import { blockBounds, buildingPlots, levelSurfaces, type Surface } from './geometry';

/**
 * Reachability test (concept chapter 10): a graph of the walkable surfaces with an edge wherever
 * Spidi gets across by walking, a single held jump (from tuning.ts) or a spring; moving platforms
 * connect the stops of their path. Deliberately conservative (no double jump, no dive, 80 % of the
 * jump distance), so a level that passes is comfortably playable.
 *
 * Side product: a plausible lower bound for the time from the spawn to the goal (`minTimeMs`), which
 * the leaderboard uses to reject impossible times.
 */
export interface ReachResult {
  /** things that cannot be reached: "star:secret bei 1, 2, 3" */
  unreachable: string[];
  /** lower bound of the time to the goal star (ms); 0 if the goal cannot be reached */
  minTimeMs: number;
}

export interface Node extends Surface {
  /** a ride on a moving platform: neighbouring stops and the platform's speed */
  ride?: { to: number; speed: number }[];
  /** launch speed of a spring on this surface, and where it stands */
  spring?: { at: V3; power: number }[];
}

/** share of the theoretical jump distance and height that counts */
const SAFETY = 0.8;
/** a level surface reaches this far beyond its edge for touching items (m) */
const ITEM_MARGIN = 0.8;
/** the time bound only counts this share of the estimated shortest route */
const TIME_SHARE = 0.7;

/** Horizontal gap between two rectangles (0 if they overlap). */
function gap(a: Surface, b: Surface) {
  const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
  const dz = Math.max(0, a.z0 - b.z1, b.z0 - a.z1);
  return Math.hypot(dx, dz);
}

export function pointGap(p: { x: number; z: number }, b: Surface) {
  const dx = Math.max(0, b.x0 - p.x, p.x - b.x1);
  const dz = Math.max(0, b.z0 - p.z, p.z - b.z1);
  return Math.hypot(dx, dz);
}

export function closest(b: Surface, p: { x: number; z: number }) {
  return { x: Math.min(b.x1, Math.max(b.x0, p.x)), z: Math.min(b.z1, Math.max(b.z0, p.z)) };
}

/** Horizontal distance of a jump with peak height h that ends dy higher (dy ≤ h). */
function jumpReach(t: Tuning, h: number, dy: number, speed = t.runSpeed) {
  const up = Math.sqrt((2 * h) / t.gravityUp);
  const down = Math.sqrt((2 * Math.max(0, h - dy)) / t.gravityDown);
  return speed * (up + down) * SAFETY;
}

/** Surfaces you can stand on: tops of blocks that no other block or building covers. */
function standable(level: LevelDef): Surface[] {
  const covers = [...(level.blocks ?? []).map(blockBounds), ...buildingPlots(level)];
  return levelSurfaces(level).filter((s) => !covers.some((c) => Math.abs(c.y0 - s.y) < 1e-6 && c.x0 <= s.x0 && c.x1 >= s.x1 && c.z0 <= s.z0 && c.z1 >= s.z1));
}

/** All places to stand on, with the rides of the platforms and the springs. */
export function reachNodes(level: LevelDef): Node[] {
  const nodes: Node[] = standable(level);
  for (const p of entitiesOf(level, 'platform')) {
    const first = nodes.length;
    for (const at of p.path) {
      const [w, h, d] = p.size;
      nodes.push({ x0: at[0] - w / 2, x1: at[0] + w / 2, z0: at[2] - d / 2, z1: at[2] + d / 2, y: at[1] + h / 2, ride: [] });
    }
    for (let i = first; i < nodes.length - 1; i++) {
      nodes[i].ride!.push({ to: i + 1, speed: p.speed });
      nodes[i + 1].ride!.push({ to: i, speed: p.speed });
    }
  }
  for (const s of entitiesOf(level, 'spring')) {
    const n = top(nodes, s.at);
    if (n >= 0) (nodes[n].spring ??= []).push({ at: s.at, power: s.power ?? 15 });
  }
  return nodes;
}

/** How Spidi gets from one surface to another without a ride, null if he does not. */
export function crossing(a: Node, b: Node, t: Tuning): 'walk' | 'jump' | 'spring' | null {
  const dy = b.y - a.y;
  const g = gap(a, b);
  if (g <= 0.05 && dy <= t.stepHeight) return 'walk';
  if (dy <= t.jumpHeight * SAFETY && g <= jumpReach(t, t.jumpHeight, dy)) return 'jump';
  for (const s of a.spring ?? []) {
    const h = ((s.power * s.power) / (2 * t.gravityUp)) * SAFETY;
    if (dy <= h && pointGap({ x: s.at[0], z: s.at[2] }, b) <= jumpReach(t, h, dy, t.walkSpeed)) return 'spring';
  }
  return null;
}

/** Can an item at p be touched by somebody standing on n (with a jump)? */
export function touches(n: Surface, p: V3, t: Tuning) {
  const dy = p[1] - n.y;
  return dy >= -0.5 && dy <= t.jumpHeight * SAFETY + PLAYER_HEIGHT && pointGap({ x: p[0], z: p[2] }, n) <= ITEM_MARGIN;
}

export function reachLevel(level: LevelDef, t: Tuning = DEFAULT_TUNING): ReachResult {
  const nodes = reachNodes(level);
  const maxSpeed = Math.max(t.runSpeed, t.rollSpeed, t.diveSpeed);
  /** time from a to b (s) and where Spidi lands, or null if he cannot get there */
  const edge = (a: Node, b: Node, from: { x: number; z: number }): { cost: number; entry: { x: number; z: number } } | null => {
    if (!crossing(a, b, t)) return null;
    const entry = closest(b, from);
    return { cost: Math.hypot(entry.x - from.x, entry.z - from.z) / maxSpeed, entry };
  };

  // Dijkstra over the surfaces, every node remembers where the route entered it
  const [sx, , sz] = level.spawn;
  const start = top(nodes, level.spawn);
  const time = nodes.map(() => Infinity);
  const entry = nodes.map(() => ({ x: sx, z: sz }));
  const done = nodes.map(() => false);
  if (start >= 0) time[start] = 0;
  for (;;) {
    let a = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && time[i] < Infinity && (a < 0 || time[i] < time[a])) a = i;
    if (a < 0) break;
    done[a] = true;
    const relax = (b: number, cost: number, at: { x: number; z: number }) => {
      if (time[a] + cost < time[b]) {
        time[b] = time[a] + cost;
        entry[b] = at;
      }
    };
    for (let b = 0; b < nodes.length; b++) {
      if (done[b] || b === a) continue;
      const e = edge(nodes[a], nodes[b], entry[a]);
      if (e) relax(b, e.cost, e.entry);
    }
    for (const r of nodes[a].ride ?? []) {
      const n = nodes[r.to];
      const c = { x: (n.x0 + n.x1) / 2, z: (n.z0 + n.z1) / 2 };
      relax(r.to, Math.hypot(c.x - entry[a].x, c.z - entry[a].z) / r.speed, c);
    }
  }

  /** fastest time to touch an item at p, Infinity if no reached surface is close enough */
  const reachItem = (p: V3) => {
    let best = Infinity;
    nodes.forEach((n, i) => {
      if (time[i] === Infinity || !touches(n, p, t)) return;
      const at = closest(n, { x: p[0], z: p[2] });
      best = Math.min(best, time[i] + Math.hypot(at.x - entry[i].x, at.z - entry[i].z) / maxSpeed);
    });
    return best;
  };

  const unreachable: string[] = [];
  if (start < 0) unreachable.push('Start: kein Boden');
  const check = (what: string, p: V3) => {
    if (reachItem(p) === Infinity) unreachable.push(`${what} bei ${p.join(', ')}`);
  };
  for (const s of entitiesOf(level, 'star')) check(`Stern ${s.id}`, s.at);
  for (const r of entitiesOf(level, 'redcoin')) check('rote Münze', r.at);
  for (const c of entitiesOf(level, 'checkpoint')) check('Checkpoint', c.at);
  for (const b of entitiesOf(level, 'boss')) check('Boss-Arena', b.at);

  for (const q of entitiesOf(level, 'portal')) check('Portal', q.at);

  const goal = entitiesOf(level, 'star').find((s) => s.id === 'goal' || s.id === 'boss');
  const tGoal = goal ? reachItem(goal.at) : Infinity;
  return { unreachable, minTimeMs: tGoal === Infinity ? 0 : Math.floor(tGoal * 1000 * TIME_SHARE) };
}

/** Index of the highest node under a point (within half a metre below it), −1 if none. */
function top(nodes: Surface[], p: V3) {
  let best = -1;
  nodes.forEach((n, i) => {
    if (p[0] < n.x0 || p[0] > n.x1 || p[2] < n.z0 || p[2] > n.z1 || n.y > p[1] + 0.3 || n.y < p[1] - 0.5) return;
    if (best < 0 || n.y > nodes[best].y) best = i;
  });
  return best;
}
