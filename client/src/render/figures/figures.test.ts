import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLAYER_HEIGHT, type PlayerMode } from '@spidi/shared';
import { BALL, COW, MARMOT, ROBOT, SNOWMAN } from './friends';
import type { SpidiPose } from './motion';
import { ToonFigure } from './toon';

const base: SpidiPose = { mode: 'idle', modeTicks: 0, speed: 0, vy: 0, grounded: true, chain: 0, events: 0, rollTicks: 30 };
const MODES: [PlayerMode, Partial<SpidiPose>][] = [
  ['idle', {}], ['run', { speed: 8 }], ['run', { speed: 4, reverse: true }], ['jump', { vy: 8, grounded: false, chain: 3 }], ['fall', { vy: -9, grounded: false }],
  ['roll', { speed: 10 }], ['dive', { vy: -3, grounded: false }], ['groundPound', { grounded: false }], ['poundLand', {}], ['hurt', { grounded: false }],
  ['idle', { attackTicks: 6, attackLen: 16 }], ['idle', { spinTicks: 9 }], ['idle', { shield: true }], ['idle', { cheer: true }], ['bubble', { grounded: false }],
];

/** bounds of everything that is visible */
function bounds(f: ToonFigure) {
  f.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  f.group.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) box.expandByObject(o, true);
  });
  return box;
}

describe.each(Object.entries({ BALL, MARMOT, ROBOT, SNOWMAN, COW }))('figure %s', (_, style) => {
  it('stands on the ground and is about as tall as the capsule', () => {
    const f = new ToonFigure(style);
    for (let i = 0; i < 60; i++) f.update(1 / 60, { x: 0, y: 0, z: 0 }, 0, base);
    const b = bounds(f);
    expect(Math.abs(b.min.y)).toBeLessThan(0.03);
    expect(b.max.y).toBeGreaterThan(PLAYER_HEIGHT * 0.9);
    expect(b.max.y).toBeLessThan(PLAYER_HEIGHT * 1.15);
  });

  it('stays finite and in one piece in every mode', () => {
    const f = new ToonFigure(style);
    for (const [mode, more] of MODES)
      for (let i = 0; i < 30; i++) {
        f.update(1 / 60, { x: 0, y: 0, z: 0 }, i * 0.05, { ...base, mode, modeTicks: i, ...more });
        if (i % 10) continue;
        const s = bounds(f).getSize(new THREE.Vector3());
        expect(Number.isFinite(s.length()), mode).toBe(true);
        expect(Math.max(s.x, s.y, s.z), mode).toBeLessThan(2.6);
      }
  });
});
