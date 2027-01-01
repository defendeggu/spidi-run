import { entitiesOf, type StarId } from './levelSchema';
import { WORLDS } from './levels/index';

/**
 * Saved game (concept 6.2): one profile per player, kept on the server and cached in the browser.
 * Two devices may play the same profile at once, so saves are merged: progress only ever grows.
 */
export interface Profile {
  id: string;
  name: string;
  /** one of PROFILE_COLORS */
  color: string;
  /** collected stars per level */
  stars: Record<string, StarId[]>;
  /** best time per level (ms) */
  best: Record<string, number>;
  /** id of the figure */
  figure: string;
  assist: boolean;
  /** time of the last change of name, colour, figure or assist mode (ms); the newer settings win */
  changed: number;
}

export const PROFILE_COLORS = ['#e8433a', '#2f7fe0', '#3cb44b', '#8d4bd6', '#ff9d1c', '#ff6fb5', '#17b5b0', '#7a5a3a'];
export const MAX_PROFILES = 50;
export const NAME_MAX = 16;

const STARS: readonly StarId[] = ['goal', 'coins', 'red', 'secret', 'boss'];
const LEVEL_ID = /^[a-z0-9-]{1,32}$/;
const PROFILE_ID = /^[a-z0-9-]{8,40}$/;
/** more levels than the game will ever have: limits the size of a profile */
const MAX_LEVELS = 200;
const MAX_TIME_MS = 3_600_000;

export const isProfileId = (id: unknown): id is string => typeof id === 'string' && PROFILE_ID.test(id);

export const cleanName = (s: unknown) => String(s ?? '').replace(/[<>\p{C}]/gu, '').trim().slice(0, NAME_MAX).trim();

const levelEntries = (o: unknown) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([k]) => LEVEL_ID.test(k)).slice(0, MAX_LEVELS) : []);

/**
 * Cleans a profile from outside (request, file, localStorage); null if it has no valid id or name.
 * Levels this version does not know are kept: they may come from a newer one.
 */
export function sanitizeProfile(p: unknown, now = Date.now()): Profile | null {
  if (!p || typeof p !== 'object') return null;
  const q = p as Partial<Record<keyof Profile, unknown>>;
  const name = cleanName(q.name);
  if (!isProfileId(q.id) || !name) return null;
  const stars = levelEntries(q.stars).flatMap(([k, v]): [string, StarId[]][] => {
    const list = Array.isArray(v) ? STARS.filter((s) => v.includes(s)) : [];
    return list.length ? [[k, list]] : [];
  });
  const best = levelEntries(q.best).flatMap(([k, v]): [string, number][] => (typeof v === 'number' && v > 0 && v <= MAX_TIME_MS ? [[k, Math.round(v)]] : []));
  const changed = Number(q.changed);
  return {
    id: q.id,
    name,
    color: PROFILE_COLORS.find((c) => c === q.color) ?? PROFILE_COLORS[0],
    stars: Object.fromEntries(stars),
    best: Object.fromEntries(best),
    figure: typeof q.figure === 'string' && LEVEL_ID.test(q.figure) ? q.figure : 'ball',
    assist: q.assist === true,
    // a clock that runs ahead must not win for ever
    changed: Number.isFinite(changed) ? Math.min(Math.max(0, Math.round(changed)), now) : 0,
  };
}

/** Joins two states of a profile: all stars, the faster times, the settings changed last. */
export function mergeProfiles(a: Profile, b: Profile): Profile {
  const settings = b.changed >= a.changed ? b : a;
  const stars: Profile['stars'] = { ...a.stars };
  for (const [k, list] of Object.entries(b.stars)) stars[k] = STARS.filter((s) => list.includes(s) || a.stars[k]?.includes(s));
  const best: Profile['best'] = { ...a.best };
  for (const [k, ms] of Object.entries(b.best)) best[k] = Math.min(ms, a.best[k] ?? Infinity);
  return { ...settings, stars, best };
}

/** Stars that count: those the levels of this version really have. */
export function countStars(stars: Profile['stars']): number {
  let n = 0;
  for (const w of WORLDS)
    for (const l of w.levels) {
      const has = new Set<StarId>(entitiesOf(l, 'star').map((s) => s.id));
      if (l.kind === 'level') has.add('coins');
      n += (stars[l.id] ?? []).filter((s) => has.has(s)).length;
    }
  return n;
}

/** Stars needed to open a level; Infinity for unknown levels. */
export function starsNeeded(levelId: string): number {
  for (const w of WORLDS) {
    const i = w.levels.findIndex((l) => l.id === levelId);
    if (i >= 0) return w.need[i];
  }
  return Infinity;
}

/** Once played, a level stays open (progress from before the unlocking existed). */
export const isOpen = (levelId: string, stars: Profile['stars']) => !!stars[levelId]?.length || countStars(stars) >= starsNeeded(levelId);

/** What the Spidi Hub gets to know about a profile: the state, never a difference, and it only grows. */
export const hubFacts = ({ stars }: Pick<Profile, 'stars'>): Record<string, number> => {
  const done = WORLDS.flatMap((w) => w.levels).filter((l) => stars[l.id]?.length);
  return { stars: countStars(stars), levels: done.length, bosses: done.filter((l) => stars[l.id].includes('boss')).length };
};
