import * as THREE from 'three';
import type { Vec3 } from '@spidi/shared';

/** The bubble that carries a player: a thin shell, bright and rainbow-coloured at the rim. */
export class BubbleView {
  readonly mesh: THREE.Mesh;
  private time = 0;
  /** 0 = gone, 1 = full size; above 1 it bursts */
  private size = 0;

  constructor() {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, fade: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float time;
        varying vec3 vN, vV;
        varying float vY;
        void main() {
          vec3 p = position * (1.0 + 0.025 * sin(position.y * 5.0 + time * 6.0) + 0.02 * sin(position.x * 6.0 - time * 5.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          vY = position.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float time, fade;
        varying vec3 vN, vV;
        varying float vY;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          vec3 film = 0.6 + 0.4 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + rim * 0.9 + vY * 0.35 + time * 0.12));
          float shine = smoothstep(0.93, 0.98, dot(normalize(vN), normalize(vec3(-0.45, 0.65, 0.6))));
          vec3 c = mix(vec3(0.75, 0.93, 1.0), film, 0.55) + shine;
          gl_FragColor = vec4(c, (0.12 + rim * 0.8 + shine * 0.9) * fade);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat);
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  /** `pos` = feet of the player inside. */
  update(dt: number, pos: Vec3, on: boolean) {
    this.time += dt;
    if (on) this.size = this.size > 1 ? 0 : Math.min(1, this.size + dt * 5);
    else if (this.size > 0) this.size += dt * 6;
    const burst = Math.max(0, this.size - 1);
    if (burst > 1) this.size = 0;
    this.mesh.visible = this.size > 0;
    if (!this.mesh.visible) return;
    this.mesh.position.set(pos.x, pos.y + 0.6, pos.z);
    this.mesh.scale.setScalar(Math.min(1, this.size) * (1 + burst * 0.4));
    const u = (this.mesh.material as THREE.ShaderMaterial).uniforms;
    u.time.value = this.time;
    u.fade.value = 1 - Math.min(1, burst);
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** height of the arrow above the feet (m) */
const ARROW_Y = 2.05;

/** Glowing arrow of the assist mode: floats above the player and points along the way to the goal. */
export class GuideArrow {
  readonly group = new THREE.Group();
  private turn = new THREE.Group();
  private time = 0;
  private yaw: number | null = null;
  private pitch = 0;

  /** `layer`: only the camera of this player sees it */
  constructor(layer: number) {
    // seen from above, pointing to −Z
    const s = new THREE.Shape();
    const pts = [[0, 0.62], [0.42, 0.12], [0.17, 0.12], [0.17, -0.5], [-0.17, -0.5], [-0.17, 0.12], [-0.42, 0.12]];
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const geo = (grow: number) =>
      new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04 + grow, bevelSize: 0.04 + grow, bevelSegments: 3 }).translate(0, 0, -0.05).rotateX(-Math.PI / 2);
    const core = new THREE.Mesh(geo(0), new THREE.MeshBasicMaterial({ color: '#ffe14a', fog: false, toneMapped: false }));
    const glow = new THREE.Mesh(geo(0.09), new THREE.MeshBasicMaterial({ color: '#ff9d1c', transparent: true, opacity: 0.45, depthWrite: false, fog: false, side: THREE.BackSide, toneMapped: false }));
    glow.renderOrder = 4;
    this.turn.add(core, glow);
    this.turn.rotation.order = 'YXZ';
    this.group.add(this.turn);
    this.group.traverse((o) => o.layers.set(layer));
    this.group.visible = false;
  }

  update(dt: number, pos: Vec3, target: Vec3 | null) {
    this.time += dt;
    this.group.visible = !!target;
    if (!target) return;
    const dx = target.x - pos.x, dy = target.y - pos.y, dz = target.z - pos.z, d = Math.hypot(dx, dz);
    // right below or above the target: keep the direction, only tilt
    const want = d > 0.4 ? Math.atan2(-dx, -dz) : (this.yaw ?? 0);
    const tilt = Math.max(-0.9, Math.min(0.9, Math.atan2(dy, Math.max(d, 1))));
    const k = this.yaw === null ? 1 : 1 - Math.exp(-7 * dt);
    const from = this.yaw ?? want;
    this.yaw = from + Math.atan2(Math.sin(want - from), Math.cos(want - from)) * k;
    this.pitch += (tilt - this.pitch) * k;
    const beat = Math.sin(this.time * 5);
    // swings a little forwards along its direction
    this.turn.position.set(-Math.sin(this.yaw) * beat * 0.09, 0, -Math.cos(this.yaw) * beat * 0.09);
    this.turn.rotation.set(this.pitch + 0.25, this.yaw, 0);
    this.turn.scale.setScalar(1 + beat * 0.05);
    this.group.position.set(pos.x, pos.y + ARROW_Y, pos.z);
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
  }
}
