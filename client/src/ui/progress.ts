import type { StarId } from '@spidi/shared';

/**
 * Progress of this browser: stars and best times per level. Kept in localStorage until the
 * server-side profiles of milestone M4 (concept 6.2) take over.
 */
export interface Progress {
  stars: Record<string, StarId[]>;
  /** best time per level (ms) */
  best: Record<string, number>;
}

const KEY = 'spidi-run-progress';

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      return { stars: p.stars ?? {}, best: p.best ?? {} };
    }
  } catch {
    /* storage unavailable */
  }
  return { stars: {}, best: {} };
}

function save(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

/** Records a run: new stars, and the time if the level was finished faster than before. */
export function recordRun(levelId: string, stars: readonly StarId[], finishedMs: number | null): Progress {
  const p = loadProgress();
  const had = new Set(p.stars[levelId] ?? []);
  for (const s of stars) had.add(s);
  p.stars[levelId] = [...had];
  if (finishedMs !== null && (!(levelId in p.best) || finishedMs < p.best[levelId])) p.best[levelId] = finishedMs;
  save(p);
  return p;
}

export const starCount = (p: Progress) => Object.values(p.stars).reduce((s, l) => s + l.length, 0);
