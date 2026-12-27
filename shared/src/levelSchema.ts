import type { BlockKind, BlockLook, DecorModel } from './blocks';

/**
 * Level format (concept chapter 8): a grid of building blocks plus freely placed entities. Levels are
 * TypeScript files in shared/src/levels/, checked by validateLevel() (levels/validate.ts) in the tests.
 *
 * Coordinates: Y up, metres; yaw 0 = facing −Z, positive = turned left.
 */
export type V3 = [number, number, number];

export type WorldId = 'test' | 'hub' | 'wiese' | 'stadt';
/** sky, light and fog of the client (client/src/render/themes.ts) */
export type ThemeId = 'grey' | 'meadow' | 'meadow-evening' | 'meadow-sky' | 'alp' | 'tobel' | 'burg' | 'stadt' | 'baustelle' | 'hafen';

/** A free box with any rotation (test level, special shapes). */
export interface GreyBox {
  /** centre */
  at: V3;
  size: V3;
  /** rotation in degrees, Euler XYZ */
  rot?: V3;
  look?: BlockLook;
}

export interface BlockSize {
  /** extent along X, Y, Z in metres (default: the catalogue size) */
  w?: number;
  h?: number;
  d?: number;
}

/** 0–3: quarter turns to the left (ramps: 0 = rising towards −Z, 1 = −X, 2 = +Z, 3 = +X) */
export type Rot = 0 | 1 | 2 | 3;

/**
 * [kind, x, y, z, rot, size]: (x, y, z) is the minimum corner, the block fills w × h × d metres from
 * there along +X, +Y, +Z. The rotation only orients the shape inside that footprint.
 */
export type BlockPlacement = [BlockKind, number, number, number, Rot?, BlockSize?];

/** goal: end of the level · coins: 100 coins (awarded directly) · red: appears after 8 red coins · boss: appears after the boss */
export type StarId = 'goal' | 'coins' | 'red' | 'secret' | 'boss';

export const STAR_NAMES: Record<StarId, string> = {
  goal: 'Ziel erreicht',
  coins: '100 Münzen',
  red: '8 rote Münzen',
  secret: 'Geheimer Stern',
  boss: 'Boss besiegt',
};

export type EnemyKind = 'wackler' | 'stachler' | 'huepfer' | 'schuetze';
export type BossKind = 'koenig-wackler' | 'bagger';

export interface MovingPlatformDef {
  type: 'platform';
  size: V3;
  /** centre positions; the platform travels back and forth along them */
  path: V3[];
  /** m/s */
  speed: number;
  /** pause at both ends (ms) */
  waitMs?: number;
  /** looks only: planks (default), a load on the hook of a crane, a boat */
  style?: 'planks' | 'hook' | 'boat';
}

export type WalkerKind = 'adult' | 'child' | 'dog' | 'pram' | 'sitter' | 'police' | 'firefighter' | 'doctor';

/**
 * A building of the Spidi town (city/buildingPlans.ts) with the centre of its plot at `at`. rot 0 = front
 * towards +Z, 1 = +X, 2 = −Z, 3 = −X. `variant` chooses the colours of walls and roof.
 */
export interface BuildingDef {
  type: 'building';
  model: string;
  at: V3;
  rot?: Rot;
  variant?: number;
}

/**
 * A passer-by (scenery: nobody can be hurt or bumped into). Walks along `path`, there and back with a
 * pause at both ends or in a loop; somebody sitting has one point and a direction (`yaw`, 0 = +Z).
 */
export interface WalkerDef {
  type: 'walker';
  kind: WalkerKind;
  path: V3[];
  /** the same number gives the same person; even = woman, odd = man */
  look: number;
  loop?: boolean;
  /** m/s */
  speed?: number;
  /** pause at both ends (s) */
  pause?: number;
  yaw?: number;
}

/** Scenery of the town; nobody bumps into it. */
export interface PropDef {
  type: 'prop';
  /** street lamp · washing line from `at` to `to` · traffic cone · paint and lantern of the lighthouse (around a tower block) */
  model: 'lamp' | 'laundry' | 'cone' | 'lighthouse';
  at: V3;
  to?: V3;
}

