import { bossHarmful, bossHeight, BOSS_SIZE, createBoss, hitBoss, inArena, stepBoss, type BossState } from '../enemies/boss';
import { createEnemy, ENEMY_SIZE, isHarmful, killEnemy, stepEnemy, stunEnemy, type EnemyState } from '../enemies/enemies';
import { coinPositions, CRATE_COINS, entitiesOf, type LevelDef, type MovingPlatformDef, type StarId, type V3 } from '../levelSchema';
import { levelShapes } from '../levels/geometry';
import { platformPosition } from '../levels/platformPath';
import { RouteMap } from '../levels/route';
import { PORTAL_HEIGHT, PORTAL_WIDTH } from '../levels/portal';
import { DEG, quatFromEulerDeg, type Vec3 } from '../math';
import { PhysicsWorld, type Character } from '../physics/world';
import { BTN, NO_INPUT, type PlayerInput } from '../player/input';
import {
  bouncePlayer, createPlayer, DT, EV, hurtPlayer, launchPlayer, maxHealth, placePlayer, PLAYER_HALF_HEIGHT, PLAYER_HEIGHT, PLAYER_RADIUS, startBubble, stepPlayer, ticks, type PlayerState,
} from '../player/player';
import { enemyTuningDefaults, pacedEnemies, tuningDefaults, type EnemyTuning, type Tuning } from '../player/tuning';

export interface PlatformState {
  id: number;
  pos: Vec3;
  /** translation in the last tick */
  delta: Vec3;
}

export type PickupKind = 'coin' | 'redcoin' | 'heart' | 'star';

export interface Pickup {
  kind: PickupKind;
  pos: Vec3;
  taken: boolean;
  /** the red star waits for 8 red coins, the boss star for the boss */
  hidden: boolean;
  star?: StarId;
}

export interface CrateState {
  id: number;
  /** bottom centre */
  pos: Vec3;
  coins: number;
  broken: boolean;
}

export interface SpringState {
  pos: Vec3;
  power: number;
  /** tick of the last launch (animation) */
  firedAt: number;
}

export interface CheckpointState {
  pos: Vec3;
  yaw: number;
}

export interface PortalState {
  /** level behind it, null = still to come */
  to: string | null;
  /** foot of the opening */
  pos: Vec3;
  /** way out of it */
  yaw: number;
  open: boolean;
  /** the goal behind it has been reached before */
  done: boolean;
  /** collider that closes it */
  barrier: number;
}

export interface Projectile {
  pos: Vec3;
  vel: Vec3;
  life: number;
  /** sent back by the shield or the sword: now it hits enemies */
  reflected: boolean;
  /** index of the enemy that fired it */
  owner: number;
  alive: boolean;
}

/** Progress of the running level (shared by all players). */
export interface RunState {
  coins: number;
  redCoins: number;
  stars: StarId[];
  /** hits taken (incl. falls) */
  hits: number;
  /** index into checkpoints, −1 = spawn */
  checkpoint: number;
  finished: boolean;
  finishTick: number;
  /** tick of the first star (board `level:<id>:any`) */
  firstStarTick: number;
  /** level whose portal somebody went through (Burghof) */
  portal: string | null;
}

/** Things that happened in the world during a tick (sounds, particles, HUD messages). */
export const GEV = {
  coin: 1,
  redCoin: 2,
  star: 4,
  heart: 8,
  checkpoint: 16,
  crate: 32,
  enemyDown: 64,
  bossHit: 128,
  slam: 256,
  finish: 512,
  ko: 1024,
  reflect: 2048,
  shoot: 4096,
  redStar: 8192,
  bossDown: 16384,
  heal: 32768,
  coinStar: 65536,
  portal: 131072,
} as const;

/** red coins of a level */
export const RED_COINS = 8;
/** coins for the coin star */
export const COIN_STAR = 100;
const DEFAULT_SPRING = 15;
const STAR_RADIUS = 0.8;
const COIN_RADIUS = 0.45;
const SPRING_RADIUS = 0.65;
const CHECKPOINT_RADIUS = 1.1;
const PROJECTILE_RADIUS = 0.22;
/** half the depth of a portal in which it takes a player along */
const PORTAL_DEPTH = 0.45;

const v = (a: V3): Vec3 => ({ x: a[0], y: a[1], z: a[2] });

