import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../physics/world';
import { Sim } from '../sim/sim';
import type { GreyBox, LevelDef, MovingPlatformDef } from '../levelSchema';
import { BTN, makeInput, makeSteerInput, NO_INPUT, type PlayerInput } from './input';
import { DT, EV, ticks } from './player';
import { DEFAULT_TUNING } from './tuning';

beforeAll(() => initPhysics());

/** A big flat floor (top y = 0) plus extra boxes. */
function level(extra: GreyBox[] = [], platforms: MovingPlatformDef[] = [], spawn: [number, number, number] = [0, 0, 0]): LevelDef {
  return {
    id: 't', name: 't', world: 'test', kind: 'test', theme: 'grey', spawn, spawnYaw: 0, killY: -20, entities: platforms,
    boxes: [{ at: [0, -0.5, 0], size: [200, 1, 200] }, ...extra],
  };
}

function run(sim: Sim, n: number, input: PlayerInput | ((i: number) => PlayerInput) = NO_INPUT, each?: (i: number) => void) {
  for (let i = 0; i < n; i++) {
    sim.step([typeof input === 'function' ? input(i) : input]);
    each?.(i);
  }
}

/** Peak feet height of a jump started from rest, holding jump for `holdTicks`. */
function jumpPeak(holdTicks: number) {
  const sim = new Sim(level());
  run(sim, 10);
  const y0 = sim.players[0].pos.y;
  let peak = y0;
  run(sim, 90, (i) => makeInput(0, 0, i < holdTicks ? BTN.jump : 0), () => (peak = Math.max(peak, sim.players[0].pos.y)));
  sim.dispose();
  return peak - y0;
}

const fwd = (buttons = 0) => makeInput(0, -1, buttons);

describe('walking and running', () => {
  it('stands still on the ground without input', () => {
    const sim = new Sim(level());
    run(sim, 60);
    const p = sim.players[0];
    expect(p.grounded).toBe(true);
    expect(p.mode).toBe('idle');
    expect(Math.abs(p.pos.y)).toBeLessThan(0.05);
    sim.dispose();
  });

  it('reaches the running speed with full stick and the walking speed with a light deflection', () => {
    const sim = new Sim(level());
    run(sim, 60, fwd());
    expect(-sim.players[0].vel.z).toBeCloseTo(DEFAULT_TUNING.runSpeed, 1);
    const walk = new Sim(level());
    run(walk, 60, makeInput(0, -DEFAULT_TUNING.walkStick));
    expect(-walk.players[0].vel.z).toBeCloseTo(DEFAULT_TUNING.walkSpeed, 0);
    sim.dispose();
    walk.dispose();
  });

  it('accelerates in about runSpeed / accel and turns towards the stick', () => {
    const sim = new Sim(level());
    const n = Math.ceil(DEFAULT_TUNING.runSpeed / DEFAULT_TUNING.accel / DT);
    run(sim, n - 2, fwd());
    expect(-sim.players[0].vel.z).toBeLessThan(DEFAULT_TUNING.runSpeed);
    run(sim, 4, fwd());
    expect(-sim.players[0].vel.z).toBeCloseTo(DEFAULT_TUNING.runSpeed, 3);
    run(sim, 60, makeInput(1, 0));
    // facing +X: yaw = atan2(-1, 0) = -90°
    expect(sim.players[0].yaw).toBeCloseTo(-Math.PI / 2, 1);
    sim.dispose();
  });

  it('walks up 0.3 m steps without jumping, but a 0.6 m step blocks', () => {
    const steps: GreyBox[] = [1, 2, 3].map((i) => ({ at: [0, (0.3 * i) / 2, -2 - i + 0.5], size: [4, 0.3 * i, 1] }));
    steps.push({ at: [0, 0.45, -15], size: [4, 0.9, 20] });
    const sim = new Sim(level(steps));
    run(sim, 120, fwd());
    expect(sim.players[0].pos.y).toBeCloseTo(0.9, 1);

    const wall = new Sim(level([{ at: [0, 0.3, -3], size: [4, 0.6, 1] }]));
    run(wall, 120, fwd());
    expect(wall.players[0].pos.y).toBeLessThan(0.1);
    expect(wall.players[0].pos.z).toBeGreaterThan(-2.6);
    sim.dispose();
    wall.dispose();
  });

  it('climbs a 30° ramp but not a 55° one', () => {
    const rampAt = (deg: number): GreyBox => {
      const a = (deg * Math.PI) / 180;
      return { at: [0, Math.sin(a) * 3 - Math.cos(a) * 0.2, -3 - Math.cos(a) * 3], size: [4, 0.4, 6.5], rot: [deg, 0, 0] };
    };
    const gentle = new Sim(level([rampAt(30)]));
    run(gentle, 100, fwd());
    expect(gentle.players[0].pos.y).toBeGreaterThan(1.2);
    const steep = new Sim(level([rampAt(55)]));
    run(steep, 100, fwd());
    expect(steep.players[0].pos.y).toBeLessThan(0.6);
    gentle.dispose();
    steep.dispose();
  });
});

