/** graphics: 'auto' = low on phones and tablets, high elsewhere */
export type GraphicsLevel = 'auto' | 'high' | 'low';

export interface Prefs {
  name: string;
  graphics: GraphicsLevel;
  /** camera: pitch inverted, speed factor of stick / keys / mouse */
  invertY: boolean;
  camSpeed: number;
  /** gamepad stick dead zone (0..0.5) */
  deadZone: number;
  /** 'arcade': forward runs straight, left/right steer (like a racing game); 'camera': stick relative to the camera */
  steering: Steering;
  /** id of the chosen figure (render/figures) */
  figure: string;
}

export type Steering = 'arcade' | 'camera';

const KEY = 'spidi-run-prefs';

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({ name: 'Spieler 1', graphics: 'auto', invertY: false, camSpeed: 1, deadZone: 0.15, steering: 'arcade', figure: 'skier' });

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
