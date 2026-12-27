import * as THREE from 'three';
import type { BlockLook } from '@spidi/shared';

/**
 * All textures are painted at runtime (no downloads): a height field per material, from which colour,
 * normal map and roughness follow, so light and relief fit together. Everything tiles.
 */
type GreyLook = 'floor' | 'wall' | 'step' | 'ramp' | 'accent' | 'platform';

/** the grey level: a 1 m grid with a fine 25 cm grid inside */
const COLORS: Record<GreyLook, [string, string]> = {
  floor: ['#9aa3ad', '#7c858f'],
  wall: ['#c9a27a', '#a8835e'],
  step: ['#8fb3d9', '#6f93b9'],
  ramp: ['#9fd08a', '#7fb06a'],
  accent: ['#f2c14e', '#d19f2c'],
  platform: ['#f07f4f', '#cf5f30'],
};
export const isGrey = (look: BlockLook): look is GreyLook => Object.hasOwn(COLORS, look);

/** Surfaces with colour and relief. */
export type SurfaceName = 'grass' | 'soil' | 'rock' | 'gravel' | 'masonry' | 'planks' | 'bark' | 'rings' | 'asphalt' | 'paving' | 'concrete' | 'ribs' | 'swell';

export interface SurfaceMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  /** metres one tile covers */
  size: number;
  roughness: number;
}

const N = 256;
type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const mix = (a: Rgb, b: Rgb, f: number): Rgb => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Tileable noise functions for x, y in 0..1. */
function noises(seed: number) {
  const rand = (i: number, j: number, k = 0) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed * 31 + k + 1, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
  };
  const mod = (a: number, n: number) => ((a % n) + n) % n;
  const value = (x: number, y: number, cx: number, cy = cx, k = 0) => {
    const u = x * cx, v = y * cy, i = Math.floor(u), j = Math.floor(v);
    const fu = (u - i) ** 2 * (3 - 2 * (u - i)), fv = (v - j) ** 2 * (3 - 2 * (v - j));
    const at = (a: number, b: number) => rand(mod(a, cx), mod(b, cy), k);
    const p = at(i, j) + (at(i + 1, j) - at(i, j)) * fu, q = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fu;
    return p + (q - p) * fv;
  };
  const fbm = (x: number, y: number, c: number, oct = 4) => {
    let s = 0, a = 0.5, sum = 0;
    for (let o = 0; o < oct; o++, a *= 0.5) {
      s += value(x, y, c * 2 ** o, c * 2 ** o, o) * a;
      sum += a;
    }
    return s / sum;
  };
  /** nearest random points: distance to the first and to the border, id of the cell */
  const cells = (x: number, y: number, c: number) => {
    const u = x * c, v = y * c, i = Math.floor(u), j = Math.floor(v);
    let d1 = 9, d2 = 9, id = 0;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const m = mod(i + a, c), n = mod(j + b, c);
        const d = Math.hypot(i + a + 0.15 + 0.7 * rand(m, n, 5) - u, j + b + 0.15 + 0.7 * rand(m, n, 6) - v);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = rand(m, n, 7);
        } else if (d < d2) d2 = d;
      }
    return { d: d1, border: d2 - d1, id };
  };
  return { rand, value, fbm, cells };
}

/** paints one texel: height 0..1 and colour */
type Paint = (x: number, y: number) => { h: number; c: Rgb };

