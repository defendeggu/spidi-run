import { angleDiff, clamp, copy3, type Vec3 } from '../math';
import type { Character, MoveResult, PhysicsWorld } from '../physics/world';
import { BTN, type PlayerInput } from './input';
import type { Tuning } from './tuning';

/** Fixed simulation rate (concept 7.3). */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

export const ticks = (ms: number) => Math.round((ms / 1000) * TICK_RATE);

/** Capsule of Spidi: 1.2 m tall. */
export const PLAYER_RADIUS = 0.3;
export const PLAYER_HALF_HEIGHT = 0.3;
export const PLAYER_HEIGHT = 2 * (PLAYER_RADIUS + PLAYER_HALF_HEIGHT);
/** a return point after a fall needs ground this far around it */
const SAFE_MARGIN = 0.8;

export type PlayerMode = 'idle' | 'run' | 'land' | 'jump' | 'fall' | 'groundPound' | 'poundLand' | 'roll' | 'dive' | 'hurt' | 'bubble';

/** Things that happened during a tick (sounds, particles, camera shake on the client). */
export const EV = {
  jump: 1,
  doubleJump: 2,
  tripleJump: 4,
  land: 8,
  poundStart: 16,
  poundLand: 32,
  roll: 64,
  dive: 128,
  respawn: 256,
  hurt: 512,
  attack: 1024,
  spin: 2048,
  /** bounced off an enemy or the boss */
  bounce: 4096,
  spring: 8192,
  /** a bubble picks Spidi up / lets go of him */
  bubble: 16384,
  bubblePop: 32768,
} as const;

export interface PlayerState {
  /** feet position */
  pos: Vec3;
  vel: Vec3;
  /** facing (radians, 0 = towards −Z, positive = turned left) */
  yaw: number;
  mode: PlayerMode;
  /** ticks spent in the current mode */
  modeTicks: number;
  grounded: boolean;
  /** ticks since Spidi last stood on the ground (coyote time) */
  airTicks: number;
  /** remaining ticks of a buffered jump press */
  jumpBuffer: number;
  /** index of the last jump of the current chain (1 = single, 2 = double, 3 = triple), 0 = none */
  chain: number;
  /** ticks since the last landing out of a jump (for the chain window) */
  sinceLand: number;
  /** feet height at the start of the current jump (variable jump height) */
  jumpStartY: number;
  /** the jump has already been cut short */
  jumpCut: boolean;
  /** a dive is used up until the next landing */
  dived: boolean;
  /** horizontal speed limit in the air (keeps the momentum of a roll or dive) */
  airSpeed: number;
  /** collider id of the ground (moving platforms carry Spidi) */
  groundId: number;
  /** last position on solid, non-moving ground (return point after a fall) */
  safe: Vec3;
  prevButtons: number;
  /** EV bit field of the last tick */
  events: number;
  /** last physics contact (debug overlay) */
  wall: boolean;

  /** half hearts */
  health: number;
  /** remaining ticks without damage after a hit */
  invuln: number;
  /** remaining ticks of the slash / of the spin attack */
  attackTicks: number;
  spinTicks: number;
  attackCooldown: number;
  /** ticks the attack button has been held after a slash (charging the spin) */
  charge: number;
  /** counts every slash and spin: an enemy is hit at most once per swing */
  swing: number;
  /** holding the shield (△ on the ground) */
  shield: boolean;

  /** assist mode: more hearts, a bubble instead of a lost heart after a fall */
  assist: boolean;
  /** flight of the bubble (mode 'bubble') */
  bubble: Bubble | null;
}

export interface Bubble {
  from: Vec3;
  /** return point; follows the partner if it leads to one */
  to: Vec3;
  /** length of the flight (ticks) */
  len: number;
  /** index of the partner it leads to, −1 = back to the own safe ground */
  partner: number;
}

/** Full health in half hearts. */
export const maxHealth = (p: PlayerState, t: Tuning) => (p.assist ? t.assistMaxHealth : t.maxHealth);

