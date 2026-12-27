import { beforeAll, describe, expect, it } from 'vitest';
import { bossHeight } from '../enemies/boss';
import type { EntityDef, LevelDef } from '../levelSchema';
import { initPhysics } from '../physics/world';
import { BTN, makeInput, NO_INPUT, type PlayerInput } from '../player/input';
import { EV, ticks } from '../player/player';
import { DEFAULT_ENEMY_TUNING, DEFAULT_TUNING } from '../player/tuning';
import { GEV, Sim } from './sim';

beforeAll(() => initPhysics());

/** A big flat meadow (top y = 0) with some entities; Spidi starts at the origin facing −Z. */
function level(entities: EntityDef[], kind: LevelDef['kind'] = 'level'): LevelDef {
  return {
    id: 't', name: 't', world: 'wiese', kind, theme: 'meadow', spawn: [0, 0, 0], spawnYaw: 0, killY: -20,
    blocks: [['grass', -40, -1, -40, 0, { w: 80, d: 80 }]],
    entities,
  };
}

function run(sim: Sim, n: number, input: PlayerInput | ((i: number) => PlayerInput) = NO_INPUT) {
  let events = 0, pev = 0;
  for (let i = 0; i < n; i++) {
    sim.step([typeof input === 'function' ? input(i) : input]);
    events |= sim.events;
    pev |= sim.players[0].events;
  }
  return { events, pev };
}

const fwd = (buttons = 0) => makeInput(0, -1, buttons);
const tap = (bit: number) => (i: number) => makeInput(0, 0, i === 0 ? bit : 0);

describe('collecting', () => {
  it('picks up coins on the way and heals half a heart every 10 coins', () => {
    const sim = new Sim(level([{ type: 'coin', at: [0, 0.8, -1], to: [0, 0.8, -10], count: 10 }]));
    sim.players[0].health = 3;
    const { events } = run(sim, 120, fwd());
    expect(sim.run.coins).toBe(10);
    expect(events & GEV.coin).toBeTruthy();
    expect(events & GEV.heal).toBeTruthy();
    expect(sim.players[0].health).toBe(4);
    sim.dispose();
  });

  it('100 coins give the coin star, 8 red coins reveal the red star', () => {
    const ents: EntityDef[] = [{ type: 'coin', at: [0, 0.8, -1], to: [0, 0.8, -30], count: 100 }, { type: 'star', id: 'red', at: [5, 1.2, 0] }];
    for (let i = 0; i < 8; i++) ents.push({ type: 'redcoin', at: [0, 0.8, -31 - i] });
    const sim = new Sim(level(ents));
    const red = sim.pickups.find((p) => p.star === 'red')!;
    expect(red.hidden).toBe(true);
    const { events } = run(sim, 360, fwd());
    expect(sim.run.coins).toBe(100);
    expect(sim.run.stars).toContain('coins');
    expect(sim.run.redCoins).toBe(8);
    expect(red.hidden).toBe(false);
    expect(events & GEV.redStar).toBeTruthy();
    expect(sim.run.finished).toBe(false);
    sim.dispose();
  });

  it('the goal star ends the level and stops the clock', () => {
    const sim = new Sim(level([{ type: 'star', id: 'goal', at: [0, 1.2, -6] }]));
    const { events } = run(sim, 120, fwd());
    expect(events & GEV.finish).toBeTruthy();
    expect(sim.run.finished).toBe(true);
    const ms = sim.runMs;
    run(sim, 60);
    expect(sim.runMs).toBe(ms);
    expect(ms).toBeGreaterThan(500);
    sim.dispose();
  });

  it('a heart heals one heart', () => {
    const sim = new Sim(level([{ type: 'heart', at: [0, 0.8, -2] }]));
    sim.players[0].health = 2;
    run(sim, 40, fwd());
    expect(sim.players[0].health).toBe(4);
    sim.dispose();
  });
});

