import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { listen } from './listen';

const open: Server[] = [];
const server = () => {
  const s = createServer();
  open.push(s);
  return s;
};
afterEach(async () => {
  await Promise.all(open.splice(0).map((s) => new Promise((done) => s.close(done))));
});

describe('port of the Windows app', () => {
  it('moves on when the port is taken', async () => {
    const first = await listen(server(), 0, '127.0.0.1');
    const second = await listen(server(), first, '127.0.0.1');
    expect(first).toBeGreaterThan(0);
    expect(second).not.toBe(first);
  });

  it('reports an address that does not exist', async () => {
    await expect(listen(server(), 0, '203.0.113.1')).rejects.toThrow();
  });
});
