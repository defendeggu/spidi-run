import { isAndroidApp } from '../android';
import { allBoards, cleanName, countStars, isOpen, LEVELS, MAX_PROFILES, NAME_MAX, PROFILE_COLORS, starsNeeded, STAR_NAMES, WORLDS, type LeaderboardEntry, type LeaderboardSubmission, type Profile } from '@spidi/shared';
import { formatTime, type GameMode, type RunResult } from '../game';
import { bubbleButton, cycleDevice, DEVICE_NAMES, usableDevices } from '../input/devices';
import { audio } from '../audio/audio';
import { dealPads, gamepads, padKindAt } from '../input/input';
import { figureById, FIGURES } from '../render/figures';
import type { App } from './app';
import { badgeRow, extraButtons, shortNews, shownName, toggleExtra } from './extras';
import { html, type SafeHtml } from './html';
import { levelStars } from './hud';
import { ASSIST_KEY, FIGURE_KEY, VOLUMES, type GraphicsLevel } from './prefs';
import { bindUpdate } from './update';

const GRAPHICS: { id: GraphicsLevel; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'Hoch' },
  { id: 'low', label: 'Niedrig' },
];

/** Volume buttons (main menu and pause); `bindSound` makes them work without drawing the screen again. */
export function soundToggle(app: App) {
  return html`<div class="toggle graphics">
    <span>Ton</span>
    ${VOLUMES.map((x) => html`<button class="${app.prefs.volume === x.v ? 'sel' : ''}" data-a="vol" data-id="${x.v}">${x.label}</button>`)}
  </div>`;
}

export const bindSound = (app: App) => ({
  vol: (el: HTMLElement) => {
    app.prefs.volume = Number(el.dataset.id);
    app.savePrefs();
    audio.setVolume(app.prefs.volume);
    audio.menuOk();
    app.ui.querySelectorAll<HTMLElement>('[data-a="vol"]').forEach((b) => b.classList.toggle('sel', b === el));
  },
});

/** what the assist mode does, in one line */
const ASSIST_HINT = 'Hilfemodus: 6 Herzen, eine Blase rettet aus dem Abgrund, Gegner sind langsamer, ein Pfeil zeigt den Weg.';

