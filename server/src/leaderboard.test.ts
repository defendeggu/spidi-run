import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RANKED, type LeaderboardSubmission } from '@spidi/shared';
import { Leaderboard } from './leaderboard';

const dirs: string[] = [];
const tmpFile = () => {
  const d = mkdtempSync(join(tmpdir(), 'spidi-run-lb-'));
  dirs.push(d);
  return join(d, 'leaderboard.json');
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const CAT = {
  levels: [{ id: 'w1-l1', name: 'Inselsprung', minTimeMs: 20_000 }],
  bosses: [{ id: 'koenig-wackler', name: 'König Wackler', minTimeMs: 15_000 }],
  worlds: [],
};

const sub = (name: string, timeMs: number, board = 'level:w1-l1'): Partial<LeaderboardSubmission> => ({ board, name, timeMs, coins: 12, hits: 0, mode: 'solo' });

describe('leaderboard', () => {
  it('ranks by time and persists to disk', async () => {
    const file = tmpFile();
    const lb = new Leaderboard(file, CAT);
    expect(lb.add([sub('Anna', 70_000), sub('Ben', 65_000)])).toEqual([2, 1]);
    expect(lb.add([sub('Cleo', 68_000, 'level:w1-l1:any')])).toEqual([1]);
    await lb.flush();
    const reloaded = new Leaderboard(file, CAT);
    expect(reloaded.forBoard('level:w1-l1').map((e) => e.name)).toEqual(['Ben', 'Anna']);
  });

  it('starts from the template and never writes it', async () => {
    const file = tmpFile();
    writeFileSync(join(dirname(file), 'leaderboard.template.json'), JSON.stringify({ version: 1, entries: [] }));
    const lb = new Leaderboard(file, CAT);
    lb.add([sub('Anna', 70_000)]);
    await lb.flush();
    expect(JSON.parse(readFileSync(join(dirname(file), 'leaderboard.template.json'), 'utf8')).entries).toHaveLength(0);
    expect(JSON.parse(readFileSync(file, 'utf8')).entries).toHaveLength(1);
  });

  it('rejects impossible or broken submissions', () => {
    const lb = new Leaderboard(tmpFile(), CAT);
    expect(lb.add([
      sub('Speedy', 5_000),                         // faster than minTimeMs
      sub('X', 70_000, 'level:nope'),               // unknown level
      sub('Y', 70_000, 'boss:koenig-wackler:any'),  // variants only for levels
      sub('', 70_000),                              // no name
      { ...sub('N', 70_000), timeMs: Number.NaN },
      { ...sub('Net', 70_000), mode: 'online' },    // network results only from the server
    ])).toEqual([0, 0, 0, 0, 0, 0]);
    expect(lb.all()).toHaveLength(0);
    expect(lb.add([sub('Boss', 30_000, 'boss:koenig-wackler')])).toEqual([1]);
  });

  it('the game server may record network results; names lose markup', () => {
    const lb = new Leaderboard(tmpFile(), CAT);
    expect(lb.add([{ ...sub('<b>Net</b>', 70_000), mode: 'online' }], { trusted: true })).toEqual([1]);
    expect(lb.all()[0].name).toBe('bNet/b');
  });

  it('the real catalogue (world 1) records level times and rejects impossible ones', () => {
    const lb = new Leaderboard(tmpFile());
    const min = RANKED.levels.find((l) => l.id === 'w1-l1')!.minTimeMs;
    expect(lb.add([sub('Anna', 70_000), sub('Flitz', min - 1)])).toEqual([1, 0]);
    expect(lb.add([{ ...sub('Boss', 90_000), board: 'boss:w1-boss' }])).toEqual([1]);
  });
});
