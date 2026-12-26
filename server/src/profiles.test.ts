import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_PROFILES, type Profile } from '@spidi/shared';
import { createApp } from './app';
import { Profiles } from './profiles';

let dir = '';
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'spidi-run-pr-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const file = () => join(dir, 'profiles.json');
const mia = { name: 'Mia', color: '#2f7fe0', stars: { 'w1-l1': ['goal'] }, best: { 'w1-l1': 70_000 }, figure: 'cow', assist: true, changed: 10 };

describe('profiles', () => {
  it('saves to disk and merges the state of a second device', async () => {
    const a = new Profiles(file());
    expect(a.put('mia-00001', mia).status).toBe(200);
    const r = a.put('mia-00001', { ...mia, stars: { 'w1-l1': ['red'] }, best: { 'w1-l1': 65_000 }, name: 'Alt', changed: 5 });
    expect(r).toMatchObject({ status: 200, profile: { name: 'Mia', stars: { 'w1-l1': ['goal', 'red'] }, best: { 'w1-l1': 65_000 } } });
    await a.flush();
    expect(new Profiles(file()).get('mia-00001')).toMatchObject({ name: 'Mia', assist: true });
  });

  it('a deleted profile does not come back from another device', async () => {
    const a = new Profiles(file());
    a.put('mia-00001', mia);
    expect(a.delete('mia-00001')).toBe(true);
    expect(a.delete('mia-00001')).toBe(false);
    await a.flush();
    const b = new Profiles(file());
    expect(b.put('mia-00001', mia).status).toBe(410);
    expect(b.gone).toContain('mia-00001');
  });

  it('limits the number and rejects nonsense', () => {
    const a = new Profiles(file());
    for (let i = 0; i < MAX_PROFILES; i++) expect(a.put(`kind-${1000 + i}`, mia).status).toBe(200);
    expect(a.put('one-too-many', mia).status).toBe(409);
    expect(a.put('kind-1000', mia).status).toBe(200);
    expect(a.put('../../x', mia).status).toBe(400);
    expect(a.put('kind-1000', { ...mia, name: '' }).status).toBe(400);
    expect(a.put('kind-1000', null).status).toBe(400);
  });

  it('keeps a copy of a broken file', () => {
    writeFileSync(file(), '{ kaputt');
    expect(new Profiles(file()).list()).toEqual([]);
    expect(readdirSync(dir).some((f) => f.startsWith('profiles.json.defekt-'))).toBe(true);
  });

  it('answers over HTTP', async () => {
    const app = createApp({ staticDir: dir, dataDir: dir });
    await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}/api/profiles`;
    const call = (path: string, method = 'GET', body?: string) => fetch(base + path, { method, body });
    try {
      expect((await call('/mia-00001', 'PUT', JSON.stringify(mia))).status).toBe(200);
      const list = (await (await call('')).json()) as { profiles: Profile[]; deleted: string[] };
      expect(list.profiles.map((p) => p.name)).toEqual(['Mia']);
      expect((await call('/mia-00001')).status).toBe(200);
      expect((await call('/nobody-here')).status).toBe(404);
      expect((await call('', 'PUT', '{}')).status).toBe(405);
      expect((await call('/mia-00001', 'PUT', 'x{')).status).toBe(400);
      expect((await call('/mia-00001', 'DELETE')).status).toBe(200);
      expect((await call('/mia-00001', 'PUT', JSON.stringify(mia))).status).toBe(410);
    } finally {
      await app.profiles.flush();
      await new Promise((r) => app.server.close(r));
    }
  });
});
