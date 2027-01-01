/**
 * Trial run of the finished app: starts it, waits for the main menu, asks its server something and starts a level.
 *   node scripts/smoke.mjs                      Windows: installs release/Spidi-Run-Setup-*.exe silently first
 *   node scripts/smoke.mjs <program> [options]  starts a program that is already there
 * Used by .github/workflows/apps.yml. Needs nothing but Node.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DEBUG_PORT = 9333;
const START_S = 60, LEVEL_S = 90;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function install() {
  const release = join(import.meta.dirname, '../release');
  const setup = readdirSync(release).find((f) => /^Spidi-Run-Setup-.*\.exe$/.test(f));
  if (!setup) throw new Error('Kein Installer in desktop/release');
  const dir = join(mkdtempSync(join(tmpdir(), 'spidi-run-')), 'app');
  // NSIS: /D must be the last argument and must not be quoted
  const r = spawnSync(join(release, setup), ['/S', `/D=${dir}`], { windowsVerbatimArguments: true, timeout: 180_000 });
  if (r.error || r.status !== 0) throw new Error(`Installation fehlgeschlagen (${r.error?.message ?? r.status})`);
  console.log(`Installiert: ${setup}`);
  return join(dir, 'Spidi Run.exe');
}

/** Evaluates an expression in the game window (DevTools protocol). */
async function evaluate(expression, timeout = 10_000) {
  const pages = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) throw new Error('kein Fenster');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  try {
    return await new Promise((resolve, reject) => {
      ws.onerror = () => reject(new Error('Keine Verbindung zum Fenster'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      ws.onmessage = (m) => {
        const answer = JSON.parse(m.data);
        if (answer.id !== 1) return;
        if (answer.result?.exceptionDetails) reject(new Error(answer.result.exceptionDetails.exception?.description ?? 'Fehler in der Seite'));
        else resolve(answer.result?.result?.value);
      };
      setTimeout(() => reject(new Error('Das Fenster antwortet nicht')), timeout).unref();
    });
  } finally {
    ws.close();
  }
}

const [program = install(), ...options] = process.argv.slice(2);
const game = spawn(program, [`--remote-debugging-port=${DEBUG_PORT}`, ...options], { stdio: 'ignore' });
let failed = '';
game.on('error', (e) => (failed = e.message));
game.on('exit', (code) => (failed ||= `Programm beendet (${code})`));

/** Repeats the expression until `good` likes its value. */
async function until(what, expression, good, seconds) {
  let last = '';
  for (const end = Date.now() + seconds * 1000; !failed && Date.now() < end; await pause(500)) {
    try {
      const value = await evaluate(expression);
      last = JSON.stringify(value);
      if (good(value)) return console.log(`✔ ${what}: ${last}`);
    } catch (e) {
      last = e.message;
    }
  }
  throw new Error(`${what}: ${failed || last}`);
}

function stop() {
  // the game has several processes; Windows does not end the children with their parent
  if (process.platform !== 'win32') return void game.kill();
  try {
    execFileSync('taskkill', ['/pid', String(game.pid), '/t', '/f'], { stdio: 'ignore' });
  } catch {
    /* already gone */
  }
}

let ok = false;
try {
  await until('Hauptmenü', `(async () => ({
    url: location.origin,
    menu: !!document.querySelector('.menu.main [data-a="timetrial"]'),
    version: document.querySelector('.version')?.textContent,
    health: await fetch('/health').then((r) => r.text()),
    board: (await fetch('/api/leaderboard')).status,
    profiles: (await fetch('/api/profiles')).status,
    update: typeof window.spidiDesktop?.update,
    node: typeof require,
  }))()`, (s) => s?.menu && s.health === 'ok' && s.board === 200 && s.profiles === 200 && s.update === 'function' && s.node === 'undefined', START_S);
  await evaluate(`document.querySelector('[data-a="timetrial"]').click()`);
  await evaluate(`document.querySelector('[data-a="play"]').click()`);
  await until('Level läuft', `!!document.querySelector('canvas') && !document.querySelector('.menu') && document.getElementById('hud').childElementCount > 0`, (v) => v === true, LEVEL_S);
  await pause(3000);
  if (failed) throw new Error(failed);
  ok = true;
} catch (e) {
  console.log(`FEHLER: ${e.message}`);
}
stop();
process.exit(ok ? 0 : 1);
