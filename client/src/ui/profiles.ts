import { mergeProfiles, sanitizeProfile, type Profile } from '@spidi/shared';

/**
 * The profiles on this device (concept 6.2). The server keeps them for the whole home network; a copy
 * in localStorage makes everything work without it, changes are sent as soon as it answers again.
 */

const KEY = 'spidi-run-profiles';
/** progress from before the profiles, or of somebody who plays without one */
const GUEST_KEY = 'spidi-run-progress';

export type Progress = Pick<Profile, 'stars' | 'best'>;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface Cached {
  profile: Profile;
  /** has changes the server does not know yet */
  dirty: boolean;
}

interface Saved {
  active: string | null;
  items: Cached[];
  /** deleted here while the server was away */
  deleted: string[];
}

export interface ProfileApi {
  list(): Promise<{ profiles: unknown[]; deleted: string[] }>;
  /** the merged profile, 'gone' = deleted elsewhere, 'refused' = the server does not want it; rejects without connection */
  put(p: Profile): Promise<unknown | 'gone' | 'refused'>;
  remove(id: string): Promise<void>;
}

const URL_BASE = '/api/profiles';
const request = (path: string, init: RequestInit = {}) => fetch(URL_BASE + path, { ...init, signal: AbortSignal.timeout?.(6000) });

