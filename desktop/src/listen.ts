import type { Server } from 'node:http';

/** How many ports after the usual one are tried before any free one is taken. */
const NEXT_PORTS = 10;

/**
 * Listens on the usual port, or on the next free one if it is taken (e.g. by the Docker container).
 * Always in the same order: the browser storage with settings and profiles belongs to the port.
 */
export function listen(server: Server, port: number, host = '0.0.0.0'): Promise<number> {
  const attempts = [...Array.from({ length: NEXT_PORTS + 1 }, (_, i) => port + i), 0];
  return new Promise((resolve, reject) => {
    const next = () => server.listen(attempts.shift(), host);
    const onError = (err: NodeJS.ErrnoException) => {
      // EACCES: Windows reserves port ranges for Hyper-V
      if ((err.code === 'EADDRINUSE' || err.code === 'EACCES') && attempts.length) return void next();
      reject(err);
    };
    server.on('error', onError);
    server.once('listening', () => {
      server.off('error', onError);
      resolve((server.address() as { port: number }).port);
    });
    next();
  });
}
