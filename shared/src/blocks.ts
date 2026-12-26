import { DECOR_FOOTPRINTS } from './blockFootprints';

/**
 * Catalogue of the building blocks (concept chapter 8): shape, default size and look. Levels place
 * blocks on a 1 m grid; the client renders each kind with one InstancedMesh, the simulation turns every
 * placement into one collider.
 *
 * Until the Kenney Platformer Kit is in the repo the blocks are drawn procedurally (fallback of
 * concept chapter 9); `model` will then name the Kenney model of a kind.
 */
export type BlockShape = 'box' | 'ramp' | 'cylinder';

/** Looks of the procedural textures (the grey ones belong to the test level). */
export type BlockLook = 'grass' | 'dirt' | 'stone' | 'wood' | 'bark' | 'cloud' | 'floor' | 'wall' | 'step' | 'ramp' | 'accent' | 'platform';

export interface BlockDef {
  shape: BlockShape;
  /** default size [w, h, d] in metres */
  size: [number, number, number];
  look: BlockLook;
  /** a later Kenney model (Platformer Kit) */
  model?: string;
}

export const BLOCKS = {
  /** meadow ground: grass on top, earth below */
  grass: { shape: 'box', size: [1, 1, 1], look: 'grass' },
  dirt: { shape: 'box', size: [1, 1, 1], look: 'dirt' },
  stone: { shape: 'box', size: [1, 1, 1], look: 'stone' },
  /** planks for bridges and stairs */
  wood: { shape: 'box', size: [1, 0.4, 1], look: 'wood' },
  /** cloud platforms high up */
  cloud: { shape: 'box', size: [2, 0.6, 2], look: 'cloud' },
  /** a wedge rising towards −Z (rot 0), +X… see BlockPlacement */
  'grass-ramp': { shape: 'ramp', size: [1, 1, 1], look: 'grass' },
  'stone-ramp': { shape: 'ramp', size: [1, 1, 1], look: 'stone' },
  /** tree stump column: diameter = min(w, d) */
  stump: { shape: 'cylinder', size: [2, 1, 2], look: 'bark' },
  /** round masonry: castle towers, the basin of the fountain */
  tower: { shape: 'cylinder', size: [4, 6, 4], look: 'stone' },
} satisfies Record<string, BlockDef>;

export type BlockKind = keyof typeof BLOCKS;

export const isBlockKind = (k: string): k is BlockKind => Object.hasOwn(BLOCKS, k);

/** Decoration models (Kenney Nature Kit): default scale and whether Spidi bumps into them. */
export interface DecorDef {
  scale: number;
  solid: boolean;
}

export const DECOR = {
  tree_oak: { scale: 4, solid: true },
  tree_default: { scale: 4, solid: true },
  tree_fat: { scale: 4, solid: true },
  tree_pineDefaultA: { scale: 4, solid: true },
  rock_largeA: { scale: 2.5, solid: true },
  rock_largeB: { scale: 2.5, solid: true },
  rock_tallA: { scale: 2.5, solid: true },
  log_large: { scale: 3, solid: true },
  stump_round: { scale: 3, solid: true },
  plant_bushLarge: { scale: 3, solid: false },
  mushroom_redGroup: { scale: 3, solid: false },
  mushroom_tanGroup: { scale: 3, solid: false },
  fence_simple: { scale: 2, solid: false },
  log: { scale: 3, solid: false },
} satisfies Record<string, DecorDef>;

export type DecorModel = keyof typeof DECOR & keyof typeof DECOR_FOOTPRINTS;

export const isDecorModel = (m: string): m is DecorModel => Object.hasOwn(DECOR, m) && Object.hasOwn(DECOR_FOOTPRINTS, m);