describe('jumping', () => {
  it('a held jump reaches the tuned height', () => {
    expect(jumpPeak(60)).toBeCloseTo(DEFAULT_TUNING.jumpHeight, 1);
  });

  it('a short tap reaches about the minimum height (variable jump height)', () => {
    const tap = jumpPeak(1);
    expect(tap).toBeGreaterThan(DEFAULT_TUNING.jumpHeightMin - 0.1);
    expect(tap).toBeLessThan(DEFAULT_TUNING.jumpHeightMin + 0.15);
    expect(jumpPeak(12)).toBeGreaterThan(tap);
  });

  it('falls faster than it rises and never faster than maxFallSpeed', () => {
    const sim = new Sim(level([], [], [0, 60, 0]));
    let min = 0;
    run(sim, 200, NO_INPUT, () => (min = Math.min(min, sim.players[0].vel.y)));
    expect(min).toBeCloseTo(-DEFAULT_TUNING.maxFallSpeed, 5);
    expect(sim.players[0].grounded).toBe(true);
    sim.dispose();
  });

  it('chains a double and a triple jump when jumping right after landing, each one higher', () => {
    const sim = new Sim(level());
    run(sim, 60, fwd());
    const peaks: number[] = [];
    const chain: number[] = [];
    let peak = 0;
    let landed = true;
    for (let i = 0; i < 300 && peaks.length < 3; i++) {
      const p = sim.players[0];
      // press jump on the first ground tick after a landing (and once at the start); hold it while rising
      const jump = p.grounded && landed;
      sim.step([fwd(jump || (!p.grounded && p.vel.y > 0) ? BTN.jump : 0)]);
      if (jump) chain.push(sim.players[0].chain);
      peak = Math.max(peak, sim.players[0].pos.y);
      landed = (sim.players[0].events & EV.land) !== 0;
      if (landed) {
        peaks.push(peak);
        peak = 0;
      }
    }
    expect(chain).toEqual([1, 2, 3]);
    expect(peaks[0]).toBeCloseTo(DEFAULT_TUNING.jumpHeight, 1);
    expect(peaks[1]).toBeCloseTo(DEFAULT_TUNING.doubleJumpHeight, 1);
    expect(peaks[2]).toBeCloseTo(DEFAULT_TUNING.tripleJumpHeight, 1);
    sim.dispose();
  });

  it('a jump too long after landing starts a new chain', () => {
    const sim = new Sim(level());
    run(sim, 5);
    run(sim, 60, (i) => makeInput(0, 0, i === 0 ? BTN.jump : 0));
    expect(sim.players[0].grounded).toBe(true);
    run(sim, ticks(DEFAULT_TUNING.chainWindowMs) + 5);
    sim.step([makeInput(0, 0, BTN.jump)]);
    expect(sim.players[0].chain).toBe(1);
    sim.dispose();
  });
});

