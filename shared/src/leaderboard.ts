import { bossMinMs } from './enemies/boss';
import { entitiesOf } from './levelSchema';
import { WORLDS } from './levels/index';
import { reachLevel } from './levels/reach';
import { DEFAULT_ENEMY_TUNING } from './player/tuning';

/**
 * Permanent leaderboard (concept 6.3). Boards: `level:<id>` (start to goal portal), `level:<id>:any`
 * (any star), `level:<id>:assist` (assist mode), `boss:<id>`, `world:<id>`. Every board names a ranked
 * level, boss or world with a minimum time; faster times are physically impossible and rejected.
 */

export type PlayMode = 'solo' | 'split' | 'online';

export interface LeaderboardSubmission {
  board: string;
  name: string;
  timeMs: number;
  coins: number;
  /** hits taken */
  hits: number;
  mode: PlayMode;
}

export interface LeaderboardEntry extends LeaderboardSubmission {
  id: string;
  /** ISO timestamp */
  date: string;
}

/** A level, boss or world that has boards; minTimeMs comes from the reachability test (concept 10). */
export interface Ranked {
  id: string;
  name: string;
  minTimeMs: number;
}

export interface RankedCatalogue {
  levels: Ranked[];
  bosses: Ranked[];
  worlds: Ranked[];
}

/** Ranked content of the game: the levels and bosses of all worlds, minimum times from the reachability test. */
export const RANKED: RankedCatalogue = buildRanked();

function buildRanked(): RankedCatalogue {
  const cat: RankedCatalogue = { levels: [], bosses: [], worlds: [] };
  for (const w of WORLDS) {
    let sum = 0;
    for (const l of w.levels) {
      let minTimeMs = reachLevel(l).minTimeMs;
      for (const b of entitiesOf(l, 'boss')) minTimeMs += bossMinMs(DEFAULT_ENEMY_TUNING, b.kind);
      sum += minTimeMs;
      (l.kind === 'boss' ? cat.bosses : cat.levels).push({ id: l.id, name: l.name, minTimeMs });
    }
    cat.worlds.push({ id: w.id, name: w.name, minTimeMs: sum });
  }
  return cat;
}

export interface BoardInfo {
  id: string;
  title: string;
  target: Ranked;
}

/** Resolves a board id against the catalogue; null for unknown boards. */
export function parseBoard(board: unknown, cat: RankedCatalogue = RANKED): BoardInfo | null {
  if (typeof board !== 'string') return null;
  const m = /^(level|boss|world):([a-z0-9-]{1,32})(?::(any|assist))?$/.exec(board);
  if (!m) return null;
  const [, kind, id, variant] = m;
  if (variant && kind !== 'level') return null;
  const list = kind === 'level' ? cat.levels : kind === 'boss' ? cat.bosses : cat.worlds;
  const target = list.find((r) => r.id === id);
  if (!target) return null;
  const suffix = variant === 'any' ? ' · irgendein Stern' : variant === 'assist' ? ' · Hilfemodus' : '';
  return { id: board, title: target.name + suffix, target };
}

const MAX_TIME_MS = 3_600_000;

/** Cleans a submission; returns null if it is incomplete or faster than the board allows. */
export function sanitizeSubmission(s: Partial<LeaderboardSubmission> | null | undefined, opts: { trusted?: boolean; cat?: RankedCatalogue } = {}): LeaderboardSubmission | null {
  if (!s || typeof s !== 'object') return null;
  const info = parseBoard(s.board, opts.cat);
  if (!info) return null;
  const timeMs = Math.round(Number(s.timeMs));
  if (!Number.isFinite(timeMs) || timeMs < info.target.minTimeMs || timeMs > MAX_TIME_MS) return null;
  const coins = Math.round(Number(s.coins ?? 0)), hits = Math.round(Number(s.hits ?? 0));
  if (!(coins >= 0 && coins <= 10_000) || !(hits >= 0 && hits <= 10_000)) return null;
  const name = String(s.name ?? '').replace(/[<>]/g, '').trim().slice(0, 16);
  if (!name) return null;
  // network results are only recorded by the game server itself
  if (s.mode === 'online' && !opts.trusted) return null;
  const mode: PlayMode = s.mode === 'split' || s.mode === 'online' ? s.mode : 'solo';
  return { board: info.id, name, timeMs, coins, hits, mode };
}

/** Ranking of a board: fastest first, older entries first on equal times. */
export function rankEntries(entries: LeaderboardEntry[], board: string) {
  return entries.filter((e) => e.board === board).sort((a, b) => a.timeMs - b.timeMs || a.date.localeCompare(b.date));
}

/** All boards of the catalogue (for the leaderboard screen). */
export function allBoards(cat: RankedCatalogue = RANKED): BoardInfo[] {
  const ids = [
    ...cat.levels.flatMap((l) => [`level:${l.id}`, `level:${l.id}:any`, `level:${l.id}:assist`]),
    ...cat.bosses.map((b) => `boss:${b.id}`),
    ...cat.worlds.map((w) => `world:${w.id}`),
  ];
  return ids.map((id) => parseBoard(id, cat)!);
}
