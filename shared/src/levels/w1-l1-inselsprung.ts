import { defineLevel } from '../levelSchema';
import { cloud, coins, ramp, ring, slab, stump } from './build';

/**
 * World 1, level 1: a chain of floating islands along −Z. Introduces coins, crates, the Wackler, a
 * spring up to the clouds (secret star), a moving platform and the climb to the goal plateau.
 */
export default defineLevel({
  id: 'w1-l1',
  name: 'Inselsprung',
  world: 'wiese',
  kind: 'level',
  theme: 'meadow',
  spawn: [0, 0, 4],
  spawnYaw: 0,
  killY: -15,
  par: { gold: 60_000, silver: 100_000 },

  blocks: [
    // A: start island with the clouds of the secret star above its left corner
    slab('grass', -7, 7, -7, 7, 0, 3),
    cloud(-6.75, -7.75, 2.5),
    cloud(-6.75, -11.5, 4),
    cloud(-2.75, -12, 5.5),
    // B: plank bridge
    slab('wood', -1, 1, -15, -7, 0, 0.4),
    // C: second island with a stone ledge on the right
    slab('grass', -6, 6, -27, -15, 0, 3),
    slab('stone', 6, 9, -22, -19, 1, 1),
    // D: a step, then the higher third island with a tall stump
    slab('stone', -2, 2, -30, -27, 1, 1),
    slab('grass', -6, 6, -42, -31, 2, 3),
    stump(-5, -40, 2, 3.5),
    // E: across the chasm on the moving platform to the big fourth island
    slab('grass', -8, 8, -72, -56, 2, 3),
    stump(6, -59, 2, 3.2, 1.6),
    // F: ramp up to the goal plateau
    ramp('grass-ramp', -3, 3, -68, -64, 2, 4, 0),
    slab('grass', -6, 6, -80, -68, 4, 2),
  ],

  entities: [
    { type: 'sign', at: [2.5, 0, 2.5], text: 'Lauf los! Sammle Münzen – am Ende der Inseln wartet der Stern.' },
    { type: 'sign', at: [-3.5, 0, -3.5], text: 'Feder: drauflaufen und hoch hinaus zu den Wolken!' },
    ring([0, 0.8, 0], 3, 8),
    coins([-4, 0.8, 4], [4, 0.8, 4], 6),
    coins([-5, 0.8, -2], [-5, 0.8, 2], 5),
    coins([5.2, 0.8, -2], [5.2, 0.8, 2], 5),
    { type: 'spring', at: [-5, 0, -5] },
    { type: 'redcoin', at: [6, 0.8, 6] },
    { type: 'redcoin', at: [-6.75, 4.8, -11.5] },
    coins([-6.75, 3.3, -7.75], [-6.75, 4.8, -11], 3),
    { type: 'star', id: 'secret', at: [-2.75, 6.6, -12], hint: 'Hoch oben in den Wolken' },
    { type: 'decor', model: 'tree_oak', at: [-5.5, 0, 5.5] },
    { type: 'decor', model: 'tree_default', at: [5.5, 0, -4.5], yaw: 1 },
    { type: 'decor', model: 'mushroom_redGroup', at: [4, 0, 1.5] },
    { type: 'decor', model: 'plant_bushLarge', at: [-2, 0, 6] },

    coins([0, 0.8, -8], [0, 0.8, -14], 7),

    { type: 'sign', at: [-1.8, 0, -16], text: 'Wackler: draufspringen oder schlagen (□ / F)!' },
    { type: 'enemy', kind: 'wackler', at: [-4, 0, -19], path: [[-4, 0, -19], [4, 0, -19]] },
    ring([0, 0.8, -22], 2, 6),
    { type: 'crate', at: [4, 0, -24.5] },
    { type: 'crate', at: [-4, 0, -24.5] },
    { type: 'sign', at: [1.8, 0, -25.5], text: 'Kisten: mit Stampfen (in der Luft L2 / Q) oder Schlag öffnen.' },
    { type: 'redcoin', at: [7.5, 1.8, -20.5] },
    { type: 'redcoin', at: [-5.2, 0.8, -16] },
    { type: 'decor', model: 'tree_fat', at: [-5, 0, -26.2] },
    { type: 'decor', model: 'rock_largeA', at: [5, 0, -16], yaw: 0.5 },
    coins([7.5, 1.8, -21.5], [7.5, 1.8, -19.5], 3),

    { type: 'checkpoint', at: [0, 2, -33] },
    { type: 'enemy', kind: 'huepfer', at: [3, 2, -38] },
    coins([-3.5, 2.8, -34], [-3.5, 2.8, -38], 5),
    coins([3.5, 2.8, -33], [-1, 2.8, -33], 4),
    { type: 'redcoin', at: [-5, 4.3, -40] },
    { type: 'heart', at: [5, 2.9, -34] },
    { type: 'decor', model: 'tree_pineDefaultA', at: [5, 2, -41] },

    { type: 'platform', size: [3, 0.5, 3], path: [[0, 1.75, -43.5], [0, 1.75, -54.5]], speed: 2.5, waitMs: 1500 },
    coins([0, 2.9, -45], [0, 2.9, -53], 5),

    { type: 'sign', at: [-2.5, 2, -57], text: 'Gleich geht es die Rampe hoch zum Stern.' },
    { type: 'enemy', kind: 'wackler', at: [-6, 2, -61], path: [[-6, 2, -61], [-6, 2, -70], [6, 2, -70]] },
    ring([-4, 2.8, -60], 1.6, 8),
    ring([4, 2.8, -64], 1.6, 8),
    { type: 'redcoin', at: [6, 4, -59] },
    { type: 'redcoin', at: [7, 2.8, -71] },
    { type: 'crate', at: [-6.5, 2, -66], coins: 8 },
    { type: 'star', id: 'red', at: [-6, 3.2, -64] },
    coins([0, 2.9, -63], [0, 4.9, -67], 5),
    { type: 'decor', model: 'tree_oak', at: [7, 2, -66], yaw: 2 },
    { type: 'decor', model: 'mushroom_tanGroup', at: [-7, 2, -58] },

    ring([0, 4.8, -74], 3, 10),
    { type: 'redcoin', at: [5, 4.8, -79] },
    { type: 'star', id: 'goal', at: [0, 5.4, -76] },
    { type: 'decor', model: 'tree_default', at: [-5, 4, -79] },
  ],
});
