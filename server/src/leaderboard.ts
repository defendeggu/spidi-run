import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { rankEntries, RANKED, sanitizeSubmission, type LeaderboardEntry, type LeaderboardSubmission, type RankedCatalogue } from '@spidi/shared';
import { JsonFile } from './jsonFile';

/** Keep at most this many entries per board (the slowest are dropped). */
const MAX_PER_BOARD = 2000;
/** Entries per board in the overview (GET without board). */
const TOP = 50;

/** Permanent leaderboard stored as a JSON file (written atomically via a temp file). */
export class Leaderboard {
  private entries: LeaderboardEntry[] = [];
  private file: JsonFile;

  /** Starts from `file`, or from the empty template next to it if no leaderboard exists yet. */
  constructor(
    path: string,
    private cat: RankedCatalogue = RANKED,
  ) {
    this.file = new JsonFile(path, 'Rangliste', () => ({ version: 1, entries: this.entries }));
    const data = this.file.read(join(dirname(path), 'leaderboard.template.json')) as { entries?: unknown } | null;
    if (Array.isArray(data?.entries)) this.entries = data.entries;
    console.log(`[Rangliste] ${this.entries.length} Einträge aus ${path}`);
  }

  all() {
    return this.entries;
  }

  forBoard(board: string) {
    return rankEntries(this.entries, board);
  }

  /** The top entries of every board. */
  top() {
    return [...new Set(this.entries.map((e) => e.board))].flatMap((b) => this.forBoard(b).slice(0, TOP));
  }

  /**
   * Adds valid submissions and returns each one's rank on its board (0 = rejected). Only the game
   * server itself (`trusted`) may add network results.
   */
  add(subs: Partial<LeaderboardSubmission>[], opts: { trusted?: boolean } = {}): number[] {
    const added = subs.map((s) => {
      const clean = sanitizeSubmission(s, { trusted: opts.trusted, cat: this.cat });
      if (!clean) return null;
      const entry: LeaderboardEntry = { ...clean, id: randomUUID(), date: new Date().toISOString() };
      this.entries.push(entry);
      return entry;
    });
    if (added.some((e) => e)) {
      this.trim();
      this.file.changed();
    }
    return added.map((e) => (e ? this.forBoard(e.board).findIndex((r) => r.id === e.id) + 1 : 0));
  }

  private trim() {
    for (const b of new Set(this.entries.map((e) => e.board))) {
      const ranked = this.forBoard(b);
      if (ranked.length <= MAX_PER_BOARD) continue;
      const drop = new Set(ranked.slice(MAX_PER_BOARD).map((e) => e.id));
      this.entries = this.entries.filter((e) => !drop.has(e.id));
    }
  }

  /** Writes pending changes now (tests, shutdown). */
  flush() {
    return this.file.flush();
  }

  /** Synchronous last-chance write when the process is being stopped. */
  flushSync() {
    this.file.flushSync();
  }
}