export type EntityDef =
  /** one coin, a line of `count` coins up to `to`, or a ring of `count` coins with radius `ring` */
  | { type: 'coin'; at: V3; count?: number; to?: V3; ring?: number }
  | { type: 'redcoin'; at: V3 }
  | { type: 'star'; id: StarId; at: V3; hint?: string }
  | { type: 'heart'; at: V3 }
  /** flag: after losing all hearts Spidi starts again here */
  | { type: 'checkpoint'; at: V3; yaw?: number }
  /** spring pad on the ground; power = upward speed (m/s) */
  | { type: 'spring'; at: V3; power?: number }
  /** 1 m crate standing on `at` (bottom centre); stomping or hitting it breaks it and gives coins */
  | { type: 'crate'; at: V3; coins?: number }
  | MovingPlatformDef
  | { type: 'sign'; at: V3; text: string; yaw?: number }
  /** gate to a level (null = a world still to come); `at` = foot of the opening, yaw = way out of it */
  | { type: 'portal'; to: string | null; at: V3; yaw: number }
  | BuildingDef
  | WalkerDef
  | PropDef
  | { type: 'decor'; model: DecorModel; at: V3; yaw?: number; scale?: number }
  /** patrols back and forth along `path` (wackler, stachler) or waits at `at` (hüpfer, schütze) */
  | { type: 'enemy'; kind: EnemyKind; at: V3; path?: V3[] }
  /** the boss waits in the middle of a round arena of radius `arena` */
  | { type: 'boss'; kind: BossKind; at: V3; arena: number };

export type EntityType = EntityDef['type'];
export type EntityOf<T extends EntityType> = Extract<EntityDef, { type: T }>;

/** A point of a trail: x, y, z and the width of the walkable ground there (default 8 m). */
export type TrailPoint = [number, number, number, number?];

/**
 * Natural ground: trails winding through hills (levels/terrain.ts). The ground along the trails is
 * walkable, beside them steep banks rise and an invisible wall keeps Spidi in – nobody falls off.
 */
export interface TerrainDef {
  /** smooth curves through their points; the first one leads from the spawn to the goal, others branch off */
  trails: TrailPoint[][];
  /** shallow streams across the ground [x, y of the banks, z]; Spidi wades through them */
  brooks?: { points: V3[]; width: number; depth: number }[];
  /** round ponds; `at` is the shore */
  ponds?: { at: V3; r: number; depth: number }[];
  /** varies the shape of the hills */
  seed?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  world: WorldId;
  /** level: needs 100 coins, 8 red coins and the stars goal, red, secret · boss: a boss and its star · hub: portals, no danger */
  kind: 'test' | 'hub' | 'level' | 'boss';
  theme: ThemeId;
  spawn: V3;
  spawnYaw: number;
  /** below this height Spidi has fallen into the abyss */
  killY: number;
  /** medal times (ms) */
  par?: { gold: number; silver: number };
  /** invisible walls around this rectangle: nobody leaves the level, the camera does not notice them */
  bounds?: { x0: number; x1: number; z0: number; z1: number };
  /** surface of the water around the level (m); it is only drawn, `killY` lies just below */
  water?: number;
  boxes?: GreyBox[];
  terrain?: TerrainDef;
  blocks?: BlockPlacement[];
  entities?: EntityDef[];
}

export function defineLevel(def: LevelDef): LevelDef {
  return def;
}

export function entitiesOf<T extends EntityType>(level: LevelDef, type: T): EntityOf<T>[] {
  return (level.entities ?? []).filter((e): e is EntityOf<T> => e.type === type);
}

/** Single coin positions of all coin entities (lines and rings expanded). */
export function coinPositions(level: LevelDef): V3[] {
  const out: V3[] = [];
  for (const c of entitiesOf(level, 'coin')) {
    const n = Math.max(1, c.count ?? 1);
    if (c.ring) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push([c.at[0] + Math.sin(a) * c.ring, c.at[1], c.at[2] + Math.cos(a) * c.ring]);
      }
    } else if (c.to && n > 1) {
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        out.push([c.at[0] + (c.to[0] - c.at[0]) * f, c.at[1] + (c.to[1] - c.at[1]) * f, c.at[2] + (c.to[2] - c.at[2]) * f]);
      }
    } else out.push([...c.at]);
  }
  return out;
}

/** Coins of a level including those in crates (100 give a star). */
export function totalCoins(level: LevelDef) {
  return coinPositions(level).length + entitiesOf(level, 'crate').reduce((s, c) => s + (c.coins ?? CRATE_COINS), 0);
}

/** coins in a crate without an explicit number */
export const CRATE_COINS = 5;
