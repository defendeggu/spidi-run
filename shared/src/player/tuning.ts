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
  /** arcade steering: turning speed at full left/right on the ground (rad/s) */
  steerRate: number;
  /** arcade steering: share of steerRate in the air, while rolling and while diving (0..1) */
  steerAir: number;
  steerRoll: number;
  steerDive: number;
  /** arcade steering: pulling back walks backwards at this share of the speed (0..1) */
  reverseFactor: number;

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

  /** health in half hearts (concept 3.5): 3 hearts = 6 */
  maxHealth: number;
  /** a hit costs this many half hearts, a fall into the abyss as well */
  hitDamage: number;
  fallDamage: number;
  /** blinking after a hit: no further damage */
  invulnMs: number;
  /** knocked back after a hit: no control for hurtMs */
  hurtMs: number;
  knockback: number;
  knockbackUp: number;
  /** every this many coins heal half a heart */
  coinsPerHeal: number;

  /** attack (□): slash in front of Spidi */
  attackMs: number;
  attackCooldownMs: number;
  attackRange: number;
  attackRadius: number;
  /** hold the attack button this long and release: spin attack around Spidi */
  spinChargeMs: number;
  spinMs: number;
  spinRadius: number;
  /** speed factor while attacking / spinning / holding the shield */
  attackMoveFactor: number;
  spinMoveFactor: number;
  shieldMoveFactor: number;
  /** the shield (△ held) blocks attacks within this angle of the facing (degrees to each side) */
  shieldAngleDeg: number;
  /** bounce off an enemy after jumping on it (height in m; holding jump goes this high) */
  stompBounce: number;
  stompBounceMin: number;

  /** assist mode: health in half hearts, and the pace of enemies and boss (1 = normal) */
  assistMaxHealth: number;
  assistEnemyPace: number;
  /** bubble (assist mode after a fall, co-op to the partner): speed (m/s) within a shortest and longest flight */
  bubbleSpeed: number;
  bubbleMinMs: number;
  bubbleMaxMs: number;
  /** the bubble floats this high above both ends, and pops this high above the ground */
  bubbleRise: number;
  bubbleDrop: number;
  /** co-op: no bubble to a partner closer than this */
  bubblePartnerMin: number;
}

/**
 * Feel values of the enemies and the boss (concept 3.7). Speeds in m/s, times in ms.
 */
export interface EnemyTuning {
  wacklerSpeed: number;
  /** wackler and stachler run towards Spidi when he is this close */
  chaseRange: number;
  chaseSpeed: number;
  huepferWaitMs: number;
  huepferAirMs: number;
  huepferRange: number;
  /** a hüpfer never jumps further than this from its home */
  huepferLeash: number;
  schuetzeRange: number;
  schuetzeFireMs: number;
  projectileSpeed: number;
  projectileLifeMs: number;
  /** after a hit with the sword: stunned */
  stunMs: number;

  /** König Wackler: walking speed per phase (index 0 = phase 1), time between slams */
  bossSpeed: [number, number, number];
  bossWalkMs: [number, number, number];
  bossWindupMs: number;
  bossJumpMs: number;
  /** after a slam: sits dazed, now a ground pound on the head counts */
  bossDizzyMs: [number, number, number];
  bossHitMs: number;
  /** Bagger: takes aim, then charges (speed per phase) */
  diggerAimMs: number;
  diggerChargeSpeed: [number, number, number];
  shockwaveSpeed: number;
  shockwaveWidth: number;
  shockwaveHeight: number;
}

export const DEFAULT_ENEMY_TUNING: Readonly<EnemyTuning> = Object.freeze({
  wacklerSpeed: 1.4,
  chaseRange: 5,
  chaseSpeed: 2.6,
  huepferWaitMs: 1100,
  huepferAirMs: 650,
  huepferRange: 9,
  huepferLeash: 5,
  schuetzeRange: 16,
  schuetzeFireMs: 2200,
  projectileSpeed: 7,
  projectileLifeMs: 3500,
  stunMs: 1200,

  bossSpeed: [2.2, 2.8, 3.4],
  bossWalkMs: [3200, 2600, 2000],
  bossWindupMs: 700,
  bossJumpMs: 1000,
  bossDizzyMs: [3500, 3000, 2600],
  bossHitMs: 1400,
  diggerAimMs: 900,
  diggerChargeSpeed: [9, 11, 13],
  shockwaveSpeed: 7,
  shockwaveWidth: 0.7,
  shockwaveHeight: 0.6,
}) as Readonly<EnemyTuning>;

export const enemyTuningDefaults = (): EnemyTuning => structuredClone(DEFAULT_ENEMY_TUNING) as EnemyTuning;

