import { describe, expect, it } from 'vitest';
import { CAMERA_TUNING, FollowCamera, type FollowTarget } from './followCamera';

const still = (x = 0, y = 0, z = 0): FollowTarget => ({ pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true });
const none = { camX: 0, camY: 0, behind: false };

describe('follow camera', () => {
  it('starts behind and above Spidi, looking along its facing', () => {
    const cam = new FollowCamera(still());
    // facing −Z: the camera is at +Z, above the focus
    expect(cam.position.z).toBeGreaterThan(5);
    expect(cam.position.y).toBeGreaterThan(CAMERA_TUNING.focusHeight);
    expect(Math.abs(cam.position.x)).toBeLessThan(1e-9);
  });

  it('follows a moving target smoothly and catches up', () => {
    const cam = new FollowCamera(still());
    cam.update(1 / 60, still(5, 0, 0), none, null);
    expect(cam.focus.x).toBeGreaterThan(0);
    expect(cam.focus.x).toBeLessThan(5);
    for (let i = 0; i < 120; i++) cam.update(1 / 60, still(5, 0, 0), none, null);
    expect(cam.focus.x).toBeCloseTo(5, 2);
  });

  it('keeps its height during a jump but follows a fall', () => {
    const cam = new FollowCamera(still());
    const air = (y: number): FollowTarget => ({ ...still(0, y, 0), grounded: false });
    for (let i = 0; i < 30; i++) cam.update(1 / 60, air(2), none, null);
    expect(cam.focus.y).toBeCloseTo(CAMERA_TUNING.focusHeight, 1);
    for (let i = 0; i < 120; i++) cam.update(1 / 60, air(-6), none, null);
    expect(cam.focus.y).toBeLessThan(-4);
  });

  it('turns with manual input and clamps the pitch', () => {
    const cam = new FollowCamera(still());
    cam.update(1 / 60, still(), { camX: 0.5, camY: 10, behind: false }, null);
    expect(cam.yaw).toBeCloseTo(-0.5);
    expect(cam.pitch).toBe(CAMERA_TUNING.maxPitch);
  });

  it('swings slowly behind a running Spidi after a pause of manual input, and on request at once', () => {
    const cam = new FollowCamera(still());
    const run: FollowTarget = { ...still(), vel: { x: -8, y: 0, z: 0 }, yaw: Math.PI / 2 };
    for (let i = 0; i < 30; i++) cam.update(1 / 60, run, none, null);
    expect(cam.yaw).toBeGreaterThan(0.05);
    expect(cam.yaw).toBeLessThan(Math.PI / 2);
    const cam2 = new FollowCamera(still());
    cam2.update(1 / 60, run, { ...none, behind: true }, null);
    for (let i = 0; i < 40; i++) cam2.update(1 / 60, run, none, null);
    expect(cam2.yaw).toBeCloseTo(Math.PI / 2, 1);
  });

  it('is pulled in front of a wall and backs off slowly afterwards', () => {
    const cam = new FollowCamera(still());
    const wall = () => 3;
    cam.update(1 / 60, still(), none, wall);
    expect(cam.dist).toBeCloseTo(3 - CAMERA_TUNING.wallMargin);
    cam.update(1 / 60, still(), none, () => null);
    expect(cam.dist).toBeLessThan(3);
    for (let i = 0; i < 120; i++) cam.update(1 / 60, still(), none, () => null);
    expect(cam.dist).toBeCloseTo(CAMERA_TUNING.distance);
  });

  it('chase mode (arcade steering) stays behind the facing, also when standing', () => {
    const cam = new FollowCamera(still());
    cam.chase = true;
    const turned: FollowTarget = { ...still(), yaw: 1.5 };
    for (let i = 0; i < 120; i++) cam.update(1 / 60, turned, none, null);
    expect(cam.yaw).toBeCloseTo(1.5, 2);
  });

  it('chase mode waits after manual camera input', () => {
    const cam = new FollowCamera(still());
    cam.chase = true;
    cam.update(1 / 60, still(), { camX: -0.5, camY: 0, behind: false }, null);
    const yaw = cam.yaw;
    for (let i = 0; i < Math.floor(CAMERA_TUNING.chaseDelay * 60) - 2; i++) cam.update(1 / 60, still(), none, null);
    expect(cam.yaw).toBeCloseTo(yaw, 6);
    for (let i = 0; i < 120; i++) cam.update(1 / 60, still(), none, null);
    expect(cam.yaw).toBeCloseTo(0, 2);
  });
});
