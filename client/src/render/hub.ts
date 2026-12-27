import * as THREE from 'three';
import { levelById, PORTAL_HEIGHT, PORTAL_WIDTH, FOUNTAIN, STALLS, starsNeeded, TOWERS, type Profile, type Sim } from '@spidi/shared';
import { levelStars } from '../ui/hud';
import { merge, randomizer } from './geometry';
import { signTexture, surfaceMaterial } from './textures';

const deg = (d: number) => (d * Math.PI) / 180;

/** Swirling light in an open portal. */
function swirl(color: string) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { time: { value: 0 }, color: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 color;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.48)) * vec2(1.0, 1.15);
        float r = length(p) * 2.0, a = atan(p.y, p.x);
        float arms = 0.5 + 0.5 * sin(a * 3.0 + 9.0 * r - time * 3.0);
        float fine = 0.5 + 0.5 * sin(a * 7.0 - 14.0 * r + time * 4.0);
        float core = exp(-r * r * 3.0);
        vec3 c = mix(color * 0.45, mix(color, vec3(1.0), 0.25), arms * 0.65 + fine * 0.2) + core * 0.3;
        gl_FragColor = vec4(c, 0.85 + 0.15 * arms);
        #include <colorspace_fragment>
      }`,
  });
}

const NEW = '#ff9400', DONE = '#1f8cff';

/** What the board above a portal says. */
function boardText(to: string | null, open: boolean, stars: Profile['stars']) {
  const level = to ? levelById(to) : undefined;
  if (!to || !level) return 'Neue Welt\nbald!';
  const need = starsNeeded(to);
  if (!open) return `${level.name}\nab ${need} ★`;
  const got = stars[to] ?? [];
  return `${level.name}\n${levelStars(level).map((s) => (got.includes(s) ? '★' : '☆')).join('')}`;
}

/** The parts of the Burghof that are more than blocks: portals, fountain, stalls, roofs and battlements. */
export class HubView {
  readonly group = new THREE.Group();
  private swirls: THREE.ShaderMaterial[] = [];
  private drops: THREE.InstancedMesh;
  private flags: THREE.Mesh[] = [];
  private owned: { dispose(): void }[] = [];
  private time = 0;

  constructor(sim: Sim, stars: Profile['stars']) {
    this.portals(sim, stars);
    this.battlements();
    this.roofs();
    this.stalls();
    this.drops = this.fountain();
  }

  private own<T extends { dispose(): void }>(x: T) {
    this.owned.push(x);
    return x;
  }

  private mat(color: string, roughness = 0.7, more: THREE.MeshStandardMaterialParameters = {}) {
    return this.own(new THREE.MeshStandardMaterial({ color, roughness, ...more }));
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], parent: THREE.Object3D = this.group) {
    const mesh = new THREE.Mesh(this.own(g), m);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private portals(sim: Sim, stars: Profile['stars']) {
    const iron = this.mat('#3a3f4b', 0.45, { metalness: 0.7 });
    const wood = surfaceMaterial('planks', '#b98a5c');
    const [w, h] = [PORTAL_WIDTH, PORTAL_HEIGHT];
    for (const p of sim.portals) {
      const g = new THREE.Group();
      g.position.set(p.pos.x, p.pos.y, p.pos.z);
      // +z of the group is the way out of the portal
      g.rotation.y = p.yaw + Math.PI;
      if (p.open) {
        const m = this.own(swirl(p.done ? DONE : NEW));
        this.swirls.push(m);
        const plane = this.mesh(new THREE.PlaneGeometry(w, h), m, g);
        plane.position.y = h / 2;
        plane.castShadow = plane.receiveShadow = false;
        const glow = this.mat(p.done ? '#8fd0ff' : '#ffd566', 0.4, { emissive: p.done ? DONE : NEW, emissiveIntensity: 0.9 });
        const bar = (bw: number, bh: number, x: number, y: number) => new THREE.BoxGeometry(bw, bh, 0.9).translate(x, y, 0);
        this.mesh(merge([bar(0.09, h, -w / 2 + 0.04, h / 2), bar(0.09, h, w / 2 - 0.04, h / 2), bar(w, 0.09, 0, h - 0.04)]), glow, g);
      } else {
        const bars: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 6; i++) bars.push(new THREE.CylinderGeometry(0.05, 0.05, h, 8).translate(-w / 2 + (i + 0.5) * (w / 6), h / 2, 0));
        for (const y of [0.5, 1.5, 2.5]) bars.push(new THREE.BoxGeometry(w, 0.09, 0.06).translate(0, y, 0));
        this.mesh(merge(bars), iron, g);
      }
      const face = this.own(new THREE.MeshStandardMaterial({ map: signTexture(boardText(p.to, p.open, stars), 190), roughness: 0.8 }));
      const board = this.mesh(new THREE.BoxGeometry(3.8, 1.9, 0.12), [wood, wood, wood, wood, face, wood], g);
      board.position.set(0, h + 1.15, 0.55);
      board.rotation.x = 0.12;
      this.group.add(g);
    }
  }

  /** Merlons on the walls and towers. */
  private battlements() {
    const at: [number, number, number, number][] = [];
    for (let x = -24; x <= 24; x += 2) for (const z of [-25.6, -24.4, 25.6, 24.4]) at.push([x, 5, z, 0]);
    for (let z = -22; z <= 22; z += 2) for (const x of [-28.6, -27.4, 28.6, 27.4]) at.push([x, 5, z, Math.PI / 2]);
    for (const t of TOWERS)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, r = t.d / 2 - 0.2;
        at.push([t.at[0] + Math.sin(a) * r, t.h, t.at[2] + Math.cos(a) * r, a]);
      }
    const mesh = new THREE.InstancedMesh(this.own(new THREE.BoxGeometry(1, 0.8, 0.4).translate(0, 0.4, 0)), surfaceMaterial('masonry'), at.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    at.forEach(([x, y, z, a], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, a), one)));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    this.owned.push(mesh);
    this.group.add(mesh);
  }

  private roofs() {
    const tiles = this.mat('#c2452f', 0.75), pole = this.mat('#efe9dc', 0.5), cloth = this.mat('#ffc61a', 0.8, { side: THREE.DoubleSide });
    for (const t of TOWERS) {
      const [x, , z] = t.at;
      this.mesh(new THREE.ConeGeometry(t.d / 2 - 0.55, 4.2, 28).translate(x, t.h + 2.1, z), tiles);
      this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8).translate(x, t.h + 4.9, z), pole);
      const flag = this.mesh(new THREE.PlaneGeometry(1.5, 0.75, 10, 2).translate(0.75, 0, 0), cloth);
      flag.position.set(x, t.h + 5.4, z);
      this.flags.push(flag);
    }
  }

  private stalls() {
    const post = surfaceMaterial('planks', '#a8774a'), white = this.mat('#fbf6ea', 0.85, { side: THREE.DoubleSide });
    const cheese = this.mat('#ffcf3f', 0.55), rnd = randomizer(7);
    ['#d8402f', '#2f7fe0', '#3a9e4a'].forEach((color, i) => {
      const [x, y, z] = STALLS[i];
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const posts = [-1.45, 1.45].flatMap((px) => [-0.75, 0.75].map((pz) => new THREE.CylinderGeometry(0.06, 0.07, 2.6, 8).translate(px, 1.3, pz)));
      this.mesh(merge(posts), post, g);
      // striped cloth: a gable over the wooden roof
      const parts: THREE.BufferGeometry[][] = [[], []];
      const n = 8, w = 3.5 / n;
      for (let k = 0; k < n; k++)
        for (const s of [-1, 1]) {
          const strip = new THREE.BoxGeometry(w, 0.04, 1.2).translate(0, 0, 0.6).rotateX(deg(24)).rotateY(s < 0 ? Math.PI : 0).translate(-1.75 + (k + 0.5) * w, 3.36, 0);
          parts[k % 2].push(strip);
        }
      this.mesh(merge(parts[0]), this.mat(color, 0.85), g);
      this.mesh(merge(parts[1]), white, g);
      const goods: THREE.BufferGeometry[] = [], fruit: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 4; k++) goods.push(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 18, 1, false, rnd() * 6, k % 2 ? 6.28 : 5.2).translate(-1 + k * 0.45, 1.07, -0.15 + rnd() * 0.2));
      for (let k = 0; k < 9; k++) fruit.push(new THREE.SphereGeometry(0.1, 12, 8).translate(0.75 + (k % 3) * 0.19, 1.09 + (k > 6 ? 0.15 : 0), -0.2 + Math.floor(k / 3) * 0.19));
      this.mesh(merge(goods), cheese, g);
      this.mesh(merge(fruit), this.mat(['#e2452f', '#8d4bd6', '#f39a1f'][i], 0.4), g);
      this.group.add(g);
    });
  }

  private fountain() {
    const [x, y, z] = FOUNTAIN;
    const water = this.mat('#3aa3dc', 0.08, { transparent: true, opacity: 0.85, metalness: 0.1 });
    const rim = surfaceMaterial('rock');
    this.mesh(new THREE.TorusGeometry(2.2, 0.16, 10, 48).rotateX(Math.PI / 2).translate(x, y + 0.62, z), rim);
    this.mesh(new THREE.CircleGeometry(2.1, 40).rotateX(-Math.PI / 2).translate(x, y + 0.64, z), water).castShadow = false;
    this.mesh(new THREE.CylinderGeometry(0.95, 0.35, 0.35, 28).translate(x, y + 2.2, z), rim);
    this.mesh(new THREE.CircleGeometry(0.88, 28).rotateX(-Math.PI / 2).translate(x, y + 2.385, z), water).castShadow = false;
    const drops = new THREE.InstancedMesh(this.own(new THREE.SphereGeometry(0.055, 8, 6)), this.mat('#c9efff', 0.1, { transparent: true, opacity: 0.85 }), 120);
    drops.frustumCulled = false;
    this.owned.push(drops);
    this.group.add(drops);
    return drops;
  }

  update(dt: number) {
    this.time += dt;
    for (const s of this.swirls) s.uniforms.time.value = this.time;
    const m = new THREE.Matrix4(), [x, y, z] = FOUNTAIN;
    for (let i = 0; i < this.drops.count; i++) {
      // ballistic arcs from the bowl into the basin
      const t = (this.time * 0.9 + i / 15) % 1.05, a = ((i % 10) / 10) * Math.PI * 2;
      const r = 0.1 + t * 1.55;
      m.makeTranslation(x + Math.sin(a) * r, y + 2.4 + 2.6 * t - 4.1 * t * t, z + Math.cos(a) * r);
      this.drops.setMatrixAt(i, m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    this.flags.forEach((f, i) => {
      const p = f.geometry.getAttribute('position');
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 5 - this.time * 6 + i) * 0.12 * p.getX(k));
      p.needsUpdate = true;
      f.geometry.computeVertexNormals();
    });
  }

  dispose() {
    for (const o of this.owned) o.dispose();
  }
}
