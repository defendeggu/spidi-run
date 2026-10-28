/**
 * All feel values of Spidi's movement (concept chapter 3.3). The simulation reads them from a Tuning
 * object; the debug overlay (`?debug=1`) edits a copy live. Times in milliseconds, distances in metres.
 */
export interface Tuning {
  /** speed at a light stick deflection / full deflection (m/s) */
  walkSpeed: number;
  runSpeed: number;
  /** stick deflection up to which Spidi walks; above it the speed rises to runSpeed */
  walkStick: number;
  /** m/s² */
  accel: number;
  brake: number;
  /** how fast Spidi turns towards the stick direction on the ground (rad/s) */
  turnRate: number;

  /** held jump: first, second and third jump of a chain (m) */
  jumpHeight: number;
  doubleJumpHeight: number;
  tripleJumpHeight: number;
  /** height of a short tap (the jump is cut when the button is released) */
  jumpHeightMin: number;
  /** m/s² while rising / falling */
  gravityUp: number;
  gravityDown: number;
  maxFallSpeed: number;
  /** share of the ground acceleration available in the air (0..1) */
  airControl: number;
  coyoteMs: number;
  jumpBufferMs: number;
  /** the next jump of a chain must start this soon after landing */
  chainWindowMs: number;
  /** the triple jump needs at least this horizontal speed (m/s) */
  tripleMinSpeed: number;

  /** character controller */
  stepHeight: number;
  maxSlopeDeg: number;

  /** ground pound: hang in the air, then drop; stuck on the ground for a moment after impact */
  poundHangMs: number;
  poundSpeed: number;
  poundRecoverMs: number;

  /** roll on the ground */
  rollSpeed: number;
  rollMs: number;
  /** dive in the air: horizontal speed and upward kick */
  diveSpeed: number;
  diveUp: number;
  /** slide after a dive landing / roll end */
  landMs: number;
}

export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  walkSpeed: 4,
  runSpeed: 8,
  walkStick: 0.6,
  accel: 40,
  brake: 60,
  turnRate: 14,

  jumpHeight: 2.2,
  doubleJumpHeight: 2.8,
  tripleJumpHeight: 3.6,
  jumpHeightMin: 1.0,
  gravityUp: 30,
  gravityDown: 48,
  maxFallSpeed: 25,
  airControl: 0.6,
  coyoteMs: 100,
  jumpBufferMs: 120,
  chainWindowMs: 200,
  tripleMinSpeed: 3,

  stepHeight: 0.35,
  maxSlopeDeg: 45,

  poundHangMs: 200,
  poundSpeed: 25,
  poundRecoverMs: 250,

  rollSpeed: 11,
  rollMs: 350,
  diveSpeed: 11,
  diveUp: 5,
  landMs: 120,
});

export const tuningDefaults = (): Tuning => ({ ...DEFAULT_TUNING });

/** Sliders of the debug overlay. */
export const TUNING_SLIDERS: { key: keyof Tuning; label: string; min: number; max: number; step: number }[] = [
  { key: 'walkSpeed', label: 'Lauftempo', min: 1, max: 10, step: 0.5 },
  { key: 'runSpeed', label: 'Renntempo', min: 3, max: 16, step: 0.5 },
  { key: 'accel', label: 'Beschleunigung', min: 5, max: 120, step: 5 },
  { key: 'brake', label: 'Bremsen', min: 5, max: 150, step: 5 },
  { key: 'jumpHeight', label: 'Sprunghöhe', min: 0.5, max: 5, step: 0.1 },
  { key: 'doubleJumpHeight', label: 'Doppelsprung', min: 0.5, max: 6, step: 0.1 },
  { key: 'tripleJumpHeight', label: 'Dreifachsprung', min: 0.5, max: 8, step: 0.1 },
  { key: 'jumpHeightMin', label: 'Sprung kurz', min: 0.2, max: 3, step: 0.1 },
  { key: 'gravityUp', label: 'Gravitation ↑', min: 5, max: 80, step: 1 },
  { key: 'gravityDown', label: 'Gravitation ↓', min: 5, max: 120, step: 1 },
  { key: 'maxFallSpeed', label: 'Max. Fallen', min: 5, max: 50, step: 1 },
  { key: 'airControl', label: 'Luftkontrolle', min: 0, max: 1, step: 0.05 },
  { key: 'coyoteMs', label: 'Coyote Time ms', min: 0, max: 300, step: 10 },
  { key: 'jumpBufferMs', label: 'Sprungpuffer ms', min: 0, max: 300, step: 10 },
  { key: 'chainWindowMs', label: 'Sprungkette ms', min: 0, max: 500, step: 10 },
  { key: 'poundSpeed', label: 'Stampfen m/s', min: 5, max: 50, step: 1 },
  { key: 'rollSpeed', label: 'Rolle m/s', min: 3, max: 20, step: 0.5 },
  { key: 'diveSpeed', label: 'Hechtsprung m/s', min: 3, max: 20, step: 0.5 },
];