describe('level objects', () => {
  it('a spring throws Spidi high up', () => {
    const sim = new Sim(level([{ type: 'spring', at: [0, 0, -2], power: 15 }]));
    let peak = 0;
    let pev = 0;
    // up to the top of the first jump only (falling back onto the spring throws again)
    for (let i = 0; i < 80; i++) {
      sim.step([i < 40 ? makeInput(0, -0.5) : NO_INPUT]);
      pev |= sim.players[0].events;
      peak = Math.max(peak, sim.players[0].pos.y);
    }
    expect(pev & EV.spring).toBeTruthy();
    // v² / 2g = 15² / 60 = 3.75 m
    expect(peak).toBeGreaterThan(3.4);
    expect(peak).toBeLessThan(4.1);
    sim.dispose();
  });

  it('a ground pound breaks a crate and gives its coins; walking against it does not', () => {
    const sim = new Sim(level([{ type: 'crate', at: [0, 0, -3], coins: 5 }]));
    run(sim, 60, fwd());
    expect(sim.crates[0].broken).toBe(false);
    expect(sim.players[0].pos.z).toBeGreaterThan(-3);
    // from above: put Spidi over the crate and stomp
    sim.teleport({ x: 0, y: 2.5, z: -3 });
    run(sim, 5);
    const { events } = run(sim, 60, tap(BTN.stomp));
    expect(events & GEV.crate).toBeTruthy();
    expect(sim.crates[0].broken).toBe(true);
    expect(sim.run.coins).toBe(5);
    sim.dispose();
  });

  it('the sword breaks a crate too', () => {
    const sim = new Sim(level([{ type: 'crate', at: [0, 0, -1.5] }]));
    run(sim, 10);
    run(sim, 20, tap(BTN.attack));
    expect(sim.crates[0].broken).toBe(true);
    sim.dispose();
  });

  it('a fall into the abyss costs a heart; without hearts Spidi starts again at the checkpoint', () => {
    const lvl = level([{ type: 'checkpoint', at: [0, 0, -4] }]);
    lvl.blocks = [['grass', -3, -1, -8, 0, { w: 6, d: 10 }]];
    const sim = new Sim(lvl);
    run(sim, 40, fwd());
    expect(sim.run.checkpoint).toBe(0);
    const p = sim.players[0];
    p.health = 2;
    // run off the far edge
    const { pev, events } = run(sim, 240, (i) => (i < 60 ? fwd() : NO_INPUT));
    expect(pev & EV.respawn).toBeTruthy();
    expect(events & GEV.ko).toBeTruthy();
    expect(p.health).toBe(DEFAULT_TUNING.maxHealth);
    expect(Math.hypot(p.pos.x, p.pos.z + 4)).toBeLessThan(0.1);
    expect(sim.run.hits).toBe(1);
    sim.dispose();
  });
});