export function createPlayer(spawn: Vec3, yaw = 0, assist = false): PlayerState {
  return {
    pos: copy3(spawn),
    vel: { x: 0, y: 0, z: 0 },
    yaw,
    mode: 'idle',
    modeTicks: 0,
    grounded: true,
    airTicks: 0,
    jumpBuffer: 0,
    chain: 0,
    sinceLand: 999,
    jumpStartY: spawn.y,
    jumpCut: false,
    dived: false,
    airSpeed: 0,
    groundId: -1,
    safe: copy3(spawn),
    prevButtons: 0,
    events: 0,
    wall: false,
    health: 6,
    invuln: 0,
    attackTicks: 0,
    spinTicks: 0,
    attackCooldown: 0,
    charge: 0,
    swing: 0,
    shield: false,
    assist,
    bubble: null,
  };
}

/** Everything a state function needs for one tick. */
export interface Ctx {
  p: PlayerState;
  input: PlayerInput;
  t: Tuning;
  /** buttons pressed this tick (edge) */
  pressed: number;
  /** buttons held */
  held: number;
  /** stick as world direction, length 0..1 */
  move: { x: number; z: number; len: number };
  /** arcade steering (BTN.steer): the facing follows left/right, not the move direction */
  arcade: boolean;
}

interface ModeDef {
  enter?(c: Ctx): void;
  /** returns the next mode, or nothing to stay */
  tick(c: Ctx): PlayerMode | void;
  exit?(c: Ctx): void;
}

const GROUND = new Set<PlayerMode>(['idle', 'run', 'land', 'roll', 'poundLand']);

export const isGroundMode = (m: PlayerMode) => GROUND.has(m);

// ------------------------------------------------------------------ helpers

/** Target speed for the stick deflection: walking up to walkStick, then rising to running speed. */
function stickSpeed(t: Tuning, len: number) {
  if (len <= 0) return 0;
  if (len <= t.walkStick) return (t.walkSpeed * len) / t.walkStick;
  return t.walkSpeed + ((t.runSpeed - t.walkSpeed) * (len - t.walkStick)) / (1 - t.walkStick);
}

/** Accelerates the horizontal velocity towards a target (brakes faster than it accelerates). */
function steer(p: PlayerState, tx: number, tz: number, accel: number, brake: number) {
  const dx = tx - p.vel.x, dz = tz - p.vel.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return;
  const speed = Math.hypot(p.vel.x, p.vel.z);
  const target = Math.hypot(tx, tz);
  const slowing = target < speed - 1e-6 || tx * p.vel.x + tz * p.vel.z < 0;
  const step = Math.min(d, (slowing ? brake : accel) * DT);
  p.vel.x += (dx / d) * step;
  p.vel.z += (dz / d) * step;
}
function turnTowards(p: PlayerState, x: number, z: number, rate: number) {
  if (Math.hypot(x, z) < 1e-4) return;
  const want = Math.atan2(-x, -z);
  const d = angleDiff(p.yaw, want);
  p.yaw += clamp(d, -rate * DT, rate * DT);
}

const forward = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

/** Turns towards the move direction; with arcade steering the facing is set by left/right instead. */
function face(c: Ctx, rate: number) {
  if (!c.arcade) turnTowards(c.p, c.move.x, c.move.z, rate);
}

/** Share of the steering speed per mode (arcade steering); modes left out cannot be steered. */
function steerFactor(t: Tuning, mode: PlayerMode) {
  switch (mode) {
    case 'idle':
    case 'run':
    case 'land':
      return 1;
    case 'jump':
    case 'fall':
      return t.steerAir;
    case 'roll':
      return t.steerRoll;
    case 'dive':
      return t.steerDive;
    default:
      return 0;
  }
}

/**
 * Arcade steering: left/right turns Spidi, forward runs straight along the facing, back walks
 * backwards. Returns the resulting move as a world direction, like the camera-relative stick.
 */
function arcadeMove(p: PlayerState, t: Tuning, turn: number, throttle: number) {
  if (Math.abs(turn) >= DEADZONE) p.yaw -= turn * t.steerRate * steerFactor(t, p.mode) * DT;
  if (Math.abs(throttle) < DEADZONE) return { x: 0, z: 0, len: 0 };
  const f = forward(p.yaw);
  const amount = throttle > 0 ? throttle : throttle * t.reverseFactor;
  return { x: f.x * amount, z: f.z * amount, len: Math.abs(amount) };
}

/** stick deflections below this count as zero */
const DEADZONE = 0.08;