/** Vertical overlap of Spidi (feet at y) with a body from y0 to y1. */
const overlapY = (y: number, y0: number, y1: number) => y < y1 && y + PLAYER_HEIGHT > y0;

/**
 * The deterministic game simulation (concept 7.3): fixed 60 Hz, no DOM, no Three.js. The client
 * renders between two ticks; tests run it in Node. initPhysics() must have resolved before.
 */
export class Sim {
  readonly physics = new PhysicsWorld();
  readonly players: PlayerState[] = [];
  readonly platforms: PlatformState[] = [];
  readonly pickups: Pickup[] = [];
  readonly crates: CrateState[] = [];
  readonly springs: SpringState[] = [];
  readonly checkpoints: CheckpointState[] = [];
  readonly portals: PortalState[] = [];
  readonly enemies: EnemyState[] = [];
  readonly projectiles: Projectile[] = [];
  readonly boss: BossState | null = null;
  readonly run: RunState = { coins: 0, redCoins: 0, stars: [], hits: 0, checkpoint: -1, finished: false, finishTick: 0, firstStarTick: 0, portal: null };
  /** GEV bit field of the last tick */
  events = 0;
  /** debug overlay: no damage */
  invincible = false;
  private characters: Character[] = [];
  private platformDefs: MovingPlatformDef[];
  private route: RouteMap | null = null;
  tick = 0;

  constructor(
    readonly level: LevelDef,
    playerCount = 1,
    /** feel values; the debug overlay changes them live */
    readonly tuning: Tuning = tuningDefaults(),
    readonly enemyTuning: EnemyTuning = enemyTuningDefaults(),
    /** assist mode per player */
    assist: readonly boolean[] = [],
  ) {
    for (const s of levelShapes(level)) {
      if (s.kind === 'box') this.physics.addBox(s.at, s.half, s.rot);
      else if (s.kind === 'hull') this.physics.addHull(s.points);
      else if (s.kind === 'mesh') this.physics.addMesh(s.vertices, s.indices, s.invisible);
      else this.physics.addCylinder(s.at, s.halfHeight, s.radius);
    }
    for (const c of entitiesOf(level, 'crate')) {
      const id = this.physics.addBox({ x: c.at[0], y: c.at[1] + 0.5, z: c.at[2] }, { x: 0.5, y: 0.5, z: 0.5 }, { x: 0, y: 0, z: 0, w: 1 });
      this.crates.push({ id, pos: v(c.at), coins: c.coins ?? CRATE_COINS, broken: false });
    }
    for (const q of entitiesOf(level, 'portal')) {
      const half = { x: PORTAL_WIDTH / 2, y: PORTAL_HEIGHT / 2, z: 0.15 };
      const barrier = this.physics.addBox({ x: q.at[0], y: q.at[1] + half.y, z: q.at[2] }, half, quatFromEulerDeg(0, q.yaw / DEG, 0));
      this.portals.push({ to: q.to, pos: v(q.at), yaw: q.yaw, open: false, done: false, barrier });
    }
    // nothing can happen to anybody in the Burghof
    this.invincible = level.kind === 'hub';
    this.platformDefs = entitiesOf(level, 'platform');
    for (const def of this.platformDefs) {
      const pos = platformPosition(def, 0);
      const id = this.physics.addKinematicBox(pos, { x: def.size[0] / 2, y: def.size[1] / 2, z: def.size[2] / 2 });
      this.platforms.push({ id, pos, delta: { x: 0, y: 0, z: 0 } });
    }
    for (const p of coinPositions(level)) this.pickups.push({ kind: 'coin', pos: v(p), taken: false, hidden: false });
    for (const r of entitiesOf(level, 'redcoin')) this.pickups.push({ kind: 'redcoin', pos: v(r.at), taken: false, hidden: false });
    for (const h of entitiesOf(level, 'heart')) this.pickups.push({ kind: 'heart', pos: v(h.at), taken: false, hidden: false });
    for (const s of entitiesOf(level, 'star')) this.pickups.push({ kind: 'star', pos: v(s.at), taken: false, hidden: s.id === 'red' || s.id === 'boss', star: s.id });
    for (const s of entitiesOf(level, 'spring')) this.springs.push({ pos: v(s.at), power: s.power ?? DEFAULT_SPRING, firedAt: -999 });
    for (const c of entitiesOf(level, 'checkpoint')) this.checkpoints.push({ pos: v(c.at), yaw: c.yaw ?? level.spawnYaw });
    for (const e of entitiesOf(level, 'enemy')) this.enemies.push(createEnemy(e.kind, e.at, e.path));
    const boss = entitiesOf(level, 'boss')[0];
    if (boss) this.boss = createBoss(boss.kind, boss.at, boss.arena);

    for (let i = 0; i < playerCount; i++) {
      // several players stand side by side
      const spawn = { x: level.spawn[0] + i * 1.2, y: level.spawn[1] + 0.02, z: level.spawn[2] };
      const p = createPlayer(spawn, level.spawnYaw, assist[i]);
      p.health = maxHealth(p, this.tuning);
      this.players.push(p);
      this.characters.push(this.physics.addCharacter(spawn, { radius: PLAYER_RADIUS, halfHeight: PLAYER_HALF_HEIGHT }));
    }
    this.physics.sync();
  }