describe('enemies', () => {
  const wackler = (z = -6): EntityDef => ({ type: 'enemy', kind: 'wackler', at: [0, 0, z], path: [[0, 0, z], [0, 0, z - 0.1]] });

  it('a Wackler patrols back and forth along its path', () => {
    const sim = new Sim(level([{ type: 'enemy', kind: 'wackler', at: [10, 0, 0], path: [[10, 0, 0], [10, 0, -4]] }]));
    let minZ = 0, maxZ = -4;
    for (let i = 0; i < 600; i++) {
      sim.step([]);
      minZ = Math.min(minZ, sim.enemies[0].pos.z);
      maxZ = Math.max(maxZ, sim.enemies[0].pos.z);
    }
    expect(minZ).toBeCloseTo(-4, 1);
    expect(maxZ).toBeCloseTo(0, 1);
    sim.dispose();
  });

  it('touching a Wackler from the side hurts: knockback, one heart less, blinking', () => {
    const sim = new Sim(level([wackler(-3)]));
    const { pev } = run(sim, 60, fwd());
    const p = sim.players[0];
    expect(pev & EV.hurt).toBeTruthy();
    expect(p.health).toBe(DEFAULT_TUNING.maxHealth - DEFAULT_TUNING.hitDamage);
    expect(sim.run.hits).toBe(1);
    // still invulnerable a moment later: no second hit
    run(sim, 30, fwd());
    expect(p.health).toBe(DEFAULT_TUNING.maxHealth - DEFAULT_TUNING.hitDamage);
    sim.dispose();
  });

  it('jumping on a Wackler defeats it and bounces Spidi up', () => {
    const sim = new Sim(level([wackler(-6)]));
    sim.teleport({ x: 0, y: 3, z: -6 });
    const { events, pev } = run(sim, 60);
    expect(events & GEV.enemyDown).toBeTruthy();
    expect(pev & EV.bounce).toBeTruthy();
    expect(sim.players[0].health).toBe(DEFAULT_TUNING.maxHealth);
    run(sim, 60);
    expect(sim.enemies[0].alive).toBe(false);
    sim.dispose();
  });

  it('jumping on a Stachler hurts; the sword defeats it', () => {
    const stachler: EntityDef = { type: 'enemy', kind: 'stachler', at: [0, 0, -6], path: [[0, 0, -6], [0, 0, -6.1]] };
    const a = new Sim(level([stachler]));
    a.teleport({ x: 0, y: 3, z: -6 });
    const r = run(a, 60);
    expect(r.pev & EV.hurt).toBeTruthy();
    expect(a.enemies[0].mode).not.toBe('dead');
    a.dispose();

    const b = new Sim(level([{ ...stachler, at: [0, 0, -1.4], path: [[0, 0, -1.4], [0, 0, -1.5]] }]));
    const s = run(b, 20, tap(BTN.attack));
    expect(s.events & GEV.enemyDown).toBeTruthy();
    expect(b.players[0].health).toBe(DEFAULT_TUNING.maxHealth);
    b.dispose();
  });

  it('the spin attack hits enemies all around', () => {
    const ents: EntityDef[] = [-1, 1].flatMap((x) => [{ type: 'enemy', kind: 'stachler', at: [x * 1.6, 0, 0.6], path: [[x * 1.6, 0, 0.6], [x * 1.6, 0, 0.7]] } as EntityDef]);
    const sim = new Sim(level(ents));
    const hold = ticks(DEFAULT_TUNING.spinChargeMs) + 5;
    const { pev } = run(sim, hold + 30, (i) => makeInput(0, 0, i < hold ? BTN.attack : 0));
    expect(pev & EV.spin).toBeTruthy();
    expect(sim.enemies.every((e) => e.mode === 'dead' || !e.alive)).toBe(true);
    sim.dispose();
  });

  it('a Hüpfer jumps towards Spidi, the sword only stuns it', () => {
    const sim = new Sim(level([{ type: 'enemy', kind: 'huepfer', at: [0, 0, -7] }]));
    const e = sim.enemies[0];
    let highest = 0;
    for (let i = 0; i < 100; i++) {
      sim.step([]);
      highest = Math.max(highest, e.pos.y);
    }
    expect(highest).toBeGreaterThan(1);
    expect(e.pos.z).toBeGreaterThan(-6);
    sim.dispose();

    const b = new Sim(level([{ type: 'enemy', kind: 'huepfer', at: [0, 0, -1.4] }]));
    run(b, 20, tap(BTN.attack));
    expect(b.enemies[0].mode).toBe('stun');
    b.dispose();
  });

  it('a Schütze shoots; the shield sends the shot back and defeats it', () => {
    const shooter: EntityDef = { type: 'enemy', kind: 'schuetze', at: [0, 0, -8] };
    const open = new Sim(level([shooter]));
    const a = run(open, 300);
    expect(a.events & GEV.shoot).toBeTruthy();
    expect(open.players[0].health).toBeLessThan(DEFAULT_TUNING.maxHealth);
    open.dispose();

    const shielded = new Sim(level([shooter]));
    const b = run(shielded, 300, makeInput(0, 0, BTN.item));
    expect(shielded.players[0].shield).toBe(true);
    expect(b.events & GEV.reflect).toBeTruthy();
    expect(b.events & GEV.enemyDown).toBeTruthy();
    expect(shielded.players[0].health).toBe(DEFAULT_TUNING.maxHealth);
    shielded.dispose();
  });

  it('enemy state is deterministic', () => {
    const ents: EntityDef[] = [wackler(-6), { type: 'enemy', kind: 'huepfer', at: [4, 0, -6] }, { type: 'enemy', kind: 'schuetze', at: [-6, 0, -10] }];
    const go = () => {
      const sim = new Sim(level(ents));
      run(sim, 600, (i) => makeInput(Math.sin(i / 30), -0.6, i % 40 === 0 ? BTN.jump : i % 55 === 0 ? BTN.attack : 0));
      const h = sim.hash();
      sim.dispose();
      return h;
    };
    expect(go()).toBe(go());
  });
});

