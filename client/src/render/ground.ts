import * as THREE from 'three';
import { blockBounds, BLOCKS, buildingPlots, entitiesOf, noise2, TERRAIN_CELL, terrainOf, type LevelDef, type Terrain } from '@spidi/shared';
import { lowGraphics } from '../renderer';
import { HILL } from './blockMeshes';
import { randomizer } from './geometry';
import { decorParts, flowers, grassTuft, scatter, wind, type Placement } from './nature';
import { surface } from './textures';
import type { Theme } from './themes';

/** the finely meshed ground (same triangles as the physics) reaches this far into the hills, the coarse one HILLS */
const NEAR = 6;
const HILLS = 48;
const COARSE = 5;

/** Ground of the trail levels: hills, gravel path, water and everything that grows on them. */
export function groundMeshes(level: LevelDef, t: Terrain): THREE.Object3D[] {
  const near = t.meshUpTo(NEAR);
  const far = hills(t);
  const out: THREE.Object3D[] = [];
  for (const m of [near, far]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.vertices, 3));
    const n = m.vertices.length / 3, info = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = m.vertices[i * 3], z = m.vertices[i * 3 + 2];
      info[i * 2] = t.vertex(Math.round(x / TERRAIN_CELL), Math.round(z / TERRAIN_CELL)).e;
      info[i * 2 + 1] = waterEdge(t, x, z);
    }
    g.setAttribute('info', new THREE.BufferAttribute(info, 2));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, groundMaterial());
    mesh.receiveShadow = true;
    mesh.castShadow = m === near;
    out.push(mesh);
  }
  const water = waterMesh(t);
  if (water) out.push(water);
  return out;
}

/** Water distances above this do not matter to anyone. */
const DRY = 3;
const waterCells = new WeakMap<Terrain, Map<number, { x: number; z: number; w: number }[]>>();
const cellKey = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;

/** Distance to the nearest water in units of its half width (< 1 = in the water bed), at most DRY. */
function waterEdge(t: Terrain, x: number, z: number) {
  let cells = waterCells.get(t);
  if (!cells) {
    waterCells.set(t, (cells = new Map()));
    const all = [...t.brooks.flatMap((b) => b.samples.map(({ x, z, w }) => ({ x, z, w }))), ...(t.def.ponds ?? []).map((p) => ({ x: p.at[0], z: p.at[2], w: p.r }))];
    for (const q of all) {
      const r = q.w * DRY;
      for (let i = Math.floor((q.x - r) / 4); i <= Math.floor((q.x + r) / 4); i++)
        for (let j = Math.floor((q.z - r) / 4); j <= Math.floor((q.z + r) / 4); j++) {
          const k = cellKey(i, j), list = cells.get(k);
          if (list) list.push(q);
          else cells.set(k, [q]);
        }
    }
  }
  let f = DRY;
  for (const q of cells.get(cellKey(Math.floor(x / 4), Math.floor(z / 4))) ?? []) f = Math.min(f, Math.hypot(q.x - x, q.z - z) / q.w);
  return f;
}

