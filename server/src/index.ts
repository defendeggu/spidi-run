import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { DEFAULT_PORT, EXTRAS, hubFacts } from '@spidi/shared';
import { version } from '../package.json';
import { createApp } from './app';
import { updateOptions } from './kit/updateServer';
import { linkConfig, SpidiLink } from './spidiLink';

const PORT = Number(process.env.PORT) || DEFAULT_PORT;
const dataDir = resolve(process.env.DATA_DIR ?? join(process.cwd(), 'data'));
const { server, leaderboard, profiles, connect } = createApp({
  staticDir: resolve(process.env.STATIC_DIR ?? join(process.cwd(), 'client/dist')),
  dataDir,
  update: updateOptions(process.env),
});

// Spidi Hub: here only, so the apps (which start createApp themselves) never get it
const hub = linkConfig(process.env);
if (hub) {
  const link = new SpidiLink({
    ...hub, game: 'run', version, file: join(dataDir, 'spidi-link.json'),
    items: Object.fromEntries(Object.entries(EXTRAS).map(([id, x]) => [id, x.slot])),
    profiles: () => profiles.list().map((p) => ({ id: p.id, name: p.name, facts: hubFacts(p) })),
  });
  connect(link);
  link.start();
}

// pending changes must not get lost when the container stops
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    leaderboard.flushSync();
    profiles.flushSync();
    process.exit(0);
  });
}

server.listen(PORT, () => {
  console.log(`Spidi Run Server läuft auf Port ${PORT}`);
  if (process.env.IN_DOCKER) {
    console.log('  im LAN: http://<IP-dieses-Rechners>:<veröffentlichter Port>');
    return;
  }
  for (const list of Object.values(networkInterfaces()))
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) console.log(`  im LAN: http://${i.address}:${PORT}`);
});
