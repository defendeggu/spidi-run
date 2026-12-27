import { defineLevel, type BlockPlacement, type EntityDef, type V3 } from '../levelSchema';
import { coins, ring, slab, stump, tower } from './build';

/**
 * Spidi town, level 3: from the quay over piers and a ferry onto a container ship, up its containers and
 * on the hook of the harbour crane to the lighthouse. The only level of the town with an abyss: whoever
 * falls into the harbour basin is fished out at once.
 */
const DECK = 1.4;

/** posts of a pier, reaching into the water */
const posts = (xs: number[], zs: number[]): BlockPlacement[] => xs.flatMap((x) => zs.map((z) => slab('wood', x - 0.2, x + 0.2, z - 0.2, z + 0.2, -0.4, 3.6)));
const pier = (x0: number, x1: number, z0: number, z1: number): BlockPlacement[] => {
  const n = Math.max(1, Math.round((z1 - z0) / 6));
  return [slab('wood', x0, x1, z0, z1, 0, 0.4), ...posts([x0 + 0.4, x1 - 0.4], Array.from({ length: n + 1 }, (_, i) => z0 + 0.4 + ((z1 - z0 - 0.8) * i) / n))];
};
const box = (x0: number, z0: number, level: number, along: 'x' | 'z' = 'x'): BlockPlacement =>
  slab('container', x0, x0 + (along === 'x' ? 6 : 2.4), z0, z0 + (along === 'x' ? 2.4 : 6), DECK + 2.6 * (level + 1), 2.6);

const POSTS: V3[] = [[-22.5, 0, -4], [-26, 0, -6.5], [-29.5, 0, -4.5], [-33, 0, -7]];

const lamp = (x: number, z: number): EntityDef => ({ type: 'prop', model: 'lamp', at: [x, 0, z] });

