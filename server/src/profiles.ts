import { isProfileId, MAX_PROFILES, mergeProfiles, sanitizeProfile, type Profile } from '@spidi/shared';
import { JsonFile } from './jsonFile';

/** So many deleted ids are remembered: other devices must not bring those profiles back. */
const MAX_DELETED = 500;

export type PutResult = { status: 200; profile: Profile } | { status: 400 | 409 | 410 };

/** The profiles of the family (concept 6.2): no passwords, everybody in the home network may use them. */
export class Profiles {
  private profiles = new Map<string, Profile>();
  private deleted: string[] = [];
  private file: JsonFile;

  constructor(path: string) {
    this.file = new JsonFile(path, 'Profile', () => ({ version: 1, profiles: this.list(), deleted: this.deleted }));
    const data = this.file.read() as { profiles?: unknown; deleted?: unknown } | null;
    if (Array.isArray(data?.profiles)) {
      for (const p of data.profiles) {
        const clean = sanitizeProfile(p);
        if (clean) this.profiles.set(clean.id, clean);
      }
    }
    if (Array.isArray(data?.deleted)) this.deleted = data.deleted.filter(isProfileId);
    console.log(`[Profile] ${this.profiles.size} Profile aus ${path}`);
  }

  list() {
    return [...this.profiles.values()];
  }

  /** Ids that were deleted on some device. */
  get gone(): readonly string[] {
    return this.deleted;
  }

  get(id: string) {
    return this.profiles.get(id) ?? null;
  }

  /** Creates a profile or merges the new state into it (progress never gets lost). 410 = deleted, 409 = too many. */
  put(id: string, data: unknown): PutResult {
    if (!isProfileId(id) || !data || typeof data !== 'object') return { status: 400 };
    const clean = sanitizeProfile({ ...data, id });
    if (!clean) return { status: 400 };
    if (this.deleted.includes(id)) return { status: 410 };
    const old = this.profiles.get(id);
    if (!old && this.profiles.size >= MAX_PROFILES) return { status: 409 };
    const profile = old ? mergeProfiles(old, clean) : clean;
    if (JSON.stringify(profile) !== JSON.stringify(old)) {
      this.profiles.set(id, profile);
      this.file.changed();
    }
    return { status: 200, profile };
  }

  delete(id: string) {
    if (!this.profiles.delete(id)) return false;
    this.deleted = [...this.deleted, id].slice(-MAX_DELETED);
    this.file.changed();
    return true;
  }

  flush() {
    return this.file.flush();
  }

  flushSync() {
    this.file.flushSync();
  }
}
