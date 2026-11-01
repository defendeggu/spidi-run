import { defineLevel, type GreyBox, type MovingPlatformDef } from '../levelSchema';
import { DEG } from '../math';

/**
 * Grey test level of milestone M1 ("Testgelände"): stairs, gaps, ramps, walls and moving platforms,
 * one after the other along −Z. Top surfaces lie on whole metres or at 1.8 / 4.8 m.
 */

const boxes: GreyBox[] = [];
const platforms: MovingPlatformDef[] = [];

/** a block from x0..x1, y0..y1, z0..z1 */
function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, look: GreyBox['look'] = 'floor') {
  boxes.push({ at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0], look });
}

/** a ramp rising towards −Z by `rise` metres at `angle` degrees; its upper edge ends at zTop */
function ramp(x: number, width: number, zTop: number, yBottom: number, rise: number, angle: number) {
  const a = angle * DEG;
  const horiz = rise / Math.tan(a);
  const len = rise / Math.sin(a) + 0.6; // a little longer: both ends disappear in the neighbouring blocks
  const t = 0.4;
  // centre of the top surface, then half the thickness down along the surface normal (0, cos a, sin a)
  const mid = { y: yBottom + rise / 2, z: zTop + horiz / 2 };
  boxes.push({
    at: [x, mid.y - Math.cos(a) * (t / 2), mid.z - Math.sin(a) * (t / 2)],
    size: [width, t, len],
    rot: [angle, 0, 0],
    look: 'ramp',
  });
}

// --- A: start plaza (top y = 0) with pillars around which the camera has to find its way
block(-8, 8, -1, 0, -8, 8);
for (const [x, z] of [[-5, 4], [5, 4], [-5, -3], [5, -3]] as const) block(x - 0.4, x + 0.4, 0, 3, z - 0.4, z + 0.4, 'wall');

// --- B: stairs: 0.3 m steps (walk up) on the left, 0.6 m steps (jump) on the right
for (let i = 1; i <= 6; i++) block(-7, -1, 0, 0.3 * i, -8 - i, -8 - i + 1, 'step');
for (let i = 1; i <= 3; i++) block(1, 7, 0, 0.6 * i, -8 - 2 * i, -8 - 2 * i + 2, 'step');
block(-1, 1, 0, 1.8, -14, -8, 'wall');
block(-8, 8, 0.8, 1.8, -20, -14);

// --- C: islands with growing gaps (2, 3, 4 m), then 5 m to the plateau (a running jump or a dive)
block(-1.5, 1.5, 0.8, 1.8, -25, -22, 'accent');
block(-1.5, 1.5, 0.8, 1.8, -31, -28, 'accent');
block(-1.5, 1.5, 0.8, 1.8, -38, -35, 'accent');

// --- D: plateau (top 1.8) with a low wall and three ramps (20°, 40° = walkable, 55° = too steep)
block(-8, 8, 0.8, 1.8, -58, -43);
block(-8, 8, 1.8, 2.8, -46.5, -46, 'wall');
ramp(-5, 3, -58, 1.8, 3, 20);
ramp(0, 3, -58, 1.8, 3, 40);
ramp(5, 3, -58, 1.8, 3, 55);

// --- upper deck (top 4.8) with high walls behind and on the sides (camera collision)
block(-8, 8, 3.8, 4.8, -70, -58);
block(-8, 8, 4.8, 10.8, -71, -70, 'wall');
block(-9, -8, 4.8, 8.8, -70, -58, 'wall');
block(8, 9, 4.8, 8.8, -70, -62, 'wall');

// --- E: moving platform across the chasm to the goal island, a lift up to the tower
// the deck has an opening in its right wall: the platform starts there
block(8, 14, 3.8, 4.8, -62, -58);
platforms.push({ type: 'platform', size: [3, 0.5, 3], path: [[11, 4.55, -63.5], [11, 4.55, -80]], speed: 2.5, waitMs: 800 });
block(6, 16, 3.8, 4.8, -92, -82);
block(6, 9, 4.8, 9.8, -92, -89, 'accent');
platforms.push({ type: 'platform', size: [2, 0.5, 2], path: [[11, 4.55, -90.5], [11, 9.55, -90.5]], speed: 1.5, waitMs: 1000 });

export const TEST_LEVEL = defineLevel({
  id: 'test',
  name: 'Testgelände',
  world: 'test',
  kind: 'test',
  theme: 'grey',
  spawn: [0, 0, 5],
  spawnYaw: 0,
  killY: -12,
  boxes,
  entities: [
    ...platforms,
    { type: 'sign', at: [0, 0, 1], text: 'Treppe links: einfach hochlaufen. Rechts: hochspringen!' },
    { type: 'sign', at: [0, 1.8, -20.5], text: 'Lücken: Anlauf nehmen. Die letzte schaffst du mit Hechtsprung (Sprung + Rolle).' },
    { type: 'sign', at: [0, 1.8, -44], text: 'Rampen: 20° und 40° gehen, 55° ist zu steil.' },
    { type: 'sign', at: [11, 4.8, -59], text: 'Plattform: aufspringen und mitfahren.' },
  ],
});
