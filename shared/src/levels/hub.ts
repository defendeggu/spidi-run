import { defineLevel, type BlockPlacement, type EntityDef, type LevelDef, type V3 } from '../levelSchema';
import { coins, ramp, ring, slab, tower } from './build';
import { PORTAL_HEIGHT, PORTAL_WIDTH } from './portal';

/**
 * The Burghof (concept 4): a walled castle yard with a portal for every level: the meadow in the north, the town in the west. Nothing can
 * happen to Spidi here, it is the place to try out the controls.
 */

const PILLAR = 0.8;

/** Pillars and lintel of a portal at the foot of its opening; it stands along X or along Z. */
function arch([x, y, z]: V3, along: 'x' | 'z'): BlockPlacement[] {
  const w = PORTAL_WIDTH / 2, p = PILLAR, h = PORTAL_HEIGHT;
  const box = (a0: number, a1: number, y0: number, y1: number): BlockPlacement =>
    along === 'x' ? slab('stone', x + a0, x + a1, z - p / 2, z + p / 2, y1, y1 - y0) : slab('stone', x - p / 2, x + p / 2, z + a0, z + a1, y1, y1 - y0);
  return [box(-w - p, -w, y, y + h), box(w, w + p, y, y + h), box(-w - p, w + p, y + h, y + h + p)];
}

/** a market stall: counter, and a roof on posts (its cloth is only drawn) */
const stall = (x: number, z: number): BlockPlacement[] => [slab('wood', x - 1.4, x + 1.4, z - 0.6, z + 0.6, 1, 1), slab('wood', x - 1.6, x + 1.6, z - 0.9, z + 0.9, 2.8, 0.2)];

export const FOUNTAIN: V3 = [0, 0, 0];
/** foot of the market stalls */
export const STALLS: V3[] = [[13, 0, 12], [18.5, 0, 12], [13, 0, 19]];
/** corner towers: centre of the foot, height, diameter */
export const TOWERS: { at: V3; h: number; d: number }[] = [[-28, -26], [28, -26], [-28, 26], [28, 26]].map(([x, z]) => ({ at: [x, 0, z], h: 8.5, d: 6 }));

const north = [['w1-l4', -18], ['w1-l1', -9], ['w1-l5', 0], ['w1-l2', 9], ['w1-l3', 18]] as const;
const west = [['w6-l1', -12], ['w6-l2', -5.5], ['w6-l3', 1], ['w6-boss', 7.5]] as const;
const portals: { to: string | null; at: V3; yaw: number }[] = [
  ...north.map(([to, x]) => ({ to, at: [x, 0, -20] as V3, yaw: Math.PI })),
  // the boss sits enthroned in the east, the Spidi town lies in the west
  { to: 'w1-boss', at: [22, 2, 0], yaw: Math.PI / 2 },
  ...west.map(([to, z]) => ({ to, at: [-23, 0, z] as V3, yaw: -Math.PI / 2 })),
];

const sign = (at: V3, text: string, yaw = 0): EntityDef => ({ type: 'sign', at, text, yaw });