describe('coyote time and jump buffer', () => {
  /** Runs off a ledge (top y = 0, edge at z = −3) over a pit; returns the sim when Spidi has left the edge. */
  function offLedge() {
    const lvl: LevelDef = {
      id: 't', name: 't', world: 'test', kind: 'test', theme: 'grey', spawn: [0, 0, 0], spawnYaw: 0, killY: -50,
      boxes: [{ at: [0, -0.5, 0], size: [10, 1, 6] }, { at: [0, -20.5, -20], size: [10, 1, 30] }],
    };
    const sim = new Sim(lvl);
    let n = 0;
    while (sim.players[0].grounded && n++ < 200) sim.step([fwd()]);
    return sim;
  }

  it('jumping shortly after leaving the edge still works', () => {
    const sim = offLedge();
    run(sim, ticks(DEFAULT_TUNING.coyoteMs) - 2, fwd());
    sim.step([fwd(BTN.jump)]);
    expect(sim.players[0].mode).toBe('jump');
    expect(sim.players[0].vel.y).toBeGreaterThan(5);
    sim.dispose();
  });

  it('jumping too late after leaving the edge does nothing', () => {
    const sim = offLedge();
    run(sim, ticks(DEFAULT_TUNING.coyoteMs) + 4, fwd());
    sim.step([fwd(BTN.jump)]);
    expect(sim.players[0].mode).toBe('fall');
    expect(sim.players[0].vel.y).toBeLessThan(0);
    sim.dispose();
  });

  /** Drops from 3 m and presses jump `early` ticks before landing; true if Spidi jumps on landing. */
  function bufferedJump(early: number) {
    // find out when the drop lands
    const probe = new Sim(level([], [], [0, 3, 0]));
    let land = 0;
    while (!probe.players[0].grounded || land < 2) {
      probe.step([NO_INPUT]);
      land++;
    }
    probe.dispose();
    const sim = new Sim(level([], [], [0, 3, 0]));
    let jumped = false;
    for (let i = 0; i < land + 10; i++) {
      const press = i >= land - 1 - early && i < land - 1 - early + 2;
      sim.step([makeInput(0, 0, press ? BTN.jump : 0)]);
      if (i >= land - 1 && sim.players[0].vel.y > 1) jumped = true;
    }
    sim.dispose();
    return jumped;
  }

  it('a jump pressed shortly before landing is executed on landing', () => {
    expect(bufferedJump(ticks(DEFAULT_TUNING.jumpBufferMs) - 2)).toBe(true);
  });

  it('a jump pressed long before landing is forgotten', () => {
    expect(bufferedJump(ticks(DEFAULT_TUNING.jumpBufferMs) + 6)).toBe(false);
  });
});

describe('ground pound, roll and dive', () => {
  it('ground pound: hangs, drops at poundSpeed, recovers on the ground', () => {
    const sim = new Sim(level());
    run(sim, 5);
    run(sim, 20, (i) => makeInput(0, 0, i < 20 ? BTN.jump : 0));
    sim.step([makeInput(0, 0, BTN.stomp)]);
    const p = sim.players[0];
    expect(p.mode).toBe('groundPound');
    run(sim, ticks(DEFAULT_TUNING.poundHangMs) - 2);
    expect(p.vel.y).toBe(0);
    run(sim, 3);
    expect(p.vel.y).toBe(-DEFAULT_TUNING.poundSpeed);
    let landed = false;
    run(sim, 60, NO_INPUT, () => (landed ||= p.mode === 'poundLand'));
    expect(landed).toBe(true);
    expect(p.grounded).toBe(true);
  });

  it('the roll is faster than running and ends after rollMs', () => {
    const sim = new Sim(level());
    run(sim, 5);
    sim.step([fwd(BTN.roll)]);
    const p = sim.players[0];
    expect(p.mode).toBe('roll');
    expect(Math.hypot(p.vel.x, p.vel.z)).toBeCloseTo(DEFAULT_TUNING.rollSpeed, 3);
    run(sim, ticks(DEFAULT_TUNING.rollMs) + 2, fwd());
    expect(p.mode).not.toBe('roll');
    sim.dispose();
  });

  it('a dive from a running jump goes further than the jump alone', () => {
    const distance = (dive: boolean) => {
      const sim = new Sim(level());
      run(sim, 60, fwd());
      const z0 = sim.players[0].pos.z;
      sim.step([fwd(BTN.jump)]);
      run(sim, 120, (i) => fwd((i < 20 ? BTN.jump : 0) | (dive && i === 6 ? BTN.roll : 0)));
      let n = 0;
      while (!sim.players[0].grounded && n++ < 200) sim.step([fwd()]);
      const d = z0 - sim.players[0].pos.z;
      sim.dispose();
      return d;
    };
    expect(distance(true)).toBeGreaterThan(distance(false) + 1);
  });
});

