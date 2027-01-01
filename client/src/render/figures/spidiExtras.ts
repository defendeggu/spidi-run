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