/** Slower while attacking or holding the shield. */
function combatFactor(p: PlayerState, t: Tuning) {
  if (p.spinTicks > 0) return t.spinMoveFactor;
  if (p.attackTicks > 0) return t.attackMoveFactor;
  if (p.shield) return t.shieldMoveFactor;
  return 1;
}

/** Ground movement with the stick (idle, run, land). */
function groundMove(c: Ctx, factor = 1) {
  const { p, t, move } = c;
  const speed = stickSpeed(t, move.len) * factor * combatFactor(p, t);
  const dir = move.len > 0 ? { x: move.x / move.len, z: move.z / move.len } : { x: 0, z: 0 };
  steer(p, dir.x * speed, dir.z * speed, t.accel, t.brake);
  // behind the shield Spidi keeps facing forward and side-steps
  if (!p.shield) face(c, t.turnRate);
}

/** Air control: weaker acceleration, the speed limit of the take-off is kept. */
function airMove(c: Ctx) {
  const { p, t, move } = c;
  const limit = Math.max(stickSpeed(t, move.len), 0);
  const cap = Math.max(p.airSpeed, t.runSpeed);
  const dir = move.len > 0 ? { x: move.x / move.len, z: move.z / move.len } : { x: 0, z: 0 };
  const speed = Math.hypot(p.vel.x, p.vel.z);
  if (move.len > 0) {
    // pushing on: keep up to the take-off speed; pulling back or sideways: steer with air control
    const along = (p.vel.x * dir.x + p.vel.z * dir.z) / Math.max(speed, 1e-6);
    const target = along > 0.7 ? Math.min(cap, Math.max(limit, speed)) : limit;
    steer(p, dir.x * target, dir.z * target, t.accel * t.airControl, t.brake * t.airControl);
  } else {
    // no input: drift on, slowing down gently
    steer(p, 0, 0, 0, t.brake * t.airControl * 0.25);
  }
  face(c, t.turnRate * 0.5);
}

function gravity(p: PlayerState, t: Tuning) {
  const g = p.vel.y > 0 ? t.gravityUp : t.gravityDown;
  p.vel.y = Math.max(p.vel.y - g * DT, -t.maxFallSpeed);
}

/**
 * Upward speed for a rise of height h. The tick-wise integration misses the analytic height v²/2g by
 * about v·dt/2: too high when the first move happens before gravity (take-off), too low when gravity
 * acts first (cut in the air). Compensated here, so the tuned heights are reached exactly.
 */
function jumpVelocity(t: Tuning, h: number, gravityFirst = false) {
  const a = (t.gravityUp * DT) / 2;
  return (gravityFirst ? a : -a) + Math.sqrt(a * a + 2 * t.gravityUp * Math.max(0, h));
}

/** Starts a jump; the chain continues if Spidi landed only just now. */
function startJump(c: Ctx): PlayerMode {
  const { p, t } = c;
  const speed = Math.hypot(p.vel.x, p.vel.z);
  const chained = p.sinceLand <= ticks(t.chainWindowMs);
  let n = chained ? p.chain + 1 : 1;
  if (n === 3 && speed < t.tripleMinSpeed) n = 2;
  if (n > 3) n = 1;
  p.chain = n;
  const h = n === 3 ? t.tripleJumpHeight : n === 2 ? t.doubleJumpHeight : t.jumpHeight;
  p.vel.y = jumpVelocity(t, h);
  p.jumpStartY = p.pos.y;
  p.jumpCut = false;
  p.airSpeed = Math.max(speed, t.runSpeed);
  p.jumpBuffer = 0;
  p.airTicks = 999; // no coyote jump after a real jump
  p.events |= n === 3 ? EV.tripleJump : n === 2 ? EV.doubleJump : EV.jump;
  return 'jump';
}

/** Ground modes that allow jumping, rolling and walking off edges share this. */
function groundActions(c: Ctx): PlayerMode | void {
  const { p, pressed } = c;
  if (pressed & BTN.jump || p.jumpBuffer > 0) return startJump(c);
  if (pressed & BTN.roll) return 'roll';
  if (!p.grounded) return 'fall';
}

// ------------------------------------------------------------------ modes

