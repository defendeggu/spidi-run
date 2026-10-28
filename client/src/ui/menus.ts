import { allBoards, type LeaderboardEntry } from '@spidi/shared';
import { formatTime } from '../game';
import { padKindAt } from '../input/input';
import type { App } from './app';
import { html } from './html';
import type { GraphicsLevel } from './prefs';

const GRAPHICS: { id: GraphicsLevel; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'Hoch' },
  { id: 'low', label: 'Niedrig' },
];

export function showMain(app: App) {
  app.backdrop.show();
  app.setScreen('main', html`
    <div class="menu main">
      <h1 class="logo">SPIDI<span>RUN</span></h1>
      <div class="tagline">Hüpfen, sammeln, entdecken</div>
      <button class="big" data-a="adventure" autofocus>Abenteuer</button>
      <button class="big" data-a="timetrial">Zeitjagd</button>
      <button class="big" data-a="board">Rangliste</button>
      <button class="big secondary" data-a="controls">Steuerung</button>
      <button class="big secondary" data-a="credits">Credits</button>
      <div class="toggle graphics" title="Niedrig: ohne Echtzeitschatten und Kantenglättung, geringere Auflösung – für ältere Laptops und Handys">
        <span>Grafik</span>
        ${GRAPHICS.map((g) => html`<button class="${app.prefs.graphics === g.id ? 'sel' : ''}" data-a="gfx" data-id="${g.id}">${g.label}</button>`)}
      </div>
      ${app.debug ? html`<div class="notice">Debug-Modus aktiv</div>` : ''}
    </div>
    <div class="version">v${__APP_VERSION__}</div>`);
  app.bind({
    adventure: () => app.startLevel(),
    timetrial: () => app.showTimeTrial(),
    board: () => app.showLeaderboard(),
    controls: () => app.showControls(),
    credits: () => app.showCredits(),
    gfx: (el) => {
      const g = GRAPHICS.find((x) => x.id === el.dataset.id)?.id ?? 'auto';
      if (g === app.prefs.graphics) return;
      app.prefs.graphics = g;
      app.savePrefs();
      // antialiasing can only be set when the renderer is created
      location.reload();
    },
  });
}

