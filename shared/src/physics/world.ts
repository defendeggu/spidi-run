import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Quat, Vec3 } from '../math';

/**
 * Encapsulation of the physics engine (Rapier, deterministic build). The rest of the game only uses
 * this module, so the engine could be replaced by own capsule-vs-box collision code (concept 7.1).
 *
 * Coordinates: Y up, metres. Characters are capsules whose position is the point between the feet.
 */

let ready: Promise<void> | null = null;

/** Loads the WebAssembly module once; must have resolved before a PhysicsWorld is created. */
export function initPhysics(): Promise<void> {
  ready ??= RAPIER.init();
  return ready;
}

/** Collision shapes as the debug overlay draws them. */
export type DebugShape =
  | { kind: 'box'; id: number; at: Vec3; half: Vec3; rot: Quat; dynamic: boolean }
  | { kind: 'hull'; id: number; points: Vec3[] }
  | { kind: 'cylinder'; id: number; at: Vec3; halfHeight: number; radius: number }
  | { kind: 'mesh'; id: number; vertices: Float32Array; indices: Uint32Array };

export interface CharacterOptions {
  radius: number;
  /** half of the cylinder part of the capsule (total height = 2 · (halfHeight + radius)) */
  halfHeight: number;
}

export interface MoveResult {
  /** translation actually applied */
  moved: Vec3;
  grounded: boolean;
  hitCeiling: boolean;
  /** a wall was touched (normal mostly horizontal) */
  hitWall: boolean;
  /** collider id of the ground below (−1 if none) */
  groundId: number;
}

export interface MoveSettings {
  stepHeight: number;
  maxSlopeDeg: number;
  /** step up / snap down to the ground (only on the ground, not while jumping) */
  onGround: boolean;
}

const SKIN = 0.02;

export class Character {
  private feet: Vec3;

  constructor(
    private world: PhysicsWorld,
    readonly body: RAPIER.RigidBody,
    readonly collider: RAPIER.Collider,
    private ctrl: RAPIER.KinematicCharacterController,
    readonly lift: number,
  ) {
    const t = body.translation();
    this.feet = { x: t.x, y: t.y - lift, z: t.z };
  }

  /** feet position (already including a move of this tick that the world applies on sync()) */
  position(): Vec3 {
    return { ...this.feet };
  }

  /** Puts the character somewhere without collision checks (respawn, carried by a platform). */
  teleport(feet: Vec3) {
    this.feet = { ...feet };
    const p = { x: feet.x, y: feet.y + this.lift, z: feet.z };
    this.body.setTranslation(p, true);
    this.body.setNextKinematicTranslation(p);
    this.world.propagate();
  }

  /** Moves by `delta` with sliding, stepping and slope limits; the body is updated immediately. */
  move(delta: Vec3, s: MoveSettings): MoveResult {
    const c = this.ctrl;
    c.setMaxSlopeClimbAngle((s.maxSlopeDeg * Math.PI) / 180);
    c.setMinSlopeSlideAngle((s.maxSlopeDeg * Math.PI) / 180);
    if (s.onGround) {
      c.enableAutostep(s.stepHeight, 0.15, false);
      c.enableSnapToGround(0.3);
    } else {
      c.disableAutostep();
      c.disableSnapToGround();
    }
    // only level geometry blocks a character, never another player
    c.computeColliderMovement(this.collider, delta, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, (other) => this.world.isLevel(other));
    const m = c.computedMovement();
    const res: MoveResult = { moved: { x: m.x, y: m.y, z: m.z }, grounded: c.computedGrounded(), hitCeiling: false, hitWall: false, groundId: -1 };
    for (let i = 0; i < c.numComputedCollisions(); i++) {
      const hit = c.computedCollision(i);
      const n = hit?.normal1;
      if (!hit || !n) continue;
      if (n.y > 0.6) res.groundId = this.world.idOf(hit.collider);
      else if (n.y < -0.6) res.hitCeiling = true;
      else if (Math.abs(n.y) < 0.3) res.hitWall = true;
    }
    if (res.grounded && res.groundId < 0) res.groundId = this.world.groundBelow(this);
    this.feet = { x: this.feet.x + m.x, y: this.feet.y + m.y, z: this.feet.z + m.z };
    this.body.setNextKinematicTranslation({ x: this.feet.x, y: this.feet.y + this.lift, z: this.feet.z });
    return res;
  }
}

export class PhysicsWorld {
  private world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private ids = new Map<number, number>();
  private kinematic = new Map<number, RAPIER.Collider>();
  private colliders = new Map<number, RAPIER.Collider>();
  private invisible = new Set<number>();
  readonly shapes: DebugShape[] = [];
  private nextId = 0;

  constructor() {
    this.world.timestep = 1 / 60;
  }

  isLevel(c: RAPIER.Collider) {
    return this.ids.has(c.handle);
  }

  idOf(c: RAPIER.Collider | null | undefined) {
    return c ? (this.ids.get(c.handle) ?? -1) : -1;
  }

