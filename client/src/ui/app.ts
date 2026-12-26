import type { LevelDef } from '@spidi/shared';
import { audio } from '../audio/audio';
import { Game, type GameMode, type RunResult } from '../game';
import { input } from '../input/input';
import { isTouchDevice, TouchControls } from '../input/touch';
import { Backdrop } from './backdrop';
import { html, setHtml, type SafeHtml } from './html';
import { MenuNav } from './menuNav';
import { showControls, showCredits, showFigures, showLeaderboard, showMain, showResults, showWorld } from './menus';
import { savePrefs } from './prefs';
import { loadProgress, recordRun } from './progress';

/**
 * Menu and game orchestration (like Spidi Race). The screens live in menus.ts; they receive the App
 * and reach each other only through its methods.
 */
export class App {
  readonly ui = document.getElementById('ui')!;
  readonly hudLayer = document.getElementById('hud')!;
  readonly backdrop: Backdrop;
  /** the input manager owns the preferences (dead zone, camera speed are read every frame) */
  readonly prefs = input.prefs;
  readonly debug = /[?&]debug=1\b/.test(location.search);
  readonly nav: MenuNav;
  game: Game | null = null;
  screen = '';

  constructor() {
    this.backdrop = new Backdrop(this.prefs.figure);
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.nav = new MenuNav(this.ui, () => this.screen !== 'game');
    this.showMain();
  }

  savePrefs() {
    savePrefs(this.prefs);
  }

  setScreen(name: string, content: SafeHtml) {
    this.screen = name;
    this.ui.className = '';
    setHtml(this.ui, content);
    this.nav.focusFirst();
  }

  bind(actions: Record<string, (el: HTMLElement) => void>) {
    this.ui.querySelectorAll<HTMLElement>('[data-a]').forEach((el) => {
      const fn = actions[el.dataset.a!];
      if (fn) el.addEventListener(el.tagName === 'SELECT' || el.tagName === 'INPUT' ? 'change' : 'click', () => fn(el));
    });
  }

  // ---------------------------------------------------------------- screens

  showMain() { showMain(this); }
  showControls() { showControls(this); }
  showCredits() { showCredits(this); }
  showFigures() { showFigures(this); }
  showLeaderboard() { showLeaderboard(this); }
  showWorld(mode: GameMode) { showWorld(this, mode); }

  // ---------------------------------------------------------------- running a game

  startLevel(level: LevelDef, mode: GameMode = 'adventure') {
    this.backdrop.hide();
    this.game?.dispose();
    const before = loadProgress().stars[level.id] ?? [];
    const game = new Game(this.hudLayer, { level, debug: this.debug, mode, before, figure: this.prefs.figure });
    this.game = game;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    // phones and tablets: on-screen controls, fullscreen, no page scrolling
    input.touch?.dispose();
    input.touch = null;
    if (isTouchDevice()) {
      input.touch = new TouchControls(this.hudLayer);
      this.hudLayer.classList.add('touch-on');
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    game.onPause = () => this.pause();
    game.onFinish = (r) => this.finished(r);
    game.start();
  }

  private finished(r: RunResult) {
    input.releasePointer();
    const before = loadProgress().stars[r.level.id] ?? [];
    recordRun(r.level.id, r.stars, r.timeMs);
    showResults(this, r, before);
    this.ui.classList.add('dim');
  }

  private pause() {
    const g = this.game;
    if (!g || this.screen !== 'game') return;
    g.paused = true;
    input.releasePointer();
    this.setScreen('pause', html`
      <div class="menu panel overlay">
        <h2>Pause</h2>
        <button class="big" data-a="resume">Weiter</button>
        <button class="big" data-a="restart">Neustart</button>
        <button class="big secondary" data-a="controls">Steuerung</button>
        <button class="big secondary" data-a="quit">Hauptmenü</button>
      </div>`);
    this.ui.classList.add('dim');
    this.bind({
      resume: () => this.resume(),
      restart: () => {
        g.restart();
        this.resume();
      },
      controls: () => showControls(this, () => this.pauseAgain()),
      quit: () => this.quitGame(),
    });
  }

  /** back from the controls screen opened in the pause menu */
  private pauseAgain() {
    this.screen = 'game';
    this.pause();
  }

  private resume() {
    if (!this.game) return;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    this.game.resume();
  }

  quitGame() {
    this.game?.dispose();
    this.game = null;
    input.touch?.dispose();
    input.touch = null;
    this.hudLayer.classList.remove('touch-on');
    this.showMain();
  }
}
