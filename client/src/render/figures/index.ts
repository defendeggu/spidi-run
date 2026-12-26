import { SpidiModel } from '../spidi';
import { BALL, COW, MARMOT, ROBOT, SNOWMAN } from './friends';
import type { Figure } from './motion';
import { ToonFigure } from './toon';

/** The figures to choose from. They only differ in looks: size, speed and jumps are the same for all. */
export const FIGURES = [
  { id: 'skier', name: 'Spidi', about: 'Skirennfahrer im Käse-Dress', make: (): Figure => new SpidiModel() },
  { id: 'marmot', name: 'Murmeli', about: 'Murmeltier mit Schal', make: (): Figure => new ToonFigure(MARMOT) },
  { id: 'cow', name: 'Lotti', about: 'Alpkuh mit Glocke', make: (): Figure => new ToonFigure(COW) },
  { id: 'robot', name: 'Blechbert', about: 'Roboter aus Blech', make: (): Figure => new ToonFigure(ROBOT) },
  { id: 'snowman', name: 'Flöckli', about: 'Schneemann mit Hut', make: (): Figure => new ToonFigure(SNOWMAN) },
  { id: 'ball', name: 'Kugel', about: 'der allererste Spidi', make: (): Figure => new ToonFigure(BALL) },
] as const;

export type FigureId = (typeof FIGURES)[number]['id'];

/** The figure with this id; the first one if a stored choice no longer exists. */
export const figureById = (id: string) => FIGURES.find((f) => f.id === id) ?? FIGURES[0];
