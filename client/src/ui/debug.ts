import { BOSS_NAMES, bossPhase, DEFAULT_ENEMY_TUNING, DEFAULT_TUNING, ENEMY_SLIDERS, maxHealth, TUNING_SLIDERS, type EnemyTuning, type Tuning } from '@spidi/shared';
import type { Game } from '../game';
import { input } from '../input/input';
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
    const e = this.game.sim.enemyTuning;
    setHtml(this.root, html`
      <div class="debug-head">Debug <small>F1: Freiflug-Kamera</small></div>
      <pre class="debug-stats" data-d="stats"></pre>
      <label class="debug-check"><input type="checkbox" data-d="shapes" ${this.showShapes ? html`checked` : ''} /> Kollisionsformen</label>
      <label class="debug-check"><input type="checkbox" data-d="god" ${this.game.sim.invincible ? html`checked` : ''} /> Unverwundbar</label>
      ${this.game.sim.players.map((p, i) => html`<label class="debug-check"><input type="checkbox" data-assist="${i}" ${p.assist ? html`checked` : ''} /> Hilfemodus Spieler ${i + 1}</label>`)}
      <div><button data-d="heal">Herzen voll</button><button data-d="cp">Zum Checkpoint</button><button data-d="star">Zum nächsten Stern</button></div>
      <details>
        <summary>Tuning</summary>
        ${TUNING_SLIDERS.map((s) => html`
          <label class="debug-slider"><span>${s.label}</span>
            <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${t[s.key]}" data-k="${s.key}" />
            <b data-v="${s.key}">${t[s.key]}</b></label>`)}
        <button data-d="reset">Standardwerte</button>
        <button data-d="copy">Als JSON kopieren</button>
      </details>
      <details>
        <summary>Gegner</summary>
        ${ENEMY_SLIDERS.map((s) => html`
          <label class="debug-slider"><span>${s.label}</span>
            <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${e[s.key] as number}" data-e="${s.key}" />
            <b data-ev="${s.key}">${e[s.key] as number}</b></label>`)}
      </details>`);
    this.stats = this.root.querySelector<HTMLElement>('[data-d="stats"]')!;
    this.root.querySelectorAll<HTMLInputElement>('input[data-e]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = el.dataset.e as keyof EnemyTuning;
        (this.game.sim.enemyTuning[key] as number) = Number(el.value);
        this.root.querySelector(`[data-ev="${key}"]`)!.textContent = el.value;
      });
    });
    const on = (d: string, fn: () => void) => this.root.querySelector(`[data-d="${d}"]`)!.addEventListener('click', fn);
    this.root.querySelector<HTMLInputElement>('[data-d="god"]')!.addEventListener('change', (ev) => (this.game.sim.invincible = (ev.target as HTMLInputElement).checked));
    this.root.querySelectorAll<HTMLInputElement>('input[data-assist]').forEach((el) => {
      el.addEventListener('change', () => {
        const i = Number(el.dataset.assist);
        this.game.opts.players[i].assist = this.game.sim.players[i].assist = el.checked;
      });
    });
    on('heal', () => {
      for (const p of this.game.sim.players) p.health = maxHealth(p, this.game.sim.tuning);
    });
    on('cp', () => {
      const sim = this.game.sim;
      const cp = sim.checkpoints[sim.run.checkpoint] ?? sim.checkpoints[0];
      if (cp) sim.teleport({ x: cp.pos.x, y: cp.pos.y + 0.05, z: cp.pos.z });
    });
    on('star', () => {
      const sim = this.game.sim;
      const s = sim.pickups.find((p) => p.kind === 'star' && !p.taken && !p.hidden);
      if (s) sim.teleport({ x: s.pos.x, y: s.pos.y + 1, z: s.pos.z + 2 });
    });
    this.root.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((el) => {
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
      Object.assign(this.game.sim.enemyTuning, structuredClone(DEFAULT_ENEMY_TUNING));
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
    const sim = this.game.sim;
    const p = sim.players[0];
    const goal = sim.guide(0);
    const f = (v: number) => v.toFixed(2).padStart(6);
    this.stats.textContent = [
      `FPS     ${this.fps}  Auflösung ${Math.round(this.game.renderScale.scale * 100)} %`,
      `Tick    ${this.game.sim.tick}`,
      `Zustand ${p.mode} (${p.modeTicks})`,
      `Lenkung ${input.prefs.steering === 'arcade' ? 'Arcade' : 'zur Kamera'}  Blick ${((p.yaw * 180) / Math.PI).toFixed(0)}°`,
      `Boden   ${p.grounded ? 'ja' : 'nein'}${p.groundId >= 0 ? ` #${p.groundId}` : ''}  Wand ${p.wall ? 'ja' : 'nein'}`,
      `Kette   ${p.chain}  Luft ${p.airTicks > 900 ? '–' : p.airTicks}`,
      `Pos  ${f(p.pos.x)} ${f(p.pos.y)} ${f(p.pos.z)}`,
      `Vel  ${f(p.vel.x)} ${f(p.vel.y)} ${f(p.vel.z)}`,
      `Tempo ${Math.hypot(p.vel.x, p.vel.z).toFixed(1)} m/s`,
      `Herzen ${p.health / 2} / ${maxHealth(p, sim.tuning) / 2}  Unverw. ${p.invuln}`,
      `Hilfe   ${p.assist ? 'an' : 'aus'}  Gegnertempo ${sim.assisted ? sim.tuning.assistEnemyPace : 1}`,
      `Blase   ${p.bubble ? `${p.modeTicks}/${p.bubble.len}${p.bubble.partner >= 0 ? ` zu Spieler ${p.bubble.partner + 1}` : ''}` : '–'}`,
      `Pfeil   ${goal ? `${f(goal.x)} ${f(goal.y)} ${f(goal.z)}` : '–'}`,
      ...sim.players.slice(1).map((q, i) => `Sp. ${i + 2}   ${q.mode} ${f(q.pos.x)} ${f(q.pos.y)} ${f(q.pos.z)}  ♥ ${q.health / 2}`),
      `Kampf  Schlag ${p.attackTicks} Wirbel ${p.spinTicks} Laden ${p.charge}${p.shield ? ' Schild' : ''}`,
      `Münzen ${sim.run.coins}  Rot ${sim.run.redCoins}/8  Treffer ${sim.run.hits}`,
      `Sterne ${sim.run.stars.join(', ') || '–'}`,
      `Gegner ${sim.enemies.filter((e) => e.alive && e.mode !== 'dead').length}/${sim.enemies.length}  Schüsse ${sim.projectiles.filter((q) => q.alive).length}`,
      ...(sim.portals.length ? [`Portale ${sim.portals.filter((q) => q.open).length}/${sim.portals.length} offen  gewählt ${sim.run.portal ?? '–'}`] : []),
      ...(this.game.view.city ? [`Stadt   ${this.game.view.city.buildings} Gebäude  ${this.game.view.city.visible}/${this.game.view.city.walkers.length} Passanten im Bild`] : []),
      ...(sim.boss ? [`Boss   ${BOSS_NAMES[sim.boss.kind]} ${sim.boss.mode} (${sim.boss.modeTicks}) LP ${sim.boss.hp} Phase ${bossPhase(sim.boss) + 1} Wellen ${sim.boss.waves.length}`] : []),
    ].join('\n');
  }

  dispose() {
    this.game.view.showCollision(null);
    this.root.remove();
  }
}
