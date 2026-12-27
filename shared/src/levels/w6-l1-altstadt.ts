import { defineLevel, type BlockPlacement, type EntityDef, type Rot, type V3 } from '../levelSchema';
import { coins, raised, ring, slab, tower } from './build';

/**
 * Spidi town, level 1: over the flat roofs of the old town. The street lies below everywhere, so a fall
 * costs only the way back up. The town wall under the first bridge splits the street: behind it a spring
 * leads up again, in front of it the stairs at the start.
 */
const WEST = -13, EAST = 13;
/** the roofs are crossed on this line, beside the ventilation boxes */
const L = 11;

type House = [model: string, x: number, z: number, rot: Rot, y?: number, variant?: number];
const houses: House[] = [
  // the way: roofs at 4 · 5.2 · 8 | 8 · 8.8 · 4 | 5.2 · 8 | 9.3
  ['tpl-retro-3x3x1', WEST, -8, 1, 0, 0],
  ['tpl-retro-2x3x1', WEST, -21, 1, 1.2, 3],
  ['tpl-retro-3x3x2', WEST, -33, 1, 0, 5],
  ['tpl-retro-3x3x2', EAST, -33, 3, 0, 1],
  ['tpl-retro-2x3x2', EAST, -46, 3, 0.8, 4],
  ['tpl-retro-3x3x1', EAST, -59, 3, 0, 2],
  ['tpl-retro-3x3x1', WEST, -59, 1, 1.2, 6],
  ['tpl-retro-3x3x2', WEST, -73, 1, 0, 3],
  ['tpl-retro-3x3x2', EAST, -76, 3, 1.3, 0],
  // the highest roof: the secret star (springs stand well away from the walls, else Spidi gets caught on a ledge)
  ['tpl-retro-3x3x3', EAST, -6, 3, 0, 7],
  // timbered houses between them
  ['tpl-fantasy-2x2x2', 12, -22.4, 3, 0, 2],
  ['tpl-fantasy-3x2x2', -12, -46, 1, 0, 5],
];
const behind: House[] = [
  ...[8, -8, -24, -40, -56, -72].flatMap((z, i): House[] => [
    [i % 2 ? 'tpl-fantasy-3x2x3' : 'tpl-fantasy-2x2x2', -30, z, 1, 0, i],
    [i % 2 ? 'tpl-fantasy-2x2x2' : 'tpl-fantasy-3x2x3', 30, z, 3, 0, i + 3],
  ]),
  ['tpl-fantasy-3x2x2', -14, 22, 2, 0, 1],
  ['tpl-fantasy-2x2x3', 0, 22, 2, 0, 6],
  ['tpl-fantasy-3x2x2', 14, 22, 2, 0, 4],
  ['tpl-church-4x8x3', 0, -106, 0],
];
const built = [...houses, ...behind].map((h) => raised(...h));

const lamp = (x: number, z: number): EntityDef => ({ type: 'prop', model: 'lamp', at: [x, 0, z] });
const laundry = (at: V3, to: V3): EntityDef => ({ type: 'prop', model: 'laundry', at, to });
const wall: BlockPlacement[] = [slab('stone', -6.8, 6.8, -34, -32, 7.9, 7.9), slab('wood', -7, 7, -34, -32, 8.3, 0.4)];

