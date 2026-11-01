import { beforeAll, describe, expect, it } from 'vitest';
import { entitiesOf } from '../levelSchema';
import { TEST_LEVEL } from '../levels/testLevel';
import { initPhysics } from '../physics/world';
import { BTN, makeInput, type PlayerInput } from '../player/input';
import { tuningDefaults } from '../player/tuning';
import { Sim } from './sim';

beforeAll(() => initPhysics());

/** Reproducible pseudo-random inputs: running around, jumping, rolling, stomping. */
function script(seed: number, n: number): PlayerInput[] {
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const out: PlayerInput[] = [];
  let dir = 0, buttons = 0;
  for (let i = 0; i < n; i++) {
    if (i % 20 === 0) dir = rnd() * Math.PI * 2;
    if (i % 7 === 0) buttons = rnd() < 0.4 ? BTN.jump : rnd() < 0.1 ? BTN.roll : rnd() < 0.05 ? BTN.stomp : 0;
    out.push(makeInput(Math.sin(dir), -Math.abs(Math.cos(dir)), buttons));
  }
  return out;
}

function runScript(inputs: PlayerInput[], players = 1) {
  const sim = new Sim(TEST_LEVEL, players);
  for (const i of inputs) sim.step(Array.from({ length: players }, () => i));
  const h = sim.hash();
  sim.dispose();
  return h;
}

describe('determinism', () => {
  it('the same inputs give the same final state', () => {
    const inputs = script(42, 1200);
    expect(runScript(inputs)).toBe(runScript(inputs));
    expect(runScript(inputs, 2)).toBe(runScript(inputs, 2));
  });

  it('different inputs give a different state', () => {
    expect(runScript(script(1, 600))).not.toBe(runScript(script(2, 600)));
  });

  it('the tuning is part of the simulation', () => {
    const inputs = script(7, 300);
    const a = new Sim(TEST_LEVEL);
    const t = tuningDefaults();
    t.jumpHeight = 3;
    const b = new Sim(TEST_LEVEL, 1, t);
    for (const i of inputs) {
      a.step([i]);
      b.step([i]);
    }
    expect(a.hash()).not.toBe(b.hash());
  });

  /**
   * Golden value: the deterministic Rapier build gives bit-identical results on every platform
   * (Node, browsers, CI). If this changes, physics or movement changed – and old replays break.
   */
  it('matches the recorded reference hash', () => {
    expect(runScript(script(2026, 1800))).toMatchInlineSnapshot(`"4b879eb8"`);
  });
});

describe('test level', () => {
  it('Spidi stands on solid ground at the spawn', () => {
    const sim = new Sim(TEST_LEVEL);
    for (let i = 0; i < 60; i++) sim.step([]);
    const p = sim.players[0];
    expect(p.grounded).toBe(true);
    expect(p.pos.y).toBeCloseTo(TEST_LEVEL.spawn[1], 1);
    sim.dispose();
  });

  it('walks up the 0.3 m stairs to the landing at 1.8 m', () => {
    const sim = new Sim(TEST_LEVEL);
    // from the spawn to the left stairs (x ≈ −2.5, beside the pillars), then straight along −Z
    for (let i = 0; i < 100 && sim.players[0].pos.x > -2.5; i++) sim.step([makeInput(-0.5, 0)]);
    for (let i = 0; i < 300 && sim.players[0].pos.z > -16; i++) sim.step([makeInput(0, -1)]);
    expect(sim.players[0].pos.z).toBeLessThan(-15.9);
    expect(sim.players[0].pos.y).toBeCloseTo(1.8, 1);
    sim.dispose();
  });

  it('the moving platforms run within the level and the sign texts are short', () => {
    const sim = new Sim(TEST_LEVEL);
    for (let i = 0; i < 60 * 30; i++) sim.step([]);
    for (const pl of sim.platforms) expect(Number.isFinite(pl.pos.x + pl.pos.y + pl.pos.z)).toBe(true);
    for (const s of entitiesOf(TEST_LEVEL, 'sign')) expect(s.text.length).toBeLessThan(90);
    sim.dispose();
  });
});