const MODES: Record<PlayerMode, ModeDef> = {
  idle: {
    tick(c) {
      groundMove(c);
      const next = groundActions(c);
      if (next) return next;
      if (c.move.len > 0 || Math.hypot(c.p.vel.x, c.p.vel.z) > 0.1) return 'run';
    },
  },

  run: {
    tick(c) {
      groundMove(c);
      const next = groundActions(c);
      if (next) return next;
      if (c.move.len === 0 && Math.hypot(c.p.vel.x, c.p.vel.z) < 0.1) return 'idle';
    },
  },

  /** short landing phase: the chain window runs, the speed is a bit reduced */
  land: {
    tick(c) {
      groundMove(c, 0.85);
      const next = groundActions(c);
      if (next) return next;
      if (c.p.modeTicks >= ticks(c.t.landMs)) return c.move.len > 0 ? 'run' : 'idle';
    },
  },

  jump: {
    tick(c) {
      const { p, t, held } = c;
      // variable height: releasing the button cuts the jump so a tap reaches jumpHeightMin
      if (!(held & BTN.jump) && !p.jumpCut && p.vel.y > 0) {
        p.jumpCut = true;
        const rest = t.jumpHeightMin - (p.pos.y - p.jumpStartY);
        p.vel.y = Math.min(p.vel.y, jumpVelocity(t, rest, true));
      }
      if (c.pressed & BTN.jump) p.jumpBuffer = ticks(t.jumpBufferMs) + 1;
      airMove(c);
      gravity(p, t);
      const next = airActions(c);
      if (next) return next;
      if (p.vel.y <= 0) return 'fall';
    },
  },

  fall: {
    tick(c) {
      const { p, t, pressed } = c;
      // coyote time: a jump shortly after walking off an edge still counts
      if (pressed & BTN.jump && p.airTicks <= ticks(t.coyoteMs)) return startJump(c);
      if (pressed & BTN.jump) p.jumpBuffer = ticks(t.jumpBufferMs) + 1;
      airMove(c);
      gravity(p, t);
      return airActions(c);
    },
  },

  groundPound: {
    enter(c) {
      c.p.vel = { x: 0, y: 0, z: 0 };
      c.p.events |= EV.poundStart;
    },
    tick(c) {
      const { p, t } = c;
      if (p.modeTicks < ticks(t.poundHangMs)) p.vel = { x: 0, y: 0, z: 0 };
      else p.vel = { x: 0, y: -t.poundSpeed, z: 0 };
      if (p.grounded && p.modeTicks > 0) return 'poundLand';
    },
  },

  poundLand: {
    enter(c) {
      c.p.events |= EV.poundLand;
      c.p.vel.x = c.p.vel.z = 0;
    },
    tick(c) {
      const { p, t, pressed } = c;
      if (!p.grounded) return 'fall';
      // a jump right out of the impact is allowed (it is the classic high jump of the genre)
      if (pressed & BTN.jump) return startJump(c);
      if (p.modeTicks >= ticks(t.poundRecoverMs)) return 'idle';
    },
  },

  roll: {
    enter(c) {
      const { p, t, move } = c;
      if (move.len > 0.2 && !c.arcade) p.yaw = Math.atan2(-move.x, -move.z);
      const f = forward(p.yaw);
      p.vel.x = f.x * t.rollSpeed;
      p.vel.z = f.z * t.rollSpeed;
      p.events |= EV.roll;
    },
    tick(c) {
      const { p, t, pressed } = c;
      // slight steering while rolling
      face(c, t.turnRate * 0.25);
      const f = forward(p.yaw);
      const speed = t.rollSpeed;
      p.vel.x = f.x * speed;
      p.vel.z = f.z * speed;
      if (pressed & BTN.jump) return startJump(c);
      if (!p.grounded) {
        p.airSpeed = speed;
        return 'fall';
      }
      if (p.modeTicks >= ticks(t.rollMs)) return 'land';
    },
  },

  /** knocked back after a hit, no control for a moment */
  hurt: {
    tick(c) {
      const { p, t } = c;
      gravity(p, t);
      if (p.grounded) steer(p, 0, 0, 0, t.brake * 0.3);
      if (p.grounded && p.modeTicks >= ticks(t.hurtMs)) return 'idle';
    },
  },

  /** floats without control and collisions: stepBubble() moves it */
  bubble: { tick() {} },

  dive: {
    enter(c) {
      const { p, t, move } = c;
      if (move.len > 0.2 && !c.arcade) p.yaw = Math.atan2(-move.x, -move.z);
      const f = forward(p.yaw);
      const speed = Math.max(t.diveSpeed, Math.hypot(p.vel.x, p.vel.z));
      p.vel.x = f.x * speed;
      p.vel.z = f.z * speed;
      p.vel.y = Math.max(p.vel.y, t.diveUp);
      p.airSpeed = speed;
      p.dived = true;
      p.events |= EV.dive;
    },
    tick(c) {
      const { p, t } = c;
      face(c, t.turnRate * 0.15);
      const f = forward(p.yaw);
      const speed = Math.hypot(p.vel.x, p.vel.z);
      p.vel.x = f.x * speed;
      p.vel.z = f.z * speed;
      gravity(p, t);
      if (c.pressed & BTN.stomp) return 'groundPound';
    },
  },
};

