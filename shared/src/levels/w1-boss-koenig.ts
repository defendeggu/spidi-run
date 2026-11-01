import { defineLevel } from '../levelSchema';
import { coins, ring, slab, stump } from './build';

/** World 1, boss level: a short way over a bridge onto a round stump arena with König Wackler. */
export default defineLevel({
  id: 'w1-boss',
  name: 'Königshügel',
  world: 'wiese',
  kind: 'boss',
  theme: 'meadow-evening',
  spawn: [0, 0, 2],
  spawnYaw: 0,
  killY: -15,

  blocks: [
    slab('grass', -5, 5, -5, 5, 0, 3),
    slab('wood', -1, 1, -14, -5, 0, 0.4),
    // the arena: a giant stump, diameter 24
    stump(0, -26, -3, 0, 24),
  ],

  entities: [
    { type: 'sign', at: [2, 0, -2.5], text: 'König Wackler! Spring über seine Schockwellen.' },
    { type: 'sign', at: [-2, 0, -2.5], text: 'Wenn er taumelt: auf seinen Kopf springen und stampfen (L2 / Q)!' },
    ring([0, 0.8, 1], 2.5, 8),
    coins([0, 0.8, -6], [0, 0.8, -13], 5),
    { type: 'heart', at: [3.5, 0.8, 3.5] },
    { type: 'decor', model: 'tree_oak', at: [-3.8, 0, 3.8] },
    { type: 'decor', model: 'tree_fat', at: [3.8, 0, -3.8] },

    { type: 'boss', kind: 'koenig-wackler', at: [0, 0, -28], arena: 11.5 },
    { type: 'heart', at: [-9, 0.8, -26] },
    { type: 'heart', at: [9, 0.8, -26] },
    { type: 'star', id: 'boss', at: [0, 1.2, -28] },
  ],
});
