export type GamePhase = 'splash' | 'intro' | 'playing' | 'victory' | 'defeat';

export type QueuedActionKind = 'interrupt' | 'shield' | 'dodge' | 'heal';

export type HeroState =
  | 'idle'
  | 'move'
  | 'attack'
  | 'dodge'
  | 'shield'
  | 'interrupt'
  | 'hit';

export type BossState =
  | 'idle'
  | 'chase'
  | 'windup'
  | 'detonate'
  | 'stagger'
  | 'dead';

export type FormationRole = 'front' | 'flank' | 'back';

export interface Vec2 {
  x: number;
  y: number;
}

export interface EntityBase {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface Hero extends EntityBase {
  state: HeroState;
  stateTimer: number;
  moveTarget: Vec2 | null;
  dodgeDir: Vec2;
  iFrames: number;
  shieldActive: number;
  attackCooldown: number;
  healCharges: number;
  facing: number;
}

export interface Companion extends EntityBase {
  role: FormationRole;
  attackCooldown: number;
  animPhase: number;
}

export interface Imp extends EntityBase {
  hopPhase: number;
  lungeCooldown: number;
}

export interface Boss extends EntityBase {
  state: BossState;
  windupTimer: number;
  windupTotal: number;
  ringProgress: number;
  staggerTimer: number;
  vulnerable: boolean;
  stompPhase: number;
  interrupted: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'dust' | 'heal' | 'magma' | 'slash';
  hue: number;
  size: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  hue: number;
  scale: number;
}

export interface RunStats {
  windUpsRead: number;
  interrupts: number;
  dodges: number;
  blocks: number;
  damageTaken: number;
  healsUsed: number;
}

export interface QueuedAction {
  kind: QueuedActionKind;
  dodgeDir: Vec2 | null;
}

export interface SimState {
  phase: GamePhase;
  paused: boolean;
  elapsed: number;
  introTimer: number;
  hero: Hero;
  companions: Companion[];
  boss: Boss;
  imps: Imp[];
  queued: QueuedAction | null;
  dodgeAim: Vec2 | null;
  stats: RunStats;
  particles: Particle[];
  floatTexts: FloatText[];
  hitstop: number;
  screenShake: number;
  nextWindupAt: number;
  magmaBurstTimer: number;
  pendingExecuteQueue: boolean;
  version: string;
}

export const VERSION = 'v0.1.0-rwu';

/** Logical arena coordinates (16:9). */
export const ARENA = { w: 960, h: 540, groundY: 380, pad: 48 };

export const COMBAT = {
  heroHp: 160,
  heroHealAmount: 55,
  heroHealCharges: 4,
  bossHp: 900,
  impHp: 110,
};

export const TIMING = {
  firstWindupAt: 4.75,
  windupDuration: 2.4,
  windupRepeatInterval: 7.5,
  introBanner: 1.2,
  staggerDuration: 2.5,
  hitstopHeavyMs: 0.055,
};

export const MAGMA_SLAM_RADIUS = 118;