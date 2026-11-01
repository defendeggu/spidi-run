import { defineLevel } from '../levelSchema';
import { coins, ring, slab } from './build';

/**
 * World 1, level 2: a long plank bridge to the east, plank steps to the north, a moving platform
 * back west and a stone plateau with the goal. Introduces the Stachler (only the sword helps), the
 * Schütze (the shield sends the shot back) and the spin attack. The secret star hides on a small
 * island below the bridge; a strong spring brings Spidi back up.
 */
export default defineLevel({
  id: 'w1-l2',
  name: 'Brückenweg',
  world: 'wiese',
  kind: 'level',
  theme: 'meadow',
  spawn: [0, 0, 3],
  spawnYaw: -Math.PI / 2,
  killY: -18,
  par: { gold: 75_000, silver: 120_000 },

  blocks: [
    // A: start meadow
    slab('grass', -6, 6, -6, 6, 0, 3),
    // B: the long bridge to the east, the secret island below it
    slab('wood', 6, 22, -1, 1, 0, 0.4),
    slab('grass', 12, 16, 3, 7, -3, 2),
    // C: east island
    slab('grass', 22, 34, -8, 6, 0, 3),
    // D: plank steps to the north
    slab('wood', 26.5, 29.5, -14, -11, 0.8, 0.4),
    slab('wood', 26.5, 29.5, -20, -17, 1.6, 0.4),
    slab('wood', 26.5, 29.5, -26, -23, 2.4, 0.4),
    // E: north island with a high ledge (spring)
    slab('grass', 20, 36, -42, -28, 2.4, 3),
    slab('stone', 32, 36, -43.5, -41, 5, 1),
    // F/G: west island, a step and the stone plateau
    slab('grass', -8, 5, -44, -26, 2.4, 3),
    slab('stone', -2, 2, -44, -42, 3.4, 1),
    slab('stone', -6, 4, -56, -44, 4.4, 2),
  ],

  entities: [
    { type: 'sign', at: [-2.5, 0, 1.5], yaw: -Math.PI / 2, text: 'Halte □ / F und lass los: Wirbelattacke!' },
    ring([0, 0.8, 0], 3, 10),
    { type: 'redcoin', at: [-5, 0.8, -5] },
    { type: 'decor', model: 'tree_oak', at: [-4.5, 0, 4.5] },
    { type: 'decor', model: 'tree_fat', at: [-4.5, 0, -2] },
    { type: 'decor', model: 'rock_largeB', at: [3.5, 0, -4.5], yaw: 0.7 },

    { type: 'sign', at: [7.5, 0, -0.8], yaw: -Math.PI / 2, text: 'Stachler: Draufspringen tut weh – schlagen!' },
    coins([7, 0.8, 0], [21, 0.8, 0], 15),
    { type: 'enemy', kind: 'stachler', at: [11, 0, 0], path: [[11, 0, 0], [18, 0, 0]] },
    { type: 'redcoin', at: [21.5, 0.8, 0.6] },

    // secret island below the bridge
    { type: 'star', id: 'secret', at: [14, -1.8, 5.2], hint: 'Unter der langen Brücke' },
    { type: 'spring', at: [14, -3, 3.6], power: 20 },
    coins([12.8, -2.2, 6.2], [15.2, -2.2, 6.2], 3),

    { type: 'checkpoint', at: [25, 0, 2], yaw: -Math.PI / 2 },
    { type: 'sign', at: [24.5, 0, -3], yaw: -Math.PI / 2, text: 'Schütze: Schild hoch (△ / E halten) und der Schuss fliegt zurück!' },
    { type: 'enemy', kind: 'schuetze', at: [31, 0, -5] },
    { type: 'redcoin', at: [33, 0.8, -7] },
    { type: 'crate', at: [32.5, 0, 4] },
    { type: 'crate', at: [23.5, 0, -6.5] },
    ring([28, 0.8, 1], 2.2, 8),
    { type: 'heart', at: [33, 0.8, 1] },
    { type: 'decor', model: 'rock_tallA', at: [33, 0, -1.5], yaw: 1.2 },

    coins([28, 1.6, -12.5], [28, 3.2, -24.5], 6),
    { type: 'redcoin', at: [28, 2.4, -18.5] },

    { type: 'enemy', kind: 'stachler', at: [22, 2.4, -31], path: [[22, 2.4, -31], [34, 2.4, -31]] },
    { type: 'enemy', kind: 'huepfer', at: [26, 2.4, -38] },
    { type: 'enemy', kind: 'wackler', at: [30, 2.4, -36], path: [[30, 2.4, -36], [30, 2.4, -40], [22, 2.4, -40]] },
    { type: 'spring', at: [34, 2.4, -39.5] },
    { type: 'redcoin', at: [35, 5.8, -42.5] },
    coins([32.5, 5.8, -42.2], [34, 5.8, -42.2], 3),
    { type: 'redcoin', at: [21, 3.2, -41] },
    ring([28, 3.2, -34], 2, 8),
    { type: 'crate', at: [24, 2.4, -29.5], coins: 6 },
    { type: 'decor', model: 'tree_pineDefaultA', at: [35, 2.4, -29] },
    { type: 'decor', model: 'tree_default', at: [21, 2.4, -36] },

    { type: 'platform', size: [3, 0.5, 3], path: [[18.5, 2.15, -35], [6.5, 2.15, -35]], speed: 2.5, waitMs: 1500 },
    coins([17, 3.4, -35], [8, 3.4, -35], 6),

    { type: 'checkpoint', at: [2, 2.4, -32], yaw: Math.PI / 2 },
    { type: 'enemy', kind: 'schuetze', at: [-5, 2.4, -30] },
    { type: 'enemy', kind: 'huepfer', at: [-3, 2.4, -38] },
    { type: 'redcoin', at: [-7, 3.2, -27] },
    coins([4, 3.2, -28], [-2, 3.2, -28], 6),
    coins([-6, 3.2, -34], [-6, 3.2, -42], 6),
    { type: 'decor', model: 'mushroom_redGroup', at: [3, 2.4, -42] },
    { type: 'decor', model: 'plant_bushLarge', at: [-7, 2.4, -43] },

    { type: 'enemy', kind: 'stachler', at: [-4, 4.4, -49], path: [[-4, 4.4, -49], [2, 4.4, -49]] },
    { type: 'redcoin', at: [3, 5.2, -55] },
    { type: 'star', id: 'red', at: [-5, 5.6, -46] },
    ring([-1, 5.2, -51], 2.5, 10),
    coins([-5, 5.2, -45.5], [3, 5.2, -45.5], 9),
    coins([24, 0.8, -1], [24, 0.8, 4], 4),
    { type: 'star', id: 'goal', at: [-1, 5.8, -53.5] },
    { type: 'decor', model: 'rock_largeA', at: [-5, 4.4, -55] },
  ],
});
