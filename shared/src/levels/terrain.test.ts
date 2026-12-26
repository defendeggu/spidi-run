import { beforeAll, describe, expect, it } from 'vitest';
import { defineLevel } from '../levelSchema';
import { initPhysics } from '../physics/world';
import { BTN, makeInput } from '../player/input';
import { Sim } from '../sim/sim';
import { LEVELS } from './index';
import { buildTerrain, terrainOf } from './terrain';

beforeAll(() => initPhysics());

const bend = defineLevel({
  id: 'bend', name: 'bend', world: 'wiese', kind: 'test', theme: 'alp', spawn: [0, 0, 0], spawnYaw: 0, killY: -20,
  terrain: { trails: [[[0, 0, 2], [0, 0, -12], [10, 2, -26], [26, 3, -30]]] },
});

describe('terrain', () => {
  it('is flat across the trail and rises steeply beside it', () => {
    const t = buildTerrain(bend.terrain!);
    expect(Math.abs(t.at(6)[1])).toBeLessThan(0.2);
    expect(Math.abs(t.at(6, 3)[1] - t.at(6)[1])).toBeLessThan(0.1);
    expect(t.at(6, 7)[1]).toBeGreaterThan(1.5);
    expect(t.edge(...([t.at(6)[0], t.at(6)[2]] as const))).toBeCloseTo(-4, 0);
  });

  it('the physics stands exactly on the height function', () => {
    const sim = new Sim(bend);
    const t = terrainOf(bend)!;
    for (const s of [3, 12, 20, 30]) {
      const p = t.at(s, 1);
      expect(p[1] + 3 - sim.groundDistance({ x: p[0], y: p[1] + 3, z: p[2] }, 10)!).toBeCloseTo(p[1], 3);
    }
    sim.dispose();
  });

  it('the invisible wall stops no rays (camera)', () => {
    const sim = new Sim(bend);
    // 12 m above the trail there are no hills, only the wall
    expect(sim.rayDistance({ x: 0, y: 12, z: -6 }, { x: 1, y: 0, z: 0 }, 30)).toBeNull();
    sim.dispose();
  });

  /** Runs at the border in a new direction every second, with jumps, dives and rolls. */
  const escape = (id: string, seed: number, seconds: number) => {
    const level = LEVELS[id];
    const t = terrainOf(level)!;
    const sim = new Sim(level);
    sim.invincible = true;
    let r = seed;
    const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    let worst = -Infinity, dir = 0, buttons = 0;
    for (let i = 0; i < seconds * 60; i++) {
      // somewhere else every ten seconds
      if (i % 600 === 0) {
        const p = t.at(rnd() * t.length(), 0, 0.5);
        sim.teleport({ x: p[0], y: p[1], z: p[2] });
      }
      if (i % 60 === 0) dir = rnd() * Math.PI * 2;
      if (i % 8 === 0) buttons = rnd() < 0.5 ? BTN.jump : rnd() < 0.2 ? BTN.roll : 0;
      sim.step([makeInput(Math.sin(dir), Math.cos(dir), buttons)]);
      const p = sim.players[0].pos;
      worst = Math.max(worst, t.edge(p.x, p.z));
      expect(p.y).toBeGreaterThan(t.height(p.x, p.z) - 0.3);
    }
    const hits = sim.run.hits;
    sim.dispose();
    return { worst, hits };
  };

  it.each(['w1-l4', 'w1-l5'])('%s: nobody leaves the trail or falls, whatever he does', (id) => {
    const r = escape(id, 7, 120);
    expect(r.worst).toBeLessThan(0.6);
    expect(r.hits).toBe(0);
  }, 30_000);
});