export function showTimeTrial(app: App) {
  app.setScreen('timetrial', html`
    <div class="menu panel overlay">
      <h2>Zeitjagd</h2>
      <p class="hint">Die Zeitjagd mit Rangliste startet mit den Levels von Welt 1 „Klötzchen-Wiese“.
      Bis dahin läuft im Testgelände die Stoppuhr mit.</p>
      <button class="big" data-a="test">Testgelände</button>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({ test: () => app.startLevel(), back: () => app.showMain() });
}

export function showControls(app: App, back: () => void = () => app.showMain()) {
  const k = (s: string) => html`<kbd>${s}</kbd>`;
  const p = app.prefs;
  const pad = padKindAt(0);
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  app.setScreen('controls', html`
    <div class="menu panel wide">
      <h2>Steuerung</h2>
      <table class="keys">
        <tr><th></th><th>Tastatur / Maus</th><th>PlayStation</th><th>Xbox</th></tr>
        <tr><td>Bewegen</td><td>${k('W')} ${k('A')} ${k('S')} ${k('D')} / Pfeiltasten</td><td>linker Stick / Steuerkreuz</td><td>linker Stick / D-Pad</td></tr>
        <tr><td>Kamera drehen</td><td>Maus (ins Bild klicken) oder ${k('J')} ${k('L')} ${k('I')} ${k('K')}</td><td colspan="2">rechter Stick</td></tr>
        <tr><td>Springen (halten = höher)</td><td>${k('Leertaste')}</td><td>✕</td><td>A</td></tr>
        <tr><td>Doppel- / Dreifachsprung</td><td colspan="3">direkt nach der Landung wieder springen (der dritte braucht Anlauf)</td></tr>
        <tr><td>Stampfen (in der Luft)</td><td>${k('Q')} / ${k('C')}</td><td>L2 / R2</td><td>LT / RT</td></tr>
        <tr><td>Rolle · in der Luft Hechtsprung</td><td>${k('Shift')}</td><td>○</td><td>B</td></tr>
        <tr><td>Angriff <small>(ab Welt 1)</small></td><td>${k('F')} / linke Maustaste</td><td>□</td><td>X</td></tr>
        <tr><td>Gegenstand <small>(ab Welt 1)</small></td><td>${k('E')}</td><td>△</td><td>Y</td></tr>
        <tr><td>Zielerfassung <small>(ab Welt 3)</small></td><td>${k('Tab')} / rechte Maustaste</td><td>L1</td><td>LB</td></tr>
        <tr><td>Kamera hinter Spidi</td><td>${k('R')}</td><td>R1</td><td>RB</td></tr>
        <tr><td>Pause</td><td>${k('Esc')} / ${k('P')}</td><td>Start</td><td>Start</td></tr>
      </table>
      <p class="hint">${pad ? `Gamepad erkannt (${pad === 'playstation' ? 'PlayStation' : 'Xbox / Standard'}).` : 'Kein Gamepad erkannt – eine Taste am Gamepad drücken, dann erscheint es hier.'}
      In den Menüs: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B geht zurück.</p>
      <div class="opts">
        <label>Kamera-Tempo <span class="stepper"><button data-a="camDown">−</button><b>${pct(p.camSpeed)}</b><button data-a="camUp">+</button></span></label>
        <label>Toter Bereich Stick <span class="stepper"><button data-a="deadDown">−</button><b>${pct(p.deadZone)}</b><button data-a="deadUp">+</button></span></label>
        <div class="toggle"><button class="${p.invertY ? 'sel' : ''}" data-a="invert">Kamera-Y invertiert: ${p.invertY ? 'an' : 'aus'}</button></div>
      </div>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  const change = (fn: () => void) => () => {
    fn();
    app.savePrefs();
    showControls(app, back);
  };
  const round = (v: number) => Math.round(v * 100) / 100;
  app.bind({
    back,
    camDown: change(() => (p.camSpeed = round(Math.max(0.3, p.camSpeed - 0.1)))),
    camUp: change(() => (p.camSpeed = round(Math.min(2.5, p.camSpeed + 0.1)))),
    deadDown: change(() => (p.deadZone = round(Math.max(0.05, p.deadZone - 0.05)))),
    deadUp: change(() => (p.deadZone = round(Math.min(0.5, p.deadZone + 0.05)))),
    invert: change(() => (p.invertY = !p.invertY)),
  });
}

export function showCredits(app: App) {
  const link = (href: string, text: string) => html`<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  app.setScreen('credits', html`
    <div class="menu panel wide">
      <h2>Credits</h2>
      <p class="credits-head">
        <b>Spidi Run</b> · Version ${__APP_VERSION__} <small>(${link('https://semver.org/lang/de/', 'SemVer')})</small><br />
        Created by <b>Adrian S.</b> and <b>Anthropic Claude</b> – Schwesterprojekt von ${link('https://github.com/defendeggu/spidi-race', 'Spidi Race')}<br />
        Code unter MIT-Lizenz
      </p>
      <ul class="credits">
        <li>Physik: ${link('https://rapier.rs', 'Rapier')} (Apache 2.0) · 3D: ${link('https://threejs.org', 'Three.js')} (MIT)</li>
        <li>Grafik im Testgelände: prozedural im Stil des Kenney Prototype Kit. Ab Welt 1 Modelle von <b>Kenney</b> (${link('https://kenney.nl', 'kenney.nl')}, CC0).</li>
      </ul>
      <p class="hint">Sounds werden live im Browser synthetisiert. Inspiriert von <i>Super Mario 64</i> und <i>Zelda</i> – ein unabhängiges Fan-Projekt ohne Verbindung zu Nintendo.</p>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({ back: () => app.showMain() });
}

export function showLeaderboard(app: App) {
  const boards = allBoards();
  const render = (board: string, entries: LeaderboardEntry[] | null, error = '') => {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        ${boards.length === 0
          ? html`<p class="hint">Noch keine Wertungen: Die Rangliste startet mit den Levels von Welt 1 „Klötzchen-Wiese“.
              Gewertet werden dann die schnellste Zeit pro Level, „irgendein Stern“, der Hilfemodus, Bosse und ganze Welten.</p>`
          : html`
            <div class="toggle">${boards.map((b) => html`<button class="${b.id === board ? 'sel' : ''}" data-a="pick" data-id="${b.id}">${b.title}</button>`)}</div>
            ${error ? html`<div class="error">${error}</div>` : ''}
            ${entries === null ? html`<p class="hint waiting">Lade…</p>` : entries.length === 0 ? html`<p class="hint">Noch keine Einträge.</p>` : html`
              <div class="board-wrap"><table class="results board">
                <tr><th>#</th><th>Spieler</th><th>Zeit</th><th>Münzen</th><th>Treffer</th><th>Modus</th><th>Datum</th></tr>
                ${entries.map((e, i) => html`<tr class="${i < 3 ? `top${i + 1}` : ''}"><td>${i + 1}</td><td>${e.name}</td><td class="key">${formatTime(e.timeMs / 1000)}</td>
                  <td>${e.coins}</td><td>${e.hits}</td><td>${e.mode === 'split' ? 'Splitscreen' : e.mode === 'online' ? 'Netzwerk' : 'Einzel'}</td>
                  <td><small>${new Date(e.date).toLocaleDateString('de-CH')}</small></td></tr>`)}
              </table></div>`}`}
        <div class="row"><button data-a="back">Zurück</button></div>
      </div>`);
    app.bind({ back: () => app.showMain(), pick: (el) => load(el.dataset.id!) });
  };
  const load = (board: string) => {
    render(board, null);
    fetch(`/api/leaderboard?board=${encodeURIComponent(board)}`)
      .then((r) => r.json() as Promise<{ entries: LeaderboardEntry[] }>)
      .then((d) => app.screen === 'board' && render(board, d.entries))
      .catch(() => app.screen === 'board' && render(board, [], 'Server nicht erreichbar.'));
  };
  if (boards.length) load(boards[0].id);
  else render('', []);
}