describe('Bagger', () => {
  const pit = (): LevelDef => level([{ type: 'boss', kind: 'bagger', at: [0, 0, -10], arena: 12 }, { type: 'star', id: 'boss', at: [0, 1.2, -10] }], 'boss');
  const until = (sim: Sim, mode: string) => {
    for (let i = 0; i < 60 * 20 && sim.boss!.mode !== mode; i++) sim.step([]);
    expect(sim.boss!.mode).toBe(mode);
  };

  it('charges straight ahead until the wall stops him, then he is stuck', () => {
    const sim = new Sim(pit());
    sim.invincible = true;
    const b = sim.boss!;
    until(sim, 'charge');
    const yaw = b.yaw, from = { ...b.pos };
    // Spidi steps aside: the digger does not follow
    sim.teleport({ x: b.pos.x + Math.cos(yaw) * 6, y: 0, z: b.pos.z - Math.sin(yaw) * 6 });
    until(sim, 'dizzy');
    expect(b.yaw).toBe(yaw);
    expect(Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z)).toBeCloseTo(12 - 2.5, 1);
    expect(Math.hypot(b.pos.x - from.x, b.pos.z - from.z)).toBeGreaterThan(1);
    sim.dispose();
  });

  it('a charge hurts whoever stands in the way', () => {
    const sim = new Sim(pit());
    const b = sim.boss!, p = sim.players[0];
    until(sim, 'charge');
    p.invuln = 0;
    const before = p.health;
    sim.teleport({ x: b.pos.x - Math.sin(b.yaw) * 2.6, y: 0, z: b.pos.z - Math.cos(b.yaw) * 2.6 });
    for (let i = 0; i < 20; i++) sim.step([]);
    expect(p.health).toBeLessThan(before);
    sim.dispose();
  });

  it('three pounds beat him; from phase 2 on his shovel sends shockwaves', () => {
    const sim = new Sim(pit());
    sim.invincible = true;
    const b = sim.boss!, waves: number[] = [];
    for (let ph = 0; ph < 3; ph++) {
      let n = 0;
      for (let i = 0; i < 60 * 25; i++) {
        sim.step([]);
        if (sim.boss!.mode === 'dizzy') break;
        if (sim.events & GEV.slam) n++;
      }
      waves.push(n);
      sim.teleport({ x: b.pos.x, y: b.pos.y + bossHeight(b) + 1.2, z: b.pos.z });
      for (let i = 0; i < 60; i++) sim.step([makeInput(0, 0, i === 2 ? BTN.stomp : 0)]);
      expect(b.hp).toBe(2 - ph);
    }
    expect(waves).toEqual([0, 1, 2]);
    expect(b.mode).toBe('defeated');
    expect(sim.enemies).toHaveLength(0);
    sim.dispose();
  });
});

