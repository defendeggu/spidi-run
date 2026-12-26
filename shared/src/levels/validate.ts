import { isBlockKind, isDecorModel } from '../blocks';
import { entitiesOf, totalCoins, type LevelDef, type StarId, type V3 } from '../levelSchema';
import { RED_COINS, COIN_STAR } from '../sim/sim';
import { buildingPlan } from '../city/buildingPlans';
import { buildingBounds } from '../city/buildingShapes';
import { blockBounds, groundAt, levelSurfaces, type Bounds } from './geometry';

/** longest sign text that still fits on the board */
export const SIGN_MAX = 90;

/**
 * Checks a level (concept chapter 8): known blocks and models, unique ids, spawn on solid ground,
 * no overlapping solid blocks, and the collectibles a world level needs. Returns the problems in
 * German (shown by the tests); an empty list means the level is fine.
 */
export function validateLevel(level: LevelDef): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(`${level.id}: ${msg}`);
  const finite = (p: readonly number[], what: string) => {
    if (!p.every(Number.isFinite)) err(`${what}: ungültige Koordinate ${p.join(', ')}`);
  };

  if (!/^[a-z0-9-]{1,32}$/.test(level.id)) err('ID nur aus a–z, 0–9 und „-“');
  if (!level.name.trim()) err('Name fehlt');

  // ---- blocks
  const boxes: { b: Bounds; i: number }[] = [];
  (level.blocks ?? []).forEach((pl, i) => {
    const [kind, x, y, z, rot, size] = pl;
    if (!isBlockKind(kind)) {
      err(`Baustein ${i}: unbekannt „${kind}“`);
      return;
    }
    finite([x, y, z], `Baustein ${i}`);
    if (rot !== undefined && ![0, 1, 2, 3].includes(rot)) err(`Baustein ${i}: Drehung ${rot} (0–3)`);
    if (size && [size.w, size.h, size.d].some((s) => s !== undefined && !(s > 0))) err(`Baustein ${i}: Grösse muss positiv sein`);
    boxes.push({ b: blockBounds(pl), i });
  });
  const EPS = 1e-6;
  for (let a = 0; a < boxes.length; a++) {
    for (let c = a + 1; c < boxes.length; c++) {
      const p = boxes[a].b, q = boxes[c].b;
      const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
      const oy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
      const oz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0);
      if (ox > EPS && oy > EPS && oz > EPS) err(`Bausteine ${boxes[a].i} und ${boxes[c].i} überlappen`);
    }
  }

  // ---- entities
  const all = level.entities ?? [];
  for (const e of all) {
    if ('at' in e) {
      finite(e.at, e.type);
      if (e.at[1] < level.killY) err(`${e.type} bei ${e.at.join(', ')} liegt unter killY`);
    }
  }
  for (const d of entitiesOf(level, 'decor')) if (!isDecorModel(d.model)) err(`Deko-Modell unbekannt: ${d.model}`);
  for (const s of entitiesOf(level, 'sign')) if (s.text.length > SIGN_MAX) err(`Schild zu lang: „${s.text.slice(0, 30)}…“`);
  for (const p of entitiesOf(level, 'platform')) {
    if (p.path.length < 2) err('bewegliche Plattform braucht mindestens 2 Punkte');
    if (!(p.speed > 0)) err('bewegliche Plattform braucht ein Tempo');
  }
  for (const e of entitiesOf(level, 'enemy')) {
    if ((e.kind === 'wackler' || e.kind === 'stachler') && (e.path?.length ?? 0) < 2) err(`${e.kind} bei ${e.at.join(', ')} braucht einen Weg (path)`);
  }
  const plots: { b: Bounds; model: string }[] = [];
  for (const e of entitiesOf(level, 'building')) {
    if (!buildingPlan(e.model)) {
      err(`Gebäude unbekannt: ${e.model}`);
      continue;
    }
    if (e.rot !== undefined && ![0, 1, 2, 3].includes(e.rot)) err(`Gebäude ${e.model}: Drehung ${e.rot} (0–3)`);
    const b = buildingBounds(e);
    for (const o of plots) if (Math.min(b.x1, o.b.x1) - Math.max(b.x0, o.b.x0) > EPS && Math.min(b.z1, o.b.z1) - Math.max(b.z0, o.b.z0) > EPS) err(`Gebäude ${o.model} und ${e.model} überlappen`);
    plots.push({ b, model: e.model });
  }
  for (const w of entitiesOf(level, 'walker')) {
    w.path.forEach((p) => finite(p, 'Passant'));
    if (w.path.length < (w.kind === 'sitter' ? 1 : 2)) err(`Passant (${w.kind}) braucht einen Weg (path)`);
    const n = w.loop ? w.path.length : w.path.length - 1;
    for (let i = 0; i < n; i++) {
      const a = w.path[i], c = w.path[(i + 1) % w.path.length], steps = Math.ceil(Math.hypot(c[0] - a[0], c[2] - a[2]) * 2);
      const hit = plots.find(({ b }) => Array.from({ length: steps + 1 }, (_, k) => k / Math.max(1, steps)).some((f) => {
        const x = a[0] + (c[0] - a[0]) * f, z = a[2] + (c[2] - a[2]) * f;
        return x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
      }));
      if (hit) err(`Passant (${w.kind}) läuft durch ${hit.model}`);
    }
  }
  const stars = entitiesOf(level, 'star').map((s) => s.id);
  const seen = new Set<StarId>();
  for (const s of stars) {
    if (seen.has(s)) err(`Stern „${s}“ doppelt`);
    seen.add(s);
  }
  if (stars.includes('coins')) err('Der Münzstern wird nicht platziert: er kommt bei 100 Münzen von selbst');

  if (level.kind === 'level') {
    const coins = totalCoins(level);
    if (coins < COIN_STAR) err(`nur ${coins} Münzen, mindestens ${COIN_STAR} nötig`);
    const red = entitiesOf(level, 'redcoin').length;
    if (red !== RED_COINS) err(`${red} rote Münzen, genau ${RED_COINS} nötig`);
    for (const id of ['goal', 'red', 'secret'] as StarId[]) if (!stars.includes(id)) err(`Stern „${id}“ fehlt`);
    if (stars.includes('boss')) err('Bossstern nur in Bosslevels');
    if (!level.par) err('Medaillenzeiten (par) fehlen');
  } else if (level.kind === 'boss') {
    if (entitiesOf(level, 'boss').length !== 1) err('ein Bosslevel braucht genau einen Boss');
    if (!stars.includes('boss')) err('Stern „boss“ fehlt');
    if (stars.includes('goal')) err('ein Bosslevel endet mit dem Bossstern, nicht mit „goal“');
  }

  const portals = entitiesOf(level, 'portal');
  if ((level.kind === 'hub') !== portals.length > 0) err('Portale gehören in den Burghof, und nur dorthin');

  // ---- spawn and abyss
  // unknown blocks and models are reported above; the geometry is built without them
  const known = { ...level, blocks: (level.blocks ?? []).filter((b) => isBlockKind(b[0])), entities: all.filter((e) => (e.type !== 'decor' || isDecorModel(e.model)) && (e.type !== 'building' || !!buildingPlan(e.model))) };
  const surfaces = levelSurfaces(known);
  const [sx, sy, sz] = level.spawn;
  const g = groundAt(surfaces, sx, sz, sy + 0.05);
  if (g === null || sy - g > 0.3) err(`Start ${level.spawn.join(', ')} steht nicht auf festem Boden`);
  const lowest = Math.min(...surfaces.map((s) => s.y));
  if (surfaces.length && level.killY > lowest - 1) err(`killY ${level.killY} liegt nicht unter dem tiefsten Boden (${lowest})`);
  return errors;
}

/** A position for messages. */
export const fmt = (p: V3) => p.map((v) => Math.round(v * 10) / 10).join(', ');
