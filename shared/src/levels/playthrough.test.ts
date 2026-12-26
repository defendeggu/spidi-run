import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../physics/world';
import { BTN, makeInput, type PlayerInput } from '../player/input';
import { GEV, Sim } from '../sim/sim';
import { LEVELS } from './index';
import { buildTerrain } from './terrain';


beforeAll(() => initPhysics());

/**
 * Replay bot (concept chapter 10): for every level a route of waypoints that a simple bot runs in
 * the real simulation – full stick towards the next point, jumps where the route says so, waits for
 * and rides moving platforms. It must reach the goal; a level change that blocks the way fails here.
 * Enemies are switched off (invincible), they have their own tests.
 */
interface Leg {
  to: [number, number];
  /** jump right at the start of this leg (running jump towards `to`) */
  jump?: boolean;
  /** stomp after this many ticks of the leg (breaks crates, hits the boss) */
  stomp?: number;
  /** stand still until this is true */
  waitFor?: (sim: Sim) => boolean;
  /** stand on platform i and ride it until `until` */
  ride?: number;
  until?: (sim: Sim) => boolean;
  /** how close counts as arrived (m) */
  near?: number;
}

const plat = (i: number) => (sim: Sim) => sim.platforms[i].pos;

function play(levelId: string, route: Leg[], maxSeconds = 120) {
  const sim = new Sim(LEVELS[levelId]);
  sim.invincible = true;
  const p = sim.players[0];
  let leg = 0, legTicks = 0, jumpHold = 0, events = 0;
  const log: string[] = [];
  for (let t = 0; t < maxSeconds * 60 && !sim.run.finished && leg < route.length; t++) {
    const l = route[leg];
    let buttons = 0;
    let tx = l.to[0], tz = l.to[1];
    if (l.ride !== undefined) {
      const pp = plat(l.ride)(sim);
      tx = pp.x;
      tz = pp.z;
    }
    if (legTicks === 0 && l.jump) jumpHold = 18;
    if (jumpHold > 0) {
      buttons |= BTN.jump;
      jumpHold--;
    }
    if (l.stomp !== undefined && legTicks === l.stomp) buttons |= BTN.stomp;
    const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz);
    let input: PlayerInput;
    if (l.waitFor && !l.waitFor(sim)) input = makeInput(0, 0, buttons);
    else if (l.ride !== undefined) {
      // full speed onto the platform, then keep to its middle
      const on = p.groundId === sim.platforms[l.ride].id;
      input = d > 0.3 ? makeInput((dx / d) * (on ? 0.4 : 1), (dz / d) * (on ? 0.4 : 1), buttons) : makeInput(0, 0, buttons);
    }
    else input = makeInput(d > 0.05 ? dx / d : 0, d > 0.05 ? dz / d : 0, buttons);
    sim.step([input]);
    events |= sim.events;
    legTicks++;
    const arrived = l.ride !== undefined ? !!l.until?.(sim) : (!l.waitFor || l.waitFor(sim)) && Math.hypot(tx - p.pos.x, tz - p.pos.z) < (l.near ?? 0.6) && p.grounded;
    if (arrived) {
      log.push(`leg ${leg} → ${l.to.join(', ')} after ${legTicks} ticks at y ${p.pos.y.toFixed(2)}`);
      leg++;
      legTicks = 0;
    }
    if (legTicks > 60 * 15) break;
  }
  const result = { finished: sim.run.finished, leg, pos: { ...p.pos }, stars: [...sim.run.stars], ms: sim.runMs, events, log, falls: sim.run.hits };
  sim.dispose();
  return result;
}

const expectGoal = (r: ReturnType<typeof play>) => {
  if (!r.finished) console.log(r.log.join('\n'), '\nstuck in leg', r.leg, 'at', JSON.stringify(r.pos), 'falls', r.falls);
  expect(r.finished).toBe(true);
  expect(r.falls).toBe(0);
};

