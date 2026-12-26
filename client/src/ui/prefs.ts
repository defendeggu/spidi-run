/** graphics: 'auto' = low on phones and tablets, high elsewhere */
export type GraphicsLevel = 'auto' | 'high' | 'low';

export interface Prefs {
  name: string;
  graphics: GraphicsLevel;
  /** volume 0 (off) .. 1 */
  volume: number;
  /** camera: pitch inverted, speed factor of stick / keys / mouse */
  invertY: boolean;
  camSpeed: number;
  /** gamepad stick dead zone (0..0.5) */
  deadZone: number;
  /** 'arcade': forward runs straight, left/right steer (like a racing game); 'camera': stick relative to the camera */
  steering: Steering;
  /** ids of the chosen figures (render/figures) of player 1 and of the partner in split screen */
  figure: string;
  figure2: string;
  /** assist mode: 6 hearts, bubble, slower enemies, arrow to the goal */
  assist: boolean;
  assist2: boolean;
  /** name of the two in the leaderboard */
  team: string;
}

/** Keys of a player's own settings. */
export const FIGURE_KEY = ['figure', 'figure2'] as const;
export const ASSIST_KEY = ['assist', 'assist2'] as const;

export type Steering = 'arcade' | 'camera';

export const VOLUMES = [
  { v: 0, label: 'Aus' },
  { v: 0.25, label: 'Leise' },
  { v: 0.6, label: 'Normal' },
  { v: 1, label: 'Laut' },
];

const KEY = 'spidi-run-prefs';

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({ name: 'Spieler 1', graphics: 'auto', volume: 0.6, invertY: false, camSpeed: 1, deadZone: 0.15, steering: 'arcade', figure: 'skier', figure2: 'marmot', assist: false, assist2: false, team: 'Team Spidi' });

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULT_PREFS };
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}