export const httpApi: ProfileApi = {
  async list() {
    const r = await request('');
    if (!r.ok) throw new Error(String(r.status));
    const d = (await r.json()) as { profiles?: unknown[]; deleted?: string[] };
    if (!Array.isArray(d.profiles)) throw new Error('unexpected answer');
    return { profiles: d.profiles, deleted: Array.isArray(d.deleted) ? d.deleted : [] };
  },
  async put(p) {
    // keepalive: also when the page is being closed
    const r = await request(`/${p.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p), keepalive: true });
    if (r.status === 410) return 'gone';
    if (r.status === 400 || r.status === 409) return 'refused';
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  },
  async remove(id) {
    const r = await request(`/${id}`, { method: 'DELETE' });
    if (!r.ok && r.status !== 404) throw new Error(String(r.status));
  },
};

/** Not crypto.randomUUID(): that only exists on https and localhost, not on http in the home network. */
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');

const readGuest = (store: Store): Progress => {
  try {
    const p = sanitizeProfile({ ...JSON.parse(store.getItem(GUEST_KEY) ?? '{}'), id: 'guest-guest', name: 'Gast' });
    if (p) return { stars: p.stars, best: p.best };
  } catch {
    /* unreadable */
  }
  return { stars: {}, best: {} };
};

export class ProfileStore {
  private data: Saved = { active: null, items: [], deleted: [] };
  /** null = not asked yet */
  online: boolean | null = null;
  /** the server sent something new */
  onChange: () => void = () => {};
  private syncing: Promise<void> | null = null;

  constructor(
    private store: Store,
    private api: ProfileApi = httpApi,
  ) {
    try {
      const d = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Saved> | null;
      for (const c of Array.isArray(d?.items) ? d.items : []) {
        const profile = sanitizeProfile(c?.profile);
        if (profile) this.data.items.push({ profile, dirty: c.dirty !== false });
      }
      if (Array.isArray(d?.deleted)) this.data.deleted = d.deleted.filter((x) => typeof x === 'string');
      this.data.active = this.data.items.find((c) => c.profile.id === d?.active)?.profile.id ?? null;
    } catch {
      /* storage unavailable */
    }
  }

  private save() {
    try {
      this.store.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  }

  private find(id: string | null) {
    return this.data.items.find((c) => c.profile.id === id);
  }

  get active(): Profile | null {
    return this.find(this.data.active)?.profile ?? null;
  }

  list(): Profile[] {
    return this.data.items.map((c) => c.profile).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  select(id: string) {
    if (!this.find(id)) return;
    this.data.active = id;
    this.save();
  }

  /** Stars and times of the active profile, or those collected without one. */
  get progress(): Progress {
    return this.active ?? readGuest(this.store);
  }

  /** Stars and times without a profile: the next new profile takes them over. */
  get guest(): Progress {
    return readGuest(this.store);
  }

  /** Creates a profile, makes it the active one and gives it the progress made without a profile. */
  create(p: Pick<Profile, 'name' | 'color' | 'figure' | 'assist'>): Profile | null {
    const profile = sanitizeProfile({ ...p, ...this.guest, id: newId(), changed: Date.now() });
    if (!profile) return null;
    this.data.items.push({ profile, dirty: true });
    this.data.active = profile.id;
    this.save();
    try {
      this.store.removeItem(GUEST_KEY);
    } catch {
      /* ignore */
    }
    void this.sync();
    return profile;
  }

  remove(id: string) {
    this.data.items = this.data.items.filter((c) => c.profile.id !== id);
    if (this.data.active === id) this.data.active = null;
    this.data.deleted.push(id);
    this.save();
    void this.sync();
  }

  /** Changes name, colour, figure or assist mode of the active profile. */
  settings(s: Partial<Pick<Profile, 'name' | 'color' | 'figure' | 'assist'>>) {
    const c = this.find(this.data.active);
    if (!c || Object.entries(s).every(([k, v]) => c.profile[k as keyof typeof s] === v)) return;
    c.profile = sanitizeProfile({ ...c.profile, ...s, changed: Date.now() }) ?? c.profile;
    c.dirty = true;
    this.save();
    void this.sync();
  }

  /** Adds stars and times; without a profile they are kept on this device only. */
  record(add: Progress) {
    const c = this.find(this.data.active);
    if (c) {
      c.profile = mergeProfiles(c.profile, { ...c.profile, ...add });
      c.dirty = true;
      this.save();
      void this.sync();
      return;
    }
    const base = sanitizeProfile({ id: 'guest-guest', name: 'Gast', ...this.guest })!;
    const { stars, best } = mergeProfiles(base, { ...base, ...add });
    try {
      this.store.setItem(GUEST_KEY, JSON.stringify({ stars, best }));
    } catch {
      /* ignore */
    }
  }

  /** Exchanges changes with the server; calls while one is running are answered by a second round. */
  sync(): Promise<void> {
    if (this.syncing) {
      this.again = true;
      return this.syncing;
    }
    this.syncing = this.exchange().finally(() => {
      this.syncing = null;
      if (this.again) {
        this.again = false;
        void this.sync();
      }
    });
    return this.syncing;
  }
  private again = false;

  private async exchange() {
    const before = JSON.stringify(this.data) + this.online;
    try {
      for (const id of [...this.data.deleted]) {
        await this.api.remove(id);
        this.data.deleted = this.data.deleted.filter((d) => d !== id);
      }
      const { profiles, deleted } = await this.api.list();
      this.drop(deleted);
      const known = new Set<string>();
      for (const raw of profiles) {
        const p = sanitizeProfile(raw);
        if (!p) continue;
        known.add(p.id);
        // deleted here a moment ago
        if (!this.data.deleted.includes(p.id)) this.take(p);
      }
      for (const { profile, dirty } of [...this.data.items]) {
        // also those the server has lost
        if (!dirty && known.has(profile.id)) continue;
        const r = await this.api.put(profile);
        if (r === 'gone') {
          this.drop([profile.id]);
          continue;
        }
        const c = this.find(profile.id);
        const back = r === 'refused' ? null : sanitizeProfile(r);
        // unless somebody has collected something in the meantime
        if (c && back && c.profile === profile) Object.assign(c, { profile: back, dirty: false });
      }
      this.online = true;
    } catch {
      this.online = false;
    }
    this.save();
    if (JSON.stringify(this.data) + this.online !== before) this.onChange();
  }

  private drop(ids: readonly string[]) {
    this.data.items = this.data.items.filter((c) => !ids.includes(c.profile.id));
    if (this.data.active && !this.find(this.data.active)) this.data.active = null;
  }

  private take(p: Profile) {
    const c = this.find(p.id);
    if (c) c.profile = c.dirty ? mergeProfiles(p, c.profile) : p;
    else this.data.items.push({ profile: p, dirty: false });
  }
}
