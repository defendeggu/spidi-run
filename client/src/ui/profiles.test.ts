import { describe, expect, it } from 'vitest';
import { mergeProfiles, type Profile } from '@spidi/shared';
import { ProfileStore, type ProfileApi } from './profiles';

function memory(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

/** a server in memory that can be switched off */
function server() {
  const db = new Map<string, Profile>(), deleted: string[] = [];
  const s = { db, deleted, up: true, puts: 0 };
  const check = async () => {
    await Promise.resolve();
    if (!s.up) throw new Error('offline');
  };
  const api: ProfileApi = {
    list: async () => (await check(), { profiles: [...db.values()], deleted }),
    put: async (p) => {
      await check();
      s.puts++;
      if (deleted.includes(p.id)) return 'gone';
      const old = db.get(p.id), next = old ? mergeProfiles(old, p) : p;
      db.set(p.id, next);
      return next;
    },
    remove: async (id) => {
      await check();
      if (db.delete(id)) deleted.push(id);
    },
  };
  return { ...s, api, state: s };
}

const mia = { name: 'Mia', color: '#2f7fe0', figure: 'cow', assist: true };
const goal = (id: string, ms: number) => ({ stars: { [id]: ['goal' as const] }, best: { [id]: ms } });

/** until no exchange is running any more */
async function settle(s: ProfileStore) {
  for (let i = 0; i < 4; i++) await s.sync();
}

describe('profile store', () => {
  it('a new profile takes over the progress made without one, once', async () => {
    const mem = memory({ 'spidi-run-progress': JSON.stringify(goal('w1-l1', 60_000)) });
    const s = new ProfileStore(mem, server().api);
    expect(s.progress.stars).toEqual({ 'w1-l1': ['goal'] });
    expect(s.create(mia)!.stars).toEqual({ 'w1-l1': ['goal'] });
    expect(s.create({ ...mia, name: 'Ben' })!.stars).toEqual({});
    await settle(s);
  });

  it('two devices share a profile and never lose stars', async () => {
    const srv = server();
    const a = new ProfileStore(memory(), srv.api), b = new ProfileStore(memory(), srv.api);
    const id = a.create(mia)!.id;
    await settle(a);
    await settle(b);
    b.select(id);
    b.record(goal('w1-l1', 50_000));
    a.record(goal('w1-l4', 40_000));
    await settle(a);
    await settle(b);
    await settle(a);
    for (const s of [a, b]) expect(Object.keys(s.progress.stars).sort()).toEqual(['w1-l1', 'w1-l4']);
  });

  it('works without the server and catches up later, also after a restart', async () => {
    const srv = server(), mem = memory();
    srv.state.up = false;
    const a = new ProfileStore(mem, srv.api);
    const id = a.create(mia)!.id;
    a.record(goal('w1-l4', 40_000));
    await settle(a);
    expect(a.online).toBe(false);
    srv.state.up = true;
    const again = new ProfileStore(mem, srv.api);
    expect(again.active?.name).toBe('Mia');
    await settle(again);
    expect(srv.db.get(id)?.stars).toEqual({ 'w1-l4': ['goal'] });
    const puts = srv.state.puts;
    await settle(again);
    expect(srv.state.puts).toBe(puts);
  });

  it('a deleted profile disappears everywhere, one the server has lost is restored', async () => {
    const srv = server();
    const a = new ProfileStore(memory(), srv.api), b = new ProfileStore(memory(), srv.api);
    const gone = a.create(mia)!.id, lost = a.create({ ...mia, name: 'Ben' })!.id;
    await settle(a);
    await settle(b);
    b.select(gone);
    a.remove(gone);
    await settle(a);
    srv.db.delete(lost);
    await settle(b);
    expect(b.active).toBeNull();
    expect(b.list().map((p) => p.name)).toEqual(['Ben']);
    expect(srv.db.has(lost)).toBe(true);
    expect(srv.db.has(gone)).toBe(false);
  });

  it('survives rubbish in the storage', () => {
    const s = new ProfileStore(memory({ 'spidi-run-profiles': '{"items":[null,{"profile":5}],"active":3}', 'spidi-run-progress': 'x' }), server().api);
    expect(s.list()).toEqual([]);
    expect(s.progress).toEqual({ stars: {}, best: {} });
  });
});
