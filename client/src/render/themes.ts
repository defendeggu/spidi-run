import type { ThemeId } from '@spidi/shared';

/** Sky, fog and light of a level (concept 7.4: per world). */
export interface Theme {
  sky: string;
  /** colour near the horizon (gradient of the sky dome) */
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
}

export const THEMES: Record<ThemeId, Theme> = {
  grey: { sky: '#8fd3ff', horizon: '#8fd3ff', fogNear: 60, fogFar: 180, hemiSky: '#dff4ff', hemiGround: '#7a6a55', hemi: 1.6, sun: '#fff4e0', sunIntensity: 2.2, sunDir: [12, 25, 8] },
  meadow: { sky: '#5fb4f5', horizon: '#c9ecff', fogNear: 70, fogFar: 230, hemiSky: '#e8f6ff', hemiGround: '#6f8f4c', hemi: 1.5, sun: '#fff1d6', sunIntensity: 2.4, sunDir: [14, 26, 10] },
  'meadow-sky': { sky: '#4aa3ee', horizon: '#e4f5ff', fogNear: 90, fogFar: 260, hemiSky: '#f2fbff', hemiGround: '#7d9a62', hemi: 1.7, sun: '#ffffff', sunIntensity: 2.3, sunDir: [10, 30, 6] },
  'meadow-evening': { sky: '#6b5fb0', horizon: '#ffb37a', fogNear: 50, fogFar: 170, hemiSky: '#ffd9b8', hemiGround: '#5a4a5a', hemi: 1.3, sun: '#ffc690', sunIntensity: 2.2, sunDir: [-18, 14, 6] },
};
