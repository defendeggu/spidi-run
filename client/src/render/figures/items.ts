import * as THREE from 'three';
import type { Owned } from './motion';

/** Sword (blade along +y, held at the origin) and round shield (bulging towards +y): world 1 items, concept 3.4. */
export function swordAndShield({ keep }: Owned) {
  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(keep(g), m);
    parent.add(mesh);
    return mesh;
  };
  const steel = keep(new THREE.MeshStandardMaterial({ color: '#e6edf5', roughness: 0.18, metalness: 0.85 }));
  const gold = keep(new THREE.MeshStandardMaterial({ color: '#ffc33a', roughness: 0.3, metalness: 0.7 }));
  const grip = keep(new THREE.MeshStandardMaterial({ color: '#5a3220', roughness: 0.8 }));
  const sword = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.055, 0).lineTo(-0.06, 0.62).lineTo(0, 0.78).lineTo(0.06, 0.62).lineTo(0.055, 0).closePath();
  const blade = add(sword, new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.018, bevelSegments: 1 }), steel);
  blade.position.set(0, 0.1, -0.006);
  add(sword, new THREE.CapsuleGeometry(0.028, 0.2, 4, 10), gold).geometry.rotateZ(Math.PI / 2).translate(0, 0.08, 0);
  add(sword, new THREE.CapsuleGeometry(0.022, 0.12, 4, 10), grip);
  add(sword, new THREE.SphereGeometry(0.034, 12, 10), gold).position.y = -0.1;

  const shield = new THREE.Group();
  const dome = new THREE.SphereGeometry(0.5, 32, 10, 0, Math.PI * 2, 0, 0.75).translate(0, -0.37, 0);
  add(shield, dome, keep(new THREE.MeshStandardMaterial({ color: '#2f6fd0', roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide })));
  add(shield, new THREE.TorusGeometry(0.34, 0.026, 10, 40).rotateX(Math.PI / 2), steel);
  add(shield, new THREE.SphereGeometry(0.075, 16, 10).scale(1, 0.6, 1).translate(0, 0.13, 0), gold);
  return { sword, shield };
}