function airActions(c: Ctx): PlayerMode | void {
  const { p, pressed } = c;
  if (pressed & BTN.stomp) return 'groundPound';
  if (pressed & BTN.roll && !p.dived) return 'dive';
}

function setMode(c: Ctx, next: PlayerMode) {
  const { p } = c;
  if (next === p.mode) return;
  MODES[p.mode].exit?.(c);
  p.mode = next;
  p.modeTicks = 0;
  MODES[next].enter?.(c);
}

// ------------------------------------------------------------------ tick

export interface PlayerEnv {
  physics: PhysicsWorld;
  character: Character;
  /** translation of a moving ground since the last tick (by collider id) */
  carry(groundId: number): Vec3 | null;
  killY: number;
  /** safe ground of the partner a bubble leads to */
  partnerSafe(partner: number): Vec3 | null;
}

/** One simulation tick of a player: state machine, then the character controller. */
export function stepPlayer(p: PlayerState, input: PlayerInput, t: Tuning, env: PlayerEnv) {
  p.events = 0;
  const held = input.buttons;
  const pressed = held & ~p.prevButtons;
  p.prevButtons = held;
  const mx = input.moveX / 127, mz = input.moveZ / 127;
  const arcade = !!(held & BTN.steer);
  const len = Math.min(1, Math.hypot(mx, mz));
  const move = arcade ? arcadeMove(p, t, mx, mz) : { x: mx, z: mz, len: len < DEADZONE ? 0 : len };
  const c: Ctx = { p, input, t, pressed, held, move, arcade };
  if (c.move.len === 0) c.move.x = c.move.z = 0;

  if (p.jumpBuffer > 0) p.jumpBuffer--;
  if (p.invuln > 0) p.invuln--;
  p.modeTicks++;
  if (p.mode === 'bubble') {
    stepBubble(p, t, env);
    return;
  }
  combat(c);
  const next = MODES[p.mode].tick(c);
  if (next) setMode(c, next);

  // on the ground: press lightly downwards so slopes and steps keep contact
  const ground = isGroundMode(p.mode);
  if (ground) p.vel.y = -2;
  const delta = { x: p.vel.x * DT, y: p.vel.y * DT, z: p.vel.z * DT };
  // a moving platform takes Spidi along directly (through the controller it would at times be blocked)
  const carried = p.grounded ? env.carry(p.groundId) : null;
  if (carried && (carried.x || carried.y || carried.z)) env.character.teleport({ x: p.pos.x + carried.x, y: p.pos.y + carried.y, z: p.pos.z + carried.z });
  const r = env.character.move(delta, { stepHeight: t.stepHeight, maxSlopeDeg: t.maxSlopeDeg, onGround: ground });
  p.pos = env.character.position();
  afterMove(c, r, env);

  if (p.pos.y < env.killY) {
    if (p.assist) {
      startBubble(p, t, p.safe);
      return;
    }
    respawn(p, env);
    p.health = Math.max(0, p.health - t.fallDamage);
  }
}

/** A bubble picks Spidi up and carries him to `to` (safe ground), or to partner number `partner`. */
export function startBubble(p: PlayerState, t: Tuning, to: Vec3, partner = -1) {
  const d = Math.hypot(to.x - p.pos.x, to.y - p.pos.y, to.z - p.pos.z);
  const len = clamp(ticks((d / t.bubbleSpeed) * 1000), ticks(t.bubbleMinMs), ticks(t.bubbleMaxMs));
  p.bubble = { from: copy3(p.pos), to: copy3(to), len, partner };
  p.vel = { x: 0, y: 0, z: 0 };
  p.mode = 'bubble';
  p.modeTicks = 0;
  p.chain = 0;
  p.jumpBuffer = 0;
  p.grounded = false;
  p.groundId = -1;
  p.attackTicks = p.spinTicks = p.charge = 0;
  p.shield = false;
  p.events |= EV.bubble;
}