export default defineLevel({
  id: 'w6-l1',
  name: 'Altstadt-Dächer',
  world: 'stadt',
  kind: 'level',
  theme: 'stadt',
  spawn: [-3, 0, 10],
  spawnYaw: 0,
  killY: -14,
  par: { gold: 45_000, silver: 90_000 },
  bounds: { x0: -19.4, x1: 19.4, z0: -85, z1: 14 },

  blocks: [
    slab('asphalt', -4, 4, -86, 16, 0, 3),
    slab('paving', -20, -4, -86, 16, 0, 3),
    slab('paving', 4, 20, -86, 16, 0, 3),
    slab('grass', -50, -20, -130, 40, 0, 3),
    slab('grass', 20, 50, -130, 40, 0, 3),
    slab('paving', -20, 20, 16, 40, 0, 3),
    slab('paving', -20, 20, -130, -86, 0, 3),
    ...built.flatMap((b) => b.blocks),
    // stairs to the first roof
    slab('stone', -13, -9, 1.5, 4.5, 1.4, 1.4),
    slab('stone', -13, -9, -1.7, 1.5, 2.8, 2.8),
    ...wall,
    // round tower in the middle of the street, joined to both sides by planks
    tower(0, -76, 0, 9.2, 8),
    slab('wood', -7, -4, -77, -75, 8.3, 0.3),
    slab('wood', 4, 7, -77, -75, 9.2, 0.3),
  ],

  entities: [
    ...built.map((b) => b.entity),
    { type: 'sign', at: [-6.5, 0, 6], text: 'Über die Dächer zur Kirche! Links geht es die Treppe hoch.' },
    { type: 'sign', at: [6, 0, 4], text: 'Runtergefallen? Kein Problem: Unten ist die Strasse.' },
    coins([-3, 0.8, 7], [-10, 0.8, 5.4], 5),
    coins([-L, 5, -4], [-L, 5, -12], 6),
    { type: 'enemy', kind: 'wackler', at: [-9, 4, -10], path: [[-9, 4, -10], [-13, 4, -12.5]] },
    { type: 'redcoin', at: [-17.5, 4.8, -12.5] },
    ring([-L, 6, -20], 1.2, 6),
    { type: 'redcoin', at: [-17.5, 6, -24] },
    { type: 'spring', at: [-L, 5.2, -23.9], power: 23 },
    coins([-L, 10.2, -25.4], [-L, 8.8, -29], 4),
    { type: 'enemy', kind: 'huepfer', at: [-10, 8, -37] },
    coins([-6, 9.1, -33], [6, 9.1, -33], 9),
    laundry([-7, 5.5, -28.5], [7, 5.5, -28.5]),
    laundry([-7, 5.2, -9], [7, 6.4, -9]),
    laundry([-7, 6, -44], [7, 7, -44]),

    { type: 'checkpoint', at: [9.5, 8, -30], yaw: 0 },
    { type: 'redcoin', at: [17.5, 8.8, -28.5] },
    { type: 'enemy', kind: 'wackler', at: [9, 8, -37], path: [[9, 8, -37], [13, 8, -37]] },
    coins([L, 8.8, -36], [L, 9.6, -44], 6),
    { type: 'enemy', kind: 'schuetze', at: [L, 8.8, -48.6] },
    coins([L, 9.6, -49], [L, 5, -55], 6),
    { type: 'redcoin', at: [17.5, 4.8, -63.5] },
    { type: 'crate', at: [15, 4, -61] },
    { type: 'checkpoint', at: [9, 4, -63], yaw: Math.PI / 2 },
    { type: 'platform', size: [3, 0.4, 3], path: [[5, 4, -59], [-5, 4.6, -59]], speed: 2.4, waitMs: 1200 },
    coins([4, 5.6, -59], [-4, 6.2, -59], 5),

    { type: 'enemy', kind: 'stachler', at: [-9, 5.2, -56], path: [[-9, 5.2, -56], [-13, 5.2, -56]] },
    ring([-L, 6, -60], 1.2, 6),
    { type: 'heart', at: [-9, 6, -54.5] },
    { type: 'spring', at: [-L, 5.2, -63.9], power: 23 },
    coins([-L, 10.2, -65.4], [-L, 8.8, -69], 4),
    { type: 'enemy', kind: 'stachler', at: [-9, 8, -71], path: [[-9, 8, -71], [-13, 8, -71]] },
    { type: 'redcoin', at: [-17.5, 8.8, -78] },
    coins([-9.5, 9.1, -76], [-4.5, 9.1, -76], 4),
    ring([0, 10, -76], 2, 8),
    { type: 'star', id: 'red', at: [0, 10.6, -76] },
    coins([5, 10, -76], [8.5, 10, -76], 3),
    { type: 'enemy', kind: 'huepfer', at: [13, 9.3, -78.5] },
    { type: 'star', id: 'goal', at: [L, 10.6, -80] },

    // the street
    { type: 'redcoin', at: [0, 0.8, -30.5] },
    { type: 'redcoin', at: [17.5, 0.8, -15.8] },
    { type: 'redcoin', at: [0, 0.8, -83] },
    coins([4.6, 0.8, -4], [4.6, 0.8, -26], 10),
    coins([-4.6, 0.8, -4], [-4.6, 0.8, -26], 10),
    coins([-3, 0.8, -40], [-3, 0.8, -70], 10),
    { type: 'sign', at: [4.5, 0, -41], text: 'Diese Feder bringt dich zurück aufs Dach.' },
    { type: 'spring', at: [3, 0, -46], power: 32 },
    { type: 'crate', at: [6, 0, -18], coins: 5 },
    { type: 'crate', at: [-6, 0, -29], coins: 5 },
    { type: 'heart', at: [6, 0.8, -70] },
    // up to the highest roof
    { type: 'spring', at: [11, 0, -16], power: 35 },
    { type: 'star', id: 'secret', at: [L, 13.2, -4], hint: 'Auf dem höchsten Dach am Anfang der Strasse' },
    ...[2, -14, -28, -44, -58, -70].flatMap((z, i) => [lamp(i % 2 ? -4.5 : 4.5, z)]),
    { type: 'walker', kind: 'adult', look: 4, path: [[5.4, 0, 8], [5.4, 0, -27]] },
    { type: 'walker', kind: 'pram', look: 16, path: [[-5.6, 0, -4], [-5.6, 0, -26]] },
    { type: 'walker', kind: 'dog', look: 11, path: [[2, 0, 4], [2, 0, -24]] },
    { type: 'walker', kind: 'child', look: 3, loop: true, path: [[-2, 0, -12], [2, 0, -15], [1, 0, -22], [-3, 0, -19]] },
    { type: 'walker', kind: 'police', look: 5, path: [[5.6, 0, -50], [5.6, 0, -69]], speed: 1.1 },
    { type: 'walker', kind: 'adult', look: 9, path: [[-5.6, 0, -38], [-5.6, 0, -69]] },
    { type: 'walker', kind: 'child', look: 8, loop: true, path: [[0, 0, -48], [3, 0, -52], [0, 0, -57]] },
  ],
});
