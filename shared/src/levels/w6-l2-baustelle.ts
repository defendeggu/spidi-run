import { defineLevel, type BlockPlacement, type EntityDef } from '../levelSchema';
import { coins, ramp, ring, slab } from './build';

/**
 * Spidi town, level 2: up through a shell of a building, on the hook of the crane to the next one, over
 * steel beams to the lift. Below is the ground of the site; a wall keeps the two halves apart, each has its
 * own way back up.
 */
const FLOOR = 0.4;

/** Pillars from y0 to y1 at every combination of x and z. */
const pillars = (xs: number[], zs: number[], y0: number, y1: number): BlockPlacement[] =>
  xs.flatMap((x) => zs.map((z) => slab('concrete', x - 0.3, x + 0.3, z - 0.3, z + 0.3, y1, y1 - y0)));

const floor = (x0: number, x1: number, z0: number, z1: number, top: number) => slab('concrete', x0, x1, z0, z1, top, FLOOR);

const first: BlockPlacement[] = [
  floor(-14, 2, -30, -14, 3.6),
  floor(-14, 2, -30, -14, 7.2),
  floor(-14, -1, -30, -22, 10.8),
  ...pillars([-13.6, -6.5, 1.6], [-29.6, -14.4], 0, 3.2),
  ...pillars([-13.6, -6.5, 1.6], [-29.6, -14.4], 3.6, 6.8),
  ...pillars([-13.6, -7.4, -1.4], [-29.6, -22.4], 7.2, 10.4),
  // ramp and landing on the right, then on the left
  ramp('concrete-ramp', 2, 5, -22, -14, 0, 3.6, 0),
  floor(2, 5, -25, -22, 3.6),
  floor(-17, -14, -31, -28, 3.6),
  ramp('concrete-ramp', -17, -14, -28, -20, 3.6, 7.2, 2),
  floor(-17, -14, -20, -17, 7.2),
  ...pillars([-16.6], [-30.6], 0, 3.2),
  ...pillars([-16.6], [-20.4], 0, 3.6),
  // steps to the top floor
  slab('concrete', -4, -1.8, -19.8, -17.6, 8.5, 1.3),
  slab('concrete', -4, -1.8, -22, -19.8, 9.7, 2.5),
];

const second: BlockPlacement[] = [
  ...[3.6, 7.2, 10.8].flatMap((top) => [floor(-15, 3, -68, -52, top), ...pillars([-14.6, -6, 2.6], [-67.6, -60, -52.4], top - 3.6, top - FLOOR)]),
  slab('girder', 3, 9.4, -58.6, -57.4, 10.8, 0.5),
  // room to turn at the corner
  slab('concrete', 9.4, 11.8, -59.2, -56.8, 10.8, 0.5),
  slab('girder', 10, 11.2, -66, -59.2, 10.8, 0.5),
  ...[4, 8, 12, 16].flatMap((top) => [floor(4, 22, -86, -70, top), ...pillars([4.4, 13, 21.6], [-85.6, -78, -70.4], top - 4, top - FLOOR)]),
];

const crane: BlockPlacement[] = [
  slab('concrete', -11, -7, -74, -70, 0.8, 0.8),
  slab('truss', -10, -8, -73, -71, 17, 16.2),
  slab('truss', -9.6, -8.4, -82, -26, 18.2, 1.2),
  slab('concrete', -10.2, -7.8, -82, -79, 17, 2),
];

const cones: EntityDef[] = [[-5, 4], [5, 4], [-5, -2], [5, -2], [6, -14], [6, -18], [8, -46], [8, -50]].map(([x, z]) => ({ type: 'prop', model: 'cone', at: [x, 0, z] }));

