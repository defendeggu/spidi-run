import { beforeAll, describe, expect, it } from 'vitest';
import { defineLevel, entitiesOf, totalCoins, type LevelDef } from '../levelSchema';
import { RANKED } from '../leaderboard';
import { initPhysics } from '../physics/world';
import { Sim } from '../sim/sim';
import { LEVELS, WORLDS } from './index';
import { reachLevel } from './reach';
import { TEST_LEVEL } from './testLevel';
import { validateLevel } from './validate';

beforeAll(() => initPhysics());

const all = Object.values(LEVELS);

describe('level validation', () => {
  it.each(all.map((l) => [l.id, l] as const))('%s is valid', (_, level) => {
    expect(validateLevel(level)).toEqual([]);
  });

  it('every world has at least three levels and a boss level, ids are unique', () => {
    for (const w of WORLDS) {
      expect(w.levels.filter((l) => l.kind === 'level').length).toBeGreaterThanOrEqual(3);
      expect(w.levels.at(-1)!.kind).toBe('boss');
    }
    expect(new Set(all.map((l) => l.id)).size).toBe(all.length);
  });

  it('finds the typical mistakes', () => {
    const bad: LevelDef = defineLevel({
      id: 'Bad Id', name: 'x', world: 'wiese', kind: 'level', theme: 'meadow', spawn: [0, 5, 0], spawnYaw: 0, killY: 0.5,
      blocks: [['grass', 0, 0, 0, 0, { w: 4, d: 4 }], ['stone', 1, 0, 1], ['nope' as 'grass', 9, 0, 9]],
      entities: [{ type: 'star', id: 'goal', at: [1, 2, 1] }, { type: 'star', id: 'goal', at: [2, 2, 2] }, { type: 'redcoin', at: [1, 2, 1] }],
    });
    const errors = validateLevel(bad).join('\n');
    for (const part of ['ID', 'überlappen', 'unbekannt', 'doppelt', 'Münzen', 'rote Münzen', 'secret', 'festem Boden', 'killY']) expect(errors).toContain(part);
  });

  it('world levels have at least 100 coins and exactly 8 red coins', () => {
    for (const l of all.filter((l) => l.kind === 'level')) {
      expect(totalCoins(l), l.id).toBeGreaterThanOrEqual(100);
      expect(entitiesOf(l, 'redcoin'), l.id).toHaveLength(8);
    }
  });
});

describe('reachability', () => {
  it.each(all.filter((l) => l.kind === 'level' || l.kind === 'boss').map((l) => [l.id, l] as const))('%s: every star, red coin and checkpoint can be reached', (_, level) => {
    const r = reachLevel(level);
    expect(r.unreachable).toEqual([]);
    // boss levels: the fight itself is added by the leaderboard (bossMinMs)
    expect(r.minTimeMs).toBeGreaterThan(level.kind === 'boss' ? 1000 : 5000);
  });

  it('notices an island that is too far away', () => {
    const level = defineLevel({
      id: 'far', name: 'far', world: 'wiese', kind: 'test', theme: 'meadow', spawn: [0, 0, 0], spawnYaw: 0, killY: -10,
      blocks: [['grass', -2, -1, -2, 0, { w: 4, d: 4 }], ['grass', -2, -1, -12, 0, { w: 4, d: 4 }], ['grass', -2, 2, -8, 0, { w: 4, d: 4 }]],
      entities: [{ type: 'star', id: 'goal', at: [0, 1.2, -10] }, { type: 'star', id: 'secret', at: [0, 4.2, -6] }],
    });
    const r = reachLevel(level);
    // 6 m gap: too far; the block 3 m above the start: too high
    expect(r.unreachable).toHaveLength(2);
  });

  it('the leaderboard knows all levels and bosses with their minimum times', () => {
    expect(RANKED.levels.map((l) => l.id)).toEqual(['w1-l4', 'w1-l1', 'w1-l5', 'w1-l2', 'w1-l3', 'w6-l1', 'w6-l2', 'w6-l3']);
    expect(RANKED.bosses.map((l) => l.id)).toEqual(['w1-boss', 'w6-boss']);
    WORLDS.forEach((w, i) => {
      const of = [...RANKED.levels, ...RANKED.bosses].filter((r) => w.levels.some((l) => l.id === r.id));
      expect(RANKED.worlds[i].minTimeMs).toBe(of.reduce((s, l) => s + l.minTimeMs, 0));
    });
  });
});

describe('levels in the simulation', () => {
  it.each(all.map((l) => [l.id, l] as const))('%s: Spidi stands on the ground at the spawn and nothing falls through', (_, level) => {
    const sim = new Sim(level);
    for (let i = 0; i < 120; i++) sim.step([]);
    const p = sim.players[0];
    expect(p.grounded).toBe(true);
    expect(Math.abs(p.pos.y - level.spawn[1])).toBeLessThan(0.1);
    // enemies stand where they were put (hüpfer and schütze find their ground)
    for (const e of sim.enemies) expect(e.alive).toBe(true);
    sim.dispose();
  });

  it('the test level is still the old grey level', () => {
    expect(TEST_LEVEL.kind).toBe('test');
    expect(validateLevel(TEST_LEVEL)).toEqual([]);
  });
});
