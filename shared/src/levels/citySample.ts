import { buildingPlan } from '../city/buildingPlans';
import { defineLevel, type EntityDef, type Rot } from '../levelSchema';
import { coins, slab } from './build';

/**
 * Sample street of the Spidi town (the world itself is still to come): shows the buildings and passers-by
 * taken over from Spidi Race and tries out their collision. Opened from the level list with `?debug=1` or
 * with `?view=stadt`.
 */

/** half the width of the street, and of the pavement beside it */
const ROAD = 6, WALK = 4, FRONT = ROAD + WALK;
const START = 12;

/** Buildings side by side along −Z, their fronts at the pavement. */
function row(models: string[], side: 1 | -1): { list: EntityDef[]; end: number; centre: (model: string) => [number, number] } {
  const list: EntityDef[] = [], at = new Map<string, [number, number]>(), rot: Rot = side < 0 ? 1 : 3;
  let z = START;
  models.forEach((model, i) => {
    const p = buildingPlan(model)!, w = p.w * p.unit, d = p.d * p.unit, x = side * (FRONT + 0.6 + d / 2);
    at.set(model, [x, z - w / 2]);
    list.push({ type: 'building', model, at: [x, 0, z - w / 2], rot, variant: i * 3 + (side < 0 ? 1 : 4) });
    z -= w + 2.5;
  });
  return { list, end: z, centre: (m) => at.get(m)! };
}

const west = row(['building-type-a', 'building-type-p', 'building-type-b', 'building-type-r', 'building-type-u', 'tpl-fantasy-3x2x2', 'tpl-fantasy-1x2x3', 'tpl-fantasy-2x2x2'], -1);
const east = row(['building-a', 'building-c', 'building-type-q', 'tpl-retro-3x2x3', 'building-type-f', 'building-type-d', 'building-j'], 1);
const END = Math.min(west.end, east.end) - 4;
const [cubeX, cubeZ] = west.centre('building-type-p');
/** the pavements, 2 m in front of the houses */
const PAVE = FRONT - 1.8;

export const CITY_SAMPLE = defineLevel({
  id: 'stadt',
  name: 'Musterstrasse',
  world: 'stadt',
  kind: 'test',
  theme: 'stadt',
  spawn: [0, 0, START + 4],
  spawnYaw: 0,
  killY: -14,
  blocks: [
    slab('stone', -FRONT, FRONT, END, START + 12, 0, 3),
    slab('grass', -40, -FRONT, END, START + 12, 0, 3),
    slab('grass', FRONT, 46, END, START + 12, 0, 3),
    slab('stone', -40, 46, END - 46, END, 0, 3),
  ],
  entities: [
    ...west.list,
    ...east.list,
    { type: 'building', model: 'tpl-church-4x8x3', at: [-14, 0, END - 22], rot: 0, variant: 0 },
    { type: 'building', model: 'building-skyscraper-b', at: [20, 0, END - 20], rot: 0, variant: 2 },
    // up to the flat roof of the modern cube
    { type: 'spring', at: [-FRONT + 1.6, 0, cubeZ], power: 21 },
    coins([cubeX, 6.6, cubeZ - 2.5], [cubeX, 6.6, cubeZ + 2.5], 5),
    { type: 'sign', at: [2.5, 0, START + 1], text: 'Musterstrasse: Häuser und Passanten aus Spidi Race.' },
    { type: 'sign', at: [-4.5, 0, cubeZ + 4], text: 'Die Feder bringt dich aufs Flachdach.', yaw: 0 },
    { type: 'walker', kind: 'adult', look: 4, path: [[-PAVE, 0, 10], [-PAVE, 0, -24]] },
    { type: 'walker', kind: 'adult', look: 7, path: [[PAVE, 0, 6], [PAVE, 0, -40]] },
    { type: 'walker', kind: 'dog', look: 12, path: [[4.5, 0, 9], [4.5, 0, -60]] },
    { type: 'walker', kind: 'pram', look: 16, path: [[-4, 0, -6], [-4, 0, -50]] },
    { type: 'walker', kind: 'child', look: 3, loop: true, path: [[-2, 0, -14], [2, 0, -18], [1, 0, -25], [-3, 0, -22]] },
    { type: 'walker', kind: 'child', look: 8, loop: true, path: [[3, 0, -30], [-1, 0, -33], [0, 0, -40], [3.5, 0, -37]] },
    { type: 'walker', kind: 'police', look: 5, path: [[2, 0, 2], [2, 0, -70]], speed: 1.1 },
    { type: 'walker', kind: 'firefighter', look: 9, path: [[-2.5, 0, -44], [3, 0, -52]] },
    { type: 'walker', kind: 'doctor', look: 14, path: [[-PAVE, 0, -46], [-PAVE, 0, -72]] },
    { type: 'walker', kind: 'adult', look: 21, path: [[PAVE, 0, -50], [PAVE, 0, -76]], speed: 1.5 },
  ],
});