  private register(c: RAPIER.Collider) {
    const id = this.nextId++;
    this.ids.set(c.handle, id);
    this.colliders.set(id, c);
    return id;
  }

  /** Static box; returns its collider id. */
  addBox(at: Vec3, half: Vec3, rot: Quat): number {
    const id = this.register(this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(at.x, at.y, at.z).setRotation(rot)));
    this.shapes.push({ kind: 'box', id, at: { ...at }, half: { ...half }, rot: { ...rot }, dynamic: false });
    return id;
  }

  /** Static convex hull of some points (ramps); returns its collider id. */
  addHull(points: Vec3[]): number {
    const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(points.flatMap((p) => [p.x, p.y, p.z])));
    if (!desc) throw new Error('degenerate hull');
    const id = this.register(this.world.createCollider(desc));
    this.shapes.push({ kind: 'hull', id, points: points.map((p) => ({ ...p })) });
    return id;
  }

  /** Static upright cylinder; returns its collider id. */
  addCylinder(at: Vec3, halfHeight: number, radius: number): number {
    const id = this.register(this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(at.x, at.y, at.z)));
    this.shapes.push({ kind: 'cylinder', id, at: { ...at }, halfHeight, radius });
    return id;
  }

  /**
   * Static triangle mesh (natural ground); returns its collider id. An invisible one blocks characters
   * but no rays, so the camera, shadows and enemies do not notice it.
   */
  addMesh(vertices: Float32Array, indices: Uint32Array, invisible = false): number {
    const id = this.register(this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices)));
    if (invisible) this.invisible.add(id);
    this.shapes.push({ kind: 'mesh', id, vertices, indices });
    return id;
  }

  /** Switches a collider off (broken crate) or on again. */
  setEnabled(id: number, on: boolean) {
    this.colliders.get(id)?.setEnabled(on);
  }

  isEnabled(id: number) {
    return this.colliders.get(id)?.isEnabled() ?? false;
  }

  /** Moving box (platforms); moved with setKinematic. Returns its collider id. */
  addKinematicBox(at: Vec3, half: Vec3): number {
    // a collider without a rigid body, moved directly: Rapier's character controller treats it like
    // fixed ground (on a kinematic body Spidi got stuck at its edge and could not walk on it)
    const c = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(at.x, at.y, at.z));
    const id = this.register(c);
    this.kinematic.set(id, c);
    this.shapes.push({ kind: 'box', id, at: { ...at }, half: { ...half }, rot: { x: 0, y: 0, z: 0, w: 1 }, dynamic: true });
    return id;
  }

  setKinematic(id: number, at: Vec3) {
    // teleported every tick; Spidi is carried along by stepPlayer
    this.kinematic.get(id)?.setTranslation(at);
  }

  isKinematic(id: number) {
    return this.kinematic.has(id);
  }

  addCharacter(feet: Vec3, o: CharacterOptions): Character {
    const lift = o.halfHeight + o.radius;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x, feet.y + lift, feet.z));
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(o.halfHeight, o.radius), body);
    const ctrl = this.world.createCharacterController(SKIN);
    ctrl.setUp({ x: 0, y: 1, z: 0 });
    ctrl.setSlideEnabled(true);
    ctrl.setApplyImpulsesToDynamicBodies(false);
    this.world.step();
    return new Character(this, body, collider, ctrl, lift);
  }

  /** Moves colliders to their bodies at once (after a teleport, for the queries of the same tick). */
  propagate() {
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  /** Applies the moves of this tick to bodies and query structures (call once per tick). */
  sync() {
    this.world.step();
  }

  /** Distance along the ray to the first hit, ignoring characters; null if nothing within `max`. */
  castRay(from: Vec3, dir: Vec3, max: number, ignore?: Character): number | null {
    const hit = this.world.castRay(new RAPIER.Ray(from, dir), max, true, undefined, undefined, ignore?.collider, undefined, (c) => this.isLevel(c) && !this.invisible.has(this.idOf(c)));
    return hit ? hit.timeOfImpact : null;
  }

  /**
   * True if there is level ground within `depth` below all four points at distance r around `feet`:
   * a return point after a fall must not lie at the very edge of an abyss.
   */
  solidAround(feet: Vec3, r: number, depth = 0.4): boolean {
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const from = { x: feet.x + dx, y: feet.y + 0.2, z: feet.z + dz };
      if (this.castRay(from, { x: 0, y: -1, z: 0 }, depth + 0.2) === null) return false;
    }
    return true;
  }

  /** Ground below a character's feet (collider id), −1 if none within a few centimetres. */
  groundBelow(ch: Character): number {
    const p = ch.position();
    const hit = this.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 0.1, z: p.z }, { x: 0, y: -1, z: 0 }), 0.25, true, undefined, undefined, ch.collider, undefined, (c) => this.isLevel(c));
    return hit ? this.idOf(hit.collider) : -1;
  }

  free() {
    this.world.free();
  }
}