describe('arcade steering', () => {
  it('forward runs straight along the facing, whatever the facing is', () => {
    const sim = new Sim({ ...level(), spawnYaw: Math.PI / 2 });
    run(sim, 60, makeSteerInput(0, 1));
    const p = sim.players[0];
    // facing +π/2 = towards −X
    expect(-p.vel.x).toBeCloseTo(DEFAULT_TUNING.runSpeed, 1);
    expect(Math.abs(p.vel.z)).toBeLessThan(1e-6);
    expect(p.yaw).toBeCloseTo(Math.PI / 2, 6);
    sim.dispose();
  });

  it('left or right alone turns on the spot at steerRate', () => {
    const sim = new Sim(level());
    run(sim, 10);
    const start = { ...sim.players[0].pos };
    run(sim, 30, makeSteerInput(1, 0));
    const p = sim.players[0];
    // right = clockwise seen from above = yaw decreasing
    expect(p.yaw).toBeCloseTo(-DEFAULT_TUNING.steerRate * 30 * DT, 1);
    expect(p.mode).toBe('idle');
    expect(Math.hypot(p.pos.x - start.x, p.pos.z - start.z)).toBeLessThan(0.01);
    sim.dispose();
  });

  it('forward plus left drives a circle at full speed', () => {
    const sim = new Sim(level());
    const speeds: number[] = [];
    const turns = Math.round((2 * Math.PI) / (DEFAULT_TUNING.steerRate * DT));
    run(sim, 60 + turns, makeSteerInput(-1, 1), () => speeds.push(Math.hypot(sim.players[0].vel.x, sim.players[0].vel.z)));
    const p = sim.players[0];
    expect(p.yaw).toBeCloseTo((60 + turns) * DEFAULT_TUNING.steerRate * DT, 1);
    expect(Math.min(...speeds.slice(60))).toBeGreaterThan(DEFAULT_TUNING.runSpeed * 0.9);
    sim.dispose();
  });

  it('back walks backwards slower and keeps the facing', () => {
    const sim = new Sim(level());
    run(sim, 60, makeSteerInput(0, -1));
    const p = sim.players[0];
    expect(p.vel.z).toBeCloseTo(speedAt(DEFAULT_TUNING.reverseFactor), 1);
    expect(p.yaw).toBeCloseTo(0, 6);
    sim.dispose();
  });

  it('roll and dive go along the facing, not along the pulled-back stick', () => {
    const sim = new Sim(level());
    run(sim, 10);
    run(sim, 2, (i) => makeSteerInput(0, -1, i === 0 ? BTN.roll : 0));
    const p = sim.players[0];
    expect(p.mode).toBe('roll');
    expect(-p.vel.z).toBeCloseTo(DEFAULT_TUNING.rollSpeed, 1);
    sim.dispose();
  });

  it('camera-relative input still turns Spidi towards the stick', () => {
    const sim = new Sim(level());
    run(sim, 30, makeInput(1, 0));
    expect(sim.players[0].yaw).toBeCloseTo(-Math.PI / 2, 2);
    sim.dispose();
  });
});

/** Ground speed for a stick deflection (walk up to walkStick, then rising to run). */
function speedAt(len: number) {
  const t = DEFAULT_TUNING;
  return len <= t.walkStick ? (t.walkSpeed * len) / t.walkStick : t.walkSpeed + ((t.runSpeed - t.walkSpeed) * (len - t.walkStick)) / (1 - t.walkStick);
}