/** Share of a flight phase that runs from u0 to u1, eased. */
function phase(u: number, u0: number, u1: number) {
  const f = clamp((u - u0) / (u1 - u0), 0, 1);
  return f * f * (3 - 2 * f);
}

/** how fast the end of the flight catches up with a running partner (m/s) */
const BUBBLE_CHASE = 25;

/** Up first, then across, then down: so the bubble comes out of the abyss beside the island. */
function stepBubble(p: PlayerState, t: Tuning, env: PlayerEnv) {
  const b = p.bubble!;
  const goal = (b.partner >= 0 && env.partnerSafe(b.partner)) || b.to;
  const dx = goal.x - b.to.x, dy = goal.y - b.to.y, dz = goal.z - b.to.z;
  const d = Math.hypot(dx, dy, dz);
  const f = d > 0 ? Math.min(1, (BUBBLE_CHASE * DT) / d) : 1;
  b.to = f === 1 ? copy3(goal) : { x: b.to.x + dx * f, y: b.to.y + dy * f, z: b.to.z + dz * f };

  const u = Math.min(1, p.modeTicks / b.len);
  const top = Math.max(b.from.y, b.to.y) + t.bubbleRise;
  const up = phase(u, 0, 0.5), across = phase(u, 0.25, 0.9), down = phase(u, 0.65, 1);
  p.pos = {
    x: b.from.x + (b.to.x - b.from.x) * across,
    y: b.from.y + (top - b.from.y) * up - (top - b.to.y - t.bubbleDrop) * down,
    z: b.from.z + (b.to.z - b.from.z) * across,
  };
  env.character.teleport(p.pos);
  // over solid ground only: a partner that ran on is caught up with first
  if (u < 1 || f < 1) return;
  p.safe = copy3(b.to);
  p.bubble = null;
  p.mode = 'fall';
  p.modeTicks = 0;
  p.airTicks = 999;
  p.airSpeed = 0;
  p.jumpStartY = p.pos.y;
  p.dived = false;
  p.invuln = Math.max(p.invuln, ticks(t.invulnMs));
  p.events |= EV.bubblePop;
}

/** modes in which Spidi can attack and hold the shield */
const CAN_ATTACK = new Set<PlayerMode>(['idle', 'run', 'land', 'jump', 'fall']);

/** Slash, spin attack (hold and release) and shield; they run alongside the movement modes. */
function combat(c: Ctx) {
  const { p, t, pressed, held } = c;
  if (p.attackTicks > 0) p.attackTicks--;
  if (p.spinTicks > 0) p.spinTicks--;
  if (p.attackCooldown > 0) p.attackCooldown--;
  const free = CAN_ATTACK.has(p.mode);
  if (!free) {
    p.attackTicks = p.spinTicks = p.charge = 0;
    p.shield = false;
    return;
  }
  if (pressed & BTN.attack && p.attackCooldown === 0 && p.spinTicks === 0) {
    p.attackTicks = ticks(t.attackMs);
    p.attackCooldown = ticks(t.attackMs + t.attackCooldownMs);
    p.charge = 0;
    p.swing++;
    p.events |= EV.attack;
  } else if (held & BTN.attack) {
    p.charge++;
  } else {
    if (p.charge >= ticks(t.spinChargeMs)) {
      p.spinTicks = ticks(t.spinMs);
      p.attackTicks = 0;
      p.swing++;
      p.events |= EV.spin;
    }
    p.charge = 0;
  }
  p.shield = !!(held & BTN.item) && p.grounded && isGroundMode(p.mode) && p.attackTicks === 0 && p.spinTicks === 0;
}

