import { defineLevel, type TerrainDef } from '../levelSchema';
import { crossing, fallenLog, ring, slab, stump, trailCoins } from './build';
import { buildTerrain } from './terrain';

/**
 * World 1, a trail level: down through a wooded ravine in the evening light. The path crosses the
 * brook twice and forks: low along the valley or over the shoulder with the red coins. Upstream, through
 * the water, lies the secret star. Falling off is impossible.
 */
const terrain: TerrainDef = {
  seed: 9,
  trails: [
    [[0, 8, 4, 11], [0, 8, -9, 9], [-7, 7.5, -24, 8.5], [-10, 6.6, -40, 9], [-4, 6, -56, 9], [10, 5, -66, 12], [28, 4.4, -70, 8.5], [44, 3.6, -70, 8.5], [59, 3, -77, 9], [64, 2.4, -92, 11], [60, 2, -108, 9], [49, 1.5, -120, 16], [45, 1.5, -124, 16]],
    [[10, 5, -66, 8], [17, 6.4, -81, 7], [33, 8, -91, 9], [49, 6, -92, 7], [64, 2.4, -92, 8]],
    [[-10, 6.6, -40, 6], [-24, 6.8, -40, 6], [-37, 7, -44, 12], [-39, 7, -44.5, 12]],
  ],
  brooks: [
    { points: [[-62, 16, -50], [-48, 9, -47], [-38, 7, -44.5], [-24, 6.7, -40], [-10, 6.45, -40], [8, 5.8, -40], [26, 5, -48], [38, 4.2, -58], [44, 3.5, -70], [42, 2.5, -80], [20, 1.5, -112], [10, 1, -140]], width: 3.6, depth: 0.55 },
  ],
  ponds: [{ at: [-38, 7, -44.5], r: 4.6, depth: 0.7 }],
};
const T = buildTerrain(terrain);
const end = T.length();
const stumpAt = (s: number, side: number, up: number, d: number, trail = 0) => {
  const [x, y, z] = T.at(s, side, 0, trail);
  return stump(x, z, y - 0.6, y + up, d);
};

export default defineLevel({
  id: 'w1-l5',
  name: 'Bachtobel',
  world: 'wiese',
  kind: 'level',
  theme: 'tobel',
  spawn: [0, 8, 2],
  spawnYaw: 0,
  killY: -20,
  par: { gold: 45_000, silver: 80_000 },
  terrain,

  blocks: [
    // bridges
    slab('wood', -12, -8, -42.6, -37.4, 6.68, 0.4),
    slab('wood', 41.2, 46.8, -72, -68, 3.7, 0.4),
    // steps on the shoulder
    stumpAt(20, -1.8, 1.2, 2, 1),
    stumpAt(23, -1.8, 2.4, 2, 1),
    stumpAt(26, -1.8, 3.6, 2.2, 1),
    stumpAt(64, 3.6, 1.5, 2),
    // high stump, reached with the spring
    stumpAt(142.5, 2.6, 2.8, 2.2),
  ],

  entities: [
    { type: 'sign', at: T.at(4, 3.4), yaw: T.yaw(4), text: 'Durch den Tobel hinunter zum Stern. Wasser macht nur nasse Füsse!' },
    ...trailCoins(T, 7, 18, 8),
    { type: 'redcoin', at: T.at(12, -3.6, 0.8) },
    fallenLog(T, 22, 1.8),
    fallenLog(T, 22, -1.6),
    ...trailCoins(T, 19.5, 24.5, 5, 0, 1.7),
    crossing(T, 'stachler', 31, -3, 3),
    { type: 'sign', at: T.at(26, 3.4), yaw: T.yaw(26), text: 'Stachler: Draufspringen tut weh – schlagen!' },
    { type: 'crate', at: T.at(35, 3) },
    ...trailCoins(T, 37, 52, 9),

    // upstream to the secret star
    { type: 'sign', at: T.at(38, -3.2), yaw: T.yaw(38), text: 'Woher kommt wohl der Bach?' },
    ...trailCoins(T, 6, 20, 7, 0, 0, 2),
    { type: 'star', id: 'secret', at: [-38, 7.9, -44.5], hint: 'Dem Bach entlang hinauf' },
    { type: 'redcoin', at: T.at(25, 3.8, 0.8, 2) },
    { type: 'heart', at: T.at(25, -4, 0.9, 2) },
    { type: 'decor', model: 'rock_largeA', at: [-42, 7, -41], yaw: 0.5 },

    { type: 'checkpoint', at: T.at(58, 0), yaw: T.yaw(58) },
    { type: 'redcoin', at: T.at(64, 3.6, 2.3) },
    { type: 'enemy', kind: 'huepfer', at: T.at(69, 0) },
    ring(T.at(74, 1, 0.8), 2.4, 10),
    { type: 'sign', at: T.at(79, -4.6), yaw: T.yaw(74), text: 'Rechts über die Schulter, links dem Bach nach.' },

    // over the shoulder
    ...trailCoins(T, 8, 18, 6, 1, 0, 1),
    { type: 'redcoin', at: T.at(26, -1.8, 4.4, 1) },
    ring(T.at(33, 0, 0.8, 1), 1.8, 8),
    crossing(T, 'wackler', 38, -2.5, 2.5, 1),
    { type: 'redcoin', at: T.at(42, 2, 0.8, 1) },
    ...trailCoins(T, 44, 54, 6, 0, 0, 1),

    // along the valley
    fallenLog(T, 87, -1.6),
    ...trailCoins(T, 84.5, 89.5, 5, -1.6, 1.6),
    { type: 'enemy', kind: 'schuetze', at: T.at(101, 3.2) },
    ...trailCoins(T, 95, 112, 9),
    { type: 'redcoin', at: T.at(116, 3.4, 0.8) },
    { type: 'crate', at: T.at(116, -3) },

    { type: 'checkpoint', at: T.at(133, 0), yaw: T.yaw(133) },
    { type: 'spring', at: T.at(139, 2.6) },
    { type: 'redcoin', at: T.at(142.5, 2.6, 3.6) },
    fallenLog(T, 145, -1.6),
    ...trailCoins(T, 137, 150, 9),
    crossing(T, 'wackler', 152, 3, -3),
    { type: 'redcoin', at: T.at(end - 12, 5.5, 0.8) },
    { type: 'star', id: 'red', at: T.at(end - 8, 4, 1.2) },
    { type: 'crate', at: T.at(end - 10, -5), coins: 8 },
    ring(T.at(end - 5, 0, 0.8), 3.2, 12),
    { type: 'star', id: 'goal', at: T.at(end - 3, 0, 1.4) },
    { type: 'decor', model: 'tree_pineDefaultA', at: T.at(end - 2, -6) },
    { type: 'decor', model: 'rock_largeB', at: T.at(end - 3, 6) },
  ],
});