const PAINT: Record<SurfaceName, { size: number; roughness: number; relief: number; make(): Paint }> = {
  grass: {
    size: 2.5, roughness: 0.95, relief: 2.2,
    make() {
      const n = noises(3);
      const deep = rgb('#4a7f35'), mid = rgb('#6d9f45'), light = rgb('#a3c065');
      return (x, y) => {
        // short strokes in changing directions look like mown blades
        const w = n.fbm(x, y, 4) - 0.5;
        const a = n.value(x + w * 0.05, y, 90, 22, 1), b = n.value(x, y + w * 0.05, 34, 80, 2);
        const h = clamp01(a * 0.55 + b * 0.45);
        const tone = clamp01(0.5 + (n.fbm(x, y, 3) - 0.5) * 1.3);
        return { h, c: mix(mix(deep, mid, clamp01(h * 1.5)), light, clamp01((h - 0.45) * 1.2) * (0.35 + 0.65 * tone)) };
      };
    },
  },
  soil: {
    size: 2, roughness: 1, relief: 3.5,
    make() {
      const n = noises(5);
      const dark = rgb('#6d4526'), mid = rgb('#96653a'), light = rgb('#b98650'), stone = rgb('#a79a88');
      return (x, y) => {
        const f = n.fbm(x, y, 6), layer = n.value(x, y + (n.fbm(x, y, 3) - 0.5) * 0.12, 2, 9, 3);
        const s = n.cells(x, y, 7);
        const isStone = s.id > 0.72 ? smooth(0.34, 0.26, s.d) : 0;
        const c = mix(mix(dark, mid, clamp01(f * 1.5)), light, clamp01(layer - 0.45) * 0.9);
        return { h: f * 0.55 + isStone * (0.45 - s.d * 0.5), c: mix(c, mix(stone, rgb('#7e7468'), f), isStone) };
      };
    },
  },
  rock: {
    size: 4, roughness: 0.92, relief: 5,
    make() {
      const n = noises(8);
      const dark = rgb('#77726a'), mid = rgb('#a19a8d'), light = rgb('#cbc3b2'), moss = rgb('#7d9150');
      return (x, y) => {
        const f = n.fbm(x, y, 4, 5), warp = (n.fbm(x, y, 3, 3) - 0.5) * 0.18;
        const strata = n.value(x, y + warp, 2, 14, 2);
        const crack = smooth(0.0, 0.09, n.cells(x + warp, y + warp * 0.5, 5).border);
        const h = (f * 0.5 + strata * 0.35 + 0.15) * (0.55 + 0.45 * crack);
        const c = mix(mix(dark, mid, clamp01(h * 2)), light, clamp01((h - 0.42) * 2.2));
        return { h, c: mix(c, moss, clamp01((n.fbm(x, y, 5, 3) - 0.6) * 3) * 0.55) };
      };
    },
  },
  gravel: {
    size: 2.2, roughness: 1, relief: 3,
    make() {
      const n = noises(12);
      const sand = rgb('#c2a272'), dark = rgb('#a07f55'), pale = rgb('#d9c49c');
      return (x, y) => {
        const s = n.cells(x, y, 26), f = n.fbm(x, y, 5);
        const pebble = s.id > 0.55 ? smooth(0.42, 0.2, s.d) : 0;
        return { h: f * 0.4 + pebble * 0.5, c: mix(mix(dark, sand, clamp01(f * 1.6)), mix(pale, rgb('#a8a196'), s.id > 0.82 ? 1 : 0), pebble * 0.75) };
      };
    },
  },
  masonry: {
    size: 2, roughness: 0.88, relief: 4.5,
    make() {
      const n = noises(15);
      const tones = [rgb('#a9aba8'), rgb('#989c9f'), rgb('#b7b2a6'), rgb('#8f9290')], joint = rgb('#6d6a62'), moss = rgb('#7f9355');
      return (x, y) => {
        const row = Math.floor(y * 4), cols = 3;
        const u = x * cols + (row % 2) * 0.5, i = Math.floor(u);
        const w = (n.fbm(x, y, 9, 3) - 0.5) * 0.09;
        const du = Math.min(u - i, 1 - (u - i)) / cols + w * 0.3, dv = Math.min(y * 4 - row, 1 - (y * 4 - row)) / 4 + w * 0.3;
        const face = smooth(0.006, 0.03, Math.min(du, dv)), f = n.fbm(x, y, 8);
        const tone = tones[Math.floor(n.rand(((i % cols) + cols) % cols, row, 4) * 4)];
        const c = mix(joint, mix(tone, rgb('#d3d0c6'), clamp01((f - 0.45) * 1.4)), face);
        return { h: face * (0.6 + f * 0.4), c: mix(c, moss, clamp01((n.fbm(x, y, 4, 3) - 0.6) * 3) * (0.8 - 0.4 * face)) };
      };
    },
  },
  planks: {
    size: 2, roughness: 0.8, relief: 2.5,
    make() {
      const n = noises(21);
      const dark = rgb('#7b4f2a'), mid = rgb('#b27d47'), light = rgb('#d3a268');
      return (x, y) => {
        // grain along x; knots bend the fibres
        const k = n.cells(x, y, 3), knot = k.id > 0.6 ? smooth(0.32, 0.0, k.d) : 0;
        const fibre = n.value(x + knot * 0.05, y + knot * 0.035 + (n.value(x, y, 4, 4, 9) - 0.5) * 0.02, 5, 70, 1), fine = n.value(x, y, 12, 128, 2);
        const h = fibre * 0.7 + fine * 0.3;
        return { h: h * (1 - knot * 0.4), c: mix(mix(mix(dark, mid, clamp01(h * 1.7)), light, clamp01((h - 0.5) * 1.3)), dark, knot * knot * 0.8) };
      };
    },
  },
  bark: {
    size: 1.6, roughness: 1, relief: 6,
    make() {
      const n = noises(27);
      const dark = rgb('#4b3423'), mid = rgb('#7d5b3f'), light = rgb('#a98660');
      return (x, y) => {
        const w = (n.fbm(x, y, 5, 3) - 0.5) * 0.12;
        const ridge = 1 - Math.abs(n.value(x + w, y, 14, 4, 1) * 2 - 1), f = n.fbm(x, y, 12, 3);
        const h = clamp01(ridge * 0.75 + f * 0.35 - 0.1);
        return { h, c: mix(mix(dark, mid, clamp01(h * 1.7)), light, clamp01((h - 0.55) * 1.6)) };
      };
    },
  },
  asphalt: {
    size: 3, roughness: 0.95, relief: 1.6,
    make() {
      const n = noises(41);
      const dark = rgb('#50545a'), light = rgb('#767a80');
      return (x, y) => {
        const s = n.cells(x, y, 60), f = n.fbm(x, y, 4);
        const crack = smooth(0, 0.02, n.cells(x + f * 0.1, y, 3).border);
        return { h: (0.4 + 0.5 * smooth(0.5, 0.1, s.d) * s.id) * (0.6 + 0.4 * crack), c: mix(rgb('#43464b'), mix(dark, light, clamp01(f * 0.7 + s.id * 0.4 - 0.1)), 0.55 + 0.45 * crack) };
      };
    },
  },
  paving: {
    size: 2, roughness: 0.9, relief: 3,
    make() {
      const n = noises(44);
      const tones = [rgb('#b9b1a3'), rgb('#aaa396'), rgb('#c6beaf'), rgb('#a59a8a')], joint = rgb('#7c766b');
      return (x, y) => {
        // cobbles in shifted rows
        const row = Math.floor(y * 8), u = x * 6 + (row % 2) * 0.5, i = Math.floor(u);
        const du = Math.min(u - i, 1 - (u - i)) / 6, dv = Math.min(y * 8 - row, 1 - (y * 8 - row)) / 8, f = n.fbm(x, y, 10, 3);
        const face = smooth(0.003, 0.02, Math.min(du, dv) + (f - 0.5) * 0.01);
        return { h: face * (0.7 + f * 0.3), c: mix(joint, mix(tones[Math.floor(n.rand(i % 6, row, 3) * 4)], rgb('#d8d1c4'), clamp01(f - 0.5)), face) };
      };
    },
  },
  concrete: {
    size: 3, roughness: 0.9, relief: 1.4,
    make() {
      const n = noises(47);
      const dark = rgb('#96999a'), light = rgb('#c3c4c0');
      return (x, y) => {
        // marks of the formwork boards, small pores
        const board = Math.min((y * 6) % 1, 1 - ((y * 6) % 1)), line = smooth(0, 0.05, board), s = n.cells(x, y, 18), f = n.fbm(x, y, 4, 5);
        const pore = s.id > 0.7 ? smooth(0.05, 0.12, s.d) : 1;
        return { h: 0.35 + 0.3 * f + 0.15 * line + 0.2 * pore, c: mix(rgb('#7f8385'), mix(dark, light, clamp01(f * 1.5 - 0.2)), 0.5 + 0.25 * line + 0.25 * pore) };
      };
    },
  },
  /** ribbed sheet metal (white, tinted by the material) */
  ribs: {
    size: 1.2, roughness: 0.55, relief: 5,
    make() {
      const n = noises(51);
      return (x, y) => {
        const p = (x * 4) % 1, rib = smooth(0.08, 0.2, p) * smooth(0.62, 0.5, p), rust = clamp01((n.fbm(x, y, 5) - 0.66) * 5);
        return { h: rib * 0.8 + 0.1, c: mix(mix(rgb('#c9c9c9'), rgb('#ffffff'), rib), rgb('#9a6a4a'), rust * 0.5) };
      };
    },
  },
  /** only its relief is used: ripples of the harbour */
  swell: {
    size: 9, roughness: 0.2, relief: 9,
    make() {
      const n = noises(57);
      return (x, y) => {
        const f = n.fbm(x + (n.fbm(x, y, 3, 2) - 0.5) * 0.2, y, 6, 4);
        return { h: 1 - Math.abs(f * 2 - 1), c: rgb('#ffffff') };
      };
    },
  },
  rings: {
    size: 1, roughness: 0.85, relief: 1.6,
    make() {
      const n = noises(31);
      const light = rgb('#e3c08c'), dark = rgb('#b8864f'), bark = rgb('#6d4c33');
      return (x, y) => {
        const r = Math.hypot(x - 0.5, y - 0.5) * 2 + (n.fbm(x, y, 4, 3) - 0.5) * 0.12;
        const ring = 0.5 + 0.5 * Math.sin(r * 46), crack = smooth(0.985, 1, Math.cos(Math.atan2(y - 0.5, x - 0.5) * 3 + 0.8)) * smooth(0.2, 0.7, r);
        return { h: ring * 0.5 + 0.4 - crack * 0.6, c: mix(mix(mix(light, dark, ring * 0.65), bark, smooth(0.86, 0.95, r)), bark, crack * 0.7) };
      };
    },
  },
};

