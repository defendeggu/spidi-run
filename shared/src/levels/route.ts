import { entitiesOf, type LevelDef } from '../levelSchema';
import type { Vec3 } from '../math';
import { DEFAULT_TUNING, type Tuning } from '../player/tuning';
import { closest, crossing, pointGap, reachNodes, touches, type Node } from './reach';

type Hop = 'walk' | 'jump' | 'spring' | 'ride';

/** what a jump, a spring or a ride costs beside the distance (m of walking): the arrow prefers the easy way */
const HOP_COST: Record<Hop, number> = { walk: 0, jump: 6, spring: 10, ride: 8 };
/** every metre of a gap or of height costs this much more */
const HARD = 2;
/** a piece of natural ground at the border of the trail costs this much more: the way keeps to the middle */
const BORDER_COST = 3;
/** natural ground is split into pieces of this size (m); a piece in the middle has 8 neighbours */
const PIECE = 2.1;
/** the arrow looks this far ahead along the walkway (m) */
const LOOK_AHEAD = 6;
/** points of the way keep this far from the edge of a surface (m) */
const INSET = 0.6;

const centre = (n: Node) => ({ x: (n.x0 + n.x1) / 2, z: (n.z0 + n.z1) / 2 });

const isPiece = (n: Node) => n.x1 - n.x0 <= PIECE && n.z1 - n.z0 <= PIECE;

/** The point of a surface closest to p, but not right on its edge; of a small piece its middle. */
function inside(n: Node, p: { x: number; z: number }) {
  if (isPiece(n)) return centre(n);
  const ix = Math.min(INSET, (n.x1 - n.x0) / 2), iz = Math.min(INSET, (n.z1 - n.z0) / 2);
  return closest({ x0: n.x0 + ix, x1: n.x1 - ix, z0: n.z0 + iz, z1: n.z1 - iz, y: n.y }, p);
}

/**
 * The way to the goal from everywhere in a level: shortest paths over the surfaces of the
 * reachability test, backwards from the goal star. Drives the glowing arrow of the assist mode.
 */
export class RouteMap {
  private nodes: Node[];
  /** per surface: the next one towards the goal (−1 = the goal is right here), how to get there */
  private to: number[];
  private hop: Hop[];
  private cost: number[];
  private goal: Vec3 | null = null;

  constructor(level: LevelDef, t: Tuning = DEFAULT_TUNING) {
    const nodes = (this.nodes = reachNodes(level));
    this.to = nodes.map(() => -1);
    this.hop = nodes.map(() => 'walk');
    const cost = (this.cost = nodes.map(() => Infinity));
    const star = entitiesOf(level, 'star').find((s) => s.id === 'goal' || s.id === 'boss');
    if (!star) return;
    this.goal = { x: star.at[0], y: star.at[1], z: star.at[2] };
    nodes.forEach((n, i) => {
      if (touches(n, star.at, t)) cost[i] = pointGap(this.goal!, n);
    });
    const mid = nodes.map(centre);
    const ground = level.terrain ? nodes.filter(isPiece) : [];
    const extra = nodes.map((n) => {
      if (!level.terrain || !isPiece(n)) return 0;
      const around = ground.filter((m) => m !== n && pointGap(centre(n), m) < PIECE && Math.abs(m.y - n.y) < t.stepHeight * 3).length;
      return around < 8 ? BORDER_COST : 0;
    });
    const done = nodes.map(() => false);
    for (;;) {
      let b = -1;
      for (let i = 0; i < nodes.length; i++) if (!done[i] && cost[i] < Infinity && (b < 0 || cost[i] < cost[b])) b = i;
      if (b < 0) break;
      done[b] = true;
      for (let a = 0; a < nodes.length; a++) {
        if (done[a]) continue;
        const d = Math.hypot(mid[a].x - mid[b].x, mid[a].z - mid[b].z);
        // quick way out: cannot get cheaper
        if (cost[b] + d >= cost[a]) continue;
        const hop: Hop | null = crossing(nodes[a], nodes[b], t) ?? (nodes[a].ride?.some((r) => r.to === b) ? 'ride' : null);
        if (!hop) continue;
        const gapX = Math.max(0, nodes[a].x0 - nodes[b].x1, nodes[b].x0 - nodes[a].x1), gapZ = Math.max(0, nodes[a].z0 - nodes[b].z1, nodes[b].z0 - nodes[a].z1);
        const hard = hop === 'jump' ? HARD * (Math.hypot(gapX, gapZ) + Math.max(0, nodes[b].y - nodes[a].y)) : 0;
        const c = cost[b] + d + HOP_COST[hop] + hard + extra[a];
        if (c < cost[a]) {
          cost[a] = c;
          this.to[a] = b;
          this.hop[a] = hop;
        }
      }
    }
  }

  /** Index of the surface Spidi is on or closest to, only those with a way to the goal. */
  private locate(p: Vec3) {
    let best = -1, bestD = Infinity;
    this.nodes.forEach((n, i) => {
      if (this.cost[i] === Infinity) return;
      // better the ground below him than something above
      const dy = p.y - n.y;
      const d = pointGap(p, n) * 2 + (dy < -0.4 ? -dy * 3 : Math.max(0, dy));
      if (d < bestD - 1e-6) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  /** The next stage of the way from p: some metres along the walkway, or the landing place of the next jump. */
  next(p: Vec3): Vec3 | null {
    if (!this.goal) return null;
    let i = this.locate(p);
    if (i < 0) return this.goal;
    let at = { x: p.x, z: p.z };
    while (this.to[i] >= 0) {
      const hop = this.hop[i];
      // to the spring first, it throws Spidi on
      if (hop === 'spring') {
        const s = this.nodes[i].spring![0].at;
        return { x: s[0], y: s[1], z: s[2] };
      }
      i = this.to[i];
      const n = this.nodes[i];
      at = hop === 'ride' ? centre(n) : inside(n, at);
      if (hop !== 'walk' || Math.hypot(at.x - p.x, at.z - p.z) >= LOOK_AHEAD) return { x: at.x, y: n.y, z: at.z };
    }
    return this.goal;
  }
}
