import * as THREE from 'three';
import { coinPositions, levelById, levelSurfaces, LEVELS, Sim, type Extras, type LevelDef, type Vec3 } from '@spidi/shared';
import { EntityView } from '../render/entities';
import { LevelView } from '../render/levelView';
import { HubView } from '../render/hub';
import { figureById } from '../render/figures';
import type { Figure } from '../render/figures/motion';
import { renderViewports } from '../renderer';

/** the level behind the main menu */
const MENU_LEVEL = 'w1-l4';

/**
 * The scene behind the menus: Spidi idling at the start of world 1, the camera slowly circling.
 * Developer aid `?view=<level>` (concept 10, "Level-Abflug"): the camera circles over the whole level;
 * `?view=<level>@x,y,z` circles above that point, `?view=<level>@star:secret` above an object
 * (`@<type>:<id or number>`, e.g. `@redcoin:3`, `@enemy:0`, `@checkpoint:1`).
 */
export class Backdrop {
  private camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1100);
  private view: LevelView | null = null;
  private entities: EntityView | null = null;
  private sim: Sim | null = null;
  private hub: HubView | null = null;
  private spidi: Figure | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;
  private focus: Vec3 | null = null;
  private bounds = { cx: 0, cz: 0, r: 30, top: 0 };

  /** seconds since a figure was chosen: it cheers for a moment */
  private chosen = Infinity;

  /** colour of the profile */
  private color?: string;
  private extras: Extras = {};

  constructor(private figure: string) {}

  /** Puts another figure on the meadow behind the menu. */
  setFigure(id: string, color?: string, extras: Extras = {}) {
    const dressed = JSON.stringify(extras) !== JSON.stringify(this.extras);
    if (this.spidi && id === this.figure && color === this.color && !dressed) return;
    if (this.spidi && (id !== this.figure || dressed)) this.chosen = 0;
    this.figure = id;
    this.color = color;
    this.extras = extras;
    // nobody stands in the picture of ?view=
    if (!this.view || this.focus || viewLevel()) return;
    if (this.spidi) {
      this.view.scene.remove(this.spidi.group);
      this.spidi.dispose();
    }
    this.spidi = figureById(id).make(0, color, extras);
    this.view.scene.add(this.spidi.group);
  }

  show() {
    if (!this.view) {
      const viewed = viewLevel();
      const level = viewed ?? LEVELS[MENU_LEVEL];
      this.view = new LevelView(level);
      // the entities (coins, enemies) come from a simulation that never steps
      this.sim = new Sim(level);
      this.entities = new EntityView(this.sim);
      this.view.scene.add(this.entities.group);
      if (level.kind === 'hub') {
        this.sim.setPortals((to) => ({ open: to !== 'w1-boss', done: to === 'w1-l4' }));
        this.hub = new HubView(this.sim, {});
        this.view.scene.add(this.hub.group);
      }
      if (!viewed) {
        this.setFigure(this.figure, this.color, this.extras);
      } else {
        document.getElementById('ui')!.style.display = 'none';
        this.focus = viewTarget(level);
      }
      const s = levelSurfaces(level);
      const x0 = Math.min(...s.map((q) => q.x0)), x1 = Math.max(...s.map((q) => q.x1));
      const z0 = Math.min(...s.map((q) => q.z0)), z1 = Math.max(...s.map((q) => q.z1));
      this.bounds = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.max(20, Math.hypot(x1 - x0, z1 - z0) * 0.55), top: Math.max(...s.map((q) => q.y)) };
    }
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      // the first picture can carry an older time than `last`
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.render(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private render(dt: number) {
    if (!this.view) return;
    this.time += dt;
    const lvl = this.view.level;
    const [sx, sy, sz] = lvl.spawn;
    const viewing = !this.spidi;
    if (viewing && !this.focus) {
      // circle over the whole level
      const b = this.bounds;
      const a = this.time * 0.08;
      this.camera.position.set(b.cx + Math.sin(a) * b.r, b.top + b.r * 0.6, b.cz + Math.cos(a) * b.r);
      this.camera.lookAt(b.cx, b.top * 0.5, b.cz);
    } else {
      const c = this.focus ?? { x: sx, y: sy, z: sz };
      const a = 0.6 + this.time * 0.15;
      const r = this.focus ? 12 : 6.5;
      this.camera.position.set(c.x + Math.sin(a) * r, c.y + (this.focus ? 7 : 2.4), c.z + Math.cos(a) * r);
      this.camera.lookAt(c.x, c.y + 0.8, c.z);
    }
    this.chosen += dt;
    if (this.spidi) {
      this.spidi.update(dt, { x: sx, y: sy, z: sz }, this.time * 0.15 + 0.6 + Math.PI, {
        mode: 'idle', modeTicks: 0, speed: 0, vy: 0, grounded: true, chain: 0, events: 0, rollTicks: 1, cheer: this.chosen < 1.3,
      });
    }
    this.entities?.update(dt);
    this.hub?.update(dt);
    this.view.city?.update(this.time, [this.focus ?? { x: sx, y: sy, z: sz }], !this.spidi);
    this.view.update(this.time, this.focus ?? { x: sx, y: sy, z: sz });
    renderViewports(this.view.scene, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
  }

  hide() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}

/** the level of `?view=`, if given */
function viewLevel(): LevelDef | undefined {
  const m = /[?&]view=([a-z0-9-]+)/.exec(location.search);
  return m ? levelById(m[1]) : undefined;
}

/** `@x,y,z` or `@type:id` of `?view=` */
function viewTarget(level: LevelDef): Vec3 | null {
  const q = decodeURIComponent(location.search);
  const at = /[?&]view=[a-z0-9-]+@(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)/.exec(q);
  if (at) return { x: Number(at[1]), y: Number(at[2]), z: Number(at[3]) };
  const obj = /[?&]view=[a-z0-9-]+@([a-z]+):([a-z0-9-]+)/.exec(q);
  if (!obj) return null;
  const [, type, id] = obj;
  if (type === 'coin') {
    const p = coinPositions(level)[Number(id)];
    return p ? { x: p[0], y: p[1], z: p[2] } : null;
  }
  const list = (level.entities ?? []).filter((e) => e.type === type && 'at' in e);
  const e = type === 'star' ? list.find((s) => 'id' in s && s.id === id) : list[Number(id)];
  if (!e || !('at' in e)) return null;
  return { x: e.at[0], y: e.at[1], z: e.at[2] };
}
