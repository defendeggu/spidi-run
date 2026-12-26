import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Taken over from Spidi Ski (client/src/render/skierGear.ts, same author, MIT), without skis and poles.
 * Equipment of the skier (helmet, goggles, boots): rounded shapes, one mesh per moving part.
 */

export interface GearColors {
  suit: THREE.Color;
  dark: THREE.Color;
  light: THREE.Color;
}

/** gives a geometry one vertex colour and only the attributes all parts share */
function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(name)) out.deleteAttribute(name);
  if (!out.getAttribute('color')) {
    const n = out.getAttribute('position').count;
    out.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  }
  return out;
}
function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Surface through a grid of points (rows × cols), smooth normals, optional colour per point. */
function sheet(rows: number, cols: number, point: (r: number, c: number) => [number, number, number], color?: (r: number, c: number) => THREE.Color) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      pos.push(...point(r / rows, c / cols));
      if (color) {
        const k = color(r / rows, c / cols);
        col.push(k.r, k.g, k.b);
      }
      if (r < rows && c < cols) {
        const a = r * (cols + 1) + c, b = a + cols + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Shell through superelliptic rings from bottom to top; closed at both ends. */
function loft(rings: { y: number; z: number; rx: number; rz: number }[], power = 2.6, seg = 24) {
  const curve = (key: 'y' | 'z' | 'rx' | 'rz') => {
    const p = rings.map((r) => r[key]);
    // Catmull-Rom through the rings
    return (t: number) => {
      const f = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(f)), u = f - i;
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
    };
  };
  const y = curve('y'), z = curve('z'), rx = curve('rx'), rz = curve('rz');
  const se = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  return sheet(rings.length * 4, seg, (r, c) => {
    // the first and last bit close the shell
    const t = Math.min(1, Math.max(0, (r - 0.03) / 0.94));
    const close = Math.min(1, Math.min(r, 1 - r) / 0.03);
    const a = c * Math.PI * 2;
    return [se(Math.sin(a)) * rx(t) * close, y(t), z(t) + se(Math.cos(a)) * rz(t) * close];
  });
}

/** Helmet, goggles, face. Origin: middle of the head, −z forwards. */
export function headGeometry(c: GearColors) {
  const skin = new THREE.Color(0xe2ab88);
  const R = { x: 0.112, y: 0.128, z: 0.138 };
  // rim of the helmet as polar angle over the direction (0 = back, 1 = front): high over the eyes, low at ears and neck
  const rim = (a: number) => {
    const front = Math.max(0, Math.cos(a));
    return 2.12 - 0.72 * front ** 0.55 - 0.1 * Math.max(0, -Math.cos(a));
  };
  const onShell = (a: number, th: number, k: number, y = 0.012): [number, number, number] => [
    Math.sin(a) * Math.sin(th) * R.x * k,
    Math.cos(th) * R.y * k + y,
    -Math.cos(a) * Math.sin(th) * R.z * k + 0.006,
  ];
  const shell = sheet(24, 48, (r, q) => onShell(-q * Math.PI * 2, Math.max(1e-3, r * rim(q * Math.PI * 2)), 1));
  // a light band runs over the helmet from the forehead to the neck
  const band = sheet(32, 6, (r, q) => {
    const t = -1.36 + r * 3.3, x = (q - 0.5) * 0.36, k = 1.008 - 0.012 * Math.abs(q * 2 - 1) ** 4;
    return [x * R.x * k, Math.cos(t) * Math.cos(x) * R.y * k + 0.012, Math.sin(t) * Math.cos(x) * R.z * k + 0.006];
  });
  const edge = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => new THREE.Vector3(...onShell((i / 28) * Math.PI * 2, rim((i / 28) * Math.PI * 2), 0.985))), true),
    56, 0.0075, 6, true,
  );
  // ear pads close the gap between shell and jaw
  const pads = [-1, 1].map((s) => new THREE.SphereGeometry(0.04, 14, 10).scale(0.45, 1.15, 1).translate(s * 0.087, -0.052, 0.018));
  // face: narrower towards the jaw, chin a little forward
  const face = new THREE.SphereGeometry(0.093, 28, 22);
  const fp = face.getAttribute('position');
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i) / 0.093, low = Math.max(0, -y);
    fp.setXYZ(i, fp.getX(i) * (0.9 - low * 0.16), y * 0.112 - 0.012, fp.getZ(i) * (1.02 - low * 0.06) - 0.012 - low * 0.02);
  }
  face.computeVertexNormals();
  const mouth = new THREE.SphereGeometry(0.02, 14, 8).scale(1.05, 0.28, 0.4).translate(0, -0.069, -0.101);
  const nose = new THREE.SphereGeometry(0.017, 12, 10).scale(0.8, 1.2, 1).translate(0, -0.042, -0.112);
  // goggles: a curved lens in a soft frame
  const SPAN = 1.0;
  const lensAt = (u: number, v: number, k: number): [number, number, number] => {
    // superelliptic outline, a notch over the nose
    const w = (1 - Math.abs(u) ** 3.2) ** (1 / 3.2);
    const notch = v < 0 ? 0.014 * Math.exp(-((u / 0.2) ** 2)) * -v : 0;
    const a = u * SPAN;
    return [Math.sin(a) * 0.1125 * k, -0.001 + v * w * 0.036 + notch, -Math.cos(a) * 0.133 * k + 0.008 + Math.abs(v * w) * 0.004];
  };
  const top = new THREE.Color(0x3a1c86), low = new THREE.Color(0xff8a1e), mid = new THREE.Color(0xff3d6a);
  const lens = sheet(10, 28, (r, q) => lensAt(1 - q * 2, 1 - r * 2, 1.04), (r) => (r < 0.5 ? top.clone().lerp(mid, r * 2) : mid.clone().lerp(low, r * 2 - 1)));
  const outline = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const u = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6, v = Math.sign(Math.sin(a)) || 1;
    return new THREE.Vector3(...lensAt(u * 0.999, v, 1.03));
  });
  const frame = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 96, 0.0075, 7, true);
  // strap around the helmet
  const strap = sheet(2, 40, (r, q) => {
    const a = SPAN * 0.96 + q * (Math.PI * 2 - SPAN * 1.92);
    return onShell(-a, 1.46 + r * 0.2, 1.025);
  });
  const matte = merge([
    paint(edge, c.dark), ...pads.map((p) => paint(p, c.dark)), paint(face, skin), paint(mouth, new THREE.Color(0xa85f52)), paint(nose, skin), paint(frame, c.dark), paint(strap, c.light),
  ]);
  return { shell: merge([paint(shell, c.suit), paint(band, c.light)]), matte, lens: paint(lens, mid) };
}

