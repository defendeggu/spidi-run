import { HELMET_COLORS, SkierModel } from '../skier/skierModel';
import { BALL, COW, MARMOT, ROBOT, SNOWMAN } from './friends';
import type { Figure } from './motion';
import { ToonFigure } from './toon';

/** The figures to choose from; Spidi is the red ball in all Spidi games. The ids are stored in profiles and stay. (`make` gets the number of the player: the second skier wears another colour; and the colour of the profile). They only differ in looks: size, speed and jumps are the same for all. */
export const FIGURES = [
  { id: 'ball', name: 'Spidi', about: 'rote Kugel mit Antenne', make: (_player = 0, _color = ''): Figure => new ToonFigure(BALL) },
  { id: 'marmot', name: 'Murmeli', about: 'Murmeltier mit Schal', make: (_player = 0, _color = ''): Figure => new ToonFigure(MARMOT) },
  { id: 'cow', name: 'Lotti', about: 'Alpkuh mit Glocke', make: (_player = 0, _color = ''): Figure => new ToonFigure(COW) },
  { id: 'robot', name: 'Blechbert', about: 'Roboter aus Blech', make: (_player = 0, _color = ''): Figure => new ToonFigure(ROBOT) },
  { id: 'snowman', name: 'Flöckli', about: 'Schneemann mit Hut', make: (_player = 0, _color = ''): Figure => new ToonFigure(SNOWMAN) },
  { id: 'skier', name: 'Cheesy', about: 'Skirennfahrer im Käse-Dress', make: (player = 0, color = HELMET_COLORS[player]): Figure => new SkierModel(color, player + 1) },
] as const;

export type FigureId = (typeof FIGURES)[number]['id'];

/** The figure with this id; the first one if a stored choice no longer exists. */
export const figureById = (id: string) => FIGURES.find((f) => f.id === id) ?? FIGURES[0];