const cache = new Map<string, SurfaceMaps>();

function finish(t: THREE.Texture) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function surface(name: SurfaceName): SurfaceMaps {
  const hit = cache.get(name);
  if (hit) return hit;
  const def = PAINT[name];
  const paint = def.make();
  const h = new Float32Array(N * N), col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const t = paint((x + 0.5) / N, (y + 0.5) / N), k = y * N + x;
      h[k] = t.h;
      col.set([t.c[0], t.c[1], t.c[2], 255], k * 4);
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const at = (a: number, b: number) => h[((b + N) % N) * N + ((a + N) % N)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * def.relief, dy = (at(x, y + 1) - at(x, y - 1)) * def.relief;
      const l = Math.hypot(dx, dy, 1);
      nor.set([127.5 - (dx / l) * 127, 127.5 - (dy / l) * 127, 127.5 + 127 / l, 255], (y * N + x) * 4);
    }
  const map = finish(new THREE.DataTexture(col, N, N));
  map.colorSpace = THREE.SRGBColorSpace;
  const maps = { map, normalMap: finish(new THREE.DataTexture(nor, N, N)), size: def.size, roughness: def.roughness };
  cache.set(name, maps);
  return maps;
}

/** Material of a surface; its geometry needs UVs in metres (boxUv in geometry.ts). */
const materials = new Map<string, THREE.MeshStandardMaterial>();
export function surfaceMaterial(name: SurfaceName, tint = '#ffffff', side: THREE.Side = THREE.FrontSide) {
  const key = `${name}|${tint}|${side}`;
  let m = materials.get(key);
  if (!m) {
    const s = surface(name);
    m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: s.roughness, color: tint, side });
    materials.set(key, m);
  }
  return m;
}

