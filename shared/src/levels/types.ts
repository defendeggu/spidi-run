import type { Vec3 } from '../math';

/**
 * Minimal level format of milestone M1 (grey boxes and moving platforms). The full format with block
 * catalogue and entities (concept chapter 8) follows in M2 and will replace this one.
 */
export type BoxLook = 'floor' | 'wall' | 'step' | 'ramp' | 'accent' | 'platform';

export interface GreyBox {
  /** centre */
  at: [number, number, number];
  size: [number, number, number];
  /** rotation in degrees, Euler XYZ */
  rot?: [number, number, number];
  look?: BoxLook;
}

export interface MovingPlatformDef {
  size: [number, number, number];
  /** centre positions; the platform travels back and forth along them */
  path: [number, number, number][];
  /** m/s */
  speed: number;
  /** pause at both ends (ms) */
  waitMs?: number;
}

export interface SignDef {
  at: [number, number, number];
  text: string;
}

export interface TestLevelDef {
  id: string;
  name: string;
  spawn: [number, number, number];
  /** facing at spawn (radians, 0 = towards −Z) */
  spawnYaw: number;
  /** below this height Spidi has fallen into the abyss */
  killY: number;
  boxes: GreyBox[];
  platforms: MovingPlatformDef[];
  signs: SignDef[];
}

export const toVec = (a: readonly [number, number, number]): Vec3 => ({ x: a[0], y: a[1], z: a[2] });
