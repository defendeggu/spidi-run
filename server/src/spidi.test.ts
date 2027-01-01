import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from './app';

const dir = mkdtempSync(join(tmpdir(), 'spidi-run-hub-'));
const app = createApp({ staticDir: dir, dataDir: dir });
let base = '';
beforeAll(async () => {
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api`;
});
afterAll(async () => {
  await app.profiles.flush();
  await new Promise((r) => app.server.close(r));
  rmSync(dir, { recursive: true, force: true });
});

it('knows extras only with a hub, and never for the apps', async () => {
  const get = (agent = 'Firefox') => fetch(`${base}/spidi`, { headers: { 'user-agent': agent } }).then((r) => r.json());
  const look = (body: object, headers = {}) => fetch(`${base}/spidi/look`, { method: 'POST', headers, body: JSON.stringify({ profile: 'mia-00001', slot: 'hat', item: 'hut-stroh', ...body }) }).then((r) => r.status);
  const save = (method: string) => fetch(`${base}/profiles/mia-00001`, { method, body: method === 'PUT' ? JSON.stringify({ name: 'Mia' }) : undefined }).then((r) => r.status);
  // without a hub everything works as before
  expect(await get()).toEqual({ on: false });
  expect(await look({})).toBe(404);
  expect(await save('PUT')).toBe(200);

  let earned = false, changes = 0;
  app.connect({ changed: () => void changes++, state: () => ({ on: true, players: [], looks: {} }), choose: () => earned });
  expect(await get()).toEqual({ on: true, players: [], looks: {} });
  for (const agent of ['Chrome SpidiRunApp/0.11.0', 'Chrome Electron/40']) expect(await get(agent)).toEqual({ on: false });
  expect(await look({})).toBe(403);
  earned = true;
  expect(await look({})).toBe(200);
  expect(await look({ item: null })).toBe(200);
  expect(await look({ item: 5 })).toBe(400);
  expect(await look({}, { origin: 'http://boese.example' })).toBe(403);
  expect(await look({}, { 'user-agent': 'SpidiRunApp/0.11.0' })).toBe(404);
  expect([await save('PUT'), await save('DELETE'), await save('DELETE'), changes]).toEqual([200, 200, 404, 2]);
});