export function showMain(app: App) {
  const who = app.profiles.active;
  app.coop = false;
  dealPads();
  app.backdrop.show();
  app.setScreen('main', html`
    <div class="menu main">
      <h1 class="logo">SPIDI<span>RUN</span></h1>
      <div class="tagline">Hüpfen, sammeln, entdecken</div>
      ${app.news.length ? html`<div class="notice news">${shortNews(app.news)}</div>` : ''}
      <button class="big" data-a="adventure" autofocus>Abenteuer <small class="stars-total">★ ${countStars(app.profiles.progress.stars)}</small></button>
      <button class="big" data-a="coop">Zu zweit <small>geteilter Bildschirm</small></button>
      <button class="big" data-a="timetrial">Zeitjagd</button>
      <button class="big" data-a="board">Rangliste</button>
      <button class="big secondary" data-a="profiles">Wer spielt? <small>${who ? html`${dot(who.color)}${shownName(who)}` : 'Profil wählen'}</small></button>
      <button class="big secondary" data-a="figures">Figur <small>${figureById(app.prefs.figure).name}</small></button>
      <button class="big secondary" data-a="controls">Steuerung</button>
      <button class="big secondary" data-a="credits">Credits</button>
      <div class="toggle graphics" title="Niedrig: ohne Echtzeitschatten und Kantenglättung, geringere Auflösung – für ältere Laptops und Handys">
        <span>Grafik</span>
        ${GRAPHICS.map((g) => html`<button class="${app.prefs.graphics === g.id ? 'sel' : ''}" data-a="gfx" data-id="${g.id}">${g.label}</button>`)}
      </div>
      ${soundToggle(app)}
      ${app.debug ? html`<div class="notice">Debug-Modus aktiv</div>` : ''}
    </div>
    <div class="version">v${__APP_VERSION__}</div>`);
  app.bind({
    adventure: () => app.adventure(),
    coop: () => app.showCoop(),
    timetrial: () => app.showWorld('timetrial'),
    board: () => app.showLeaderboard(),
    profiles: () => app.showProfiles(),
    figures: () => app.showFigures(),
    controls: () => app.showControls(),
    credits: () => app.showCredits(),
    ...bindSound(app),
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

const dot = (color: string) => html`<i class="dot" style="background:${color}"></i>`;

/** "Who plays?": every player has a profile with their own stars, the same on every device at home. */
export function showProfiles(app: App, then: () => void, back: () => void) {
  const { profiles } = app;
  const list = profiles.list();
  const active = profiles.active;
  const again = () => app.showProfiles(then, back);
  app.setScreen('profiles', html`
    <div class="menu panel wide profiles">
      <h2>Wer spielt?</h2>
      <p class="hint">Jedes Profil sammelt eigene Sterne und merkt sich Figur und Hilfemodus.${app.coop ? ' Zu zweit sammelt ihr zusammen in ein Profil.' : ''}</p>
      ${profiles.online === false && !isAndroidApp() ? html`<div class="notice">Der Server ist nicht erreichbar. Alles wird auf diesem Gerät gespeichert und später abgeglichen.</div>` : ''}
      ${list.length ? html`<div class="profile-list">
        ${list.map((p) => html`<button class="big profile-pick ${p.id === active?.id ? 'sel' : ''}" style="border-left-color:${p.color}" data-a="pick" data-id="${p.id}" ${p.id === active?.id ? html`autofocus` : ''}>
          <span class="name">${shownName(p)}</span><span class="stars-total">★ ${countStars(p.stars)}</span><small>${figureById(p.figure).name}${p.assist ? ' · Hilfemodus' : ''}</small>
        </button>`)}
      </div>` : ''}
      <div class="row start">
        <button class="big" data-a="new" ${list.length >= MAX_PROFILES ? html`disabled` : ''} ${list.length ? '' : html`autofocus`}>Neues Profil</button>
        ${active ? html`<button class="big secondary" data-a="edit">${active.name} ändern</button>` : html`<button class="big secondary" data-a="guest">Ohne Profil spielen</button>`}
      </div>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({
    pick: (el) => {
      app.selectProfile(el.dataset.id!);
      then();
    },
    new: () => showProfileForm(app, null, then, again),
    edit: () => active && showProfileForm(app, active, again, again),
    guest: then,
    back,
  });
}

/** Name and colour of a new or an existing profile. */
function showProfileForm(app: App, profile: Profile | null, done: () => void, back: () => void) {
  const { profiles } = app;
  const list = profiles.list();
  const taken = new Set(list.map((p) => p.name));
  let n = 1;
  while (taken.has(`Spieler ${n}`)) n++;
  let color = profile?.color ?? PROFILE_COLORS.find((c) => !list.some((p) => p.color === c)) ?? PROFILE_COLORS[0];
  const guest = profile ? 0 : countStars(profiles.guest.stars);
  app.setScreen('profile', html`
    <div class="menu panel wide profiles">
      <h2>${profile ? 'Profil ändern' : 'Neues Profil'}</h2>
      ${guest ? html`<p class="hint">Die ${guest} Sterne, die auf diesem Gerät schon gesammelt sind, kommen mit.</p>` : ''}
      <label class="field">Name <input class="name" type="text" maxlength="${NAME_MAX}" data-k="name" value="${profile?.name ?? `Spieler ${n}`}" autocomplete="off" /></label>
      <div class="field">Farbe <div class="toggle colors">${PROFILE_COLORS.map((c, i) => html`<button style="background:${c}" class="${c === color ? 'sel' : ''}" data-a="color" data-id="${c}" aria-label="Farbe ${i + 1}"></button>`)}</div></div>
      ${profile ? badgeRow(profile.id) : ''}
      <div class="lb-info" data-k="info"></div>
      <button class="big" data-a="save" autofocus>${profile ? 'Speichern' : 'Los!'}</button>
      <div class="row"><button data-a="back">Zurück</button>${profile ? html`<button class="danger" data-a="delete">Profil löschen</button>` : ''}</div>
    </div>`);
  const field = app.ui.querySelector<HTMLInputElement>('[data-k="name"]')!;
  const save = () => {
    const name = cleanName(field.value);
    if (!name) {
      app.ui.querySelector('[data-k="info"]')!.textContent = 'Bitte einen Namen eingeben.';
      field.focus();
      return;
    }
    if (profile) profiles.settings({ name, color });
    else if (!profiles.create({ name, color, figure: app.prefs.figure, assist: app.prefs.assist })) return;
    if (profiles.active) app.selectProfile(profiles.active.id);
    done();
  };
  field.addEventListener('keydown', (e) => e.key === 'Enter' && save());
  app.bind({
    color: (el) => {
      color = el.dataset.id!;
      app.ui.querySelectorAll<HTMLElement>('[data-a="color"]').forEach((b) => b.classList.toggle('sel', b === el));
    },
    save,
    delete: () => profile && confirmDelete(app, profile, back),
    back,
  });
}

function confirmDelete(app: App, p: Profile, back: () => void) {
  app.setScreen('profile-delete', html`
    <div class="menu panel overlay">
      <h2>${p.name} löschen?</h2>
      <p class="hint">Das Profil und seine ${countStars(p.stars)} Sterne verschwinden auf allen Geräten. Das lässt sich nicht rückgängig machen.</p>
      <button class="big secondary" data-a="back" autofocus>Behalten</button>
      <button class="big danger" data-a="yes">Löschen</button>
    </div>`);
  app.bind({
    yes: () => {
      app.profiles.remove(p.id);
      app.applyProfile();
      back();
    },
    back,
  });
}

/** Choice of the figure; the meadow behind the menu shows it right away. */
export function showFigures(app: App, focus = '') {
  const chosen = figureById(app.prefs.figure).id, who = app.profiles.active?.id;
  app.setScreen('figures', html`
    <div class="menu main figures">
      <h2>Wer läuft?</h2>
      ${FIGURES.map((f) => html`<button class="big figure-pick ${f.id === chosen ? 'sel' : ''}" data-a="pick" data-id="${f.id}" ${f.id === chosen && !focus ? html`autofocus` : ''}>${f.name} <small>${f.about}</small></button>`)}
      ${extraButtons(who, focus)}
      <p class="hint">Alle sind gleich schnell und springen gleich hoch.</p>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({
    pick: (el) => {
      app.prefs.figure = el.dataset.id!;
      app.savePrefs();
      showFigures(app);
    },
    extra: async (el) => {
      const item = el.dataset.id!;
      if (!who || !(await toggleExtra(who, item))) return;
      // extras are for Spidi: whoever puts one on wants to see him
      app.prefs.figure = FIGURES[0].id;
      app.savePrefs();
      if (app.screen === 'figures') showFigures(app, item);
    },
    back: () => app.showMain(),
  });
}

/** Two players: figure, device and assist mode for each of them. */
export function showCoop(app: App) {
  app.coop = true;
  dealPads();
  const pads = gamepads().length;
  const devices = usableDevices(app.devices, pads);
  const p = app.prefs;
  const stepper = (i: number, what: 'figure' | 'device', text: string, more: SafeHtml | string = '') => html`
    <div class="pick-row">
      <button data-a="${what}Prev" data-id="${i}" aria-label="zurück">◀</button>
      <span>${text}${more}</span>
      <button data-a="${what}Next" data-id="${i}" aria-label="weiter">▶</button>
    </div>`;
  app.setScreen('coop', html`
    <div class="menu panel wide">
      <h2>Zu zweit</h2>
      <p class="hint">Ihr spielt im gleichen Level und sammelt Münzen und Sterne gemeinsam. Wer zurückbleibt, fliegt auf Knopfdruck in einer Blase zum anderen.</p>
      <div class="players">
        ${[0, 1].map((i) => {
          const f = figureById(p[FIGURE_KEY[i]]);
          const d = devices[i];
          const kind = d === 'pad0' ? padKindAt(0) : d === 'pad1' ? padKindAt(1) : null;
          return html`<div class="player-panel">
            <h3>Spieler ${i + 1}</h3>
            ${stepper(i, 'figure', f.name, html` <small>${f.about}</small>`)}
            ${stepper(i, 'device', DEVICE_NAMES[d], html` <small>Blase: ${bubbleButton(d, kind)}</small>`)}
            <div class="toggle"><button class="${p[ASSIST_KEY[i]] ? 'sel' : ''}" data-a="assist" data-id="${i}">Hilfemodus: ${p[ASSIST_KEY[i]] ? 'an' : 'aus'}</button></div>
          </div>`;
        })}
      </div>
      <p class="hint">${ASSIST_HINT}${pads < 2 ? html`<br />Gamepads erscheinen hier, sobald daran eine Taste gedrückt wurde.` : ''}</p>
      <button class="big" data-a="adventure" autofocus>Abenteuer</button>
      <button class="big" data-a="timetrial">Zeitjagd</button>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  const who = (el: HTMLElement) => (el.dataset.id === '1' ? 1 : 0);
  const figure = (step: 1 | -1) => (el: HTMLElement) => {
    const key = FIGURE_KEY[who(el)];
    const at = FIGURES.findIndex((f) => f.id === figureById(p[key]).id);
    p[key] = FIGURES[(at + step + FIGURES.length) % FIGURES.length].id;
    app.savePrefs();
    showCoop(app);
  };
  const device = (step: 1 | -1) => (el: HTMLElement) => {
    app.devices = cycleDevice(devices, who(el), step, pads);
    showCoop(app);
  };
  app.bind({
    figurePrev: figure(-1),
    figureNext: figure(1),
    devicePrev: device(-1),
    deviceNext: device(1),
    assist: (el) => {
      const key = ASSIST_KEY[who(el)];
      p[key] = !p[key];
      app.savePrefs();
      showCoop(app);
    },
    adventure: () => app.adventure(),
    timetrial: () => app.showWorld('timetrial'),
    back: () => app.showMain(),
  });
}

/**
 * Level list of a world, with a switch between the worlds. The time trial has all levels open; in the adventure the list is the short cut
 * from the pause menu of the Burghof and shows what is still locked.
 */
export function showWorld(app: App, mode: GameMode, back: () => void = () => (app.coop ? app.showCoop() : app.showMain())) {
  const world = WORLDS[app.world] ?? WORLDS[0];
  const prog = app.profiles.progress;
  const total = countStars(prog.stars);
  const hub = mode === 'adventure';
  app.setScreen('world', html`
    <div class="menu panel wide">
      <h2>${app.coop ? 'Zu zweit · ' : ''}${mode === 'timetrial' ? 'Zeitjagd' : 'Abenteuer'}</h2>
      <div class="toggle worlds">${WORLDS.map((w, i) => html`<button class="${w === world ? 'sel' : ''}" data-a="world" data-id="${i}">${w.name}</button>`)}</div>
      <p class="hint">${mode === 'timetrial'
        ? 'Auf Zeit bis zum Ziel – die Zeit kommt in die Rangliste.'
        : 'Jedes Level hat 4 Sterne: Ziel, 100 Münzen, 8 rote Münzen und einen geheimen Stern.'}</p>
      <div class="levels">
        ${world.levels.map((l, i) => {
          const got = prog.stars[l.id] ?? [];
          const best = prog.best[l.id];
          const locked = hub && !app.isOpen(l.id);
          return html`<button class="big level-pick" data-a="play" data-id="${l.id}" ${i === 0 ? html`autofocus` : ''} ${locked ? html`disabled` : ''}>
            <span class="lv-num">${l.kind === 'boss' ? '♛' : i + 1}</span>
            <span class="lv-name">${l.name}</span>
            <span class="lv-stars">${levelStars(l).map((s) => html`<i class="${got.includes(s) ? 'got' : ''}" title="${STAR_NAMES[s]}">★</i>`)}</span>
            <span class="lv-best">${locked ? `noch ${starsNeeded(l.id) - total} ★` : best ? formatTime(best / 1000) : '–'}</span>
          </button>`;
        })}
      </div>
      ${app.debug ? html`<button class="big secondary" data-a="test" data-id="test">Testgelände</button><button class="big secondary" data-a="test" data-id="stadt">Musterstrasse Spidi-Stadt</button>` : ''}
      ${app.coop || hub ? '' : html`<div class="opts"><div class="toggle"><button class="${app.prefs.assist ? 'sel' : ''}" data-a="assist">Hilfemodus: ${app.prefs.assist ? 'an' : 'aus'}</button></div><span class="hint">${ASSIST_HINT}</span></div>`}
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({
    assist: () => {
      app.prefs.assist = !app.prefs.assist;
      app.savePrefs();
      showWorld(app, mode, back);
    },
    world: (el) => {
      const dim = app.ui.classList.contains('dim');
      app.world = Number(el.dataset.id);
      showWorld(app, mode, back);
      app.ui.classList.toggle('dim', dim);
    },
    play: (el) => app.startLevel(LEVELS[el.dataset.id!], mode),
    test: (el) => app.startLevel(LEVELS[el.dataset.id!], mode),
    back,
  });
}

/** After the goal: time, medal, collectibles, and in the time trial the leaderboard entry. */
export function showResults(app: App, r: RunResult, starsBefore: Profile['stars']) {
  const lv = r.level;
  const before: readonly string[] = starsBefore[lv.id] ?? [];
  const { stars } = app.profiles.progress;
  const adventure = r.mode === 'adventure';
  const world = WORLDS.find((w) => w.levels.includes(lv));
  const following = world?.levels[world.levels.indexOf(lv) + 1];
  // in the adventure the next level has to be open
  const next = following && (!adventure || app.isOpen(following.id)) ? following : undefined;
  const missing = following && !next ? starsNeeded(following.id) - countStars(stars) : 0;
  const opened = adventure && !app.debug ? WORLDS.flatMap((w) => w.levels).filter((l) => !isOpen(l.id, starsBefore) && isOpen(l.id, stars)) : [];
  const medal = lv.par && !r.assist ? (r.timeMs <= lv.par.gold ? 'gold' : r.timeMs <= lv.par.silver ? 'silver' : 'bronze') : null;
  // the assist mode has a board per level, but none for bosses
  const noBoard = r.assist && lv.kind === 'boss';
  const ranked = r.mode === 'timetrial' && lv.kind !== 'test' && !noBoard && !isAndroidApp();
  const team = r.players > 1;
  app.setScreen('results', html`
    <div class="menu panel overlay results-panel">
      <h2>Geschafft!</h2>
      <div class="result-level">${lv.name}${team ? ' · zu zweit' : ''}${r.assist ? ' · Hilfemodus' : ''}</div>
      <div class="result-time ${medal ?? ''}">${formatTime(r.timeMs / 1000)}${medal ? html` <small>${medal === 'gold' ? 'Gold' : medal === 'silver' ? 'Silber' : 'Bronze'}</small>` : ''}</div>
      <table class="results">
        <tr><td>Münzen</td><td>${r.coins}</td></tr>
        ${lv.kind === 'level' ? html`<tr><td>Rote Münzen</td><td>${r.redCoins} / 8</td></tr>` : ''}
        <tr><td>Treffer</td><td>${r.hits}</td></tr>
        <tr><td>Sterne</td><td class="result-stars">${levelStars(lv).map((s) => html`<i class="${r.stars.includes(s) ? (before.includes(s) ? 'got' : 'got new') : before.includes(s) ? 'old' : ''}" title="${STAR_NAMES[s]}">★</i>`)}</td></tr>
      </table>
      ${ranked ? html`
        <div class="submit-row">
          <input type="text" maxlength="16" data-k="name" value="${team ? app.prefs.team : app.prefs.name}" aria-label="Name" />
          <button data-a="submit">In Rangliste eintragen</button>
        </div>
        <div class="lb-info" data-k="info"></div>` : r.mode === 'timetrial' && noBoard ? html`<p class="hint">Im Hilfemodus gibt es für Bosse keine Rangliste.</p>` : ''}
      ${opened.length ? html`<div class="notice">Neues Portal offen: <b>${opened.map((l) => l.name).join(', ')}</b></div>` : ''}
      ${missing > 0 ? html`<p class="hint">Noch ${missing} ${missing === 1 ? 'Stern' : 'Sterne'}, dann öffnet sich „${following!.name}“.</p>` : ''}
      ${next ? html`<button class="big" data-a="next" autofocus>Weiter: ${next.name}</button>` : ''}
      <button class="big ${next ? 'secondary' : ''}" data-a="again" ${next ? '' : html`autofocus`}>Nochmal</button>
      <button class="big secondary" data-a="world">${adventure ? 'Zum Burghof' : 'Levelauswahl'}</button>
    </div>`);
  const info = app.ui.querySelector<HTMLElement>('[data-k="info"]');
  app.bind({
    next: () => next && app.startLevel(next, r.mode),
    again: () => app.startLevel(lv, r.mode),
    world: () => {
      if (adventure) return app.enterHub(lv.id);
      app.quitGame();
      if (world) app.world = WORLDS.indexOf(world);
      app.showWorld(r.mode);
    },
    submit: (el) => {
      const name = app.ui.querySelector<HTMLInputElement>('[data-k="name"]')!.value.trim().slice(0, 16);
      if (!name || !info) return;
      app.prefs[team ? 'team' : 'name'] = name;
      app.savePrefs();
      (el as HTMLButtonElement).disabled = true;
      const kind = lv.kind === 'boss' ? 'boss' : 'level';
      const entry = (board: string, timeMs: number): LeaderboardSubmission => ({ board, name, timeMs, coins: r.coins, hits: r.hits, mode: team ? 'split' : 'solo' });
      // the main board, plus "any star" for levels (the time to the first star)
      const entries = [entry(`${kind}:${lv.id}${r.assist ? ':assist' : ''}`, r.timeMs)];
      if (!r.assist && kind === 'level' && r.firstStarMs > 0) entries.push(entry(`level:${lv.id}:any`, r.firstStarMs));
      fetch('/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entries }) })
        .then((res) => (res.ok ? (res.json() as Promise<{ ranks: number[] }>) : Promise.reject(new Error(String(res.status)))))
        .then(({ ranks }) => (info.textContent = ranks[0] > 0 ? `Eingetragen – Platz ${ranks[0]}!` : 'Nicht eingetragen (Zeit unplausibel).'))
        .catch(() => (info.textContent = 'Server nicht erreichbar.'));
    },
  });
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
        ${p.steering === 'arcade'
          ? html`<tr><td>Vorwärts (immer geradeaus) · rückwärts</td><td>${k('W')} / ${k('S')} · ↑ / ↓</td><td colspan="2">linker Stick / Steuerkreuz hoch / runter</td></tr>
        <tr><td>Lenken <small>– zusammen mit vorwärts, im Stand drehen</small></td><td>${k('A')} / ${k('D')} · ← / →</td><td colspan="2">linker Stick / Steuerkreuz links / rechts</td></tr>`
          : html`<tr><td>Bewegen <small>(zur Kamera)</small></td><td>${k('W')} ${k('A')} ${k('S')} ${k('D')} / Pfeiltasten</td><td>linker Stick / Steuerkreuz</td><td>linker Stick / D-Pad</td></tr>`}
        <tr><td>Kamera drehen</td><td>Maus (ins Bild klicken) oder ${k('J')} ${k('L')} ${k('I')} ${k('K')}</td><td colspan="2">rechter Stick</td></tr>
        <tr><td>Springen (halten = höher)</td><td>${k('Leertaste')}</td><td>✕</td><td>A</td></tr>
        <tr><td>Doppel- / Dreifachsprung</td><td colspan="3">direkt nach der Landung wieder springen (der dritte braucht Anlauf)</td></tr>
        <tr><td>Stampfen (in der Luft)</td><td>${k('Q')} / ${k('C')}</td><td>L2 / R2</td><td>LT / RT</td></tr>
        <tr><td>Rolle · in der Luft Hechtsprung</td><td>${k('Shift')}</td><td>○</td><td>B</td></tr>
        <tr><td>Schlag · halten und loslassen = Wirbel</td><td>${k('F')} / linke Maustaste</td><td>□</td><td>X</td></tr>
        <tr><td>Schild (halten) <small>– wirft Schüsse zurück</small></td><td>${k('E')}</td><td>△</td><td>Y</td></tr>
        <tr><td>Zielerfassung <small>(ab Welt 3)</small></td><td>${k('Tab')} / rechte Maustaste</td><td>L1</td><td>LB</td></tr>
        <tr><td>Zu zweit: in der Blase zum anderen</td><td>${k('Tab')}</td><td>L1</td><td>LB</td></tr>
        <tr><td>Kamera hinter Spidi</td><td>${k('R')}</td><td>R1</td><td>RB</td></tr>
        <tr><td>Pause</td><td>${k('Esc')} / ${k('P')}</td><td>Start</td><td>Start</td></tr>
      </table>
      <p class="hint">Zu zweit an einer Tastatur – links: ${k('W')} ${k('A')} ${k('S')} ${k('D')} und die Tasten oben; rechts: Pfeiltasten, ${k('Enter')} springen, ${k('-')} stampfen, ${k('Shift rechts')} Rolle, ${k(',')} Schlag, ${k('.')} Schild, ${k('Rücktaste')} Blase
      (oder Ziffernblock: ${k('0')} springen, ${k('1')} Schlag, ${k('2')} stampfen, ${k('3')} Rolle, ${k('5')} Schild, ${k('Enter')} Blase).</p>
      <p class="hint">${pad ? `Gamepad erkannt (${pad === 'playstation' ? 'PlayStation' : 'Xbox / Standard'}).` : 'Kein Gamepad erkannt – eine Taste am Gamepad drücken, dann erscheint es hier.'}
      In den Menüs: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B geht zurück.</p>
      <div class="opts">
        <label>Kamera-Tempo <span class="stepper"><button data-a="camDown">−</button><b>${pct(p.camSpeed)}</b><button data-a="camUp">+</button></span></label>
        <label>Toter Bereich Stick <span class="stepper"><button data-a="deadDown">−</button><b>${pct(p.deadZone)}</b><button data-a="deadUp">+</button></span></label>
        <div class="toggle"><button class="${p.steering === 'arcade' ? 'sel' : ''}" data-a="steering">Lenkung: ${p.steering === 'arcade' ? 'Arcade (vorwärts = geradeaus)' : 'zur Kamera'}</button></div>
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
    steering: change(() => (p.steering = p.steering === 'arcade' ? 'camera' : 'arcade')),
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
      <div id="update"></div>
      <ul class="credits">
        <li>Physik: ${link('https://rapier.rs', 'Rapier')} (Apache 2.0) · 3D: ${link('https://threejs.org', 'Three.js')} (MIT)</li>
        <li>Grafik: Landschaft, Pflanzen, Texturen, Figuren und Gegner entstehen prozedural im Browser. Der Skirennfahrer im Käse-Dress kommt aus dem Schwesterprojekt <b>Spidi Ski</b>. Häuser und Passanten der Stadt kommen aus <b>Spidi Race</b>.</li>
      </ul>
      <p class="hint">Sounds werden live im Browser synthetisiert. Inspiriert von <i>Super Mario 64</i> und <i>Zelda</i> – ein unabhängiges Fan-Projekt ohne Verbindung zu Nintendo.</p>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({ back: () => app.showMain() });
  bindUpdate(document.getElementById('update')!);
}

export function showLeaderboard(app: App) {
  if (isAndroidApp()) {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        <div class="notice">Die Android-App spielt ohne Server. Deine Bestzeiten stehen in der Zeitjagd bei jedem Level; die gemeinsame Rangliste gibt es im Browser und in der Windows-App.</div>
        <div class="row"><button data-a="back" autofocus>Zurück</button></div>
      </div>`);
    app.bind({ back: () => app.showMain() });
    return;
  }
  const boards = allBoards();
  const render = (board: string, entries: LeaderboardEntry[] | null, error = '') => {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        ${boards.length === 0
          ? html`<p class="hint">Noch keine Wertungen.</p>`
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
