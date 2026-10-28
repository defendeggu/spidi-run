import { quatFromEulerDeg, type Vec3 } from '../math';
import { platformPosition } from '../levels/platformPath';
import { toVec, type TestLevelDef } from '../levels/types';
import { PhysicsWorld, type Character } from '../physics/world';
import { NO_INPUT, type PlayerInput } from '../player/input';
import { createPlayer, DT, PLAYER_HALF_HEIGHT, PLAYER_RADIUS, stepPlayer, type PlayerState } from '../player/player';
import { tuningDefaults, type Tuning } from '../player/tuning';

export interface PlatformState {
  id: number;
  pos: Vec3;
  /** translation in the last tick */
  delta: Vec3;
}

/**
 * The deterministic game simulation (concept 7.3): fixed 60 Hz, no DOM, no Three.js. The client
 * renders between two ticks; tests run it in Node. initPhysics() must have resolved before.
 */
export class Sim {
  readonly physics = new PhysicsWorld();
  readonly players: PlayerState[] = [];
  readonly platforms: PlatformState[] = [];
  private characters: Character[] = [];
  tick = 0;

  constructor(
    readonly level: TestLevelDef,
    playerCount = 1,
    /** feel values; the debug overlay changes them live */
    readonly tuning: Tuning = tuningDefaults(),
  ) {
    for (const b of level.boxes) {
      const [sx, sy, sz] = b.size;
      this.physics.addBox(toVec(b.at), { x: sx / 2, y: sy / 2, z: sz / 2 }, quatFromEulerDeg(...(b.rot ?? [0, 0, 0])));
    }
    for (const def of level.platforms) {
      const pos = platformPosition(def, 0);
      const id = this.physics.addKinematicBox(pos, { x: def.size[0] / 2, y: def.size[1] / 2, z: def.size[2] / 2 });
      this.platforms.push({ id, pos, delta: { x: 0, y: 0, z: 0 } });
    }
    for (let i = 0; i < playerCount; i++) {
      // several players stand side by side
      const spawn = { x: level.spawn[0] + i * 1.2, y: level.spawn[1] + 0.02, z: level.spawn[2] };
      this.players.push(createPlayer(spawn, level.spawnYaw));
      this.characters.push(this.physics.addCharacter(spawn, { radius: PLAYER_RADIUS, halfHeight: PLAYER_HALF_HEIGHT }));
    }
    this.physics.sync();
  }

  /** Simulation time in seconds. */
  get time() {
    return this.tick * DT;
  }

  step(inputs: readonly PlayerInput[]) {
    this.tick++;
    // players move first (against the platforms' old positions) and are carried by their delta
    const t = this.time;
    const next = this.level.platforms.map((def) => platformPosition(def, t));
    this.platforms.forEach((pl, i) => {
      const n = next[i];
      pl.delta = { x: n.x - pl.pos.x, y: n.y - pl.pos.y, z: n.z - pl.pos.z };
    });
    const carry = (id: number) => this.platforms.find((pl) => pl.id === id)?.delta ?? null;
    this.players.forEach((p, i) => {
      stepPlayer(p, inputs[i] ?? NO_INPUT, this.tuning, { physics: this.physics, character: this.characters[i], carry, killY: this.level.killY });
    });
    this.platforms.forEach((pl, i) => {
      pl.pos = next[i];
      this.physics.setKinematic(pl.id, pl.pos);
    });
    this.physics.sync();
  }

  /** Distance from a point straight down to the ground (blob shadow), ignoring player `ignore`. */
  groundDistance(from: Vec3, max: number, ignore = 0) {
    return this.physics.castRay(from, { x: 0, y: -1, z: 0 }, max, this.characters[ignore]);
  }

  /** Free distance along a ray, ignoring the players (camera collision). */
  rayDistance(from: Vec3, dir: Vec3, max: number) {
    return this.physics.castRay(from, dir, max, this.characters[0]);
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
    mix(this.tick);
    for (const p of this.players) {
      for (const v of [p.pos, p.vel]) {
        mix(v.x);
        mix(v.y);
        mix(v.z);
      }
      mix(p.yaw);
      mix(p.modeTicks);
      mix(p.mode.length * 31 + p.mode.charCodeAt(0));
      mix(p.chain);
    }
    for (const pl of this.platforms) {
      mix(pl.pos.x);
      mix(pl.pos.y);
      mix(pl.pos.z);
    }
    return h.toString(16).padStart(8, '0');
  }

  dispose() {
    this.physics.free();
  }
}