export const HUB: LevelDef = defineLevel({
  id: 'hub',
  name: 'Burghof',
  world: 'hub',
  kind: 'hub',
  theme: 'burg',
  spawn: [0, 0, 15],
  spawnYaw: 0,
  killY: -14,

  blocks: [
    // ground: a paved road to the terrace with the portals, lawns on both sides
    slab('stone', -31, 31, -29, -14, 0, 3),
    slab('stone', -7, 7, -14, 29, 0, 3),
    slab('grass', -31, -7, -14, 29, 0, 3),
    slab('grass', 7, 31, -14, 29, 0, 3),
    // walls and towers
    slab('stone', -25, 25, -26, -24, 5, 5),
    slab('stone', -25, 25, 24, 26, 5, 5),
    slab('stone', -29, -27, -23, 23, 5, 5),
    slab('stone', 27, 29, -23, 23, 5, 5),
    ...TOWERS.map((t) => tower(t.at[0], t.at[2], 0, t.h, t.d)),
    // fountain
    tower(FOUNTAIN[0], FOUNTAIN[2], 0, 0.6, 4.6),
    tower(FOUNTAIN[0], FOUNTAIN[2], 0.6, 2.1, 0.8),
    ...portals.flatMap((p) => arch(p.at, Math.abs(Math.sin(p.yaw)) > 0.5 ? 'z' : 'x')),
    // the hill of the boss portal
    slab('stone', 18, 27, -5, 5, 2, 2),
    ramp('stone-ramp', 13, 18, -2.5, 2.5, 0, 2, 3),
    ...STALLS.flatMap(([x, , z]) => stall(x, z)),
    // climbing corner
    slab('stone', -24, -20, 12, 16, 1, 1),
    slab('stone', -24, -20, 16, 20, 2, 2),
    slab('wood', -17, -14, 17, 20, 3, 0.4),
  ],

  entities: [
    ...portals.map((p): EntityDef => ({ type: 'portal', ...p })),
    sign([3.4, 0, 11], 'Willkommen im Burghof! Lauf durch ein leuchtendes Portal.'),
    sign([-3.4, 0, 11], 'Hinten bei den Portalen: Jedes öffnet sich, wenn du genug Sterne hast.'),
    sign([-10, 0, 12], 'Springen: Leertaste / ✕ / A. Halten = höher!'),
    sign([-10, 0, 5], 'Kisten: springen und in der Luft stampfen (Q / L2 / LT).'),
    sign([10, 0, 8], 'Dreimal hintereinander springen: Der dritte Sprung ist am höchsten.'),
    sign([12, 0, -4.5], 'Hier wartet König Wackler.'),
    sign([-12.5, 0, -2.2], 'Links geht es in die Spidi-Stadt: Dächer, Baustelle und Hafen.'),
    { type: 'crate', at: [-13, 0, 3] },
    { type: 'crate', at: [-14.5, 0, 4.5] },
    { type: 'spring', at: [-12, 0, 21] },
    ring([0, 0.8, 0], 4, 12),
    coins([-22, 1.8, 14], [-22, 2.8, 18], 3),
    coins([-16.5, 3.8, 18.5], [-14.5, 3.8, 18.5], 3),
    { type: 'decor', model: 'tree_oak', at: [-12, 0, 9.5] },
    { type: 'decor', model: 'tree_default', at: [-11, 0, -10] },
    { type: 'decor', model: 'tree_fat', at: [13.5, 0, -8] },
    { type: 'decor', model: 'tree_oak', at: [23, 0, 18], yaw: 2 },
    { type: 'decor', model: 'tree_pineDefaultA', at: [23, 0, -10] },
    { type: 'decor', model: 'tree_default', at: [-9, 0, 21], yaw: 1 },
    { type: 'decor', model: 'plant_bushLarge', at: [-8.5, 0, -5] },
    { type: 'decor', model: 'plant_bushLarge', at: [8.5, 0, 3] },
    { type: 'decor', model: 'plant_bushLarge', at: [21, 0, 8] },
    { type: 'decor', model: 'mushroom_redGroup', at: [-18.5, 0, 11] },
  ],
});

/** Distance to the portal when coming back: the camera looks at it and its neighbours; the boss portal is seen from the foot of its hill. */
const BACK = 7.5, BACK_BOSS = 11;

/** The Burghof with the start in front of the portal of a level, facing it (coming back from there). */
export function hubFrom(levelId?: string): LevelDef {
  const p = portals.find((q) => q.to && q.to === levelId);
  if (!p) return HUB;
  const hill = p.at[1] > 0;
  const out = hill ? BACK_BOSS : BACK;
  return { ...HUB, spawn: [p.at[0] - Math.sin(p.yaw) * out, 0, p.at[2] - Math.cos(p.yaw) * out], spawnYaw: p.yaw + Math.PI };
}
