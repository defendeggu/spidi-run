import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EXTRAS, PLAYER_HEIGHT, type PlayerMode } from '@spidi/shared';
import { BALL, COW, MARMOT, ROBOT, SNOWMAN, spidi } from './friends';
import { figureById, FIGURES } from './index';
import type { SpidiPose } from './motion';
import { ToonFigure } from './toon';

// the list of figures includes the skier, who asks the renderer for the graphics level: there is no browser here
vi.mock('../../renderer', () => ({ lowGraphics: false }));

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

const DRESSED = Object.fromEntries(Object.entries(EXTRAS).map(([id, x]) => [id, spidi({ [x.slot]: id })]));

describe.each(Object.entries({ BALL, ...DRESSED, MARMOT, ROBOT, SNOWMAN, COW }))('figure %s', (_, style) => {
  it('stands on the ground and is about as tall as the capsule', () => {
    const f = new ToonFigure(style);
    for (let i = 0; i < 60; i++) f.update(1 / 60, { x: 0, y: 0, z: 0 }, 0, base);
    const b = bounds(f);
    expect(Math.abs(b.min.y)).toBeLessThan(0.03);
    expect(b.max.y).toBeGreaterThan(PLAYER_HEIGHT * 0.9);
    expect(b.max.y).toBeLessThan(PLAYER_HEIGHT * 1.15);
  });

  it('keeps its body when the first picture comes late and the clock seems to run backwards', () => {
    const f = new ToonFigure(style);
    for (const dt of [-60, ...Array.from({ length: 30 }, () => 1 / 60)]) f.update(dt, { x: 0, y: 0, z: 0 }, 0, base);
    expect(bounds(f).max.y).toBeGreaterThan(PLAYER_HEIGHT * 0.9);
    expect(bounds(f).max.y).toBeLessThan(PLAYER_HEIGHT * 1.15);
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

describe('extras for Spidi', () => {
  const parts = (extras = {}) => {
    const f = new ToonFigure(spidi(extras)), maps = new Set<unknown>();
    let meshes = 0;
    f.group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      meshes++;
      maps.add(((o as THREE.Mesh).material as THREE.MeshStandardMaterial).map);
    });
    return { meshes, patterns: [...maps].filter(Boolean).length };
  };
  it('each one is to be seen, an unknown one changes nothing', () => {
    const plain = parts();
    expect(plain.patterns).toBe(0);
    for (const [id, x] of Object.entries(EXTRAS)) expect(parts({ [x.slot]: id }), id).not.toEqual(plain);
    expect(parts({ hat: 'aus-der-zukunft' })).toEqual(plain);
  });
});

describe('choice of figures', () => {
  it('Spidi is the red ball and the figure for everybody without a choice', () => {
    expect([FIGURES[0].id, FIGURES[0].name]).toEqual(['ball', 'Spidi']);
    expect(figureById('gibt-es-nicht').id).toBe('ball');
  });
  it('still knows every id stored in old profiles', () => {
    for (const id of ['skier', 'marmot', 'cow', 'robot', 'snowman', 'ball']) expect(figureById(id).id).toBe(id);
  });
});