describe('König Wackler', () => {
  const arena = (): LevelDef => level([{ type: 'boss', kind: 'koenig-wackler', at: [0, 0, -10], arena: 11 }, { type: 'star', id: 'boss', at: [0, 1.2, -10] }], 'boss');

  /** waits until he sits dazed, then ground-pounds onto his head */
  function poundWhenDizzy(sim: Sim) {
    const b = sim.boss!;
    for (let i = 0; i < 60 * 20 && b.mode !== 'dizzy'; i++) sim.step([]);
    expect(b.mode).toBe('dizzy');
    sim.teleport({ x: b.pos.x, y: b.pos.y + bossHeight(b) + 1.2, z: b.pos.z });
    let events = 0;
    // Spidi is in the air from the second tick on, then the stomp counts
    for (let i = 0; i < 60; i++) {
      sim.step([makeInput(0, 0, i === 2 ? BTN.stomp : 0)]);
      events |= sim.events;
    }
    return events;
  }

  it('can be beaten in three phases with ground pounds while he is dazed', () => {
    const sim = new Sim(arena());
    sim.invincible = true;
    const b = sim.boss!;
    expect(b.hp).toBe(3);
    expect(poundWhenDizzy(sim) & GEV.bossHit).toBeTruthy();
    expect(b.hp).toBe(2);
    expect(poundWhenDizzy(sim) & GEV.bossHit).toBeTruthy();
    expect(b.hp).toBe(1);
    // phase 2 called two Wacklers
    expect(sim.enemies.length).toBe(2);
    const last = poundWhenDizzy(sim);
    expect(last & GEV.bossDown).toBeTruthy();
    expect(b.mode).toBe('defeated');
    expect(sim.enemies.every((e) => e.mode === 'dead' || !e.alive)).toBe(true);
    const star = sim.pickups.find((p) => p.star === 'boss')!;
    expect(star.hidden).toBe(false);
    sim.teleport({ x: star.pos.x, y: 0, z: star.pos.z });
    sim.step([]);
    expect(sim.run.finished).toBe(true);
    sim.dispose();
  });

  it('a ground pound does nothing while he is not dazed', () => {
    const sim = new Sim(arena());
    sim.invincible = true;
    const b = sim.boss!;
    for (let i = 0; i < 30; i++) sim.step([]);
    expect(b.mode).toBe('walk');
    sim.teleport({ x: b.pos.x, y: b.pos.y + bossHeight(b) + 1.2, z: b.pos.z });
    for (let i = 0; i < 60; i++) sim.step([makeInput(0, 0, i === 2 ? BTN.stomp : 0)]);
    expect(b.hp).toBe(3);
    sim.dispose();
  });

  it('his shockwave hurts Spidi on the ground; jumping over it does not', () => {
    const slam = (jump: boolean) => {
      const sim = new Sim(arena());
      const b = sim.boss!;
      const p = sim.players[0];
      // wait for the first slam
      for (let i = 0; i < 60 * 10 && !(sim.events & GEV.slam); i++) sim.step([]);
      expect(sim.events & GEV.slam).toBeTruthy();
      // Spidi stands 6 m away from where he landed
      sim.teleport({ x: b.pos.x + 6, y: 0, z: b.pos.z });
      // he may have hit Spidi on his way: no blinking now
      p.invuln = 0;
      p.health = DEFAULT_TUNING.maxHealth;
      const hpBefore = p.health;
      const arrive = Math.round(((6 - 1.5 - 0.3) / DEFAULT_ENEMY_TUNING.shockwaveSpeed) * 60);
      for (let i = 0; i < 90; i++) sim.step([makeInput(0, 0, jump && i >= arrive - 14 && i < arrive + 6 ? BTN.jump : 0)]);
      const lost = hpBefore - p.health;
      sim.dispose();
      return lost;
    };
    expect(slam(false)).toBe(DEFAULT_TUNING.hitDamage);
    expect(slam(true)).toBe(0);
  });
});