  /** Opens the portals of the Burghof; `done` = the arrow no longer leads there. */
  setPortals(state: (to: string) => { open: boolean; done: boolean }) {
    for (const q of this.portals) {
      Object.assign(q, q.to ? state(q.to) : { open: false, done: false });
      this.physics.setEnabled(q.barrier, !q.open);
    }
  }

  /** Simulation time in seconds. */
  get time() {
    return this.tick * DT;
  }

  /** At least one player uses the assist mode: slower enemies, and the run counts for its own board. */
  get assisted() {
    return this.players.some((p) => p.assist);
  }

  /** Enemy values in effect. */
  private get et() {
    return this.assisted ? pacedEnemies(this.enemyTuning, this.tuning.assistEnemyPace) : this.enemyTuning;
  }

  /** Time of the finished run (ms), or the running time. */
  get runMs() {
    return Math.round((this.run.finished ? this.run.finishTick : this.tick) * DT * 1000);
  }

  step(inputs: readonly PlayerInput[]) {
    this.tick++;
    this.events = 0;
    // players move first (against the platforms' old positions) and are carried by their delta
    const t = this.time;
    const next = this.platformDefs.map((def) => platformPosition(def, t));
    this.platforms.forEach((pl, i) => {
      const n = next[i];
      pl.delta = { x: n.x - pl.pos.x, y: n.y - pl.pos.y, z: n.z - pl.pos.z };
    });
    const carry = (id: number) => this.platforms.find((pl) => pl.id === id)?.delta ?? null;
    this.players.forEach((p, i) => {
      const before = p.health;
      const input = inputs[i] ?? NO_INPUT;
      const called = !!(input.buttons & ~p.prevButtons & BTN.lock) && this.toPartner(i);
      const wasBubble = p.mode === 'bubble';
      stepPlayer(p, input, this.tuning, {
        physics: this.physics, character: this.characters[i], carry, killY: this.level.killY,
        partnerSafe: (k) => this.players[k]?.safe ?? null,
      });
      // stepPlayer has cleared the event
      if (called) p.events |= EV.bubble;
      // a fall counts as a hit, also when the bubble makes it harmless
      if (!wasBubble && p.mode === 'bubble') this.run.hits++;
      if (p.events & EV.respawn) {
        this.run.hits++;
        if (this.invincible) p.health = before;
      }
    });
    this.platforms.forEach((pl, i) => {
      pl.pos = next[i];
      this.physics.setKinematic(pl.id, pl.pos);
    });
    this.physics.sync();

    if (!this.run.finished) {
      this.players.forEach((p, i) => this.interact(p, i, inputs[i] ?? NO_INPUT));
      this.stepEnemies();
      this.stepProjectiles();
      this.stepBoss();
      this.players.forEach((p, i) => {
        if (p.health > 0) return;
        const cp = this.checkpoints[this.run.checkpoint];
        const at = cp ? cp.pos : v(this.level.spawn);
        placePlayer(p, this.characters[i], { x: at.x, y: at.y + 0.02, z: at.z }, cp ? cp.yaw : this.level.spawnYaw);
        p.health = maxHealth(p, this.tuning);
        p.invuln = ticks(this.tuning.invulnMs);
        p.events |= EV.respawn;
        this.events |= GEV.ko;
      });
    }
  }

