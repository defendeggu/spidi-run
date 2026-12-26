import type { LevelDef, WorldId } from '../levelSchema';
import { HUB } from './hub';
import { CITY_SAMPLE } from './citySample';
import { TEST_LEVEL } from './testLevel';
import W1_L1 from './w1-l1-inselsprung';
import W1_L2 from './w1-l2-brueckenweg';
import W1_L3 from './w1-l3-wolkenturm';
import W1_L4 from './w1-l4-alpweg';
import W1_L5 from './w1-l5-bachtobel';
import W1_BOSS from './w1-boss-koenig';

/** A world: its levels in playing order (the boss level last). */
export interface WorldDef {
  id: WorldId;
  name: string;
  levels: LevelDef[];
  /** stars needed to open each level */
  need: number[];
}

export const WORLDS: WorldDef[] = [{ id: 'wiese', name: 'Klötzchen-Wiese', levels: [W1_L4, W1_L1, W1_L5, W1_L2, W1_L3, W1_BOSS], need: [0, 1, 2, 3, 4, 7] }];

/** Every level by id, including the grey test level, the sample street and the Burghof. */
export const LEVELS: Record<string, LevelDef> = Object.fromEntries([TEST_LEVEL, CITY_SAMPLE, HUB, ...WORLDS.flatMap((w) => w.levels)].map((l) => [l.id, l]));

export const levelById = (id: string): LevelDef | undefined => (Object.hasOwn(LEVELS, id) ? LEVELS[id] : undefined);
