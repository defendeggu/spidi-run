import { defineLevel, type BlockPlacement, type EntityDef, type V3 } from '../levelSchema';
import { cloud, coins, ring, slab, stump } from './build';

/**
 * World 1, level 3: up a spiral of tree stumps around a giant stump, then over the clouds to the
 * cloud island with the goal. A vertical level: every stump is a jump higher than the last.
 */

/** the spiral: 9 stumps on a circle of radius 6 around (0, −20), each 1.2 m higher */
const CENTRE = { x: 0, z: -20 };
const SPIRAL = Array.from({ length: 9 }, (_, k) => {
  const a = (k * 40 * Math.PI) / 180;
  const p = { x: Math.round(Math.sin(a) * 6 * 100) / 100 + CENTRE.x, z: Math.round(Math.cos(a) * 6 * 100) / 100 + CENTRE.z, top: 1.2 * (k + 1) };
  return p;
});
const onStump = (k: number, dy = 0.8): V3 => [SPIRAL[k].x, SPIRAL[k].top + dy, SPIRAL[k].z];

const spiralBlocks: BlockPlacement[] = SPIRAL.map((s) => stump(s.x, s.z, 0, s.top, 2.4));
const spiralCoins: EntityDef[] = SPIRAL.filter((_, k) => ![2, 5, 7].includes(k)).map((s) => ring([s.x, s.top + 0.8, s.z], 0.6, 3));

export default defineLevel({
  id: 'w1-l3',
  name: 'Wolkenturm',
  world: 'wiese',
  kind: 'level',
  theme: 'meadow-sky',
  spawn: [0, 0, 7],
  spawnYaw: 0,
  killY: -15,
  par: { gold: 70_000, silver: 120_000 },

  blocks: [
    slab('grass', -10, 10, -30, 10, 0, 3),
    ...spiralBlocks,
    // the giant stump in the middle
    stump(CENTRE.x, CENTRE.z, 0, 12, 6),
    cloud(0, -26, 12.5),
    cloud(0, -30.5, 13),
    cloud(0, -35, 13.5),
    // cloud island with the goal, a cloud above its far end for the secret star
    slab('cloud', -5, 5, -48, -38, 14, 2),
    cloud(3, -50, 16.5),
  ],

  entities: [
    { type: 'sign', at: [2.5, 0, 5], text: 'Hoch hinaus! Die Baumstümpfe führen rundherum nach oben.' },
    ring([0, 0.8, 2], 3, 10),
    coins([-8, 0.8, 8], [8, 0.8, 8], 9),
    { type: 'redcoin', at: [-9, 0.8, 9] },
    { type: 'redcoin', at: [9, 0.8, -29] },
    { type: 'redcoin', at: [-8, 0.8, -28] },
    { type: 'enemy', kind: 'wackler', at: [-7, 0, -4], path: [[-7, 0, -4], [-7, 0, -26]] },
    { type: 'enemy', kind: 'stachler', at: [8, 0, -6], path: [[8, 0, -6], [8, 0, -26]] },
    { type: 'enemy', kind: 'huepfer', at: [0, 0, -4] },
    { type: 'crate', at: [-8.5, 0, 1] },
    { type: 'crate', at: [8.5, 0, 1] },
    { type: 'crate', at: [4, 0, -28.5], coins: 6 },
    { type: 'heart', at: [-3, 0.8, -28] },
    { type: 'decor', model: 'tree_oak', at: [-8.5, 0, -28.5], yaw: 1 },
    { type: 'decor', model: 'tree_pineDefaultA', at: [8.5, 0, 8.5] },
    { type: 'decor', model: 'rock_largeA', at: [-8.5, 0, 5] },
    { type: 'decor', model: 'mushroom_tanGroup', at: [5, 0, 4] },

    ...spiralCoins,
    { type: 'redcoin', at: onStump(2) },
    { type: 'redcoin', at: onStump(5) },
    { type: 'redcoin', at: onStump(7) },
    { type: 'sign', at: [1.2, 0, -13.2], text: 'Tipp: Schatten unter Spidi zeigt, wo er landet.' },

    { type: 'checkpoint', at: [0, 12, -20] },
    { type: 'star', id: 'red', at: [1.5, 13.4, -21.5] },
    coins([0, 13.3, -26], [0, 14.3, -35], 6),
    { type: 'redcoin', at: [0, 13.8, -30.5] },

    { type: 'enemy', kind: 'schuetze', at: [3, 14, -41] },
    { type: 'enemy', kind: 'huepfer', at: [-3, 14, -42] },
    { type: 'enemy', kind: 'stachler', at: [-4, 14, -45.5], path: [[-4, 14, -45.5], [1, 14, -45.5]] },
    ring([0, 14.8, -43], 3, 10),
    coins([-4, 14.8, -40], [2, 14.8, -40], 7),
    ring([0, 12.8, -20], 1.6, 8),
    coins([-5, 0.8, -1], [-5, 0.8, -9], 9),
    coins([5, 0.8, -1], [5, 0.8, -9], 9),
    coins([-4, 0.8, -29], [2, 0.8, -29], 7),
    { type: 'redcoin', at: [4, 14.8, -39] },
    { type: 'spring', at: [3, 14, -47.2] },
    { type: 'star', id: 'goal', at: [-2, 15.4, -47] },
    { type: 'star', id: 'secret', at: [3, 17.6, -50], hint: 'Über dem Ende der Wolkeninsel' },
  ],
});
