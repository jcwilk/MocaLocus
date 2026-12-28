export type GamePhase = 'splash' | 'intro' | 'playing' | 'victory' | 'defeat';

export type QueuedActionKind = 'interrupt' | 'shield' | 'dodge' | 'heal';

export type Facing4 = 'left' | 'right' | 'up' | 'down';

export type HeroState =
  | 'idle'
  | 'move'
  | 'attack'
  | 'dodge'
  | 'shield'
  | 'interrupt'
  | 'flinch'
  | 'knockdown';

export type HitReactionKind = 'none' | 'flinch' | 'knockdown';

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

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Parabolic bouncing damage number (~62 bounce + ~36 rest frames at 60 Hz). */
export interface DamageNumber {
  text: string;
  frame: number;
  phase: 'bounce' | 'rest';
  isCrit: boolean;
}

export interface EntityBase {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  bodyR: number;
  damageNumber: DamageNumber | null;
  hitReaction: HitReactionKind;
  hitReactionTimer: number;
  hitFlash: number;
}

export interface Hero extends EntityBase {
  state: HeroState;
  stateTimer: number;
  dodgeDir: Vec2;
  iFrames: number;
  shieldActive: number;
  healCharges: number;
  facing: Facing4;
  strength: number;
  agility: number;
  recharge: number;
  rechargeMax: number;
  rechargeReadyFlash: number;
  swingFrame: number;
  swingActive: boolean;
  swingHitIds: Set<string>;
  moveInputLock: boolean;
  vx: number;
  vy: number;
  walkSpotTarget: Vec2 | null;
}

export interface Companion extends EntityBase {
  role: FormationRole;
  attackCooldown: number;
  animPhase: number;
  facing: Facing4;
}

export interface Imp extends EntityBase {
  hopPhase: number;
  lungeCooldown: number;
  facing: Facing4;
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
  facing: Facing4;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'dust' | 'heal' | 'magma' | 'slash' | 'grass';
  hue: number;
  size: number;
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
  obstacles: Rect[];
  statsSeed: number;
  pendingExecuteQueue: boolean;
  nextWindupAt: number;
  magmaBurstTimer: number;
  screenShake: number;
  version: string;
}

export const VERSION = 'v0.2.1-rwu-qa';

/** Logical arena coordinates (native 16:9, no canvas stretch in sim). */
export const ARENA = { w: 960, h: 540, groundY: 400, pad: 40 };

export const ARENA_OBSTACLES: Rect[] = [
  { x: 180, y: 300, w: 52, h: 44 },
  { x: 720, y: 280, w: 48, h: 50 },
  { x: 420, y: 220, w: 36, h: 80 },
  { x: 560, y: 320, w: 44, h: 40 },
  { x: 90, y: 340, w: 40, h: 36 },
  { x: 830, y: 330, w: 38, h: 42 },
];

export const COMBAT = {
  heroHp: 160,
  heroHealAmount: 55,
  heroHealCharges: 4,
  heroStrength: 32,
  /** ~1.05 s full recharge at 60 Hz (*Secret of Mana* melee pacing). */
  heroRechargeFrames: 63,
  bossHp: 280,
  impHp: 55,
  bodyHero: 14,
  bodyImp: 9,
  bodyBoss: 22,
  critChance: 0.14,
  critMult: 2,
  vulnerableMult: 2.1,
};

export const TIMING = {
  firstWindupAt: 3.5,
  windupDuration: 3.5,
  windupRepeatInterval: 8,
  introBanner: 0.8,
  staggerDuration: 2.5,
};

export const MAGMA_SLAM_RADIUS = 118;