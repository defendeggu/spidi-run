import { beforeAll, describe, expect, it } from 'vitest';
import type { EntityDef, LevelDef } from '../levelSchema';
import { LEVELS } from '../levels/index';
import { RouteMap } from '../levels/route';
import { initPhysics } from '../physics/world';
import { BTN, makeInput, NO_INPUT, type PlayerInput } from '../player/input';
import { EV } from '../player/player';
import { DEFAULT_ENEMY_TUNING, DEFAULT_TUNING, enemyTuningDefaults, pacedEnemies, tuningDefaults } from '../player/tuning';
import { GEV, Sim } from './sim';

beforeAll(() => initPhysics());

const T = DEFAULT_TUNING;

/** A 20 × 20 m island (top y = 0) above the abyss, more of them at `x`; Spidi starts in the middle facing −Z. */
function island(entities: EntityDef[] = [], more: number[] = []): LevelDef {
  return {
    id: 't', name: 't', world: 'wiese', kind: 'level', theme: 'meadow', spawn: [0, 0, 0], spawnYaw: 0, killY: -20,
    blocks: [0, ...more].map((x) => ['grass', x - 10, -1, -10, 0, { w: 20, d: 20 }]),
    entities,
  };
}

const make = (level: LevelDef, assist: boolean[]) => new Sim(level, assist.length, tuningDefaults(), enemyTuningDefaults(), assist);

/** Steps until `done`, returns all events of the players. */
function until(sim: Sim, inputs: () => PlayerInput[], done: () => boolean, max = 900) {
  const ev = sim.players.map(() => 0);
  let n = 0;
  while (!done() && n++ < max) {
    sim.step(inputs());
    sim.players.forEach((p, i) => (ev[i] |= p.events));
  }
  expect(n).toBeLessThan(max);
  return ev;
}

const north = makeInput(0, -1);

describe('assist mode', () => {
  it('gives 6 hearts, per player, also after a checkpoint and after losing all of them', () => {
    const sim = make(island([{ type: 'checkpoint', at: [0, 0, 0] }]), [true, false]);
    expect(sim.players.map((p) => p.health)).toEqual([12, 6]);
    for (const p of sim.players) p.health = 1;
    sim.step([]);
    expect(sim.players.map((p) => p.health)).toEqual([12, 6]);
    for (const p of sim.players) p.health = 0;
    sim.step([]);
    expect(sim.events & GEV.ko).toBeTruthy();
    expect(sim.players.map((p) => p.health)).toEqual([12, 6]);
    sim.dispose();
  });

  it('a bubble brings Spidi back out of the abyss without costing a heart', () => {
    const sim = make(island(), [true]);
    const p = sim.players[0];
    const ev = until(sim, () => [p.pos.z > -11 && p.mode !== 'bubble' ? north : NO_INPUT], () => !!(p.events & EV.bubblePop));
    expect(ev[0] & EV.bubble).toBeTruthy();
    expect(ev[0] & EV.respawn).toBeFalsy();
    until(sim, () => [NO_INPUT], () => p.grounded);
    expect(p.pos.y).toBeCloseTo(0, 1);
    expect(p.pos.z).toBeGreaterThan(-10);
    expect(p.health).toBe(T.assistMaxHealth);
    expect(sim.run.hits).toBe(1);
    sim.dispose();
  });

  it('without it a fall still costs a heart', () => {
    const sim = make(island(), [false]);
    const p = sim.players[0];
    const ev = until(sim, () => [north], () => !!(p.events & EV.respawn));
    expect(ev[0] & EV.bubble).toBeFalsy();
    expect(p.health).toBe(T.maxHealth - T.fallDamage);
    sim.dispose();
  });

  it('enemies are slower as soon as one player uses it', () => {
    const walked = (assist: boolean[]) => {
      const sim = make(island([{ type: 'enemy', kind: 'wackler', at: [8, 0, 8], path: [[8, 0, 8], [8, 0, 0]] }]), assist);
      for (let i = 0; i < 60; i++) sim.step([]);
      const d = Math.abs(sim.enemies[0].pos.z - 8);
      sim.dispose();
      return d;
    };
    const normal = walked([false, false]);
    expect(normal).toBeGreaterThan(0.5);
    expect(walked([false, true]) / normal).toBeCloseTo(T.assistEnemyPace, 1);
  });

  it('the pace changes speeds and pauses, but no ranges and sizes', () => {
    const e = pacedEnemies(DEFAULT_ENEMY_TUNING as never, 0.5);
    expect(e.shockwaveSpeed).toBe(DEFAULT_ENEMY_TUNING.shockwaveSpeed / 2);
    expect(e.bossDizzyMs[0]).toBe(DEFAULT_ENEMY_TUNING.bossDizzyMs[0] * 2);
    expect(e.chaseRange).toBe(DEFAULT_ENEMY_TUNING.chaseRange);
    expect(pacedEnemies(DEFAULT_ENEMY_TUNING as never, 1)).toEqual(DEFAULT_ENEMY_TUNING);
  });
});

