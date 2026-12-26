import { beforeAll, describe, expect, it } from 'vitest';
import { defineLevel, entitiesOf, type EntityDef, type WalkerDef } from '../levelSchema';
import { CITY_SAMPLE } from '../levels/citySample';
import { validateLevel } from '../levels/validate';
import { initPhysics } from '../physics/world';
import { BTN, makeInput } from '../player/input';
import { Sim } from '../sim/sim';
import { buildingBounds, buildingRoofs } from './buildingShapes';
import { walkerAt } from './walkers';

beforeAll(() => initPhysics());

const field = (entities: EntityDef[], spawn: [number, number, number] = [0, 0, 20]) =>
  defineLevel({ id: 'feld', name: 'Feld', world: 'stadt', kind: 'test', theme: 'stadt', spawn, spawnYaw: 0, killY: -10, blocks: [['stone', -40, -2, -40, 0, { w: 80, h: 2, d: 80 }]], entities });

describe('buildings in the simulation', () => {
  it('Spidi stops at the wall, whichever way the house stands', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      const sim = new Sim(field([{ type: 'building', model: 'building-type-e', at: [0, 0, 0], rot }]));
      for (let i = 0; i < 400; i++) sim.step([makeInput(0, -1)]);
      const wall = buildingBounds({ type: 'building', model: 'building-type-e', at: [0, 0, 0], rot }).z1;
      const z = sim.players[0].pos.z;
      expect(z, `Drehung ${rot}`).toBeLessThan(wall + 1.6);
      expect(z, `Drehung ${rot}`).toBeGreaterThan(wall - 0.6);
      sim.dispose();
    }
  });

  it('flat roofs carry Spidi', () => {
    const house = { type: 'building' as const, model: 'building-type-p', at: [0, 0, 0] as [number, number, number] };
    const [roof] = buildingRoofs(house);
    expect(roof.y).toBeCloseTo(5.6, 1);
    const sim = new Sim(field([house]));
    sim.teleport({ x: (roof.x0 + roof.x1) / 2, y: roof.y + 1, z: (roof.z0 + roof.z1) / 2 });
    for (let i = 0; i < 90; i++) sim.step([]);
    expect(sim.players[0].grounded).toBe(true);
    expect(sim.players[0].pos.y).toBeCloseTo(roof.y, 1);
    sim.dispose();
  });

  it('the spring of the sample street leads onto the flat roof', () => {
    const [spring] = entitiesOf(CITY_SAMPLE, 'spring'), sim = new Sim(CITY_SAMPLE);
    sim.teleport({ x: spring.at[0], y: 1.5, z: spring.at[2] });
    let top = 0;
    for (let i = 0; i < 240; i++) {
      const { pos, vel, grounded } = sim.players[0];
      // up first, then towards the house
      sim.step([pos.y > 4 || (grounded && pos.y > 3) ? makeInput(pos.x > -16 ? -1 : 0, 0) : makeInput(0, 0)]);
      if (grounded && vel.y <= 0.01) top = Math.max(top, pos.y);
    }
    expect(top).toBeGreaterThan(5.4);
    expect(sim.run.coins).toBeGreaterThan(0);
    sim.dispose();
  });

  it('passers-by do not change the simulation', () => {
    const run = (e: EntityDef[]) => {
      const sim = new Sim(field(e));
      for (let i = 0; i < 200; i++) sim.step([makeInput(0, -1, i % 40 < 10 ? BTN.jump : 0)]);
      const p = { ...sim.players[0].pos };
      sim.dispose();
      return p;
    };
    expect(run([{ type: 'walker', kind: 'adult', look: 1, path: [[0, 0, 15], [0, 0, 5]] }])).toEqual(run([]));
  });
});

describe('passers-by', () => {
  const w: WalkerDef = { type: 'walker', kind: 'adult', look: 0, speed: 1, pause: 2, path: [[0, 0, 0], [0, 0, 10]] };

  it('walk there, wait, and walk back', () => {
    expect(walkerAt(w, 4)).toMatchObject({ z: 4, yaw: 0, moving: true });
    expect(walkerAt(w, 11)).toMatchObject({ z: 10, moving: false });
    expect(walkerAt(w, 15)).toMatchObject({ z: 7, moving: true });
    expect(walkerAt(w, 15).yaw).toBeCloseTo(Math.PI);
    expect(walkerAt(w, 23).moving).toBe(false);
    expect(walkerAt(w, 24 + 4).z).toBeCloseTo(4);
  });

  it('never jump, also in a loop', () => {
    for (const d of entitiesOf(CITY_SAMPLE, 'walker')) {
      let a = walkerAt(d, 0);
      for (let t = 0.1; t < 200; t += 0.1) {
        const b = walkerAt(d, t);
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.3);
        a = b;
      }
    }
  });
});

describe('validation of the town', () => {
  it('finds unknown and overlapping buildings and ways through a house', () => {
    const errors = validateLevel(field([
      { type: 'building', model: 'schloss', at: [20, 0, 0] },
      { type: 'building', model: 'building-type-a', at: [0, 0, 0] },
      { type: 'building', model: 'building-type-b', at: [3, 0, 0] },
      { type: 'walker', kind: 'adult', look: 1, path: [[0, 0, 12], [0, 0, -12]] },
      { type: 'walker', kind: 'child', look: 1, path: [[0, 0, 12]] },
    ])).join('\n');
    for (const part of ['Gebäude unbekannt: schloss', 'überlappen', 'läuft durch building-type-a', 'braucht einen Weg']) expect(errors).toContain(part);
  });
});
