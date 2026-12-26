import { maxHealth, RED_COINS, STAR_NAMES, type LevelDef, type Sim, type StarId } from '@spidi/shared';
import { html, setHtml } from './html';

/** Stars a level offers, in HUD order. */
export function levelStars(level: LevelDef): StarId[] {
  return level.kind === 'boss' ? ['boss'] : level.kind === 'level' ? ['goal', 'coins', 'red', 'secret'] : [];
}

/**
 * In-game display (concept chapter 6): hearts, coins, red coins, the stars of the level, time and
 * short messages ("Checkpoint!"). Only changed values touch the DOM.
 */
export class Hud {
  readonly root = document.createElement('div');
  private hearts: HTMLElement;
  private coins: HTMLElement;
  private reds: HTMLElement | null;
  private stars: HTMLElement;
  private time: HTMLElement;
  private msg: HTMLElement;
  private hintEl: HTMLElement;
  private msgUntil = 0;
  private last = '';
  private starIds: StarId[];

  constructor(
    parent: HTMLElement,
    level: LevelDef,
    hint: string,
    /** stars from earlier runs */
    private before: readonly StarId[],
    /** which player it belongs to */
    private player = 0,
    /** Burghof: all collected stars instead of those of the level, no clock */
    private total?: number,
  ) {
    this.starIds = levelStars(level);
    this.root.className = 'hud run-hud';
    setHtml(this.root, html`
      <div class="hud-tl">
        <div class="hud-level">${level.name}</div>
        <div class="hud-hearts" data-h="hearts"></div>
        <div class="hud-coins"><i class="coin"></i><span data-h="coins">0</span>
          ${level.kind === 'level' ? html`<i class="coin red"></i><span data-h="reds">0 / ${RED_COINS}</span>` : ''}</div>
      </div>
      <div class="hud-tr"><div class="hud-stars" data-h="stars"></div><div class="hud-time" data-h="time" ${total === undefined ? '' : html`hidden`}>0:00.0</div></div>
      <div class="hud-msg" data-h="msg"></div>
      <div class="hud-hint" data-h="hint">${hint}</div>`);
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-h="${k}"]`);
    this.hearts = q('hearts')!;
    this.coins = q('coins')!;
    this.reds = q('reds');
    this.stars = q('stars')!;
    this.time = q('time')!;
    this.msg = q('msg')!;
    this.hintEl = q('hint')!;
    parent.appendChild(this.root);
  }

  update(sim: Sim, timeText: string, now: number) {
    const p = sim.players[this.player];
    const max = maxHealth(p, sim.tuning);
    const key = `${p.health}/${max}|${sim.run.coins}|${sim.run.redCoins}|${sim.run.stars.join()}`;
    if (key !== this.last) {
      this.last = key;
      const hearts = [];
      for (let i = 0; i < max; i += 2) hearts.push(p.health >= i + 2 ? 'full' : p.health === i + 1 ? 'half' : 'empty');
      setHtml(this.hearts, html`${hearts.map((h) => html`<i class="heart ${h}"></i>`)}`);
      this.coins.textContent = String(sim.run.coins);
      if (this.reds) this.reds.textContent = `${sim.run.redCoins} / ${RED_COINS}`;
      if (this.total !== undefined) setHtml(this.stars, html`<i class="star got">★</i> <span class="hud-total">${this.total}</span>`);
      else setHtml(this.stars, html`${this.starIds.map((s) => {
        const cls = sim.run.stars.includes(s) ? 'got' : this.before.includes(s) ? 'old' : '';
        return html`<i class="star ${cls}" title="${STAR_NAMES[s]}">★</i>`;
      })}`);
    }
    this.time.textContent = timeText;
    if (this.msgUntil && now > this.msgUntil) {
      this.msg.classList.remove('show');
      this.msgUntil = 0;
    }
  }

  /** A message in the middle of the screen for a few seconds. */
  message(text: string, now: number, seconds = 2.2) {
    this.msg.textContent = text;
    this.msg.classList.add('show');
    this.msgUntil = now + seconds * 1000;
  }

  /** The line at the bottom; `strong` = an offer worth noticing. */
  hint(text: string, strong = false) {
    if (this.hintEl.textContent === text) return;
    this.hintEl.textContent = text;
    this.hintEl.classList.toggle('strong', strong);
  }

  dispose() {
    this.root.remove();
  }
}
