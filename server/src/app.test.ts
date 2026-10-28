import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';

let base = '';
let port = 0;
let root = '';
let app: ReturnType<typeof createApp>;

const RANKED = { levels: [{ id: 'w1-l1', name: 'Inselsprung', minTimeMs: 20_000 }], bosses: [], worlds: [] };

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'spidi-run-app-'));
  const dist = join(root, 'dist');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Spidi Run</title>');
  writeFileSync(join(dist, 'assets', 'app.js'), 'console.log("spidi");\n'.repeat(200));
  // a sibling folder whose name starts like the static folder
  mkdirSync(join(root, 'dist-secret'));
  writeFileSync(join(root, 'dist-secret', 'secret.txt'), 'geheim');
  app = createApp({ staticDir: dist, dataDir: join(root, 'data'), ranked: RANKED });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  port = (app.server.address() as { port: number }).port;
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise((r) => app.server.close(r));
  rmSync(root, { recursive: true, force: true });
});

/** Raw request (fetch would normalise the paths we want to send). */
function raw(path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('http server', () => {
  it('answers /health and malformed URLs with 400 instead of crashing', async () => {
    expect((await raw('/health')).status).toBe(200);
    expect((await raw('/%E0%A4%A')).status).toBe(400);
  });

  it('serves the client and falls back to index.html', async () => {
    const r = await raw('/irgendwo');
    expect(r.status).toBe(200);
    expect(r.body.toString()).toContain('Spidi Run');
  });

  it('never serves files outside the static folder', async () => {
    const r = await raw('/..%2fdist-secret/secret.txt');
    expect(r.status).toBe(403);
    expect(r.body.toString()).not.toContain('geheim');
  });

  it('compresses text, sends ETags and 304s, and a CSP that allows WebAssembly (Rapier)', async () => {
    const r = await raw('/assets/app.js', { 'accept-encoding': 'gzip' });
    expect(r.status).toBe(200);
    expect(r.headers['content-encoding']).toBe('gzip');
    expect(gunzipSync(r.body).toString()).toContain('spidi');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("script-src 'self' 'wasm-unsafe-eval'");
    const again = await raw('/assets/app.js', { 'accept-encoding': 'gzip', 'if-none-match': String(r.headers.etag) });
    expect(again.status).toBe(304);
  });
});

describe('leaderboard api', () => {
  const post = (entries: unknown[]) => fetch(`${base}/api/leaderboard`, { method: 'POST', body: JSON.stringify({ entries }) });
  const run = { board: 'level:w1-l1', name: 'Anna', timeMs: 45_000, coins: 30, hits: 1, mode: 'solo' };

  it('records valid times and lists them per board', async () => {
    expect(await (await post([run])).json()).toEqual({ ranks: [1] });
    const r = (await (await fetch(`${base}/api/leaderboard?board=level:w1-l1`)).json()) as { entries: { name: string }[] };
    expect(r.entries.map((e) => e.name)).toEqual(['Anna']);
  });

  it('rejects impossible times, network results and floods', async () => {
    expect(await (await post([{ ...run, timeMs: 1000 }, { ...run, mode: 'online' }])).json()).toEqual({ ranks: [0, 0] });
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await post([run])).status;
    expect(last).toBe(429);
  });
});
