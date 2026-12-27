import type { ThemeId } from '@spidi/shared';

/** Sky, fog and light of a level (concept 7.4: per world). */
export interface Theme {
  sky: string;
  /** colour near the horizon; also the fog */
  horizon: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunIntensity: number;
  /** sun direction (from the focus point) */
  sunDir: [number, number, number];
  /** share of the sky covered with clouds (0..1) */
  clouds: number;
  /** strength of the light reflected from the sky */
  ambient: number;
  /** trees on the hills: share of firs (0..1) */
  firs: number;
}

const day = { hemiSky: '#cfe8ff', hemiGround: '#7d8a4e', hemi: 0.95, sun: '#ffefcf', sunIntensity: 3.1, clouds: 0.5, ambient: 0.65, firs: 0.45 };

export const THEMES: Record<ThemeId, Theme> = {
  grey: { ...day, sky: '#4c9be6', horizon: '#c4e2f5', fogNear: 60, fogFar: 220, sunDir: [16, 26, 11] },
  meadow: { ...day, sky: '#2f86e0', horizon: '#c3e3f7', fogNear: 70, fogFar: 330, sunDir: [18, 25, 13] },
  'meadow-sky': { ...day, sky: '#2577d6', horizon: '#d3ebfa', fogNear: 90, fogFar: 360, sunDir: [12, 29, 9], clouds: 0.62 },
  'meadow-evening': { sky: '#43508f', horizon: '#ffbe8c', fogNear: 60, fogFar: 260, hemiSky: '#b3a3d6', hemiGround: '#6e5a4c', hemi: 1.0, sun: '#ffb066', sunIntensity: 3.2, sunDir: [-20, 12, 9], clouds: 0.55, ambient: 0.7, firs: 0.6 },
  alp: { ...day, sky: '#2b80dc', horizon: '#c9e6f8', fogNear: 60, fogFar: 330, sunDir: [20, 24, 8], clouds: 0.45, firs: 0.5 },
  burg: { ...day, sky: '#3a86d8', horizon: '#ffe3bd', fogNear: 70, fogFar: 330, sun: '#ffdf9e', sunIntensity: 3.3, sunDir: [-17, 22, 15], clouds: 0.48, firs: 0.5 },
  stadt: { ...day, sky: '#2f86e0', horizon: '#d6e8f2', fogNear: 80, fogFar: 340, sunDir: [15, 26, 14], clouds: 0.5 },
  baustelle: { ...day, sky: '#4a8fd8', horizon: '#f3dcb8', fogNear: 80, fogFar: 340, sun: '#ffdca0', sunIntensity: 3.3, sunDir: [18, 21, 12], clouds: 0.55 },
  hafen: { ...day, sky: '#3a86cf', horizon: '#ffe0c0', fogNear: 90, fogFar: 360, sun: '#ffd9a0', sunIntensity: 3.2, sunDir: [-19, 20, 12], clouds: 0.5 },
  tobel: { sky: '#3f7fc0', horizon: '#f6dcae', fogNear: 35, fogFar: 230, hemiSky: '#b9d3e8', hemiGround: '#6f7440', hemi: 1.0, sun: '#ffd08a', sunIntensity: 3.3, sunDir: [-20, 19, -7], clouds: 0.4, ambient: 0.65, firs: 0.8 },
};