describe('way to the goal', () => {
  it('leads from the spawn to the goal star in every level', () => {
    for (const l of Object.values(LEVELS)) {
      const star = (l.entities ?? []).find((e) => e.type === 'star' && (e.id === 'goal' || e.id === 'boss'));
      if (!star || star.type !== 'star') continue;
      const way = new RouteMap(l);
      let p = { x: l.spawn[0], y: l.spawn[1], z: l.spawn[2] };
      let n = 0;
      const at = () => Math.hypot(p.x - star.at[0], p.y - star.at[1], p.z - star.at[2]);
      while (at() > 0.01 && n++ < 200) {
        const q = way.next(p)!;
        // stands on the spring: it throws Spidi on
        if (Math.hypot(q.x - p.x, q.z - p.z) < 0.01 && Math.abs(q.y - p.y) < 0.01) break;
        p = q;
      }
      const onSpring = (l.entities ?? []).some((e) => e.type === 'spring' && Math.hypot(e.at[0] - p.x, e.at[2] - p.z) < 0.01);
      expect(at() < 0.01 || onSpring, `${l.id}: stuck at ${JSON.stringify(p)}`).toBe(true);
    }
  });

  /** acceptance of M4: a child manages the first level by just following the arrow */
  it('whoever follows the arrow and jumps when stuck finishes the first level', () => {
    const sim = make(LEVELS['w1-l4'], [true]);
    const p = sim.players[0];
    let jump = 0, last = { ...p.pos };
    for (let i = 0; i < 60 * 120 && !sim.run.finished; i++) {
      const g = sim.guide(0)!;
      const dx = g.x - p.pos.x, dz = g.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      if (i % 30 === 0) {
        if (Math.hypot(p.pos.x - last.x, p.pos.z - last.z) < 0.5) jump = 20;
        last = { ...p.pos };
      }
      sim.step([makeInput((dx / d) * 0.7, (dz / d) * 0.7, jump-- > 0 ? BTN.jump : 0)]);
    }
    expect(sim.run.finished, JSON.stringify(p.pos)).toBe(true);
    expect(p.health).toBeGreaterThan(0);
    sim.dispose();
  });

  it('points at the boss, then at his star', () => {
    const sim = make(LEVELS['w1-boss'], [true]);
    expect(sim.guide(0)).toEqual(sim.boss!.pos);
    sim.pickups.find((s) => s.star === 'boss')!.hidden = false;
    expect(sim.guide(0)).not.toEqual(sim.boss!.pos);
    sim.dispose();
  });
});

describe('co-op', () => {
  const far = [60];
  const call = makeInput(0, 0, BTN.lock);

  function twoIslands(assist = [false, false]) {
    const sim = make(island([{ type: 'coin', at: [30, 1, 0] }], far), assist);
    const [a, b] = sim.players;
    // player 1 is far ahead on the other island
    sim.teleport({ x: 60, y: 0.02, z: 0 });
    for (let i = 0; i < 10; i++) sim.step([]);
    return { sim, a, b };
  }

  it('the button carries a player in a bubble to the partner', () => {
    const { sim, a, b } = twoIslands();
    const ev = until(sim, () => [NO_INPUT, call], () => !!(b.events & EV.bubblePop));
    expect(ev[1] & EV.bubble).toBeTruthy();
    until(sim, () => [], () => b.grounded);
    expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeLessThan(0.5);
    expect(b.health).toBe(T.maxHealth);
    expect(sim.run.hits).toBe(0);
    sim.dispose();
  });

  it('also to a partner who runs on', () => {
    const { sim, a, b } = twoIslands();
    let i = 0;
    until(sim, () => [makeInput(Math.sin(++i / 40), Math.cos(i / 40)), call], () => !!(b.events & EV.bubblePop));
    until(sim, () => [], () => b.grounded);
    expect(b.pos.y).toBeCloseTo(0, 1);
    expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeLessThan(6);
    sim.dispose();
  });

  it('nothing hits or is collected inside the bubble', () => {
    const { sim, b } = twoIslands();
    until(sim, () => [NO_INPUT, call], () => b.mode === 'bubble');
    const coin = sim.pickups[0];
    until(sim, () => {
      if (b.mode === 'bubble') coin.pos = { ...b.pos };
      return [];
    }, () => b.mode !== 'bubble');
    expect(coin.taken).toBe(true); // right after the bubble, by the player who has just popped out
    expect(sim.run.coins).toBe(1);
    sim.dispose();
  });

  it('not to a partner close by, not alone, and not both at once', () => {
    const close = make(island(), [false, false]);
    close.step([NO_INPUT, call]);
    expect(close.players[1].mode).not.toBe('bubble');
    close.dispose();
    const solo = make(island(), [false]);
    solo.step([call]);
    expect(solo.players[0].mode).not.toBe('bubble');
    solo.dispose();
    const { sim, a, b } = twoIslands();
    sim.step([call, call]);
    expect([a.mode === 'bubble', b.mode === 'bubble']).toEqual([true, false]);
    sim.dispose();
  });

  it('coins and stars count for both, the goal ends the level for both', () => {
    const sim = make(island([{ type: 'coin', at: [1.2, 0.8, -3] }, { type: 'star', id: 'goal', at: [0, 1.2, -6] }]), [false, false]);
    until(sim, () => [north, north], () => sim.run.finished, 200);
    expect(sim.run.coins).toBe(1);
    expect(sim.run.stars).toEqual(['goal']);
    sim.dispose();
  });

  it('is deterministic', () => {
    const go = () => {
      const { sim } = twoIslands([true, false]);
      for (let i = 0; i < 400; i++) sim.step([north, i === 20 ? call : NO_INPUT]);
      const h = sim.hash();
      sim.dispose();
      return h;
    };
    expect(go()).toBe(go());
  });
});