export default defineLevel({
  id: 'w6-l2',
  name: 'Grossbaustelle',
  world: 'stadt',
  kind: 'level',
  theme: 'baustelle',
  spawn: [0, 0, 9],
  spawnYaw: 0,
  killY: -14,
  par: { gold: 55_000, silver: 110_000 },
  bounds: { x0: -24, x1: 24, z0: -92, z1: 13 },

  blocks: [
    slab('dirt', -48, 48, -130, 40, 0, 3),
    ...first,
    // the wall across the site
    slab('concrete', -24, 24, -41, -40, 6, 6),
    ...second,
    ...crane,
    // containers beside the entrance, a step to climb them
    slab('container', 10, 16, -5, -2.6, 2.6, 2.6),
    slab('container', 10, 16, -7.4, -5, 2.6, 2.6),
    slab('container', 10, 16, -7.4, -5, 5.2, 2.6),
    slab('concrete', 7.8, 10, -5, -2.6, 1.3, 1.3),
    slab('concrete', 14, 16, -5, -3, 3.9, 1.3),
    slab('container', -21, -15, -3, -0.6, 2.6, 2.6),
    slab('container', 12, 18, -47, -44.6, 2.6, 2.6),
  ],

  entities: [
    { type: 'building', model: 'building-j', at: [-34, 0, -20], rot: 1, variant: 2 },
    { type: 'building', model: 'building-g', at: [-33, 0, -50], rot: 1, variant: 4 },
    { type: 'building', model: 'building-i', at: [36, 0, -20], rot: 3, variant: 1 },
    { type: 'building', model: 'building-skyscraper-e', at: [37, 0, -50], rot: 3, variant: 3 },
    { type: 'building', model: 'building-skyscraper-b', at: [-12, 0, -108], rot: 0, variant: 5 },
    { type: 'building', model: 'building-m', at: [14, 0, -108], rot: 0, variant: 0 },
    { type: 'building', model: 'building-e', at: [-12, 0, 26], rot: 2, variant: 3 },
    { type: 'building', model: 'building-a', at: [12, 0, 26], rot: 2, variant: 6 },
    ...cones,
    { type: 'sign', at: [3, 0, 5], text: 'Baustelle! Die Rampe rechts führt hinauf in den Rohbau.' },
    coins([0, 0.8, 5], [3.5, 0.8, -12], 7),
    coins([3.5, 1.7, -16], [3.5, 4.2, -21.5], 5),
    { type: 'enemy', kind: 'huepfer', at: [-6, 0, -6] },
    { type: 'crate', at: [-10, 0, -8] },
    { type: 'crate', at: [-11.5, 0, -8] },
    { type: 'redcoin', at: [15, 6.2, -6.2] },
    { type: 'redcoin', at: [-6, 0.8, -22] },
    coins([-12, 0.8, -26], [0, 0.8, -26], 7),

    // first floor: from right to left
    coins([0, 4.4, -24], [-12, 4.4, -28], 8),
    { type: 'enemy', kind: 'wackler', at: [-5, 3.6, -28], path: [[-5, 3.6, -28], [-5, 3.6, -20]] },
    { type: 'redcoin', at: [0.5, 4.4, -16] },
    { type: 'heart', at: [-12, 4.4, -16] },
    coins([-15.5, 4.8, -26.5], [-15.5, 8, -20.5], 5),
    // second floor: back to the steps
    { type: 'checkpoint', at: [-12, 7.2, -18], yaw: -Math.PI / 2 },
    { type: 'enemy', kind: 'stachler', at: [-8, 7.2, -16], path: [[-8, 7.2, -16], [-8, 7.2, -21]] },
    coins([-10, 8, -18.5], [-5, 8, -18.5], 4),
    { type: 'redcoin', at: [0.5, 8, -28.5] },
    { type: 'sign', at: [-12, 10.8, -24], text: 'Warte auf den Kranhaken und fahr mit!' },
    ring([-6, 11.6, -26], 1.3, 7),

    { type: 'platform', size: [3, 0.4, 3], path: [[-9, 10.6, -31.9], [-9, 10.6, -50.1]], speed: 3.2, waitMs: 1500, style: 'hook' },
    coins([-9, 11.8, -36], [-9, 11.8, -48], 6),

    // the second building
    { type: 'checkpoint', at: [-9, 10.8, -55], yaw: 0 },
    { type: 'enemy', kind: 'schuetze', at: [-12, 10.8, -64] },
    { type: 'enemy', kind: 'wackler', at: [-3, 10.8, -62], path: [[-3, 10.8, -62], [-3, 10.8, -55]] },
    ring([-2, 11.6, -64], 1.4, 7),
    { type: 'redcoin', at: [-13.5, 11.6, -53.5] },
    { type: 'redcoin', at: [-6, 4.4, -64] },
    { type: 'sign', at: [1.5, 10.8, -60], text: 'Ruhig bleiben: Der Stahlträger ist schmal.' },
    coins([4, 11.6, -58], [10.6, 11.6, -58], 5),
    coins([10.6, 11.6, -60], [10.6, 11.6, -65], 4),
    { type: 'platform', size: [3, 0.4, 3], path: [[10.6, 10.6, -68], [10.6, 15.8, -68]], speed: 2, waitMs: 1500, style: 'hook' },
    { type: 'enemy', kind: 'stachler', at: [8, 16, -76], path: [[8, 16, -76], [15, 16, -76]] },
    { type: 'enemy', kind: 'huepfer', at: [17, 16, -74] },
    coins([10.6, 16.8, -72], [10.6, 16.8, -82], 6),
    ring([17, 16.8, -81], 2, 8),
    { type: 'redcoin', at: [20.5, 16.8, -72] },
    { type: 'star', id: 'red', at: [6, 17.2, -84] },
    { type: 'star', id: 'goal', at: [17, 17.2, -81] },

    // ground of the second half, and the way back up
    { type: 'sign', at: [8, 0, -56], text: 'Diese Feder bringt dich zurück nach oben.' },
    { type: 'spring', at: [7, 0, -61], power: 33 },
    { type: 'crate', at: [-18, 0, -48], coins: 6 },
    { type: 'crate', at: [-19.5, 0, -48], coins: 6 },
    { type: 'redcoin', at: [15, 3.4, -45.8] },
    { type: 'spring', at: [11, 0, -45.8] },
    coins([-14, 0.8, -46], [6, 0.8, -46], 9),
    // up to the jib
    { type: 'spring', at: [-5, 10.8, -66.4], power: 30 },
    coins([-9, 19, -60], [-9, 19, -36], 8),
    { type: 'star', id: 'secret', at: [-9, 19.4, -28], hint: 'Ganz vorne auf dem Ausleger des Krans' },
    { type: 'walker', kind: 'adult', look: 7, path: [[-20, 0, 6], [-20, 0, -30]] },
    { type: 'walker', kind: 'firefighter', look: 9, path: [[18, 0, -14], [18, 0, -36]] },
    { type: 'walker', kind: 'adult', look: 13, path: [[-20, 0, -52], [-20, 0, -80]] },
  ],
});