/** Lower part of the boot, with a grippy sole (origin: under the foot). */
export function footGeometry(c: GearColors, bright: THREE.Color) {
  const shell = loft([
    { y: 0.05, z: -0.02, rx: 0.046, rz: 0.15 },
    { y: 0.062, z: -0.02, rx: 0.051, rz: 0.158 },
    { y: 0.095, z: -0.016, rx: 0.052, rz: 0.15 },
    { y: 0.125, z: 0.002, rx: 0.05, rz: 0.12 },
    { y: 0.16, z: 0.014, rx: 0.05, rz: 0.088 },
    { y: 0.2, z: 0.01, rx: 0.05, rz: 0.074 },
  ]);
  const buckles = [-0.085, -0.035].map((z, i) => new RoundedBoxGeometry(0.1, 0.012, 0.02, 2, 0.005).rotateX(0.45).translate(0, 0.118 + i * 0.026, z));
  const sole = [
    new RoundedBoxGeometry(0.108, 0.05, 0.17, 3, 0.02).translate(0, 0.028, -0.1),
    new RoundedBoxGeometry(0.1, 0.05, 0.1, 3, 0.02).translate(0, 0.028, 0.08),
    new RoundedBoxGeometry(0.09, 0.03, 0.29, 2, 0.012).translate(0, 0.045, -0.02),
  ];
  return merge([paint(shell, bright), ...buckles.map((b) => paint(b, c.light)), ...sole.map((b) => paint(b, c.dark))]);
}

/** Cuff of the boot, moves with the shin (origin: knee, +y down the shin, +z front). */
export function cuffGeometry(c: GearColors, bright: THREE.Color, shin: number) {
  const top = loft([
    { y: shin - 0.21, z: 0.0, rx: 0.056, rz: 0.062 },
    { y: shin - 0.2, z: 0.0, rx: 0.059, rz: 0.066 },
    { y: shin - 0.12, z: 0.0, rx: 0.056, rz: 0.064 },
    { y: shin - 0.02, z: -0.006, rx: 0.056, rz: 0.068 },
    { y: shin + 0.03, z: -0.012, rx: 0.053, rz: 0.066 },
  ]);
  const liner = loft([
    { y: shin - 0.235, z: 0.0, rx: 0.048, rz: 0.054 },
    { y: shin - 0.19, z: 0.0, rx: 0.053, rz: 0.06 },
  ]);
  const buckles = [0.165, 0.085].map((d) => new RoundedBoxGeometry(0.09, 0.02, 0.014, 2, 0.005).translate(0, shin - d, 0.064));
  // lofts run from low to high y, which points down the shin: the winding is already outwards
  return merge([paint(top, bright), paint(liner, c.dark), ...buckles.map((b) => paint(b, c.light))]);
}