  /** Co-op: in a bubble to the nearest partner (button L1 / LB / Tab). */
  private toPartner(i: number) {
    const p = this.players[i];
    if (this.run.finished || p.mode === 'bubble' || p.mode === 'hurt') return false;
    let best = -1, bestD = Infinity;
    this.players.forEach((q, k) => {
      // not to somebody who is on the way here
      if (k === i || q.bubble?.partner === i) return;
      const d = Math.hypot(q.safe.x - p.pos.x, q.safe.y - p.pos.y, q.safe.z - p.pos.z);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    if (best < 0 || bestD < this.tuning.bubblePartnerMin) return false;
    startBubble(p, this.tuning, this.players[best].safe, best);
    return true;
  }

  // ---------------------------------------------------------------- pickups and level objects

  private interact(p: PlayerState, i: number, input: PlayerInput) {
    if (p.mode === 'bubble') return;
    const t = this.tuning;
    const mid = p.pos.y + PLAYER_HEIGHT / 2;
    for (const it of this.pickups) {
      if (it.taken || it.hidden) continue;
      const r = it.kind === 'star' ? STAR_RADIUS : COIN_RADIUS;
      if (Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z) > r + PLAYER_RADIUS || Math.abs(it.pos.y - mid) > r + PLAYER_HEIGHT / 2) continue;
      it.taken = true;
      if (it.kind === 'coin') this.addCoins(1);
      else if (it.kind === 'redcoin') {
        this.run.redCoins++;
        this.events |= GEV.redCoin;
        if (this.run.redCoins === RED_COINS) {
          for (const s of this.pickups) if (s.star === 'red') s.hidden = false;
          this.events |= GEV.redStar;
        }
      } else if (it.kind === 'heart') {
        for (const q of this.players) q.health = Math.min(maxHealth(q, t), q.health + 2);
        this.events |= GEV.heart;
      } else if (it.star) this.collectStar(it.star);
    }
    this.checkpoints.forEach((c, k) => {
      if (k === this.run.checkpoint || Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) > CHECKPOINT_RADIUS || Math.abs(c.pos.y - p.pos.y) > 1.5) return;
      this.run.checkpoint = k;
      for (const q of this.players) q.health = maxHealth(q, t);
      this.events |= GEV.checkpoint;
    });
    for (const q of this.portals) {
      if (!q.open || this.run.portal) continue;
      const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, dy = p.pos.y - q.pos.y;
      const along = -Math.sin(q.yaw) * dx - Math.cos(q.yaw) * dz, side = Math.cos(q.yaw) * dx - Math.sin(q.yaw) * dz;
      if (Math.abs(along) > PORTAL_DEPTH || Math.abs(side) > PORTAL_WIDTH / 2 || dy < -0.3 || dy > PORTAL_HEIGHT) continue;
      this.run.portal = q.to;
      this.events |= GEV.portal;
    }
    for (const s of this.springs) {
      const dy = p.pos.y - s.pos.y;
      if (p.vel.y > 0.5 || dy < -0.1 || dy > 0.35 || Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z) > SPRING_RADIUS) continue;
      // a ground pound onto the spring throws higher
      launchPlayer(p, t, s.power * (p.mode === 'groundPound' || p.mode === 'poundLand' ? 1.25 : 1));
      s.firedAt = this.tick;
    }
    for (const c of this.crates) {
      if (c.broken) continue;
      const pounded = p.events & EV.poundLand && p.groundId === c.id;
      if (pounded || this.swingHits(p, { x: c.pos.x, y: c.pos.y, z: c.pos.z }, 0.6, 1)) {
        c.broken = true;
        this.physics.setEnabled(c.id, false);
        this.addCoins(c.coins);
        this.events |= GEV.crate;
      }
    }
    for (const e of this.enemies) this.fightEnemy(p, i, e, input);
  }

  private addCoins(n: number) {
    const t = this.tuning;
    for (let k = 0; k < n; k++) {
      this.run.coins++;
      if (this.run.coins % t.coinsPerHeal === 0) {
        for (const q of this.players) {
          if (q.health < maxHealth(q, t)) {
            q.health++;
            this.events |= GEV.heal;
          }
        }
      }
      if (this.run.coins === COIN_STAR && this.level.kind === 'level') {
        this.collectStar('coins');
        this.events |= GEV.coinStar;
      }
    }
    this.events |= GEV.coin;
  }

  private collectStar(id: StarId) {
    if (this.run.stars.includes(id)) return;
    this.run.stars.push(id);
    if (!this.run.firstStarTick) this.run.firstStarTick = this.tick;
    this.events |= GEV.star;
    if (id === 'goal' || id === 'boss') {
      this.run.finished = true;
      this.run.finishTick = this.tick;
      this.events |= GEV.finish;
    }
  }

  // ---------------------------------------------------------------- combat

  /** Does a slash or spin of player p hit a body (feet `at`, radius r, height h)? */
  private swingHits(p: PlayerState, at: Vec3, r: number, h: number) {
    const t = this.tuning;
    if (!overlapY(p.pos.y - 0.2, at.y, at.y + h)) return false;
    if (p.spinTicks > 0) return Math.hypot(at.x - p.pos.x, at.z - p.pos.z) < t.spinRadius + r;
    if (p.attackTicks > 0) {
      const cx = p.pos.x - Math.sin(p.yaw) * t.attackRange, cz = p.pos.z - Math.cos(p.yaw) * t.attackRange;
      return Math.hypot(at.x - cx, at.z - cz) < t.attackRadius + r;
    }
    return false;
  }

  private hurt(p: PlayerState, from: Vec3) {
    if (this.invincible) return false;
    if (!hurtPlayer(p, this.tuning, from)) return false;
    this.run.hits++;
    return true;
  }

  private fightEnemy(p: PlayerState, i: number, e: EnemyState, input: PlayerInput) {
    if (!e.alive || e.mode === 'dead') return;
    const sz = ENEMY_SIZE[e.kind];
    const swingKey = p.swing * 8 + i;
    if (e.lastSwing !== swingKey && this.swingHits(p, e.pos, sz.r, sz.h)) {
      e.lastSwing = swingKey;
      if (e.kind === 'wackler' || e.kind === 'stachler') this.defeat(e);
      else stunEnemy(e, p.pos);
      return;
    }
    const hd = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    if (hd > sz.r + PLAYER_RADIUS || !overlapY(p.pos.y, e.pos.y, e.pos.y + sz.h)) return;
    const fromAbove = (p.vel.y < 0 || p.mode === 'groundPound') && p.pos.y >= e.pos.y + sz.h * 0.4;
    if (fromAbove) {
      if (e.kind === 'stachler' && e.mode !== 'stun') {
        if (!this.hurt(p, e.pos)) bouncePlayer(p, this.tuning, false);
        return;
      }
      this.defeat(e);
      bouncePlayer(p, this.tuning, !!(input.buttons & BTN.jump));
    } else if (isHarmful(e)) this.hurt(p, e.pos);
  }

  private defeat(e: EnemyState) {
    killEnemy(e);
    this.events |= GEV.enemyDown;
  }

  private nearestPlayer(at: Vec3, filter: (p: PlayerState) => boolean = () => true): Vec3 | null {
    let best: Vec3 | null = null, bestD = Infinity;
    for (const p of this.players) {
      if (p.mode === 'bubble' || !filter(p)) continue;
      const d = Math.hypot(p.pos.x - at.x, p.pos.y - at.y, p.pos.z - at.z);
      if (d < bestD) {
        bestD = d;
        best = p.pos;
      }
    }
    return best;
  }

  private groundBelow = (at: Vec3): number | null => {
    const from = { x: at.x, y: at.y + 0.5, z: at.z };
    const d = this.physics.castRay(from, { x: 0, y: -1, z: 0 }, 30);
    return d === null ? null : from.y - d;
  };

  private stepEnemies() {
    const et = this.et;
    this.enemies.forEach((e, idx) => {
      stepEnemy(e, {
        et,
        target: this.nearestPlayer(e.pos),
        groundBelow: this.groundBelow,
        killY: this.level.killY,
        shoot: (from, dir) => {
          const s = et.projectileSpeed;
          this.projectiles.push({ pos: from, vel: { x: dir.x * s, y: 0, z: dir.z * s }, life: ticks(et.projectileLifeMs), reflected: false, owner: idx, alive: true });
          this.events |= GEV.shoot;
        },
      });
    });
  }

  private stepProjectiles() {
    const t = this.tuning;
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      const speed = Math.hypot(pr.vel.x, pr.vel.y, pr.vel.z);
      const dir = { x: pr.vel.x / speed, y: pr.vel.y / speed, z: pr.vel.z / speed };
      const hit = this.physics.castRay(pr.pos, dir, speed * DT + PROJECTILE_RADIUS);
      pr.pos = { x: pr.pos.x + pr.vel.x * DT, y: pr.pos.y + pr.vel.y * DT, z: pr.pos.z + pr.vel.z * DT };
      if (hit !== null || --pr.life <= 0) {
        pr.alive = false;
        continue;
      }
      if (pr.reflected) {
        for (const e of this.enemies) {
          const sz = ENEMY_SIZE[e.kind];
          if (!e.alive || e.mode === 'dead' || Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z) > sz.r + PROJECTILE_RADIUS) continue;
          if (pr.pos.y < e.pos.y || pr.pos.y > e.pos.y + sz.h) continue;
          this.defeat(e);
          pr.alive = false;
        }
        continue;
      }
      for (const p of this.players) {
        if (p.mode === 'bubble') continue;
        if (Math.hypot(p.pos.x - pr.pos.x, p.pos.z - pr.pos.z) > PLAYER_RADIUS + PROJECTILE_RADIUS || pr.pos.y < p.pos.y || pr.pos.y > p.pos.y + PLAYER_HEIGHT) continue;
        // the shield blocks shots coming from the front, so does a swing of the sword
        const towards = Math.atan2(pr.vel.x, pr.vel.z); // facing of someone looking at the shot
        const frontal = Math.abs(Math.atan2(Math.sin(towards - p.yaw), Math.cos(towards - p.yaw))) < t.shieldAngleDeg * DEG;
        if ((p.shield && frontal) || this.swingHits(p, { x: pr.pos.x, y: pr.pos.y - 0.2, z: pr.pos.z }, PROJECTILE_RADIUS, 0.4)) {
          this.reflect(pr);
        } else {
          this.hurt(p, pr.pos);
          pr.alive = false;
        }
        break;
      }
    }
    // keep the array short: drop dead shots at the front
    while (this.projectiles.length && !this.projectiles[0].alive) this.projectiles.shift();
  }

  private reflect(pr: Projectile) {
    const owner = this.enemies[pr.owner];
    const s = Math.hypot(pr.vel.x, pr.vel.z) * 1.4;
    if (owner?.alive) {
      const dx = owner.pos.x - pr.pos.x, dz = owner.pos.z - pr.pos.z, d = Math.hypot(dx, dz) || 1;
      pr.vel = { x: (dx / d) * s, y: (owner.pos.y + 0.7 - pr.pos.y) / (d / s), z: (dz / d) * s };
    } else pr.vel = { x: -pr.vel.x, y: 0, z: -pr.vel.z };
    pr.reflected = true;
    pr.life = ticks(this.et.projectileLifeMs);
    this.events |= GEV.reflect;
  }

  private stepBoss() {
    const b = this.boss;
    if (!b) return;
    if (b.mode === 'defeated') return;
    const et = this.et;
    stepBoss(b, {
      et,
      target: this.nearestPlayer(b.pos, (p) => inArena(b, p.pos)),
      onSlam: () => (this.events |= GEV.slam),
      callMinions: (paths) => {
        for (const path of paths) this.enemies.push(createEnemy('wackler', [path[0].x, path[0].y, path[0].z], path.map((q) => [q.x, q.y, q.z] as V3)));
      },
    });
    this.players.forEach((p, i) => {
      if (p.mode === 'bubble') return;
      const hd = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
      const top = b.pos.y + bossHeight(b);
      if (b.mode === 'dizzy' && hd < BOSS_SIZE.r + PLAYER_RADIUS && p.pos.y <= top + 0.3 && p.pos.y >= top - 0.8 && p.vel.y <= 0) {
        // on his head: a ground pound hurts him, a plain jump only bounces off
        if (p.mode === 'groundPound' && hitBoss(b)) {
          this.events |= GEV.bossHit;
          if (b.hp <= 0) this.bossDefeated();
        }
        bouncePlayer(p, this.tuning, true);
        return;
      }
      if (hd < BOSS_SIZE.r + PLAYER_RADIUS && overlapY(p.pos.y, b.pos.y, top)) {
        if (bossHarmful(b)) this.hurt(p, b.pos);
        else {
          // he is sitting there: push Spidi out of his body
          const d = hd || 1;
          const out = BOSS_SIZE.r + PLAYER_RADIUS + 0.02;
          const at = { x: b.pos.x + ((p.pos.x - b.pos.x) / d) * out, y: p.pos.y, z: b.pos.z + ((p.pos.z - b.pos.z) / d) * out };
          this.characters[i].teleport(at);
          p.pos = at;
        }
      }
      for (const w of b.waves) {
        const d = Math.hypot(p.pos.x - w.centre.x, p.pos.z - w.centre.z);
        if (Math.abs(d - w.r) < et.shockwaveWidth / 2 && p.pos.y - w.centre.y < et.shockwaveHeight && p.pos.y > w.centre.y - 0.5) this.hurt(p, w.centre);
      }
    });
  }

  private bossDefeated() {
    for (const s of this.pickups) if (s.star === 'boss') s.hidden = false;
    // the helpers give up together with their king
    for (const e of this.enemies) if (e.alive) this.defeat(e);
    this.events |= GEV.bossDown;
  }

  // ---------------------------------------------------------------- queries

  /** Distance from a point straight down to the ground (blob shadow), ignoring player `ignore`. */
  groundDistance(from: Vec3, max: number, ignore = 0) {
    return this.physics.castRay(from, { x: 0, y: -1, z: 0 }, max, this.characters[ignore]);
  }

  /** Free distance along a ray, ignoring the players (camera collision). */
  rayDistance(from: Vec3, dir: Vec3, max: number) {
    return this.physics.castRay(from, dir, max, this.characters[0]);
  }

  /** Where to go next (glowing arrow of the assist mode): the next stage of the way to the goal star or the boss. */
  guide(i: number): Vec3 | null {
    if (this.run.finished) return null;
    if (this.portals.length) return this.portals.find((q) => q.open && !q.done)?.pos ?? null;
    const goal = this.pickups.find((s) => s.star === 'goal' || s.star === 'boss');
    if (!goal || goal.taken) return null;
    const p = this.players[i];
    if (this.boss && goal.hidden) return this.boss.pos;
    this.route ??= new RouteMap(this.level, this.tuning);
    return this.route.next(p.pos) ?? goal.pos;
  }

  /** Debug overlay: puts player 0 somewhere. */
  teleport(at: Vec3) {
    placePlayer(this.players[0], this.characters[0], at, this.players[0].yaw);
  }

  /**
   * Hash of the whole simulation state (FNV-1a over the float32 values): equal inputs must give equal
   * hashes, on every machine (determinism test, later replays).
   */
  hash(): string {
    const f = new Float32Array(1);
    const u = new Uint32Array(f.buffer);
    let h = 0x811c9dc5;
    const mix = (v: number) => {
      f[0] = v;
      h ^= u[0];
      h = Math.imul(h, 0x01000193) >>> 0;
    };
    const mix3 = (p: Vec3) => {
      mix(p.x);
      mix(p.y);
      mix(p.z);
    };
    const mixMode = (m: string) => mix(m.length * 31 + m.charCodeAt(0) + m.charCodeAt(m.length - 1) * 7);
    mix(this.tick);
    for (const p of this.players) {
      mix3(p.pos);
      mix3(p.vel);
      mix(p.yaw);
      mix(p.modeTicks);
      mixMode(p.mode);
      mix(p.chain);
      mix(p.health);
      mix(p.invuln);
    }
    for (const pl of this.platforms) mix3(pl.pos);
    mix(this.run.coins);
    mix(this.run.redCoins);
    mix(this.run.stars.length);
    mix(this.run.hits);
    for (const e of this.enemies) {
      mix3(e.pos);
      mix(e.alive ? 1 : 0);
      mixMode(e.mode);
    }
    if (this.boss) {
      mix3(this.boss.pos);
      mix(this.boss.hp);
      mixMode(this.boss.mode);
    }
    mix(this.projectiles.length);
    return h.toString(16).padStart(8, '0');
  }

  dispose() {
    this.physics.free();
  }
}
