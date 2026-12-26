import { angleDiff, clamp, type Vec3 } from '@spidi/shared';

/**
 * Third-person follow camera (concept 5.2). Pure logic without Three.js so it can be tested:
 * - the camera orbits a focus point above Spidi (yaw, pitch, distance),
 * - the focus follows Spidi with critically damped springs, vertically lazier while in the air,
 * - without camera input it slowly swings behind the running direction,
 * - with arcade steering (`chase`) it stays behind Spidi's facing instead, like a racing game,
 * - R1 / R puts it straight behind Spidi,
 * - a ray from the focus to the camera pulls it closer when a wall is in between.
 *
 * Yaw convention like the simulation: 0 = looking towards −Z, positive = turned left.
 */

export interface CameraTuning {
  distance: number;
  minDistance: number;
  /** height of the focus above the feet */
  focusHeight: number;
  pitch: number;
  minPitch: number;
  maxPitch: number;
  /** spring stiffness of the focus (1/s): horizontal, vertical on the ground, vertical in the air */
  followXZ: number;
  followY: number;
  followYAir: number;
  /** auto-follow: how fast the yaw swings behind (1/s at running speed), delay after manual input */
  autoYaw: number;
  autoDelay: number;
  /** chase mode: how fast the yaw follows Spidi's facing (1/s), delay after manual input (s) */
  chaseYaw: number;
  chaseDelay: number;
  /** how fast the camera turns behind Spidi on request (1/s) */
  behindRate: number;
  /** distance kept to walls */
  wallMargin: number;
  /** after a collision pull-in, the distance grows back at this rate (m/s) */
  recover: number;
}

export const CAMERA_TUNING: CameraTuning = {
  distance: 7,
  minDistance: 1.2,
  focusHeight: 1.1,
  pitch: 0.32,
  minPitch: -0.35,
  maxPitch: 1.2,
  followXZ: 10,
  followY: 8,
  followYAir: 2.5,
  autoYaw: 0.9,
  autoDelay: 1.2,
  chaseYaw: 3.5,
  chaseDelay: 0.8,
  behindRate: 9,
  wallMargin: 0.3,
  recover: 4,
};

export interface FollowTarget {
  /** feet position (interpolated) */
  pos: Vec3;
  vel: Vec3;
  /** facing */
  yaw: number;
  grounded: boolean;
}

export interface CameraInput {
  /** manual rotation this frame (radians): x = to the right, y = upwards */
  camX: number;
  camY: number;
  behind: boolean;
}

/** Free distance from a point along a direction, null if nothing within max (the level's ray cast). */
export type RayFn = (from: Vec3, dir: Vec3, max: number) => number | null;

/** Critically damped spring towards a target (frame-rate independent). */
function spring(current: number, target: number, vel: { v: number }, k: number, dt: number) {
  const omega = k;
  const x = current - target;
  const exp = Math.exp(-omega * dt);
  const temp = (vel.v + omega * x) * dt;
  vel.v = (vel.v - omega * temp) * exp;
  return target + (x + temp) * exp;
}

export class FollowCamera {
  yaw: number;
  pitch: number;
  /** current distance (shorter while a wall is in the way) */
  dist: number;
  focus: Vec3;
  position: Vec3 = { x: 0, y: 0, z: 0 };
  private fv = { x: { v: 0 }, y: { v: 0 }, z: { v: 0 } };
  private sinceManual = 99;
  private behindTarget: number | null = null;
  /** ground height the vertical focus follows while in the air (Mario-style: no bobbing on jumps) */
  private groundY: number;
  /** arcade steering: stay behind Spidi's facing */
  chase = false;

  constructor(
    target: FollowTarget,
    readonly t: CameraTuning = CAMERA_TUNING,
  ) {
    this.yaw = target.yaw;
    this.pitch = t.pitch;
    this.dist = t.distance;
    this.groundY = target.pos.y;
    this.focus = { x: target.pos.x, y: target.pos.y + t.focusHeight, z: target.pos.z };
    this.place();
  }

  /** Jumps to the target without smoothing (start, respawn). */
  snap(target: FollowTarget) {
    this.focus = { x: target.pos.x, y: target.pos.y + this.t.focusHeight, z: target.pos.z };
    this.groundY = target.pos.y;
    this.fv = { x: { v: 0 }, y: { v: 0 }, z: { v: 0 } };
    this.yaw = target.yaw;
    this.dist = this.t.distance;
  }

  update(dt: number, target: FollowTarget, inp: CameraInput, ray: RayFn | null) {
    const t = this.t;
    // --- rotation: manual input, request to turn behind, or slow auto-follow
    if (inp.behind) this.behindTarget = target.yaw;
    if (inp.camX || inp.camY) {
      this.yaw -= inp.camX;
      this.pitch = clamp(this.pitch + inp.camY, t.minPitch, t.maxPitch);
      this.sinceManual = 0;
      this.behindTarget = null;
    } else {
      this.sinceManual += dt;
    }
    if (this.behindTarget !== null) {
      const d = angleDiff(this.yaw, this.behindTarget);
      this.yaw += d * Math.min(1, t.behindRate * dt);
      if (Math.abs(d) < 0.01) this.behindTarget = null;
    } else if (this.chase) {
      if (this.sinceManual > t.chaseDelay) this.yaw += angleDiff(this.yaw, target.yaw) * Math.min(1, t.chaseYaw * dt);
    } else if (this.sinceManual > t.autoDelay) {
      const speed = Math.hypot(target.vel.x, target.vel.z);
      if (speed > 1) {
        // swing towards the running direction, but never turn around towards a player running at the camera
        const runYaw = Math.atan2(-target.vel.x, -target.vel.z);
        const d = angleDiff(this.yaw, runYaw);
        if (Math.abs(d) < Math.PI * 0.75) this.yaw += d * Math.min(1, t.autoYaw * (speed / 8) * dt);
      }
    }

    // --- focus: horizontal spring; vertically the last ground height while in the air,
    // unless Spidi falls below it or climbs far above it
    if (target.grounded) this.groundY = target.pos.y;
    else if (target.pos.y < this.groundY) this.groundY = target.pos.y;
    else if (target.pos.y > this.groundY + 3) this.groundY = target.pos.y - 3;
    const fy = (target.grounded ? target.pos.y : this.groundY) + t.focusHeight;
    this.focus.x = spring(this.focus.x, target.pos.x, this.fv.x, t.followXZ, dt);
    this.focus.z = spring(this.focus.z, target.pos.z, this.fv.z, t.followXZ, dt);
    this.focus.y = spring(this.focus.y, fy, this.fv.y, target.grounded ? t.followY : t.followYAir, dt);

    // --- distance: pulled in at once by walls, grows back slowly
    let want = t.distance;
    if (ray) {
      const dir = this.direction();
      const hit = ray(this.focus, dir, t.distance + t.wallMargin);
      if (hit !== null) want = Math.max(t.minDistance, hit - t.wallMargin);
    }
    this.dist = want < this.dist ? want : Math.min(want, this.dist + t.recover * dt);
    this.place();
  }

  /** Unit vector from the focus towards the camera. */
  direction(): Vec3 {
    const c = Math.cos(this.pitch);
    return { x: Math.sin(this.yaw) * c, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * c };
  }

  private place() {
    const d = this.direction();
    this.position = { x: this.focus.x + d.x * this.dist, y: this.focus.y + d.y * this.dist, z: this.focus.z + d.z * this.dist };
  }
}
