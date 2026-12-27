import { defineLevel, type EntityDef, type GreyBox } from '../levelSchema';
import { coins, ring, slab } from './build';

/** Spidi town, boss level: down the road into the pit, where the Bagger is waiting. */
const ARENA = 12, PIT = { x: 0, z: -26 };
/** the barrier around the pit: straight pieces on a circle, open towards the road */
const N = 28, R = ARENA + 0.7;
const barrier: GreyBox[] = Array.from({ length: N }, (_, i) => (i / N) * Math.PI * 2)
  .filter((a) => Math.min(a, Math.PI * 2 - a) > 0.2)
  .map((a) => ({ at: [PIT.x + Math.sin(a) * R, 0.6, PIT.z + Math.cos(a) * R], size: [2.9, 1.2, 0.5], rot: [0, (a * 180) / Math.PI, 0], look: 'barrier' }));

const cone = (x: number, z: number): EntityDef => ({ type: 'prop', model: 'cone', at: [x, 0, z] });

export default defineLevel({
  id: 'w6-boss',
  name: 'Baggergrube',
  world: 'stadt',
  kind: 'boss',
  theme: 'baustelle',
  spawn: [0, 0, 4],
  spawnYaw: 0,
  killY: -14,
  bounds: { x0: -16, x1: 16, z0: -42, z1: 9 },

  boxes: barrier,
  blocks: [
    slab('asphalt', -4, 4, -11, 40, 0, 3),
    slab('dirt', -46, -4, -11, 40, 0, 3),
    slab('dirt', 4, 46, -11, 40, 0, 3),
    slab('dirt', -46, 46, -90, -11, 0, 3),
    slab('truss', -15, -13, -52, -50, 16, 16),
    slab('truss', -20, 14, -51.6, -50.4, 17.2, 1.2),
    slab('container', 7, 13, -1, 1.4, 2.6, 2.6),
    slab('container', 7, 13, -1, 1.4, 5.2, 2.6),
    slab('container', -13, -7, -2, 0.4, 2.6, 2.6),
  ],

  entities: [
    { type: 'building', model: 'building-j', at: [-30, 0, -28], rot: 1, variant: 2 },
    { type: 'building', model: 'building-i', at: [30, 0, -28], rot: 3, variant: 1 },
    { type: 'building', model: 'building-skyscraper-d', at: [-10, 0, -70], rot: 0, variant: 4 },
    { type: 'building', model: 'building-skyscraper-a', at: [14, 0, -70], rot: 0, variant: 6 },
    { type: 'building', model: 'building-h', at: [-10, 0, 24], rot: 2, variant: 3 },
    { type: 'building', model: 'building-d', at: [10, 0, 24], rot: 2, variant: 5 },
    { type: 'sign', at: [2.6, 0, -2], text: 'Der Bagger! Wenn er Anlauf nimmt: zur Seite, dann kracht er in die Mauer.' },
    { type: 'sign', at: [-2.6, 0, -2], text: 'Steckt er fest: auf sein Dach springen und stampfen (L2 / Q)!' },
    cone(-3.4, -8), cone(3.4, -8), cone(-3.4, -4), cone(3.4, -4),
    ring([0, 0.8, 1], 1.8, 8),
    coins([0, 0.8, -5], [0, 0.8, -12], 5),
    { type: 'heart', at: [5.5, 0.8, 3] },
    { type: 'boss', kind: 'bagger', at: [PIT.x, 0, PIT.z - 4], arena: ARENA },
    { type: 'heart', at: [-9.5, 0.8, PIT.z] },
    { type: 'heart', at: [9.5, 0.8, PIT.z] },
    { type: 'star', id: 'boss', at: [PIT.x, 1.2, PIT.z] },
  ],
});
