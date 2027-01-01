import * as THREE from 'three';
import type { Owned } from './motion';

const RED = [0xe8, 0x43, 0x3a], TURQUOISE = [0x18, 0xb5, 0xb0], SAND = [0xff, 0xdf, 0x9a];

/** Red ball with waves in turquoise and sand below the eyes and on top, as on the beach of Spidi Islands. */
export function islandSkin({ keep }: Owned): THREE.MeshStandardMaterial {
  const w = 256, h = 128, data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = y / h + 0.02 * Math.sin((x / w) * Math.PI * 2 * 9);
      const c = v < 0.2 ? TURQUOISE : v < 0.25 ? SAND : v < 0.38 ? TURQUOISE : v < 0.44 ? SAND : v > 0.86 ? TURQUOISE : v > 0.81 ? SAND : RED;
      data.set([...c, 255], (y * w + x) * 4);
    }
  const map = keep(new THREE.DataTexture(data, w, h));
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return keep(new THREE.MeshStandardMaterial({ map, roughness: 0.35 }));
}

/** Straw hat with a turquoise ribbon; the antenna looks out at the top. Sits on the head of Spidi. */
export function strawHat({ keep }: Owned): THREE.Group {
  const hat = new THREE.Group();
  const straw = keep(new THREE.MeshStandardMaterial({ color: '#f0cf7a', roughness: 0.95, side: THREE.DoubleSide })), ribbon = keep(new THREE.MeshStandardMaterial({ color: '#18b5b0', roughness: 0.7 }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => hat.add(new THREE.Mesh(keep(g), m));
  const profile = [[0.03, 0.17], [0.15, 0.165], [0.235, 0.12], [0.275, 0.01], [0.38, -0.01], [0.47, 0.015], [0.475, 0.03], [0.38, 0.01], [0.29, 0.025]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(profile, 40), straw);
  add(new THREE.CylinderGeometry(0.262, 0.283, 0.05, 40, 1, true).translate(0, 0.045, 0), ribbon);
  hat.position.set(0, 0.29, 0.03);
  hat.rotation.x = 0.14;
  return hat;
}

/** Racing helmet from Spidi Race: blue shell with a chequered stripe and the visor pushed up; the face stays free, the antenna looks out. */
export function racingHelmet({ keep }: Owned): THREE.Group {
  const helmet = new THREE.Group();
  const shell = keep(new THREE.MeshStandardMaterial({ color: '#2b62c9', roughness: 0.22, side: THREE.DoubleSide })), dark = keep(new THREE.MeshStandardMaterial({ color: '#1b2030', roughness: 0.12, metalness: 0.3, side: THREE.DoubleSide }));
  const white = keep(new THREE.MeshStandardMaterial({ color: '#f6f6f2', roughness: 0.5 }));
  // two rows of squares along the stripe
  const squares = 20, flag = new Uint8Array(squares * 2 * 4);
  for (let y = 0; y < 2; y++) for (let x = 0; x < squares; x++) flag.set((x + y) % 2 ? [246, 246, 242, 255] : [24, 26, 32, 255], (y * squares + x) * 4);
  const map = keep(new THREE.DataTexture(flag, squares, 2));
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const stripe = keep(new THREE.MeshStandardMaterial({ map, roughness: 0.3 }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(keep(g), m);
    helmet.add(o);
    return o;
  };
  // the front (-z) lies at 3/4 of the turn; brow above the eyes, half-width of the opening and lower edge
  const PI = Math.PI, front = PI * 1.5, brow = PI * 0.28, open = 1.02, low = PI * 0.5;
  add(new THREE.SphereGeometry(1, 40, 14, 0, PI * 2, 0, brow), shell);
  add(new THREE.SphereGeometry(1, 32, 8, front + open, PI * 2 - 2 * open, brow, low - brow), shell);
  add(new THREE.SphereGeometry(1.07, 20, 5, front - open, 2 * open, PI * 0.15, PI * 0.12), dark);
  // the stripe is the belt of a ball that lies on its side, from behind the visor down to the neck
  add(new THREE.SphereGeometry(1.015, 48, 2, PI * 0.35, PI * 0.65, PI / 2 - 0.17, 0.34).rotateZ(PI / 2).rotateX(-PI / 2).rotateY(PI), stripe);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20).rotateZ(PI / 2).translate(s * 0.93, 0.44, -0.12), white);
  helmet.scale.set(0.455, 0.485, 0.435);
  helmet.position.set(0, -0.03, 0);
  return helmet;
}
