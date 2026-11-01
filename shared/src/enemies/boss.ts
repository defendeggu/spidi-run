import type { BossKind, V3 } from '../levelSchema';
import { angleDiff, clamp, type Vec3 } from '../math';
import { DT, ticks } from '../player/player';
import type { EnemyTuning } from '../player/tuning';

/**
 * König Wackler, boss of world 1 (concept 3.7, Zelda pattern: expose the weak spot, then hit it):
 * he walks towards Spidi, crouches, leaps and slams onto the ground – a shockwave runs outwards that
 * Spidi has to jump over. After the slam he sits dazed: now a ground pound on his head hurts him.
 * Three hits; every phase he is faster, in phase 2 he calls two Wacklers, in phase 3 he slams twice.
 */
export type BossMode = 'wait' | 'walk' | 'windup' | 'jump' | 'dizzy' | 'hit' | 'defeated';

export interface Shockwave {
  centre: Vec3;
  r: number;
  alive: boolean;
}

export interface BossState {
  kind: BossKind;
  home: Vec3;
  arena: number;
  pos: Vec3;
  yaw: number;
  hp: number;
  mode: BossMode;
  modeTicks: number;
  from: Vec3;
  to: Vec3;
  /** slams left before he gets dazed */
  slams: number;
  waves: Shockwave[];
  /** the minions of phase 2 have been called */
  called: boolean;
}

export const BOSS_HP = 3;
/** body: radius, height standing and sitting dazed */
export const BOSS_SIZE = { r: 1.5, h: 2.6, hDizzy: 1.4 };
const JUMP_HEIGHT = 3.5;
/** he stays this far inside the edge of the arena */
const EDGE = 2.5;

export function createBoss(kind: BossKind, at: V3, arena: number): BossState {
  const home = { x: at[0], y: at[1], z: at[2] };
  return { kind, home, arena, pos: { ...home }, yaw: 0, hp: BOSS_HP, mode: 'wait', modeTicks: 0, from: { ...home }, to: { ...home }, slams: 1, waves: [], called: false };
}

/** 0, 1, 2 */
export const bossPhase = (b: BossState) => clamp(BOSS_HP - b.hp, 0, 2);

export const bossHeight = (b: BossState) => (b.mode === 'dizzy' ? BOSS_SIZE.hDizzy : BOSS_SIZE.h);

/** A player inside the arena (horizontally within its radius, not far below or above). */
export function inArena(b: BossState, p: Vec3) {
  return Math.hypot(p.x - b.home.x, p.z - b.home.z) < b.arena && Math.abs(p.y - b.home.y) < 4;
}

export interface BossEnv {
  et: EnemyTuning;
  /** feet of the nearest player inside the arena */
  target: Vec3 | null;
  /** events for the simulation */
  onSlam(): void;
  /** phase 2: call two helpers at these paths */
  callMinions(paths: Vec3[][]): void;
}

function setMode(b: BossState, m: BossMode) {
  b.mode = m;
  b.modeTicks = 0;
}

function clampToArena(b: BossState, p: Vec3): Vec3 {
  const dx = p.x - b.home.x, dz = p.z - b.home.z, d = Math.hypot(dx, dz), max = b.arena - EDGE;
  if (d <= max) return { x: p.x, y: b.home.y, z: p.z };
  return { x: b.home.x + (dx / d) * max, y: b.home.y, z: b.home.z + (dz / d) * max };
}

function face(b: BossState, x: number, z: number, rate: number) {
  if (Math.hypot(x, z) < 1e-4) return;
  b.yaw += clamp(angleDiff(b.yaw, Math.atan2(-x, -z)), -rate * DT, rate * DT);
}

export function stepBoss(b: BossState, env: BossEnv) {
  const { et, target } = env;
  const ph = bossPhase(b);
  b.modeTicks++;
  for (const w of b.waves) {
    w.r += et.shockwaveSpeed * DT;
    if (w.r > b.arena + 1) w.alive = false;
  }
  b.waves = b.waves.filter((w) => w.alive);

  switch (b.mode) {
    case 'wait':
      if (target) setMode(b, 'walk');
      break;
    case 'walk': {
      if (target) {
        const dx = target.x - b.pos.x, dz = target.z - b.pos.z, d = Math.hypot(dx, dz);
        face(b, dx, dz, 3);
        if (d > BOSS_SIZE.r) {
          const step = Math.min(d - BOSS_SIZE.r, et.bossSpeed[ph] * DT);
          b.pos = clampToArena(b, { x: b.pos.x + (dx / d) * step, y: b.pos.y, z: b.pos.z + (dz / d) * step });
        }
      }
      if (b.modeTicks >= ticks(et.bossWalkMs[ph])) {
        b.slams = ph === 2 ? 2 : 1;
        setMode(b, 'windup');
      }
      break;
    }
    case 'windup':
      if (target) face(b, target.x - b.pos.x, target.z - b.pos.z, 6);
      if (b.modeTicks >= ticks(et.bossWindupMs)) {
        b.from = { ...b.pos };
        b.to = clampToArena(b, target ?? b.home);
        setMode(b, 'jump');
      }
      break;
    case 'jump': {
      const f = Math.min(1, b.modeTicks / ticks(et.bossJumpMs));
      b.pos = {
        x: b.from.x + (b.to.x - b.from.x) * f,
        y: b.home.y + JUMP_HEIGHT * 4 * f * (1 - f),
        z: b.from.z + (b.to.z - b.from.z) * f,
      };
      if (f >= 1) {
        b.pos.y = b.home.y;
        b.waves.push({ centre: { ...b.pos }, r: BOSS_SIZE.r, alive: true });
        env.onSlam();
        b.slams--;
        setMode(b, b.slams > 0 ? 'windup' : 'dizzy');
      }
      break;
    }
    case 'dizzy':
      if (b.modeTicks >= ticks(et.bossDizzyMs[ph])) setMode(b, 'walk');
      break;
    case 'hit':
      if (b.modeTicks >= ticks(et.bossHitMs)) {
        if (bossPhase(b) >= 1 && !b.called) {
          b.called = true;
          const r = Math.max(3, b.arena - EDGE - 1);
          const h = b.home;
          env.callMinions([
            [{ x: h.x - r, y: h.y, z: h.z }, { x: h.x, y: h.y, z: h.z - r }, { x: h.x + r, y: h.y, z: h.z }],
            [{ x: h.x + r, y: h.y, z: h.z }, { x: h.x, y: h.y, z: h.z + r }, { x: h.x - r, y: h.y, z: h.z }],
          ]);
        }
        setMode(b, 'walk');
      }
      break;
    case 'defeated':
      break;
  }
}

/** A ground pound on the head of the dazed boss. */
export function hitBoss(b: BossState) {
  if (b.mode !== 'dizzy') return false;
  b.hp--;
  b.waves = [];
  setMode(b, b.hp <= 0 ? 'defeated' : 'hit');
  return true;
}

/** He hurts on contact unless dazed, flinching or beaten. */
export const bossHarmful = (b: BossState) => b.mode === 'walk' || b.mode === 'windup' || b.mode === 'jump';

/**
 * Shortest possible fight (ms): in every phase he walks, crouches and leaps at least once (twice in
 * phase 3) before he can be hit, and after the first two hits he flinches. Lower bound for the board.
 */
export function bossMinMs(et: EnemyTuning) {
  let ms = 0;
  for (let ph = 0; ph < BOSS_HP; ph++) ms += et.bossWalkMs[ph] + (et.bossWindupMs + et.bossJumpMs) * (ph === 2 ? 2 : 1);
  return ms + et.bossHitMs * (BOSS_HP - 1);
}