/** Coarse hills around the trail; at the outer rim they drop into the sea of fog. */
function hills(t: Terrain) {
  const step = TERRAIN_CELL * COARSE, b = t.bounds(HILLS);
  const i0 = Math.floor(b.x0 / step), i1 = Math.ceil(b.x1 / step), j0 = Math.floor(b.z0 / step), j1 = Math.ceil(b.z1 / step);
  const w = i1 - i0 + 1;
  const vertices: number[] = [], edges: number[] = [], indices: number[] = [];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const v = t.vertex(i * COARSE, j * COARSE);
      const drop = Math.max(0, v.e - (HILLS - 20)) / 20;
      vertices.push(i * step, v.h - 0.12 - drop * drop * 30, j * step);
      edges.push(v.e);
    }
  for (let j = 0; j < j1 - j0; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, q = [a, a + 1, a + w, a + w + 1], e = q.map((k) => edges[k]);
      // covered by the fine mesh, or beyond the rim
      if (Math.max(...e) < NEAR - 1 || Math.min(...e) > HILLS) continue;
      // under the fine mesh the coarse one would poke through where the bank bends
      if (Math.min(...e) < 1.5) for (const k of q) if (edges[k] < 3) vertices[k * 3 + 1] = Math.min(vertices[k * 3 + 1], t.vertex((i0 + (k % w)) * COARSE, (j0 + Math.floor(k / w)) * COARSE).h - 1.6);
      indices.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

let material: THREE.MeshStandardMaterial | null = null;
/** Grass, gravel on the path, rock where it is steep, a dark wet bed under the water – blended per pixel. */
function groundMaterial() {
  if (material) return material;
  const [grass, gravel, rock] = [surface('grass'), surface('gravel'), surface('rock')];
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tGrass: { value: grass.map }, nGrass: { value: grass.normalMap }, tGravel: { value: gravel.map }, nGravel: { value: gravel.normalMap }, tRock: { value: rock.map }, nRock: { value: rock.normalMap },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 info;\nvarying vec2 vInfo;\nvarying vec3 vAt, vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info;\nvAt = position;\nvUp = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vInfo;
varying vec3 vAt, vUp;
uniform sampler2D tGrass, nGrass, tGravel, nGravel, tRock, nRock;
vec3 groundNormal;`)
      .replace('#include <map_fragment>', `
{
  vec3 up = normalize(vUp);
  vec2 top = vec2(vAt.x, -vAt.z);
  vec2 side = abs(up.x) > abs(up.z) ? vec2(vAt.z, vAt.y) : vec2(vAt.x, vAt.y);
  vec4 big = texture2D(tGravel, top / 31.0), mid = texture2D(tGrass, top / 9.0);
  float n = (big.r - 0.6) * 3.0 + (mid.g - 0.6) * 1.2;
  float path = smoothstep(-2.0, -2.7, vInfo.x + n * 0.9);
  float bed = smoothstep(1.02, 0.82, vInfo.y + n * 0.05);
  path = max(path * smoothstep(0.95, 1.3, vInfo.y), bed);
  float stone = smoothstep(0.8, 0.66, up.y + (mid.g - 0.6) * 0.5 - n * 0.05) * (1.0 - bed);
  vec3 g = texture2D(tGrass, top / ${grass.size.toFixed(2)}).rgb;
  // meadows are never one green
  g *= mix(vec3(0.82, 0.93, 0.78), vec3(1.16, 1.06, 0.92), clamp(big.r * 1.6 - 0.45, 0.0, 1.0));
  vec3 c = mix(g, texture2D(tGravel, top / ${gravel.size.toFixed(2)}).rgb * mix(vec3(1.0), vec3(0.62, 0.66, 0.6), bed), path);
  c = mix(c, texture2D(tRock, side / ${rock.size.toFixed(2)}).rgb, stone);
  // soft darkening at the foot of the bank and the rim of the path
  c *= 1.0 - 0.22 * smoothstep(0.9, 0.0, abs(vInfo.x - 0.1));
  diffuseColor.rgb *= c;
  vec3 a = mix(texture2D(nGrass, top / ${grass.size.toFixed(2)}).xyz, texture2D(nGravel, top / ${gravel.size.toFixed(2)}).xyz, path) * 2.0 - 1.0;
  vec3 r = texture2D(nRock, side / ${rock.size.toFixed(2)}).xyz * 2.0 - 1.0;
  vec3 flatN = vec3(a.x, 0.0, -a.y);
  vec3 wallN = abs(up.x) > abs(up.z) ? vec3(0.0, r.y, r.x) : vec3(r.x, r.y, 0.0);
  groundNormal = normalize(up + mix(flatN, wallN, stone));
}`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);');
  };
  return (material = m);
}

/** Water of the brooks (ribbons) and ponds (discs), a little below their banks. */
function waterMesh(t: Terrain) {
  const pos: number[] = [], info: number[] = [], idx: number[] = [];
  for (const b of t.brooks) {
    const s = b.samples, first = pos.length / 3;
    const cols = [-0.92, -0.45, 0, 0.45, 0.92];
    s.forEach((q, i) => {
      const p = s[Math.max(0, i - 2)], r = s[Math.min(s.length - 1, i + 2)];
      const dx = r.x - p.x, dz = r.z - p.z, l = Math.hypot(dx, dz) || 1;
      const steep = Math.min(1, Math.max(0, ((p.y - r.y) / l - 0.1) * 3));
      for (const c of cols) {
        pos.push(q.x - (dz / l) * q.w * c, q.y - b.depth * 0.42, q.z + (dx / l) * q.w * c);
        info.push(q.s, Math.abs(c) / 0.92, steep);
      }
      if (i) for (let c = 0; c < cols.length - 1; c++) {
        const a = first + (i - 1) * cols.length + c, d = a + cols.length;
        idx.push(a, a + 1, d, a + 1, d + 1, d);
      }
    });
  }
  for (const p of t.def.ponds ?? []) {
    const first = pos.length / 3, seg = 40, y = p.at[1] - p.depth * 0.32;
    pos.push(p.at[0], y, p.at[2]);
    info.push(0, 0, 0);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(p.at[0] + Math.sin(a) * p.r * 0.88, y, p.at[2] + Math.cos(a) * p.r * 0.88);
      info.push(0, 1, 0);
      if (i) idx.push(first, first + i, first + i + 1);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('flow', new THREE.Float32BufferAttribute(info, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ color: '#2f8f9c', roughness: 0.07, metalness: 0.1, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const n = surface('gravel').normalMap;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind;
    s.uniforms.uWaves = { value: n };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 flow;\nvarying vec3 vFlow, vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow;\nvAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlow, vAt;\nuniform float uTime;\nuniform sampler2D uWaves;\nvec3 ripple;')
      .replace('#include <color_fragment>', `
{
  vec2 p = vAt.xz;
  vec3 a = texture2D(uWaves, p / 5.0 + vec2(uTime * 0.05, uTime * 0.03)).xyz * 2.0 - 1.0;
  vec3 b = texture2D(uWaves, p / 3.1 - vec2(uTime * 0.04, uTime * 0.06)).xyz * 2.0 - 1.0;
  ripple = normalize(vec3(a.x + b.x, 5.0, a.y + b.y));
  float streaks = texture2D(uWaves, vec2(vFlow.x * 0.12 - uTime * 0.55, vFlow.y * 0.6)).x + a.x * 0.4;
  float foam = clamp(smoothstep(0.5, 0.75, streaks) * vFlow.z + smoothstep(0.8, 1.0, vFlow.y + a.x * 0.35) * 0.55, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 1.0), foam);
  diffuseColor.a = mix(0.62, 0.9, foam) * smoothstep(1.0, 0.93, vFlow.y);
}`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(ripple, 0.0)).xyz);');
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

/** Grass, flowers, bushes and trees that only decorate: on the blocks and on the hills beside the trails. */
export function vegetation(level: LevelDef, theme: Theme): THREE.Object3D[] {
  const rnd = randomizer(level.id.length * 131 + level.id.charCodeAt(level.id.length - 1));
  const tufts: Placement[] = [], bloom: Placement[][] = flowers().map(() => []);
  const t = terrainOf(level);
  const blocks = (level.blocks ?? []).map((b) => ({ b, r: blockBounds(b) }));
  const solid = [...blocks, ...buildingPlots(level).map((r) => ({ r }))];
  const taken = entitiesOf(level, 'spring').map((s) => s.at);
  const plant = (x: number, y: number, z: number, scale: number) => {
    if (taken.some((s) => Math.hypot(s[0] - x, s[2] - z) < 0.8)) return;
    const yaw = rnd() * 6.3;
    // flowers grow in patches
    if (noise2(x / 3.5, z / 3.5, 31) > 0.35 && rnd() < 0.3) bloom[Math.min(3, Math.floor((noise2(x / 9, z / 9, 32) * 0.5 + 0.5) * 4))].push({ x, y, z, yaw, scale: 0.9 + rnd() * 0.5 });
    else tufts.push({ x, y, z, yaw, scale });
  };
  const density = lowGraphics ? 0.5 : 3.2;

  for (const { b, r } of blocks) {
    const { look, shape } = BLOCKS[b[0]], hill = shape === 'cylinder' && r.x1 - r.x0 > HILL;
    if (!hill && (look !== 'grass' || shape !== 'box')) continue;
    const n = Math.round((r.x1 - r.x0) * (r.z1 - r.z0) * density);
    for (let i = 0; i < n; i++) {
      const x = r.x0 + rnd() * (r.x1 - r.x0), z = r.z0 + rnd() * (r.z1 - r.z0);
      if (hill && Math.hypot(x - (r.x0 + r.x1) / 2, z - (r.z0 + r.z1) / 2) > (r.x1 - r.x0) / 2 - 0.1) continue;
      if (solid.some((o) => o.r !== r && x > o.r.x0 - 0.1 && x < o.r.x1 + 0.1 && z > o.r.z0 - 0.1 && z < o.r.z1 + 0.1 && o.r.y0 < r.y1 + 0.1 && o.r.y1 > r.y1)) continue;
      // taller towards the rim, short where one runs
      const rim = Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z);
      if (rim > 1.2 && noise2(x / 2.5, z / 2.5, 33) < -0.1) continue;
      plant(x, r.y1 - 0.01, z, (rim < 0.7 ? 1.05 : 0.7) * (0.75 + 0.5 * rnd()));
    }
  }
  const out: THREE.Object3D[] = [];
  if (t) {
    const wet = (x: number, z: number) => waterEdge(t, x, z);
    const b = t.bounds(NEAR);
    const n = Math.round((b.x1 - b.x0) * (b.z1 - b.z0) * density);
    for (let i = 0; i < n; i++) {
      const x = b.x0 + rnd() * (b.x1 - b.x0), z = b.z0 + rnd() * (b.z1 - b.z0);
      // far off the trail: skip before anything has to be computed
      if (t.vertex(Math.round(x / (TERRAIN_CELL * COARSE)) * COARSE, Math.round(z / (TERRAIN_CELL * COARSE)) * COARSE).e > NEAR + 2) continue;
      const e = t.edge(x, z);
      if (e > NEAR - 0.5 || e < -2.3) continue;
      // thinner on the lawn, dense at the foot of the bank
      if (rnd() > (e < -0.8 ? 0.45 : e < 1 ? 1 : 0.5) || wet(x, z) < 1.05) continue;
      if (blocks.some((o) => x > o.r.x0 - 0.1 && x < o.r.x1 + 0.1 && z > o.r.z0 - 0.1 && z < o.r.z1 + 0.1)) continue;
      plant(x, t.height(x, z) - 0.02, z, (e > -0.6 ? 1.35 : 0.8) * (0.75 + 0.5 * rnd()));
    }
    // trees, bushes and boulders on the hills: a jittered grid with clearings
    const hill: Record<string, Placement[]> = { tree_pineDefaultA: [], tree_oak: [], tree_default: [], tree_fat: [], plant_bushLarge: [], rock_largeB: [], rock_tallA: [] };
    const step = lowGraphics ? 7 : 5, h = t.bounds(HILLS - 14);
    for (let gx = h.x0; gx < h.x1; gx += step)
      for (let gz = h.z0; gz < h.z1; gz += step) {
        const x = gx + rnd() * step * 0.85, z = gz + rnd() * step * 0.85, v = t.vertex(Math.round(x / TERRAIN_CELL), Math.round(z / TERRAIN_CELL)), e = v.e, k = rnd(), q = rnd();
        if (e < 1.6 || e > HILLS - 17 || wet(x, z) < 1.5) continue;
        const at = { x, y: v.h - 0.25, z, yaw: rnd() * 6.3, scale: 0.8 + rnd() * 0.55 };
        if (e < 3.6) {
          if (k < 0.45) hill.plant_bushLarge.push({ ...at, scale: 1 + q });
          else if (k < 0.62) hill[q < 0.6 ? 'rock_largeB' : 'rock_tallA'].push({ ...at, y: at.y - 0.25, scale: 0.4 + q * 0.5 });
          continue;
        }
        if (noise2(x / 17, z / 17, 34) + 0.35 < k * 0.75) {
          if (k > 0.8) hill.plant_bushLarge.push({ ...at, scale: 1.2 + q });
          continue;
        }
        if (q < theme.firs) hill.tree_pineDefaultA.push({ ...at, scale: at.scale * 1.15 });
        else hill[(['tree_oak', 'tree_default', 'tree_fat'] as const)[Math.floor(k * 30) % 3]].push(at);
      }
    for (const [model, list] of Object.entries(hill)) out.push(...scatter(decorParts(model as Parameters<typeof decorParts>[0]), list));
  }
  out.push(...scatter(grassTuft(), tufts, false, 24));
  flowers().forEach((f, i) => out.push(...scatter(f, bloom[i], false, 24)));
  return out;
}
