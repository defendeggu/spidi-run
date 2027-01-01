import { hubFrom, isOpen, levelById, type LevelDef } from '@spidi/shared';
import { audio } from '../audio/audio';
import { Game, type GameMode, type PlayerSetup, type RunResult } from '../game';
import { usableDevices, type Device } from '../input/devices';
import { input, padPlaces } from '../input/input';
import { isTouchDevice, TouchControls } from '../input/touch';
import { Backdrop } from './backdrop';
import { newExtras, refreshExtras, wornExtras } from './extras';
import { html, setHtml, type SafeHtml } from './html';
import { MenuNav } from './menuNav';
import { bindSound, showControls, showCoop, showCredits, showFigures, showLeaderboard, showMain, showProfiles, showResults, showWorld, soundToggle } from './menus';
import { ASSIST_KEY, FIGURE_KEY, savePrefs } from './prefs';
import { ProfileStore } from './profiles';

/** localStorage, or nothing at all where the browser forbids it */
function storage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}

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
  readonly profiles = new ProfileStore(storage());
  game: Game | null = null;
  /** two players in split screen */
  coop = false;
  /** split screen on a tablet: gamepads or a keyboard play, but pausing works by touch */
  private pauseButton: HTMLButtonElement | null = null;
  /** devices of the two players (empty = nobody has chosen yet) */
  devices: Device[] = [];
  screen = '';
  /** new extras and badges from the other Spidi games, shown in the main menu until it is left */
  news: string[] = [];
  /** world shown in the level list */
  world = 0;

  constructor() {
    this.backdrop = new Backdrop(this.prefs.figure);
    audio.setVolume(this.prefs.volume);
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.nav = new MenuNav(this.ui, () => this.screen !== 'game');
    // a gamepad that is plugged in while the players choose their devices
    for (const e of ['gamepadconnected', 'gamepaddisconnected']) window.addEventListener(e, () => this.screen === 'coop' && this.showCoop());
    // another tab or app in front: pause, otherwise Spidi would run on without a picture
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());
    this.profiles.onChange = () => {
      this.applyProfile();
      if (this.screen === 'main') this.showMain();
      else if (this.screen === 'profiles') this.refreshProfiles();
    };
    this.applyProfile();
    this.showMain();
    void this.profiles.sync();
  }

  savePrefs() {
    savePrefs(this.prefs);
    this.profiles.settings({ figure: this.prefs.figure, assist: this.prefs.assist });
    this.dress();
  }

  /** Puts the chosen figure of the active profile on the meadow. */
  private dress() {
    const p = this.profiles.active;
    this.backdrop.setFigure(this.prefs.figure, p?.color, wornExtras(p?.id));
  }

  /** Extras and badges from the server, in the background; without a hub nothing ever changes. */
  private async catchUp() {
    if (!(await refreshExtras())) return;
    this.dress();
    if (this.screen === 'main') this.showMain(false);
    else if (this.screen === 'profiles') this.refreshProfiles();
    else if (this.screen === 'figures') this.showFigures();
  }

  /** Figure, assist mode and name of the active profile become the settings of player 1. */
  applyProfile() {
    const p = this.profiles.active;
    if (p) {
      Object.assign(this.prefs, { figure: p.figure, assist: p.assist });
      savePrefs(this.prefs);
    }
    this.dress();
  }

  selectProfile(id: string) {
    this.profiles.select(id);
    this.prefs.name = this.profiles.active?.name ?? this.prefs.name;
    this.applyProfile();
  }

  /** Is a level open for the active profile? The debug mode opens everything. */
  isOpen(levelId: string) {
    return this.debug || isOpen(levelId, this.profiles.progress.stars);
  }

  setScreen(name: string, content: SafeHtml) {
    this.screen = name;
    if (name !== 'main') this.news = [];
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

  showMain(ask = true) {
    this.news.push(...newExtras(this.profiles.list()));
    showMain(this);
    if (ask) void this.catchUp();
  }
  showControls() { showControls(this); }
  showCredits() { showCredits(this); }
  showCoop() { showCoop(this); }
  showFigures() { showFigures(this); }
  showLeaderboard() { showLeaderboard(this); }
  showWorld(mode: GameMode) { showWorld(this, mode); }
  private refreshProfiles: () => void = () => {};
  /** "Who plays?"; `then` = what follows the choice, `back` = without one */
  showProfiles(then = () => this.showMain(), back = () => this.showMain()) {
    this.refreshProfiles = () => showProfiles(this, then, back);
    this.refreshProfiles();
  }

  /** The adventure starts in the Burghof; whoever has no profile yet is asked first. */
  adventure() {
    const back = this.coop ? () => this.showCoop() : () => this.showMain();
    if (this.profiles.active || this.debug) this.enterHub();
    else this.showProfiles(() => this.enterHub(), back);
  }

  /** Into the Burghof, in front of the portal of a level when coming back from there. */
  enterHub(from?: string) {
    this.startLevel(hubFrom(from));
  }

  // ---------------------------------------------------------------- running a game

  startLevel(level: LevelDef, mode: GameMode = 'adventure') {
    this.backdrop.hide();
    this.game?.dispose();
    const { stars } = this.profiles.progress;
    const before = stars[level.id] ?? [];
    const devices = usableDevices(this.devices, padPlaces().length);
    const players: PlayerSetup[] = (this.coop ? [0, 1] : [0]).map((i) => ({
      figure: this.prefs[FIGURE_KEY[i]], assist: this.prefs[ASSIST_KEY[i]], device: this.coop ? devices[i] : undefined,
      color: i === 0 ? this.profiles.active?.color : undefined, extras: i === 0 ? wornExtras(this.profiles.active?.id) : undefined,
    }));
    const game = new Game(this.hudLayer, { level, debug: this.debug, mode, before, stars, players });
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
    game.onPortal = (id) => {
      const to = levelById(id);
      if (to) this.startLevel(to);
    };
    game.start();
  }

  private finished(r: RunResult) {
    input.releasePointer();
    const before = this.profiles.progress.stars;
    // times of the assist mode have their own ranking and are no personal best
    this.profiles.record({ stars: { [r.level.id]: r.stars }, best: r.assist ? {} : { [r.level.id]: r.timeMs } });
    showResults(this, r, before);
    this.ui.classList.add('dim');
  }

  private pause() {
    const g = this.game;
    if (!g || this.screen !== 'game') return;
    g.paused = true;
    input.releasePointer();
    const hub = g.opts.level.kind === 'hub';
    const adventure = g.opts.mode === 'adventure';
    const assist = (i: number) => this.prefs[ASSIST_KEY[i]];
    this.setScreen('pause', html`
      <div class="menu panel overlay">
        <h2>Pause</h2>
        <button class="big" data-a="resume">Weiter</button>
        ${hub ? html`
          <button class="big" data-a="levels">Levelliste</button>
          ${g.players.map((_, i) => html`<button class="big secondary" data-a="assist" data-id="${i}">Hilfemodus${this.coop ? ` Spieler ${i + 1}` : ''}: ${assist(i) ? 'an' : 'aus'}</button>`)}` : html`
          <button class="big" data-a="restart">Neustart</button>
          ${adventure ? html`<button class="big" data-a="hub">Zum Burghof</button>` : ''}`}
        <button class="big secondary" data-a="controls">Steuerung</button>
        <button class="big secondary" data-a="quit">Hauptmenü</button>
        ${soundToggle(this)}
      </div>`);
    this.ui.classList.add('dim');
    this.bind({
      ...bindSound(this),
      resume: () => this.resume(),
      restart: () => {
        g.restart();
        this.resume();
      },
      controls: () => showControls(this, () => this.pauseAgain()),
      hub: () => this.enterHub(g.opts.level.id),
      levels: () => {
        showWorld(this, 'adventure', () => this.pauseAgain());
        this.ui.classList.add('dim');
      },
      assist: (el) => {
        const i = el.dataset.id === '1' ? 1 : 0;
        const on = (this.prefs[ASSIST_KEY[i]] = !assist(i));
        this.savePrefs();
        g.setAssist(i, on);
        this.pauseAgain();
      },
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