/** Hit by an enemy at `from`: damage, knockback, blinking. False if Spidi is invulnerable. */
export function hurtPlayer(p: PlayerState, t: Tuning, from: Vec3, damage = t.hitDamage): boolean {
  if (p.invuln > 0 || p.health <= 0 || p.mode === 'bubble') return false;
  p.health = Math.max(0, p.health - damage);
  p.invuln = ticks(t.invulnMs);
  const dx = p.pos.x - from.x, dz = p.pos.z - from.z;
  const d = Math.hypot(dx, dz) || 1;
  p.vel = { x: (dx / d) * t.knockback, y: t.knockbackUp, z: (dz / d) * t.knockback };
  p.mode = 'hurt';
  p.modeTicks = 0;
  p.chain = 0;
  p.attackTicks = p.spinTicks = p.charge = 0;
  p.shield = false;
  p.events |= EV.hurt;
  return true;
}

/** Bounces Spidi up after jumping on an enemy; holding jump bounces higher. */
export function bouncePlayer(p: PlayerState, t: Tuning, held: boolean) {
  p.vel.y = jumpVelocity(t, held ? t.stompBounce : t.stompBounceMin);
  p.mode = 'jump';
  p.modeTicks = 0;
  p.jumpStartY = p.pos.y;
  // a held bounce is not cut when the button is let go of later
  p.jumpCut = !held;
  p.dived = false;
  p.airSpeed = Math.max(Math.hypot(p.vel.x, p.vel.z), t.runSpeed);
  p.events |= EV.bounce;
}

/** A spring throws Spidi up with `speed` m/s. */
export function launchPlayer(p: PlayerState, t: Tuning, speed: number) {
  p.vel.y = speed;
  p.mode = 'jump';
  p.modeTicks = 0;
  p.jumpStartY = p.pos.y;
  p.jumpCut = true;
  p.chain = 0;
  p.dived = false;
  p.airTicks = 999;
  p.airSpeed = Math.max(Math.hypot(p.vel.x, p.vel.z), t.runSpeed);
  p.events |= EV.spring;
}

/** Puts Spidi somewhere (checkpoint after losing all hearts, level start). */
export function placePlayer(p: PlayerState, character: Character, at: Vec3, yaw: number) {
  character.teleport(at);
  p.pos = copy3(at);
  p.safe = copy3(at);
  p.vel = { x: 0, y: 0, z: 0 };
  p.yaw = yaw;
  p.mode = 'idle';
  p.modeTicks = 0;
  p.chain = 0;
  p.grounded = true;
  p.attackTicks = p.spinTicks = p.charge = 0;
  p.shield = false;
  p.bubble = null;
}

function afterMove(c: Ctx, r: MoveResult, env: PlayerEnv) {
  const { p } = c;
  const wasGrounded = p.grounded;
  p.grounded = r.grounded;
  p.groundId = r.grounded ? r.groundId : -1;
  p.wall = r.hitWall;
  if (r.hitCeiling && p.vel.y > 0) p.vel.y = 0;
  if (p.grounded) {
    p.airTicks = 0;
    p.dived = false;
    if (p.mode === 'hurt') {
      // lands without a landing phase; the hurt mode ends by itself
      if (p.vel.y < 0) p.vel.y = 0;
      p.sinceLand++;
    } else if (!isGroundMode(p.mode)) {
      if (p.mode === 'groundPound') {
        if (p.modeTicks > 0) setMode(c, 'poundLand');
      } else if (p.vel.y <= 0) {
        p.events |= EV.land;
        p.sinceLand = 0;
        p.vel.y = 0;
        // a triple jump ends the chain
        if (p.chain >= 3 || p.mode === 'dive') p.chain = 0;
        setMode(c, 'land');
        // buffered jump: the press shortly before landing is executed right away
        if (p.jumpBuffer > 0) setMode(c, startJump(c));
      }
    } else {
      p.sinceLand++;
    }
    // remember solid, static ground as the return point after a fall (not right at an edge)
    if (wasGrounded && p.groundId >= 0 && !env.physics.isKinematic(p.groundId) && isGroundMode(p.mode) && env.physics.solidAround(p.pos, SAFE_MARGIN)) {
      p.safe = copy3(p.pos);
    }
  } else {
    p.airTicks++;
    p.sinceLand++;
  }
}

function respawn(p: PlayerState, env: PlayerEnv) {
  env.character.teleport(p.safe);
  p.pos = copy3(p.safe);
  p.vel = { x: 0, y: 0, z: 0 };
  p.mode = 'idle';
  p.modeTicks = 0;
  p.chain = 0;
  p.grounded = true;
  p.events |= EV.respawn;
}
