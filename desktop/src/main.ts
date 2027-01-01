import { app, BrowserWindow, dialog, ipcMain, Menu, net, session, shell } from 'electron';
import { join } from 'node:path';
import { DEFAULT_PORT } from '@spidi/shared';
import { createApp } from '../../server/src/app';
import { createUpdater } from './kit/updater';
import { releaseRules } from './kit/updateRules';
import { listen } from './listen';

/**
 * Spidi Run as a Windows app (taken from Spidi Ski): starts the game server inside the app (the same code as
 * the Docker container) and shows the game in its own window. Other devices in the home network can open
 * http://<this computer>:8091 in their browser and share profiles and leaderboard.
 */

/** game files: next to the app when installed, the Vite build of the repo during development */
const staticDir = app.isPackaged ? join(process.resourcesPath, 'client') : join(__dirname, '../../client/dist');
const isWeb = (url: string) => /^https?:\/\//.test(url);

let win: BrowserWindow | null = null;

function createWindow(origin: string) {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    title: 'Spidi Run',
    backgroundColor: '#16243a',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const page = win.webContents;
  void win.loadURL(origin);
  // links (credits, GitHub) open in the normal browser; the app window stays on the game
  page.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (e, url) => {
    if (new URL(url).origin === origin) return;
    e.preventDefault();
    if (isWeb(url)) void shell.openExternal(url);
  });
  // F11: full screen on and off
  page.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && !input.isAutoRepeat) win?.setFullScreen(!win.isFullScreen());
  });
  win.on('closed', () => (win = null));
}

async function start() {
  Menu.setApplicationMenu(null);
  // the game turns the camera with the captured mouse; it needs no camera, microphone, location or notifications
  session.defaultSession.setPermissionRequestHandler((_page, permission, answer) => answer(permission === 'fullscreen' || permission === 'pointerLock'));
  const { server, leaderboard, profiles } = createApp({ staticDir, dataDir: join(app.getPath('userData'), 'data') });
  // pending changes must not get lost when the app closes
  app.on('before-quit', () => {
    leaderboard.flushSync();
    profiles.flushSync();
  });
  const port = await listen(server, DEFAULT_PORT);
  const update = createUpdater({
    rules: releaseRules('spidi-run', 'Spidi-Run'),
    installed: app.getVersion(),
    possible: app.isPackaged && process.platform === 'win32',
    dir: join(app.getPath('userData'), 'update'),
    get: (url, init) => net.fetch(url, init),
    quit: () => app.quit(),
  });
  ipcMain.handle('spidi:update', (e) => update((share) => {
    if (!e.sender.isDestroyed()) e.sender.send('spidi:update-progress', share);
  }));
  // stable origin (127.0.0.1), so settings in the browser storage survive a new IP address
  createWindow(`http://127.0.0.1:${port}`);
}

// a second start brings the running window to the front instead of starting a second server
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // the sounds play without a click first
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start).catch((e: Error) => {
    dialog.showErrorBox('Spidi Run kann nicht starten', e.message);
    app.quit();
  });
}
