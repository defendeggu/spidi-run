import { beforeAll, describe, expect, it } from 'vitest';
import { entitiesOf } from './levelSchema';
import { HUB, hubFrom } from './levels/hub';
import { WORLDS } from './levels/index';
import { reachLevel } from './levels/reach';
import { initPhysics } from './physics/world';
import { makeInput } from './player/input';
import { countStars, hubFacts, isOpen, mergeProfiles, PROFILE_COLORS, sanitizeProfile, starsNeeded, type Profile } from './progress';
import { GEV, Sim } from './sim/sim';

beforeAll(() => initPhysics());

const base: Profile = { id: 'abcdefgh', name: 'Mia', color: PROFILE_COLORS[1], stars: {}, best: {}, figure: 'cow', assist: false, changed: 5 };

describe('profiles', () => {
  it('cleans what comes from outside', () => {
    const p = sanitizeProfile({
      ...base, name: '  <b>Mia</b> with a very long name', color: 'red', figure: '../x', changed: 1e20, extra: 'x',
      stars: { 'w1-l1': ['goal', 'goal', 'nope'], 'BAD ID': ['goal'], 'w1-l2': 'goal', 'w9-l9': ['red'] },
      best: { 'w1-l1': 61_234.4, 'w1-l2': -5, 'w1-l3': 'x' },
    }, 1000)!;
    expect(p.name).not.toMatch(/[<>]/);
    expect(p.name.length).toBeLessThanOrEqual(16);
    expect(p).toMatchObject({ color: PROFILE_COLORS[0], figure: 'ball', changed: 1000, best: { 'w1-l1': 61_234 } });
    expect(p.stars).toEqual({ 'w1-l1': ['goal'], 'w9-l9': ['red'] });
    expect(p).not.toHaveProperty('extra');
    for (const bad of [null, 'x', {}, { ...base, id: '../../etc' }, { ...base, name: '  ' }]) expect(sanitizeProfile(bad)).toBeNull();
  });

  it('merging never loses progress, and the newer settings win', () => {
    const a = { ...base, stars: { 'w1-l1': ['goal' as const] }, best: { 'w1-l1': 50_000, 'w1-l2': 9000 }, changed: 10, name: 'Neu' };
    const b = { ...base, stars: { 'w1-l1': ['red' as const], 'w1-l4': ['goal' as const] }, best: { 'w1-l1': 60_000 }, changed: 3 };
    for (const m of [mergeProfiles(a, b), mergeProfiles(b, a)]) {
      expect(m.stars).toEqual({ 'w1-l1': ['goal', 'red'], 'w1-l4': ['goal'] });
      expect(m.best).toEqual({ 'w1-l1': 50_000, 'w1-l2': 9000 });
      expect(m.name).toBe('Neu');
    }
  });

  it('counts only stars that exist', () => {
    expect(countStars({ 'w1-l1': ['goal', 'coins', 'boss'], 'w1-boss': ['boss', 'goal'], 'w9-l9': ['goal'] })).toBe(3);
  });

  it('tells the hub only what this version knows', () => {
    expect(hubFacts({ stars: { 'w1-l1': ['goal', 'coins'], 'w1-boss': ['boss', 'goal'], 'w9-l9': ['goal', 'boss'] } })).toEqual({ stars: 3, levels: 2, bosses: 1 });
    expect(hubFacts({ stars: {} })).toEqual({ stars: 0, levels: 0, bosses: 0 });
  });
});

describe('unlocking', () => {
  it('goal stars alone open one level after the other, the boss needs a few more', () => {
    const stars: Profile['stars'] = {};
    let possible = 0;
    for (const w of WORLDS) {
      expect(w.need).toHaveLength(w.levels.length);
      for (const l of w.levels) {
        if (l.kind === 'level') expect(isOpen(l.id, stars), l.id).toBe(true);
        else expect(starsNeeded(l.id)).toBeLessThanOrEqual(possible / 2);
        stars[l.id] = ['goal'];
        possible += 4;
        if (l.kind === 'boss') delete stars[l.id];
      }
    }
    expect(isOpen('w1-l1', {})).toBe(false);
    expect(isOpen('w1-boss', { 'w1-boss': ['boss'] })).toBe(true);
    expect(isOpen('nope', { 'w1-l1': ['goal'] })).toBe(false);
  });
});

describe('Burghof', () => {
  const open = (sim: Sim, ids: string[]) => sim.setPortals((to) => ({ open: ids.includes(to), done: false }));

  it('has one reachable portal for every level', () => {
    const to = entitiesOf(HUB, 'portal').flatMap((p) => p.to ?? []);
    expect([...to].sort()).toEqual(WORLDS.flatMap((w) => w.levels.map((l) => l.id)).sort());
    expect(reachLevel(HUB).unreachable).toEqual([]);
  });

  it('coming back Spidi stands in front of the portal and can walk into it again', () => {
    for (const id of WORLDS.flatMap((w) => w.levels.map((l) => l.id))) {
      const level = hubFrom(id);
      const sim = new Sim(level);
      open(sim, [id]);
      for (let i = 0; i < 30; i++) sim.step([]);
      expect(sim.run.portal, id).toBeNull();
      expect(sim.players[0].grounded).toBe(true);
      let ev = 0;
      for (let i = 0; i < 240 && !sim.run.portal; i++) {
        sim.step([makeInput(-Math.sin(level.spawnYaw), -Math.cos(level.spawnYaw))]);
        ev |= sim.events;
      }
      expect(sim.run.portal, id).toBe(id);
      expect(ev & GEV.portal).toBeTruthy();
      sim.dispose();
    }
  });

  it('a closed portal is a wall', () => {
    const level = hubFrom('w1-l1');
    const sim = new Sim(level);
    open(sim, []);
    for (let i = 0; i < 120; i++) sim.step([makeInput(0, -1)]);
    expect(sim.run.portal).toBeNull();
    expect(sim.players[0].pos.z).toBeGreaterThan(-20);
    sim.dispose();
  });

  it('the arrow leads to the first open level that is not done', () => {
    const sim = new Sim(HUB, 1, undefined, undefined, [true]);
    sim.setPortals((to) => ({ open: to !== 'w1-boss', done: to === 'w1-l4' }));
    expect(sim.guide(0)).toEqual(sim.portals.find((p) => p.to === 'w1-l1')!.pos);
    sim.setPortals(() => ({ open: true, done: true }));
    expect(sim.guide(0)).toBeNull();
    sim.dispose();
  });

  it('nobody loses a heart here', () => {
    const sim = new Sim(HUB);
    const p = sim.players[0], safe = { ...p.pos };
    sim.teleport({ x: 40, y: 0, z: 0 });
    p.safe = safe;
    for (let i = 0; i < 200; i++) sim.step([]);
    expect(sim.players[0].pos.y).toBeCloseTo(0, 1);
    expect(sim.players[0].health).toBe(6);
    sim.dispose();
  });
});
