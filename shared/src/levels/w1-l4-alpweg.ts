import { defineLevel, type TerrainDef } from '../levelSchema';
import { crossing, fallenLog, ring, slab, stump, trailCoins } from './build';
import { buildTerrain } from './terrain';

/**
 * World 1, a trail level: one path winds up through a valley in the Alps, nobody can fall off.
 * Introduces running, steering and jumping over logs. A side path leads to a pond with the secret star.
 */
const terrain: TerrainDef = {
  seed: 4,
  trails: [
    [[0, 0, 4, 11], [0, 0, -8, 10], [5, 0.5, -24, 8.5], [18, 1.5, -36, 8.5], [36, 2, -39, 12], [51, 3, -49, 8.5], [53, 4.5, -67, 8.5], [41, 6, -81, 8.5], [23, 6.5, -85, 13], [7, 7.5, -93, 8.5], [0, 9, -109, 8.5], [4, 10, -124, 15], [4, 10, -129, 15]],
    [[36, 2, -39, 8], [48, 1.6, -29, 7], [62, 1.4, -23, 14], [64, 1.4, -22, 14]],
  ],
  ponds: [{ at: [63, 1.4, -22.5], r: 5.5, depth: 0.7 }],
  brooks: [{ points: [[80, 13, -70], [66, 6.5, -66], [53, 4.4, -66.5], [38, 3.8, -60], [24, 3.2, -58], [8, 2.5, -62], [-20, 1, -60]], width: 3.4, depth: 0.55 }],
};
const T = buildTerrain(terrain);
const end = T.length();

export default defineLevel({
  id: 'w1-l4',
  name: 'Alpweg',
  world: 'wiese',
  kind: 'level',
  theme: 'alp',
  spawn: [0, 0, 2],
  spawnYaw: 0,
  killY: -20,
  par: { gold: 45_000, silver: 80_000 },
  terrain,

  blocks: [
    // three stumps as stairs to a red coin
    stump(T.at(52, 3.2)[0], T.at(52, 3.2)[2], T.at(52, 3.2)[1] - 0.5, T.at(52, 3.2)[1] + 1.1, 1.8),
    stump(T.at(55.5, 3.4)[0], T.at(55.5, 3.4)[2], T.at(55.5, 3.4)[1] - 0.5, T.at(55.5, 3.4)[1] + 2.4, 1.8),
    // bridge over the brook
    slab('wood', 51, 55, -68.5, -63.5, 4.5, 0.4),
    // stepping stones to the island in the pond
    slab('stone', 59.5, 60.8, -24.6, -23.3, 1.6, 1.2),
    slab('stone', 62, 64.4, -23.7, -21.3, 2.3, 1.9),
    // high stump, reached with the spring
    stump(T.at(127.8, -3)[0], T.at(127.8, -3)[2], T.at(127.8, -3)[1] - 0.6, T.at(127.8, -3)[1] + 2.2, 2.2),
    // vantage point beside the clearing
    stump(23, -88.5, 6, 8, 2.6),
  ],

  entities: [
    { type: 'sign', at: T.at(4, 3.4), yaw: T.yaw(4), text: 'Folge dem Weg! Hier kannst du nirgends hinunterfallen.' },
    ...trailCoins(T, 7, 19, 8),
    { type: 'redcoin', at: T.at(9, -4, 0.8) },
    fallenLog(T, 24, 1.2),
    ...trailCoins(T, 21.5, 26.5, 5, 1.2, 1.6),
    { type: 'decor', model: 'rock_largeB', at: T.at(33, -3.2), yaw: 0.7 },
    ...trailCoins(T, 30, 42, 8, 1.5),
    { type: 'sign', at: T.at(36, 3.4), yaw: T.yaw(36), text: 'Wackler: draufspringen oder schlagen (□ / F)!' },
    crossing(T, 'wackler', 44, -3, 2.5),
    { type: 'redcoin', at: T.at(55.5, 3.4, 3.2) },
    { type: 'crate', at: T.at(48, -3) },

    // fork: straight on up the valley, to the right down to the pond
    { type: 'checkpoint', at: T.at(60, 0), yaw: T.yaw(60) },
    { type: 'sign', at: T.at(63, 3), yaw: T.yaw(60), text: 'Was glitzert dort unten am Teich?' },
    ...trailCoins(T, 8, 20, 6, 0, 0, 1),
    { type: 'redcoin', at: T.at(17, -2.5, 0.8, 1) },
    { type: 'star', id: 'secret', at: [63.2, 3.5, -22.5], hint: 'Auf der Insel im Teich' },
    { type: 'heart', at: [66.5, 2.3, -27] },
    { type: 'decor', model: 'tree_fat', at: T.at(26, -5.2, 0, 1) },

    ring(T.at(62, -2, 0.8), 1.6, 8),
    fallenLog(T, 73, -1.5),
    ...trailCoins(T, 70.5, 75.5, 5, -1.5, 1.6),
    { type: 'enemy', kind: 'huepfer', at: T.at(80, 1) },
    ...trailCoins(T, 78, 88, 6, -1),
    { type: 'redcoin', at: T.at(84, 3.2, 0.8) },
    { type: 'redcoin', at: T.at(97, -3.2, 0.8) },
    ...trailCoins(T, 92, 106, 9),
    { type: 'crate', at: T.at(105, 3) },
    crossing(T, 'wackler', 108, 3, -3),

    // clearing with a spring to the coins in the air
    { type: 'checkpoint', at: T.at(119, 0), yaw: T.yaw(119) },
    { type: 'spring', at: T.at(125, -3) },
    { type: 'redcoin', at: T.at(127.8, -3, 3) },
    ring(T.at(125, -3, 3.6), 0.9, 6),
    { type: 'redcoin', at: [23, 8.9, -88.5] },
    ring(T.at(126, 1.5, 0.8), 1.8, 8),
    { type: 'sign', at: T.at(122, 5), yaw: T.yaw(122), text: 'Feder: drauflaufen und hoch hinaus!' },
    { type: 'decor', model: 'mushroom_redGroup', at: T.at(131, 5) },

    fallenLog(T, 141, -2),
    fallenLog(T, 145, 1.8),
    ...trailCoins(T, 138.5, 143.5, 5, -2, 1.6),
    ...trailCoins(T, 147, 157, 7, 1),
    { type: 'enemy', kind: 'huepfer', at: T.at(153, -1.5) },
    { type: 'redcoin', at: T.at(149, -3.2, 0.8) },
    { type: 'star', id: 'red', at: T.at(end - 12, 4, 1.2) },
    { type: 'crate', at: T.at(end - 10, -5), coins: 8 },
    ring(T.at(end - 5, 0, 0.8), 3, 12),
    { type: 'star', id: 'goal', at: T.at(end - 3, 0, 1.4) },
    { type: 'decor', model: 'rock_tallA', at: T.at(end - 1, 5.5), yaw: 0.6 },
    { type: 'decor', model: 'tree_oak', at: T.at(end - 2, -5.8) },
  ],
});
