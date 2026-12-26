import * as THREE from 'three';

/** Race suit and start number, taken over from Spidi Ski (client/src/render/skierModel.ts, same author, MIT). */

/**
 * Cheese suit in the style of the nineties: round holes of different sizes, a darker bottom and a light
 * rim on one side. The holes are balls in space around the body, one per cell of a grid, cut by the surface.
 */
const CHEESE = `
vec3 cheeseRand(vec3 p) {
  return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
}
vec3 cheese(vec3 suit, vec3 at) {
  vec3 p = at / 0.115, cell = floor(p);
  // one width for all edges: derivatives inside the loop would show the cells
  float w = max(length(fwidth(p)) * 0.6, 1e-3);
  float hole = 0.0, rim = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    vec3 c = cell + vec3(float(i), float(j), float(k)), r = cheeseRand(c);
    float size = 0.24 + 0.28 * r.x;
    float d = length(p - c - 0.25 - 0.5 * r) - size;
    hole = max(hole, 1.0 - smoothstep(-w, w, d));
    rim = max(rim, 1.0 - smoothstep(0.0, w * 2.0, abs(d) - 0.035));
  }
  return mix(mix(suit, suit * vec3(0.62, 0.3, 0.12), hole), suit * vec3(1.0, 0.95, 0.9) + 0.06, rim * 0.7);
}`;

export interface SuitColors {
  suit: THREE.Color;
  dark: THREE.Color;
  light: THREE.Color;
}

/** Colours are cut out per pixel from the paint fields of the body (body.ts), so their borders are crisp. */
export function suitMaterial(c: SuitColors, bib: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSuit: { value: c.suit }, uDark: { value: c.dark }, uLight: { value: c.light }, uBib: { value: bib } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 paint;\nattribute vec3 chestPos;\nvarying vec4 vPaint;\nvarying vec3 vChest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint;\nvChest = chestPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vPaint;
varying vec3 vChest;
uniform vec3 uSuit, uDark, uLight;
uniform sampler2D uBib;
${CHEESE}
float area(float f) { float w = max(fwidth(f), 1e-4); return smoothstep(-w, w, f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 col = cheese(uSuit, vChest);
  col = mix(col, uDark, area(vPaint.y));
  col = mix(col, uLight, area(vPaint.x));
  // start number on chest and back
  vec2 uv = vec2(0.5 + (vChest.z < 0.0 ? -vChest.x : vChest.x) / 0.3, (vChest.y + 0.085) / 0.3);
  vec3 bib = texture2D(uBib, clamp(uv, 0.0, 1.0)).rgb;
  // seam along the edge of the bib
  bib = mix(uSuit, bib, area(vPaint.w - 0.009));
  col = mix(col, bib, area(vPaint.w));
  col = mix(col, uDark, area(vPaint.z));
  diffuseColor.rgb = col;
}`);
  };
  m.customProgramCacheKey = () => 'cheese-suit';
  return m;
}

export function bibTexture(number: number, color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6f8fc';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = color;
  g.fillRect(0, 226, 256, 18);
  g.fillStyle = '#141a28';
  g.font = '900 176px Arial Black, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(number), 128, 118);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