const drawn = new Map<string, THREE.Texture>();
/** A texture painted with the canvas, made once. */
function canvasTexture(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  let t = drawn.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    drawn.set(key, t);
  }
  return t;
}
const random = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);

export function gridTexture(look: GreyLook): THREE.Texture {
  return canvasTexture(`grid:${look}`, 128, 128, (g) => {
    const size = 128;
    const [base, line] = COLORS[look];
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    g.strokeStyle = line;
    g.globalAlpha = 0.35;
    for (let i = 1; i < 4; i++) {
      const p = (i * size) / 4 + 0.5;
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, size);
      g.moveTo(0, p);
      g.lineTo(size, p);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.lineWidth = 4;
    g.strokeRect(0, 0, size, size);
  });
}

/** Hanging blades for the edge of a meadow block (alpha); tiles along x, 1 m wide, 0.5 m high. */
export function fringeTexture() {
  const t = canvasTexture('fringe', 512, 256, (g) => {
    const rnd = random(77);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 512, len = 60 + rnd() * rnd() * 190, w = 9 + rnd() * 9, lean = (rnd() - 0.5) * 30;
      const c = mix(rgb('#3f8f2e'), rgb('#86c94c'), rnd());
      g.fillStyle = `rgb(${c.map(Math.round).join(',')})`;
      for (const o of [-512, 0, 512]) {
        g.beginPath();
        g.moveTo(x + o - w, 0);
        g.quadraticCurveTo(x + o - w * 0.4, len * 0.6, x + o + lean, len);
        g.quadraticCurveTo(x + o + w * 0.6, len * 0.6, x + o + w, 0);
        g.fill();
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A clump of leaves (alpha) for tree crowns and bushes. */
export function leavesTexture() {
  return canvasTexture('leaves', 256, 256, (g) => {
    const rnd = random(5);
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 96, shade = 0.62 + 0.38 * (i / 90);
      g.save();
      g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      g.rotate(a + (rnd() - 0.5) * 1.6);
      const v = Math.round(255 * shade * (0.88 + 0.12 * rnd()));
      g.fillStyle = `rgb(${v},${v},${v})`;
      const l = 20 + rnd() * 12, w = 9 + rnd() * 4;
      g.beginPath();
      g.moveTo(-l, 0);
      g.quadraticCurveTo(0, -w * 1.6, l, 0);
      g.quadraticCurveTo(0, w * 1.6, -l, 0);
      g.fill();
      g.restore();
    }
  });
}

/** A drooping fir branch (alpha); the stem lies at the top edge. */
export function needlesTexture() {
  return canvasTexture('needles', 256, 256, (g) => {
    const rnd = random(11);
    g.lineCap = 'round';
    for (let i = 0; i < 620; i++) {
      const y = rnd() * 246, half = 118 * (1 - (y / 256) ** 1.7) * (0.75 + 0.25 * Math.sin(y * 0.16) ** 2);
      const x = 128 + (rnd() * 2 - 1) * half;
      const v = Math.round(255 * (0.5 + 0.5 * rnd()));
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (x - 128) * 0.12 + (rnd() - 0.5) * 8, y + 14 + rnd() * 14);
      g.stroke();
    }
  });
}

/** Slanted red and white stripes of a barrier; tiles. */
export function barrierTexture() {
  return canvasTexture('barrier', 128, 128, (g) => {
    g.fillStyle = '#f4f1ea';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#d63a26';
    for (const x of [-128, 0, 128]) {
      g.beginPath();
      g.moveTo(x, 128);
      g.lineTo(x + 64, 128);
      g.lineTo(x + 192, 0);
      g.lineTo(x + 128, 0);
      g.fill();
    }
  });
}

/** Soft round shadow for the blob under Spidi. */
export function blobTexture(): THREE.Texture {
  return canvasTexture('blob', 64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,0.6)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.32)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

/** A sign board with text (wrapped, as large as it fits), carved into wood. */
/** A wooden board with text; `size` = largest font size, a line break in the text is kept. */
export function signTexture(text: string, size = 104): THREE.Texture {
  return canvasTexture(`sign:${size}:${text}`, 1024, 512, (g) => {
    const rnd = random(text.length + 3);
    g.fillStyle = '#d9ae74';
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = rnd() < 0.5 ? 'rgba(130,84,40,0.16)' : 'rgba(255,226,170,0.2)';
      g.lineWidth = 1 + rnd() * 3;
      const y = rnd() * 512, x = rnd() * 700;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + 100, y + (rnd() - 0.5) * 10, x + 220, y + (rnd() - 0.5) * 10, x + 330, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(88,52,22,0.55)';
    g.fillRect(0, 254, 1024, 5);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const wrap = (px: number) => {
      g.font = `bold ${px}px Verdana, Arial, sans-serif`;
      const lines: string[] = [];
      for (const part of text.split('\n')) {
        let line = '';
        for (const w of part.split(' ')) {
          const next = line ? `${line} ${w}` : w;
          if (g.measureText(next).width > 930 && line) {
            lines.push(line);
            line = w;
          } else line = next;
        }
        lines.push(line);
      }
      return lines;
    };
    let px = size;
    while (px > 40 && (wrap(px).length * px * 1.22 > 440 || wrap(px).some((l) => g.measureText(l).width > 930))) px -= 4;
    const lines = wrap(px);
    lines.forEach((l, i) => {
      const y = 256 + (i - (lines.length - 1) / 2) * px * 1.22;
      g.fillStyle = 'rgba(255,232,190,0.8)';
      g.fillText(l, 514, y + 4);
      g.fillStyle = '#43260f';
      g.fillText(l, 512, y);
    });
  });
}
