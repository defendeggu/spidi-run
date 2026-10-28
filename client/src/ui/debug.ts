import { DEFAULT_TUNING, TUNING_SLIDERS, type Tuning } from '@spidi/shared';
import type { Game } from '../game';
import { html, setHtml } from './html';

/**
 * Debug overlay (`?debug=1`, concept 10): FPS, state of Spidi, tuning sliders that change the running
 * simulation live, collision shapes and the free-fly camera (F1). Every new mechanic gets an entry here.
 */
export class DebugOverlay {
  private root: HTMLDivElement;
  private stats: HTMLElement;
  private frames = 0;
  private elapsed = 0;
  private fps = 0;
  private showShapes = false;

  constructor(
    parent: HTMLElement,
    private game: Game,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'debug';
    parent.appendChild(this.root);
    this.renderPanel();
    this.stats = this.root.querySelector<HTMLElement>('[data-d="stats"]')!;
  }

  private renderPanel() {
    const t = this.game.sim.tuning;
    setHtml(this.root, html`
      <div class="debug-head">Debug <small>F1: Freiflug-Kamera</small></div>
      <pre class="debug-stats" data-d="stats"></pre>
      <label class="debug-check"><input type="checkbox" data-d="shapes" ${this.showShapes ? html`checked` : ''} /> Kollisionsformen</label>
      <details>
        <summary>Tuning</summary>
        ${TUNING_SLIDERS.map((s) => html`
          <label class="debug-slider"><span>${s.label}</span>
            <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${t[s.key]}" data-k="${s.key}" />
            <b data-v="${s.key}">${t[s.key]}</b></label>`)}
        <button data-d="reset">Standardwerte</button>
        <button data-d="copy">Als JSON kopieren</button>
      </details>`);
    this.stats = this.root.querySelector<HTMLElement>('[data-d="stats"]')!;
    this.root.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = el.dataset.k as keyof Tuning;
        this.game.sim.tuning[key] = Number(el.value);
        this.root.querySelector(`[data-v="${key}"]`)!.textContent = el.value;
      });
    });
    this.root.querySelector<HTMLInputElement>('[data-d="shapes"]')!.addEventListener('change', (e) => {
      this.showShapes = (e.target as HTMLInputElement).checked;
      this.game.view.showCollision(this.showShapes ? this.game.sim.physics : null);
    });
    this.root.querySelector('[data-d="reset"]')!.addEventListener('click', () => {
      Object.assign(this.game.sim.tuning, DEFAULT_TUNING);
      this.renderPanel();
    });
    this.root.querySelector('[data-d="copy"]')!.addEventListener('click', () => {
      navigator.clipboard?.writeText(JSON.stringify(this.game.sim.tuning, null, 2)).catch(() => {});
    });
    // keys typed on the panel must not move Spidi
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
  }

  /** The game created a new simulation (restart). */
  simChanged() {
    if (this.showShapes) this.game.view.showCollision(this.game.sim.physics);
  }

  frame(dt: number) {
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 0.25) return;
    this.fps = Math.round(this.frames / this.elapsed);
    this.frames = 0;
    this.elapsed = 0;
    const p = this.game.sim.players[0];
    const f = (v: number) => v.toFixed(2).padStart(6);
    this.stats.textContent = [
      `FPS     ${this.fps}`,
      `Tick    ${this.game.sim.tick}`,
      `Zustand ${p.mode} (${p.modeTicks})`,
      `Boden   ${p.grounded ? 'ja' : 'nein'}${p.groundId >= 0 ? ` #${p.groundId}` : ''}  Wand ${p.wall ? 'ja' : 'nein'}`,
      `Kette   ${p.chain}  Luft ${p.airTicks > 900 ? '–' : p.airTicks}`,
      `Pos  ${f(p.pos.x)} ${f(p.pos.y)} ${f(p.pos.z)}`,
      `Vel  ${f(p.vel.x)} ${f(p.vel.y)} ${f(p.vel.z)}`,
      `Tempo ${Math.hypot(p.vel.x, p.vel.z).toFixed(1)} m/s`,
    ].join('\n');
  }

  dispose() {
    this.game.view.showCollision(null);
    this.root.remove();
  }
}