export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  walkSpeed: 4,
  runSpeed: 8,
  walkStick: 0.6,
  accel: 40,
  brake: 60,
  turnRate: 14,
  steerRate: 2.4,
  steerAir: 0.7,
  steerRoll: 0.4,
  steerDive: 0.25,
  reverseFactor: 0.5,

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

  maxHealth: 6,
  hitDamage: 2,
  fallDamage: 2,
  invulnMs: 1500,
  hurtMs: 450,
  knockback: 6,
  knockbackUp: 6,
  coinsPerHeal: 10,

  attackMs: 260,
  attackCooldownMs: 120,
  attackRange: 0.9,
  attackRadius: 0.8,
  spinChargeMs: 450,
  spinMs: 500,
  spinRadius: 1.9,
  attackMoveFactor: 0.6,
  spinMoveFactor: 0.5,
  shieldMoveFactor: 0.45,
  shieldAngleDeg: 70,
  stompBounce: 2.4,
  stompBounceMin: 1.2,

  assistMaxHealth: 12,
  assistEnemyPace: 0.6,
  bubbleSpeed: 14,
  bubbleMinMs: 1200,
  bubbleMaxMs: 2600,
  bubbleRise: 2,
  bubbleDrop: 0.4,
  bubblePartnerMin: 3,
});

/** Enemies and boss at `pace` times their speed: everything moves slower and every pause lasts longer. */
export function pacedEnemies(e: EnemyTuning, pace: number): EnemyTuning {
  const three = (a: [number, number, number], f: number): [number, number, number] => [a[0] * f, a[1] * f, a[2] * f];
  return {
    ...e,
    wacklerSpeed: e.wacklerSpeed * pace,
    chaseSpeed: e.chaseSpeed * pace,
    huepferWaitMs: e.huepferWaitMs / pace,
    huepferAirMs: e.huepferAirMs / pace,
    schuetzeFireMs: e.schuetzeFireMs / pace,
    projectileSpeed: e.projectileSpeed * pace,
    projectileLifeMs: e.projectileLifeMs / pace,
    stunMs: e.stunMs / pace,
    bossSpeed: three(e.bossSpeed, pace),
    bossWalkMs: three(e.bossWalkMs, 1 / pace),
    bossWindupMs: e.bossWindupMs / pace,
    bossJumpMs: e.bossJumpMs / pace,
    bossDizzyMs: three(e.bossDizzyMs, 1 / pace),
    diggerAimMs: e.diggerAimMs / pace,
    diggerChargeSpeed: three(e.diggerChargeSpeed, pace),
    shockwaveSpeed: e.shockwaveSpeed * pace,
  };
}

export const tuningDefaults = (): Tuning => ({ ...DEFAULT_TUNING });

/** Sliders of the debug overlay. */
export const TUNING_SLIDERS: { key: keyof Tuning; label: string; min: number; max: number; step: number }[] = [
  { key: 'walkSpeed', label: 'Lauftempo', min: 1, max: 10, step: 0.5 },
  { key: 'runSpeed', label: 'Renntempo', min: 3, max: 16, step: 0.5 },
  { key: 'accel', label: 'Beschleunigung', min: 5, max: 120, step: 5 },
  { key: 'brake', label: 'Bremsen', min: 5, max: 150, step: 5 },
  { key: 'steerRate', label: 'Lenken rad/s', min: 0.5, max: 10, step: 0.1 },
  { key: 'steerAir', label: 'Lenken Luft', min: 0, max: 1, step: 0.05 },
  { key: 'reverseFactor', label: 'Rückwärts', min: 0, max: 1, step: 0.05 },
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
  { key: 'invulnMs', label: 'Unverwundbar ms', min: 0, max: 4000, step: 100 },
  { key: 'attackRange', label: 'Schlag Reichweite', min: 0.3, max: 2.5, step: 0.1 },
  { key: 'spinChargeMs', label: 'Wirbel laden ms', min: 100, max: 1500, step: 50 },
  { key: 'spinRadius', label: 'Wirbel Radius', min: 0.5, max: 4, step: 0.1 },
  { key: 'stompBounce', label: 'Abprallen m', min: 0.5, max: 5, step: 0.1 },
  { key: 'assistEnemyPace', label: 'Hilfe: Gegnertempo', min: 0.2, max: 1, step: 0.05 },
  { key: 'bubbleSpeed', label: 'Blase m/s', min: 4, max: 40, step: 1 },
];

/** Sliders of the debug overlay for the enemies (single numbers only). */
export const ENEMY_SLIDERS: { key: keyof EnemyTuning; label: string; min: number; max: number; step: number }[] = [
  { key: 'diggerAimMs', label: 'Bagger zielt ms', min: 200, max: 3000, step: 50 },
  { key: 'wacklerSpeed', label: 'Wackler m/s', min: 0.2, max: 6, step: 0.1 },
  { key: 'chaseSpeed', label: 'Verfolgen m/s', min: 0.2, max: 8, step: 0.1 },
  { key: 'huepferWaitMs', label: 'Hüpfer Pause ms', min: 200, max: 4000, step: 100 },
  { key: 'schuetzeFireMs', label: 'Schütze Takt ms', min: 400, max: 6000, step: 100 },
  { key: 'projectileSpeed', label: 'Geschoss m/s', min: 1, max: 20, step: 0.5 },
  { key: 'shockwaveSpeed', label: 'Schockwelle m/s', min: 1, max: 20, step: 0.5 },
];
