#!/usr/bin/env node
/**
 * Downloads the CC0 asset packs (Kenney) and extracts only the files the game uses into
 * client/public/cc0 (concept chapter 9). Run with `npm run assets`; the result is committed to the repo.
 *
 *   npm run assets                          download from kenney.nl
 *   npm run assets -- --from ../spidi-race  copy the same files from a Spidi Race checkout instead
 *                                           (both games use the same Kenney packs)
 *
 * Afterwards: node scripts/footprints.mjs (collision sizes of the models).
 */
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'client/public/cc0');

const KENNEY = [
  {
    name: 'Nature Kit',
    page: 'https://kenney.nl/assets/nature-kit',
    url: 'https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip',
    dir: 'Models/GLTF format/',
    out: 'nature',
    files: [
      'tree_oak.glb', 'tree_default.glb', 'tree_fat.glb', 'tree_pineRoundA.glb', 'tree_pineDefaultA.glb',
      'rock_largeA.glb', 'rock_largeB.glb', 'rock_tallA.glb', 'plant_bushLarge.glb',
      'mushroom_redGroup.glb', 'mushroom_tanGroup.glb', 'log.glb', 'log_large.glb', 'stump_round.glb', 'fence_simple.glb',
    ],
  },
];

const from = (() => {
  const i = process.argv.indexOf('--from');
  return i > 0 ? resolve(process.argv[i + 1], 'client/public/cc0') : null;
})();

async function download(url) {
  process.stdout.write(`  ↓ ${url}\n`);
  const res = await fetch(url, { headers: { 'user-agent': 'spidi-run-asset-fetcher' } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

function write(rel, data) {
  const p = join(OUT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, data);
}

rmSync(OUT, { recursive: true, force: true });
const credits = [
  '# Asset-Credits',
  '',
  'Alle Grafiken in diesem Ordner stehen unter **CC0 1.0 (Public Domain)** – https://creativecommons.org/publicdomain/zero/1.0/',
  'Sie wurden mit `npm run assets` (scripts/fetch-assets.mjs) geholt. Danke an die Urheber!',
  '',
];

for (const kit of KENNEY) {
  console.log(`Kenney ${kit.name}`);
  if (from) {
    for (const f of kit.files) {
      const src = join(from, kit.out, f);
      if (!existsSync(src)) throw new Error(`${src} fehlt`);
      mkdirSync(dirname(join(OUT, kit.out, f)), { recursive: true });
      copyFileSync(src, join(OUT, kit.out, f));
    }
  } else {
    const { unzipSync } = await import('fflate');
    const zip = unzipSync(await download(kit.url));
    for (const f of kit.files) {
      const data = zip[kit.dir + f];
      if (!data) throw new Error(`${f} fehlt in ${kit.name}`);
      write(`${kit.out}/${f}`, data);
    }
  }
  credits.push(`- **${kit.name}** von Kenney (www.kenney.nl), CC0 – ${kit.page} → \`${kit.out}/\``);
}

write('CREDITS.md', credits.join('\n') + '\n');
console.log(`Fertig: ${OUT}`);
