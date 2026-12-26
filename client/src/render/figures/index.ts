import { SPIDI_COLORS, SpidiModel } from '../spidi';
import { BALL, COW, MARMOT, ROBOT, SNOWMAN } from './friends';
import type { Figure } from './motion';
import { ToonFigure } from './toon';

/** The figures to choose from (`make` gets the number of the player: the second skier wears another colour; and the colour of the profile). They only differ in looks: size, speed and jumps are the same for all. */
export const FIGURES = [
  { id: 'skier', name: 'Spidi', about: 'Skirennfahrer im Käse-Dress', make: (player = 0, color = SPIDI_COLORS[player]): Figure => new SpidiModel(color, player + 1) },
  { id: 'marmot', name: 'Murmeli', about: 'Murmeltier mit Schal', make: (_player = 0, _color = ''): Figure => new ToonFigure(MARMOT) },
  { id: 'cow', name: 'Lotti', about: 'Alpkuh mit Glocke', make: (_player = 0, _color = ''): Figure => new ToonFigure(COW) },
  { id: 'robot', name: 'Blechbert', about: 'Roboter aus Blech', make: (_player = 0, _color = ''): Figure => new ToonFigure(ROBOT) },
  { id: 'snowman', name: 'Flöckli', about: 'Schneemann mit Hut', make: (_player = 0, _color = ''): Figure => new ToonFigure(SNOWMAN) },
  { id: 'ball', name: 'Kugel', about: 'der allererste Spidi', make: (_player = 0, _color = ''): Figure => new ToonFigure(BALL) },
] as const;

export type FigureId = (typeof FIGURES)[number]['id'];

/** The figure with this id; the first one if a stored choice no longer exists. */
export const figureById = (id: string) => FIGURES.find((f) => f.id === id) ?? FIGURES[0];
