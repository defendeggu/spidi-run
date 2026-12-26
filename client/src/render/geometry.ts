import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2 } from '@spidi/shared';

/**
 * UVs in metres, projected along the main direction of every triangle. They follow the position in the
 * world (`at` = where the geometry will stand), so neighbouring blocks continue each other's pattern.
 */
export function boxUv(g: THREE.BufferGeometry, metres: number, at = new THREE.Vector3(), turn = false) {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  const p = out.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    [a, b, c].forEach((v, k) => {
      const w = v.clone().add(at);
      const [s, t] = y >= x && y >= z ? [w.x, -w.z] : x >= z ? [w.z, w.y] : [w.x, w.y];
      uv.set(turn ? [t / metres, s / metres] : [s / metres, t / metres], (i + k) * 2);
    });
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/** Joins geometries (all with the same attributes) and frees the parts. */
export function merge(parts: THREE.BufferGeometry[]) {
  const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const g = mergeGeometries(flat)!;
  for (const p of [...parts, ...flat]) p.dispose();
  return g;
}

/** One colour for a whole geometry, or a colour per vertex. */
export function tint(g: THREE.BufferGeometry, color: string | ((p: THREE.Vector3) => THREE.Color)) {
  const p = g.getAttribute('position');
  const out = new Float32Array(p.count * 3);
  const v = new THREE.Vector3(), c = new THREE.Color(typeof color === 'string' ? color : '#fff');
  for (let i = 0; i < p.count; i++) (typeof color === 'string' ? c : color(v.fromBufferAttribute(p, i))).toArray(out, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

/** Smooth noise in space, −1..1. */
export const noise3 = (x: number, y: number, z: number, seed = 0) => (noise2(x + z * 0.71, y - z * 0.37, seed) + noise2(z - y * 0.53, x + y * 0.29, seed + 11)) * 0.62;

/** Deterministic random numbers 0..1. */
export function randomizer(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
