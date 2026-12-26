import type { LevelDef } from '@spidi/shared';
import { audio } from '../audio/audio';
import { Game, type GameMode, type PlayerSetup, type RunResult } from '../game';
import { usableDevices, type Device } from '../input/devices';
import { gamepads, input } from '../input/input';
import { isTouchDevice, TouchControls } from '../input/touch';
import { Backdrop } from './backdrop';
import { html, setHtml, type SafeHtml } from './html';
import { MenuNav } from './menuNav';
import { showControls, showCoop, showCredits, showFigures, showLeaderboard, showMain, showResults, showWorld } from './menus';
import { ASSIST_KEY, FIGURE_KEY, savePrefs } from './prefs';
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
  /** two players in split screen */
  coop = false;
  /** split screen on a tablet: gamepads or a keyboard play, but pausing works by touch */
  private pauseButton: HTMLButtonElement | null = null;
  /** devices of the two players (empty = nobody has chosen yet) */
  devices: Device[] = [];
  screen = '';

  constructor() {
    this.backdrop = new Backdrop(this.prefs.figure);
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.nav = new MenuNav(this.ui, () => this.screen !== 'game');
    // a gamepad that is plugged in while the players choose their devices
    for (const e of ['gamepadconnected', 'gamepaddisconnected']) window.addEventListener(e, () => this.screen === 'coop' && this.showCoop());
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
  showCoop() { showCoop(this); }
  showFigures() { showFigures(this); }
  showLeaderboard() { showLeaderboard(this); }
  showWorld(mode: GameMode) { showWorld(this, mode); }

  // ---------------------------------------------------------------- running a game

  startLevel(level: LevelDef, mode: GameMode = 'adventure') {
    this.backdrop.hide();
    this.game?.dispose();
    const before = loadProgress().stars[level.id] ?? [];
    const devices = usableDevices(this.devices, gamepads().length);
    const players: PlayerSetup[] = (this.coop ? [0, 1] : [0]).map((i) => ({
      figure: this.prefs[FIGURE_KEY[i]], assist: this.prefs[ASSIST_KEY[i]], device: this.coop ? devices[i] : undefined,
    }));
    const game = new Game(this.hudLayer, { level, debug: this.debug, mode, before, players });
    this.game = game;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    // phones and tablets: on-screen controls, fullscreen, no page scrolling
    input.touch?.dispose();
    input.touch = null;
    this.hudLayer.classList.remove('touch-on');
    if (isTouchDevice() && !this.coop) {
      input.touch = new TouchControls(this.hudLayer);
      this.hudLayer.classList.add('touch-on');
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    this.pauseButton?.remove();
    this.pauseButton = null;
    if (isTouchDevice() && this.coop) {
      const b = (this.pauseButton = document.createElement('button'));
      b.className = 'touch-mini split-pause';
      b.textContent = '❚❚';
      b.setAttribute('aria-label', 'Pause');
      b.addEventListener('click', () => this.pause());
      this.hudLayer.appendChild(b);
    }
    game.onPause = () => this.pause();
    game.onFinish = (r) => this.finished(r);
    game.start();
  }

  private finished(r: RunResult) {
    input.releasePointer();
    const before = loadProgress().stars[r.level.id] ?? [];
    // times of the assist mode have their own ranking and are no personal best
    recordRun(r.level.id, r.stars, r.assist ? null : r.timeMs);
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
    this.pauseButton?.remove();
    this.pauseButton = null;
    this.showMain();
  }
}