describe('replay bot plays every level to the goal', () => {
  it('w1-l1 Inselsprung', () => {
    const r = play('w1-l1', [
      { to: [0, -6] },
      { to: [0, -14] },
      { to: [0, -25.8] },
      { to: [0, -28.5], jump: true },
      { to: [0, -29.4] },
      { to: [0, -33], jump: true },
      // wait until the platform is back at the island
      { to: [0, -41.4], waitFor: (s) => plat(0)(s).z > -43.6 },
      { to: [0, -43.5], ride: 0, until: (s) => plat(0)(s).z < -54.4 },
      { to: [0, -59] },
      { to: [0, -63] },
      { to: [0, -70] },
      { to: [0, -76] },
    ]);
    expectGoal(r);
  });

  /** Runs along the middle of the trail; jumps right before the given distances (logs on the way). */
  const alongTrail = (id: string, jumps: number[] = []) => {
    const t = buildTerrain(LEVELS[id].terrain!);
    const legs: Leg[] = [];
    for (let s = 6; s < t.length() - 3; s += 3) {
      const [x, , z] = t.at(s);
      legs.push({ to: [x, z], near: 1.2, jump: jumps.some((j) => j >= s && j < s + 3) });
    }
    const [x, , z] = t.at(t.length() - 3);
    return play(id, [...legs, { to: [x, z] }]);
  };

  it('w1-l4 Alpweg', () => expectGoal(alongTrail('w1-l4', [24, 73, 141, 145])));

  it('w1-l5 Bachtobel', () => expectGoal(alongTrail('w1-l5', [22, 87, 145])));

  it('w1-l2 Brückenweg', () => {
    const r = play('w1-l2', [
      { to: [6, 0] },
      { to: [22, 0] },
      { to: [28, -7.6] },
      { to: [28, -12.5], jump: true },
      { to: [28, -13.6], near: 0.3 },
      { to: [28, -18.5], jump: true },
      { to: [28, -19.6], near: 0.3 },
      { to: [28, -24.5], jump: true },
      { to: [28, -25.6], near: 0.3 },
      { to: [28, -30], jump: true },
      { to: [21, -35], waitFor: (s) => plat(0)(s).x > 18.4 },
      { to: [18.5, -35], ride: 0, until: (s) => plat(0)(s).x < 6.6 },
      { to: [3, -35] },
      { to: [0, -41.6] },
      { to: [0, -43], jump: true },
      { to: [0, -43.6] },
      { to: [0, -46], jump: true },
      { to: [-1, -53.5] },
    ]);
    expectGoal(r);
  });

  it('w1-l3 Wolkenturm', () => {
    // around the spiral: each stump is a jump higher than the one before
    const centre = { x: 0, z: -20 };
    const at = (k: number): [number, number] => {
      const a = (k * 40 * Math.PI) / 180;
      return [centre.x + Math.sin(a) * 6, centre.z + Math.cos(a) * 6];
    };
    const legs: Leg[] = [{ to: [0, -11] }, { to: at(0), jump: true, near: 0.5 }];
    for (let k = 1; k < 9; k++) legs.push({ to: at(k), jump: true, near: 0.5 });
    legs.push(
      // run-up on the last stump towards the giant one
      { to: [-3.3, -16.2], near: 0.3 },
      { to: [-1.2, -19], jump: true },
      { to: [0, -22.5] },
      { to: [0, -26], jump: true, near: 0.7 },
      { to: [0, -30.5], jump: true, near: 0.7 },
      { to: [0, -35], jump: true, near: 0.7 },
      { to: [0, -39], jump: true },
      { to: [-2, -47] },
    );
    expectGoal(play('w1-l3', legs));
  });

  it('w1-boss Königshügel: over the bridge, then three ground pounds on the dazed king', () => {
    const sim = new Sim(LEVELS['w1-boss']);
    sim.invincible = true;
    const p = sim.players[0];
    let events = 0;
    // walk onto the arena
    for (let i = 0; i < 600 && p.pos.z > -18; i++) {
      sim.step([makeInput(0, -1)]);
      events |= sim.events;
    }
    expect(sim.boss!.mode).not.toBe('wait');
    // whenever he sits dazed: run under his head, jump and pound
    for (let i = 0; i < 60 * 90 && sim.boss!.mode !== 'defeated'; i++) {
      const b = sim.boss!;
      const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      let input = makeInput(0, 0);
      if (b.mode === 'dizzy') {
        if (p.grounded && d < 3.2 && p.mode !== 'jump') input = makeInput(dx / d, dz / d, BTN.jump);
        else if (!p.grounded && p.vel.y < 1 && d < 1.2) input = makeInput(0, 0, BTN.stomp);
        else if (p.grounded) input = makeInput(dx / d, dz / d);
        else input = makeInput(dx / Math.max(d, 1), dz / Math.max(d, 1), BTN.jump);
      } else if (d < 6) input = makeInput(-dx / d, -dz / d);
      sim.step([input]);
      events |= sim.events;
    }
    expect(sim.boss!.mode).toBe('defeated');
    expect(events & GEV.bossDown).toBeTruthy();
    const star = sim.pickups.find((q) => q.star === 'boss')!;
    for (let i = 0; i < 600 && !sim.run.finished; i++) {
      const dx = star.pos.x - p.pos.x, dz = star.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      sim.step([makeInput(dx / d, dz / d)]);
    }
    expect(sim.run.finished).toBe(true);
    sim.dispose();
  });
});