describe('collision', () => {
  it('no tunnelling at maximum fall speed through a 0.2 m floor', () => {
    const sim = new Sim(level([{ at: [0, 20, 0], size: [4, 0.2, 4] }], [], [0, 100, 0]));
    run(sim, 300);
    expect(sim.players[0].pos.y).toBeCloseTo(20.1, 1);
    expect(sim.players[0].grounded).toBe(true);
    sim.dispose();
  });

  it('no tunnelling through a thin wall at dive speed', () => {
    const sim = new Sim(level([{ at: [0, 2, -6], size: [6, 4, 0.1] }]));
    run(sim, 30, fwd());
    sim.step([fwd(BTN.jump)]);
    run(sim, 3, fwd(BTN.jump));
    sim.step([fwd(BTN.roll)]);
    run(sim, 120, fwd());
    expect(sim.players[0].pos.z).toBeGreaterThan(-6);
    sim.dispose();
  });

  it('bumps the head on a ceiling', () => {
    const sim = new Sim(level([{ at: [0, 2.5, 0], size: [4, 1, 4] }]));
    let peak = 0;
    run(sim, 40, (i) => makeInput(0, 0, i < 30 ? BTN.jump : 0), () => (peak = Math.max(peak, sim.players[0].pos.y)));
    // 2.0 m ceiling, 1.2 m tall capsule
    expect(peak).toBeLessThan(0.85);
    expect(sim.players[0].grounded).toBe(true);
    sim.dispose();
  });

  it('a moving platform carries Spidi along', () => {
    const plat: MovingPlatformDef = { type: 'platform', size: [3, 0.5, 3], path: [[0, 1.25, 0], [10, 1.25, 0]], speed: 2 };
    const sim = new Sim({ ...level([], [plat], [0, 1.6, 0]), boxes: [] });
    run(sim, 120);
    const p = sim.players[0];
    expect(p.grounded).toBe(true);
    expect(p.pos.x).toBeGreaterThan(3.5);
    expect(Math.abs(p.pos.x - sim.platforms[0].pos.x)).toBeLessThan(0.1);
    expect(p.pos.y).toBeCloseTo(1.5, 1);
    sim.dispose();
  });

  it('Spidi walks from the ground onto a platform and on it, also while it moves', () => {
    // a slow platform, flush with the floor next to it
    const plat: MovingPlatformDef = { type: 'platform', size: [3, 0.5, 3], path: [[0, -0.25, -5], [10, -0.25, -5]], speed: 0.3 };
    const sim = new Sim({ ...level([], [plat]), boxes: [{ at: [0, -0.5, 0], size: [6, 1, 6] }] });
    run(sim, 90, makeInput(0, -0.5));
    const p = sim.players[0];
    expect(p.groundId).toBe(sim.platforms[0].id);
    expect(p.pos.z).toBeLessThan(-4.3);
    // walking sideways on the moving platform: Spidi moves relative to it
    const rel = () => p.pos.x - sim.platforms[0].pos.x;
    const before = rel();
    run(sim, 20, makeInput(-0.4, 0));
    expect(rel()).toBeLessThan(before - 0.4);
    sim.dispose();
  });

  it('a fall into the abyss returns Spidi to the last safe ground', () => {
    const lvl: LevelDef = { ...level(), boxes: [{ at: [0, -0.5, 0], size: [4, 1, 4] }] };
    const sim = new Sim(lvl);
    let back: { y: number; z: number } | null = null;
    run(sim, 300, fwd(), () => {
      if (back === null && sim.players[0].events & EV.respawn) back = { ...sim.players[0].pos };
    });
    // back on the small floor (top y = 0, edge at z = −2), not right at the edge
    expect(back).not.toBeNull();
    expect(Math.abs(back!.y)).toBeLessThan(0.05);
    expect(back!.z).toBeGreaterThan(-1.25);
    sim.dispose();
  });
});
