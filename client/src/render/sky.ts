import * as THREE from 'three';
import { noise2 } from '@spidi/shared';
import { lowGraphics, renderer } from '../renderer';
import { randomizer } from './geometry';
import type { Theme } from './themes';

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < ${lowGraphics ? 3 : 5}; i++) { s += a * vnoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}`;

/** Sky dome with sun and drifting clouds, a ring of mountains and a sea of fog below the level. */
export class Sky {
  readonly group = new THREE.Group();
  private uniforms: Record<string, THREE.IUniform>;
  private dome: THREE.Mesh;
  private env: THREE.WebGLRenderTarget;

  constructor(theme: Theme, centre: { x: number; z: number }, radius: number, floor: number, fogSea = true) {
    const sunDir = new THREE.Vector3(...theme.sunDir).normalize();
    this.uniforms = {
      uTime: { value: 0 }, uSun: { value: sunDir }, uZenith: { value: new THREE.Color(theme.sky) }, uHorizon: { value: new THREE.Color(theme.horizon) },
      uSunColor: { value: new THREE.Color(theme.sun) }, uCover: { value: theme.clouds },
    };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
varying vec3 vDir;
uniform float uTime, uCover;
uniform vec3 uSun, uZenith, uHorizon, uSunColor;
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - pow(1.0 - up, 2.6));
  c += uSunColor * (pow(s, 6.0) * 0.12 + pow(s, 48.0) * 0.22);
  // clouds on a flat layer high above; lit from the side of the sun
  if (d.y > 0.015) {
    vec2 p = d.xz / (d.y + 0.12) * 1.5 + uTime * 0.006;
    float edge = 0.72 - uCover * 0.42;
    float n = fbm(p), l = fbm(p + uSun.xz * 0.16);
    float a = smoothstep(edge, edge + 0.2, n) * smoothstep(0.015, 0.2, d.y);
    float lit = clamp(0.62 + (n - l) * 2.6, 0.0, 1.0);
    vec3 cloud = mix(mix(uZenith, uHorizon, 0.72) * 0.92, vec3(1.0) * mix(vec3(1.0), uSunColor, 0.35) * 1.12, lit);
    c = mix(c, cloud, a * 0.92);
  }
  c += uSunColor * smoothstep(0.9994, 0.9998, s) * 6.0;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;

    // light and reflections from this sky
    const only = new THREE.Scene();
    only.add(this.dome);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.env = pmrem.fromScene(only, 0.02, 1, 2000);
    pmrem.dispose();

    this.group.add(this.dome, mountains(theme, centre, radius, floor));
    if (fogSea) this.group.add(this.fogSea(theme, centre, radius, floor));
  }

  get environment() {
    return this.env.texture;
  }

  private fogSea(theme: Theme, centre: { x: number; z: number }, radius: number, floor: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius + 330, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uRim: { value: radius + 330 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vPos; varying vec3 vWorld; void main() { vPos = position; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
varying vec3 vPos, vWorld;
uniform float uTime, uRim;
uniform vec3 uSun, uZenith, uHorizon, uSunColor;
${NOISE}
void main() {
  vec2 p = vPos.xz * 0.018 + uTime * 0.012;
  float n = fbm(p + fbm(p * 1.7) * 0.8), l = fbm(p + uSun.xz * 0.3 + fbm(p * 1.7) * 0.8);
  float lit = clamp(0.62 + (n - l) * 2.4, 0.0, 1.0);
  vec3 c = mix(mix(uHorizon, uZenith, 0.32) * 0.95, mix(vec3(1.0), uSunColor, 0.3) * 1.06, lit);
  c = mix(c, uHorizon, smoothstep(90.0, uRim * 0.8, length(vWorld - cameraPosition)));
  gl_FragColor = vec4(c, 0.55 + 0.45 * smoothstep(0.3, 0.6, n));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    m.position.set(centre.x, floor, centre.z);
    m.renderOrder = -5;
    return m;
  }

  update(t: number, focus: { x: number; z: number }) {
    this.uniforms.uTime.value = t;
    this.dome.position.set(focus.x, 0, focus.z);
  }

  dispose() {
    this.env.dispose();
  }
}

/** Snow-capped peaks all around, paler the lower and farther they are. */
function mountains(theme: Theme, centre: { x: number; z: number }, radius: number, floor: number) {
  const seg = lowGraphics ? 200 : 420, rows = lowGraphics ? 16 : 34;
  const r0 = radius + 90, r1 = radius + 420;
  const rnd = randomizer(17);
  // single summits, so the skyline has a rhythm
  const peaks = Array.from({ length: 26 }, (_, i) => ({ a: ((i + rnd() * 0.8) / 26) * Math.PI * 2, r: r0 + 70 + rnd() * 210, h: 55 + rnd() * rnd() * 130, w: 62 + rnd() * 55 }));
  const height = (x: number, z: number) => {
    let h = 0;
    for (const p of peaks) {
      const d = Math.hypot(x - Math.cos(p.a) * p.r, z - Math.sin(p.a) * p.r) / p.w;
      h = Math.max(h, p.h * Math.max(0, 1 - d) ** 1.15);
    }
    const ridge = (f: number, s: number) => 1 - Math.abs(noise2(x / f, z / f, s));
    return h * (0.62 + 0.38 * ridge(38, 3)) + ridge(17, 5) * 9 * Math.min(1, h / 30) + ridge(7, 6) * 3.2 * Math.min(1, h / 30) - 6;
  };
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, r = r0 + (r1 - r0) * (j / rows);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x, height(x, z), z);
      if (i < seg && j < rows) {
        const k = j * (seg + 1) + i;
        idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uSun: { value: new THREE.Vector3(...theme.sunDir).normalize() }, uHorizon: { value: new THREE.Color(theme.horizon) }, uSky: { value: new THREE.Color(theme.sky) }, uSunColor: { value: new THREE.Color(theme.sun) } },
    vertexShader: 'varying vec3 vN, vP; varying float vD; void main() { vN = normal; vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `
varying vec3 vN, vP;
varying float vD;
uniform vec3 uSun, uHorizon, uSky, uSunColor;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  if (n.y < 0.0) n = -n;
  float f = fbm(vP.xz * 0.11 + vP.y * 0.05), fine = fbm(vP.xz * 0.5 + vP.y * 0.3);
  n = normalize(n + vec3(f - 0.5, 0.0, fine - 0.5) * 0.7);
  vec3 rock = mix(vec3(0.17, 0.18, 0.21), vec3(0.36, 0.35, 0.35), fine);
  vec3 wood = mix(vec3(0.05, 0.13, 0.07), vec3(0.16, 0.27, 0.1), f);
  vec3 c = mix(wood, rock, smoothstep(16.0, 34.0, vP.y + (f - 0.5) * 30.0));
  float snow = smoothstep(38.0, 58.0, vP.y + (f - 0.5) * 34.0) * smoothstep(0.42, 0.66, n.y + (fine - 0.5) * 0.25);
  c = mix(c, vec3(0.93, 0.95, 1.0), snow);
  c *= mix(uSky, uHorizon, 0.6) * 0.55 + uSunColor * max(dot(n, uSun), 0.0) * 1.15;
  float haze = clamp(0.24 + vD / 1500.0 + 0.5 * exp(-max(vP.y, 0.0) / 26.0), 0.0, 1.0);
  gl_FragColor = vec4(mix(c, mix(uHorizon, uSky, 0.12), haze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  m.position.set(centre.x, floor, centre.z);
  m.renderOrder = -8;
  return m;
}
