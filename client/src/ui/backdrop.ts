import * as THREE from 'three';
import { TEST_LEVEL, type TestLevelDef } from '@spidi/shared';
import { LevelView } from '../render/levelView';
import { SpidiModel } from '../render/spidi';
import { renderViewports } from '../renderer';

const LEVELS: Record<string, TestLevelDef> = { [TEST_LEVEL.id]: TEST_LEVEL };

/**
 * The scene behind the menus: Spidi idling on the start plaza, the camera slowly circling.
 * Developer aid `?view=<level>`: the camera flies over the level (concept 10, "Level-Abflug");
 * `?view=<level>@x,y,z` circles above that point instead.
 */
export class Backdrop {
  private camera = new THREE.PerspectiveCamera(50, 1, 0.3, 600);
  private view: LevelView | null = null;
  private spidi: SpidiModel | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;

  show() {
    if (!this.view) {
      this.view = new LevelView(this.viewLevel() ?? TEST_LEVEL);
      if (!this.viewLevel()) {
        this.spidi = new SpidiModel();
        this.view.scene.add(this.spidi.group);
      }
    }
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.render(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** the level of `?view=`, if given */
  private viewLevel() {
    const m = /[?&]view=([a-z0-9-]+)/.exec(location.search);
    return m ? LEVELS[m[1]] : undefined;
  }

  private render(dt: number) {
    if (!this.view) return;
    this.time += dt;
    const lvl = this.view.level;
    const [sx, sy, sz] = lvl.spawn;
    const at = /[?&]view=[a-z0-9-]+@(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)/.exec(location.search);
    if (this.viewLevel() && !at) {
      // fly along the level: from the spawn towards −Z and back, looking ahead and slightly down
      document.getElementById('ui')!.style.display = 'none';
      const zMin = Math.min(...lvl.boxes.map((b) => b.at[2] - b.size[2] / 2));
      const span = sz - zMin;
      const u = (Math.sin(this.time * 0.06 - Math.PI / 2) + 1) / 2;
      const z = sz - u * span;
      this.camera.position.set(sx + 14, sy + 14, z + 10);
      this.camera.lookAt(sx, sy + 2, z - 6);
    } else {
      const c = at ? { x: Number(at[1]), y: Number(at[2]), z: Number(at[3]) } : { x: sx, y: sy, z: sz };
      if (at) document.getElementById('ui')!.style.display = 'none';
      const a = 0.6 + this.time * 0.15;
      const r = at ? 16 : 6.5;
      this.camera.position.set(c.x + Math.sin(a) * r, c.y + (at ? 10 : 2.4), c.z + Math.cos(a) * r);
      this.camera.lookAt(c.x, c.y + 0.8, c.z);
    }
    if (this.spidi) {
      this.spidi.update(dt, { x: sx, y: sy, z: sz }, this.time * 0.15 + 0.6 + Math.PI, {
        mode: 'idle', modeTicks: 0, speed: 0, vy: 0, grounded: true, chain: 0, events: 0, rollTicks: 1,
      });
    }
    this.view.update(this.time, { x: sx, y: sy, z: sz });
    renderViewports(this.view.scene, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
  }

  hide() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