export default defineLevel({
  id: 'w6-l3',
  name: 'Hafenrundfahrt',
  world: 'stadt',
  kind: 'level',
  theme: 'hafen',
  spawn: [0, 0, 8],
  spawnYaw: 0,
  killY: -2.6,
  water: -1.4,
  par: { gold: 55_000, silver: 110_000 },

  blocks: [
    // quay
    slab('asphalt', -20, 20, -8, 12, 0, 1.5),
    slab('paving', -40, 40, 12, 40, 0, 1.5),
    slab('container', -19, -13, 6, 8.4, 2.6, 2.6),
    slab('container', -19, -13, 8.6, 11, 2.6, 2.6),
    slab('container', 12, 18, 7, 9.4, 2.6, 2.6),
    slab('concrete', 10, 12, 7, 9.4, 1.3, 1.3),
    // first pier, a gap, the raft, the ferry
    ...pier(-6, -3, -20, -8),
    ...pier(-6, -3, -30, -22.6),
    ...pier(8, 12, -48, -28),
    // gangway and ship
    slab('wood', 3, 8, -47, -45, 0.7, 0.3),
    slab('hull', -7, 3, -84, -42, DECK, 2.6),
    // cargo: a stair out of containers and pallets
    slab('concrete', -3.4, -1.2, -50.2, -48, DECK + 1.3, 1.3),
    box(-6.4, -52.6, 0),
    box(-6.4, -55, 0),
    slab('concrete', -6.4, -4.2, -55, -52.8, DECK + 3.9, 1.3),
    box(-6.4, -57.4, 0),
    box(-6.4, -57.4, 1),
    box(-6.4, -59.8, 0),
    box(-6.4, -59.8, 1),
    box(-3.4, -66.4, 0, 'z'),
    box(-3.4, -66.4, 1, 'z'),
    box(-3.4, -75.4, 0, 'z'),
    box(-3.4, -75.4, 1, 'z'),
    slab('concrete', -3.4, -1, -75.4, -73.4, DECK + 6.5, 1.3),
    // harbour crane: gantry over the ship, its jib carries the hook to the breakwater
    ...[-10, 6].flatMap((x) => [slab('concrete', x - 0.9, x + 0.9, -70.9, -69.1, 0.2, 3.2), slab('truss', x - 0.6, x + 0.6, -70.6, -69.4, 13, 12.8)]),
    slab('truss', -10.6, 6.6, -70.6, -69.4, 14.2, 1.2),
    slab('truss', -2.8, -1.6, -104, -70.6, 14.2, 1.2),
    // breakwater with the lighthouse
    slab('stone', -9, 9, -122, -100, 1, 4),
    tower(0, -112, 1, 4.6, 12),
    tower(0, -112, 4.6, 15, 4.4),
    slab('stone', -3.6, -1, -106, -104, 2.2, 1.2),
    slab('stone', -1, 1.6, -106, -104, 3.4, 2.4),
    // old mooring posts to a little island
    ...POSTS.map(([x, , z]) => stump(x, z, -3, 0, 2.2)),
    slab('grass', -41, -35.6, -9, -3, 0.4, 2),
  ],

  entities: [
    ...([['building-type-p', -30, 24, 2], ['building-c', -17, 27, 5], ['tpl-retro-3x3x2', -2, 25, 1], ['building-k', 20, 26, 3]] as const).map(([model, x, z, variant]): EntityDef => ({ type: 'building', model, at: [x, 0, z], rot: 2, variant })),
    { type: 'sign', at: [3, 0, 4], text: 'Zum Leuchtturm! Erst über die Stege, dann aufs Schiff.' },
    lamp(-9, -6), lamp(9, -6),
    ring([0, 0.8, 0], 3, 10),
    coins([-14, 0.8, -4], [-8, 0.8, -4], 5),
    coins([8, 0.8, -4], [17, 0.8, -4], 7),
    { type: 'redcoin', at: [16.5, 3.4, 8.2] },
    { type: 'redcoin', at: [18.8, 0.8, -7] },
    { type: 'crate', at: [15, 0, 2] },
    { type: 'crate', at: [16.5, 0, 2] },
    { type: 'crate', at: [-12, 0, 2], coins: 6 },
    { type: 'enemy', kind: 'wackler', at: [6, 0, 2], path: [[6, 0, 2], [11, 0, -5]] },

    coins([-4.5, 0.8, -10], [-4.5, 0.8, -18], 5),
    coins([-4.5, 1.9, -20.4], [-4.5, 1.9, -22.2], 2),
    { type: 'enemy', kind: 'stachler', at: [-5.4, 0, -26], path: [[-5.4, 0, -26], [-3.6, 0, -26]] },
    { type: 'platform', size: [3.4, 0.5, 4], path: [[-1, -0.25, -28], [6, -0.25, -30]], speed: 2.4, waitMs: 1500, style: 'boat' },
    coins([1, 1, -28.6], [5, 1, -29.7], 4),
    { type: 'checkpoint', at: [10, 0, -31] },
    { type: 'enemy', kind: 'wackler', at: [9, 0, -37], path: [[9, 0, -37], [11, 0, -40]] },
    coins([10, 0.8, -33], [10, 0.8, -44], 7),
    { type: 'redcoin', at: [11.4, 0.8, -47.4] },

    // on board
    coins([7, 1.5, -46], [0, 2.2, -46], 5),
    { type: 'sign', at: [1.8, DECK, -48.4], text: 'Über die Container geht es hinauf zum Kranhaken.' },
    { type: 'checkpoint', at: [-5, DECK, -45], yaw: 0 },
    { type: 'redcoin', at: [-6.2, DECK + 0.8, -82.5] },
    { type: 'redcoin', at: [2.2, DECK + 0.8, -56] },
    coins([1.6, DECK + 0.8, -58], [1.6, DECK + 0.8, -80], 9),
    { type: 'enemy', kind: 'stachler', at: [1.4, DECK, -62], path: [[1.4, DECK, -62], [1.4, DECK, -76]] },
    { type: 'heart', at: [-5.6, DECK + 0.8, -78] },
    coins([-1.4, DECK + 3.4, -51.4], [-5, DECK + 3.4, -51.4], 3),
    ring([-3, DECK + 6, -57.4], 1.2, 4),
    { type: 'enemy', kind: 'huepfer', at: [-2.2, DECK + 5.2, -63] },
    coins([-2.2, DECK + 6, -61], [-2.2, DECK + 6, -65.6], 4),
    coins([-2.2, DECK + 6.8, -66.8], [-2.2, DECK + 6.8, -69], 2),
    { type: 'redcoin', at: [-2.2, DECK + 8.6, -74.4] },

    { type: 'platform', size: [3, 0.4, 3], path: [[-2.2, 6.4, -77.6], [-2.2, 6.4, -101]], speed: 3.4, waitMs: 1500, style: 'hook' },
    coins([-2.2, 7.6, -82], [-2.2, 7.6, -98], 6),

    // breakwater
    { type: 'checkpoint', at: [4, 1, -102.4], yaw: 0 },
    { type: 'enemy', kind: 'schuetze', at: [7.4, 1, -116] },
    { type: 'enemy', kind: 'wackler', at: [-7.5, 1, -106], path: [[-7.5, 1, -106], [-7.5, 1, -118]] },
    { type: 'redcoin', at: [0, 1.8, -120.6] },
    coins([-7.5, 1.8, -104], [-7.5, 1.8, -118], 6),
    coins([7.5, 1.8, -104], [7.5, 1.8, -114], 5),
    ring([0, 5.4, -112], 4.1, 10),
    { type: 'star', id: 'red', at: [0, 2.2, -119.4] },
    { type: 'star', id: 'goal', at: [0, 5.8, -116.2] },

    { type: 'prop', model: 'lighthouse', at: [0, 4.6, -112] },

    // the little island
    { type: 'sign', at: [-18.4, 0, -2], text: 'Alte Pfähle … wohin die wohl führen?' },
    { type: 'redcoin', at: [-29.5, 0.8, -4.5] },
    { type: 'star', id: 'secret', at: [-38.6, 1.6, -6], hint: 'Über die Pfähle links vom Kai' },
    { type: 'decor', model: 'tree_default', at: [-39.8, 0.4, -8], yaw: 1 },
    { type: 'walker', kind: 'adult', look: 4, path: [[-18, 0, 13.5], [18, 0, 13.5]] },
    { type: 'walker', kind: 'child', look: 8, loop: true, path: [[2, 0, 6], [6, 0, 9], [-2, 0, 10]] },
    { type: 'walker', kind: 'dog', look: 12, path: [[-10, 0, 0], [-10, 0, 10]] },
  ],
});
