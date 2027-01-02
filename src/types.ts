import type { ScenarioEvent } from './scenarioEvents.ts';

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

export type HitReactionKind = 'none' | 'flinch' | 'knockdown' | 'knockback';

export type BossState =
  | 'idle'
  | 'chase'
  | 'windup'
  | 'detonate'
  | 'stagger'
  | 'sweepWindup'
  | 'sweepStrike'
  | 'sweepRecover'
  | 'clubWindup1'
  | 'clubStrike1'
  | 'clubBetween'
  | 'clubStrike2'
  | 'clubRecover'
  | 'dead';

export type FormationRole = 'front' | 'flank' | 'back';

export type CompanionStance = 'aggressive' | 'spread' | 'hold';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** DR-273: marked Corridors objects that the boss magma burst can destroy. */
  breakable?: 'crate' | 'barrier' | 'divider';
}

/** Parabolic bouncing damage number (~62 bounce + ~36 rest frames at 60 Hz). */
export interface DamageNumber {
  text: string;
  frame: number;
  phase: 'bounce' | 'rest';
  isCrit: boolean;
  /** Brighter gold pop while Armor Break is active on the target. */
  armorBreakTint: boolean;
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
  /** DR-216/217: 2–4 frame white/red hit flash. */
  hurtTintFrames: number;
  armorBreakTimer: number;
  armorBreakFlash: number;
  victimVisualFrame: number;
  hitFromFacing: Facing4;
  knockbackTravelFrame: number;
  knockbackTravelTotal: number;
  /** -1 = none; 0..25 corpse draw after death. */
  deathAnimFrame: number;
  /** Slam / full chop — stronger victim pose than light flinch. */
  victimHitStrong: boolean;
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
  swingChopFull: boolean;
  swingHitIds: Set<string>;
  moveInputLock: boolean;
  vx: number;
  vy: number;
  walkSpotTarget: Vec2 | null;
  walkCycleFrame: number;
  flinchAnimFrame: number;
  heroHurtFrame: number;
  heroHurtStrong: boolean;
  heroHurtFromFacing: Facing4;
  /** One-frame weapon brightening when recharge fills. */
  weaponReadyFlash: number;
  /** Seconds remaining of post-chop walk slowdown (hero only). */
  postChopSlowTimeLeft: number;
  moveHeadingX: number;
  moveHeadingY: number;
  moveHeadingTicks: number;
  lastMoveDist: number;
  calmBreathPhase: number;
  moveGoalPrevX: number;
  moveGoalPrevY: number;
}

export interface Companion extends EntityBase {
  role: FormationRole;
  attackCooldown: number;
  animPhase: number;
  facing: Facing4;
  stance: CompanionStance;
  queuedStance: CompanionStance | null;
  actionBusy: boolean;
  ko: boolean;
  targetId: string | null;
  swingFrame: number;
  swingActive: boolean;
  swingChopFull: boolean;
  /** Stable park spot while in Hold stance. */
  holdAnchorX: number;
  /** v0.2.40: recency stamp of the last hold/follow order (or follow start). */
  orderStamp?: number;
  /** v0.2.40: stance to restore when a holder is ordered to follow. */
  followStance?: CompanionStance;
  /** v0.2.40: hero facing when the hold spot was assigned. */
  holdFacing?: Facing4;
  holdAnchorY: number;
  /** v0.2.50: hold anchor captured at the Hold order. */
  holdLocked?: boolean;
  /** v0.2.50 ranged ally cast state. */
  allyCast?: 'idle' | 'cast';
  allyTimer?: number;
  allyFollow?: number;
  allyTargetId?: string;
  allyBacking?: boolean;
  allySeekLos?: boolean;
  /** Aggressive / spread melee state machine. */
  meleePhase: 'seek' | 'recover' | 'wait';
  standX: number;
  standY: number;
  stuckTime: number;
  reachWaitTime: number;
  recoverTime: number;
  approachSide: number;
  /** Reserved spread slot (0..2) around current target; -1 = unassigned. */
  spreadSlot: number;
  sweepDodgePhase: 'idle' | 'pending' | 'moving' | 'return';
  sweepDodgeReactAt: number;
  sweepDodgeThreatDir: Facing4 | null;
  sweepDodgeGoalX: number;
  sweepDodgeGoalY: number;
  /** Frames with near-zero dodge displacement while escaping a sweep. */
  sweepDodgeBlockedSteps: number;
  /** Accumulated travel while sweepDodgePhase === "moving" this sweep. */
  sweepDodgeTravel: number;
  /** Eased walk slow after a chop ends (same curve as hero). */
  postChopSlowTimeLeft: number;
  moveHeadingX: number;
  moveHeadingY: number;
  moveHeadingTicks: number;
  lastMoveDist: number;
  calmBreathPhase: number;
  /** Enemy blocking the path to stand; fight until cleared (choice 3). */
  blockerFocusId: string | null;
  standGoalX: number;
  standGoalY: number;
  moveGoalPrevX: number;
  moveGoalPrevY: number;
}

export interface Imp extends EntityBase {
  hopPhase: number;
  lungeCooldown: number;
  facing: Facing4;
  charging: boolean;
  chargeTimer: number;
  chargeTotal: number;
  animFrame: number;
  animKind: 'idle' | 'hop' | 'lunge' | 'bite';
  aiPhase: 'approach' | 'charge' | 'lunge' | 'retreat' | 'recharge';
  /** Corridor clusters wait in their rooms until the party is noticed. */
  dormant?: boolean;
  /** Roaming support-leader group membership (Corridors). */
  groupRole?: 'leader' | 'follower' | 'wand' | 'charger' | 'archer';
  /** Living wand (DR-280/281): shot state. */
  wandPhase?: 'idle' | 'windup' | 'recover';
  wandTimer?: number;
  wandAmmo?: 'rock' | 'spit' | 'orb';
  wandFollow?: number;
  /** Charger (v0.2.51 / DR-288..290). */
  chargerPhase?: 'idle' | 'cue' | 'charge' | 'recover';
  chargerTimer?: number;
  chargerAngle?: number;
  chargerSlashDone?: number;
  chargerSlashHits?: string[];
  /** Bow archer (v0.2.52 / DR-291). */
  archerPhase?: 'idle' | 'draw' | 'recover';
  archerTimer?: number;
  archerFollow?: number;
  archerTargetId?: string;
  wandTargetId?: string;
  wandWindupStart?: number;
  groupId?: number;
  /** Follower is inside its living leader's aura. */
  auraBuffed?: boolean;
  /** Seconds of visible heal glow left. */
  healFlash?: number;
  /** Seconds left of scattering after the leader dies. */
  scatterTimer?: number;
  scatterDirX?: number;
  scatterDirY?: number;
  targetId: string | null;
  lungeDirX: number;
  lungeDirY: number;
  lungeHitIds: Set<string>;
  rechargeTimer: number;
  /** Total seconds this recharge phase started with (for early-charge timing). */
  rechargePhaseTotal: number;
  retreatTimeLeft: number;
  retreatStuckFrames: number;
  retreatHeadingSlot: number;
  approachStuckFrames: number;
  approachStuckBestDist: number;
  approachWaypointActive: boolean;
  approachWaypointX: number;
  approachWaypointY: number;
  retreatStartX: number;
  retreatStartY: number;
  retreatStartDistFromTarget: number;
  lungeDirLocked: boolean;
  /** +1 or -1: keep retreat sideway slide on this tangent sign until it fails. */
  retreatTangentSign: number;
  approachStuckSince: number;
  approachStuckAnchorDist: number;
  moveHeadingX: number;
  moveHeadingY: number;
  moveHeadingTicks: number;
  lastMoveDist: number;
  calmBreathPhase: number;
  moveGoalPrevX: number;
  moveGoalPrevY: number;
  /** Elapsed time when approach makes no goal progress (detours do not reset this). */
  approachNoGainSince: number;
  /** Seconds (state.elapsed) until committed sidestep/detour expires. */
  approachDetourUntil: number;
  approachDetourDirX: number;
  approachDetourDirY: number;
  alternateTargetId: string | null;
  alternateTargetUntil: number;
  /** Post-lunge walk slow (same curve as hero post-chop). */
  postChopSlowTimeLeft: number;
  navPath: { x: number; y: number }[];
  navPathIndex: number;
  navPathUntil: number;
}

export interface Boss extends EntityBase {
  state: BossState;
  windupTimer: number;
  windupTotal: number;
  ringProgress: number;
  staggerTimer: number;
  vulnerable: boolean;
  interrupted: boolean;
  facing: Facing4;
  windupIndex: number;
  sweepHeroX: number;
  sweepHeroY: number;
  sweepVisible: boolean;
  /** Seconds left of post-interrupt vulnerability while still chasing. */
  vulnerableTimer: number;
  quickSweepDir: Facing4;
  quickSweepTimer: number;
  quickSweepPhaseTotal: number;
  quickSweepPhaseT: number;
  quickSweepHitIds: Set<string>;
  quickSweepStrikeResolved: boolean;
  quickSweepThreatenedSpreadIds: Set<string>;
  chasePath: { x: number; y: number }[];
  chasePathIndex: number;
  chasePathGoalX: number;
  chasePathGoalY: number;
  chasePathRecalcAt: number;
  /** Companion the boss is chasing/aiming while pinned (null = hero). */
  chaseFocusCompanionId: string | null;
  chaseFocusUntil: number;
  chaseStuckCompanionId: string | null;
  chaseStuckTimer: number;
  chaseFocusAttackOpen: boolean;
  chaseFocusExpireAfterAttack: boolean;
  closeRangeHeroTimer: number;
  lastCloseAttack: 'none' | 'sweep' | 'club';
  nextClubComboAt: number;
  clubComboTimer: number;
  clubComboPhaseTotal: number;
  clubComboPhaseT: number;
  clubComboFacing: Facing4;
  clubComboHitIds: Set<string>;
  clubComboStrike1Resolved: boolean;
  clubComboStrike2Resolved: boolean;
  clubComboSweepAnglePrev: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'dust' | 'heal' | 'magma' | 'slash' | 'grass' | 'shatter';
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
  quickSweeps: number;
  quickSweepPartyHits: number;
  closeClubCombos: number;
  closeClubPartyHits: number;
  spreadSweepThreats: number;
  spreadSweepAvoided: number;
  spreadSweepCompHits: number;
  spreadSweepFailLog: SpreadSweepFailEntry[];
}

export type SpreadSweepFailReason =
  | 'reaction_too_late'
  | 'sidestep_too_slow'
  | 'wrong_direction'
  | 'blocked_body'
  | 'blocked_obstacle'
  | 'blocked_arena_edge'
  | 'busy_in_swing'
  | 'never_started_dodge'
  | 'lost_dodge_state'
  | 'unknown';

export interface SpreadSweepFailEntry {
  companionId: string;
  reason: SpreadSweepFailReason;
  dir: Facing4;
  elapsed: number;
}

export interface QuickSweepLogEntry {
  elapsed: number;
  dir: Facing4;
  partyHits: number;
  damage: number;
}

export interface QueuedAction {
  kind: QueuedActionKind;
  dodgeDir: Vec2 | null;
}

export interface SimState {
  /** Visual-only fight-start ally labels. */
  allyLabels?: import('./allyLabels.ts').AllyLabelState;
  /** Which level data this state was built from (defaults to the arena). */
  levelId?: import('./levels.ts').LevelId;
  /** Corridor levels: seed of the generated layout. */
  levelSeed?: number;
  /** Corridor treasures (world positions); collected by walking over. */
  treasures?: { x: number; y: number; collected: boolean }[];
  treasuresFound?: number;
  /** Roaming support-leader groups (Corridors only). */
  leaderGroups?: LeaderGroup[];
  /** Living wand projectiles (v0.2.49). */
  wandProjectiles?: import('./livingWand.ts').WandProjectile[];
  /** Charger slash arcs (v0.2.51). */
  chargerSlashes?: import('./charger.ts').ChargerSlash[];
  /** Archer arrows (v0.2.52). */
  archerArrows?: import('./archer.ts').ArcherArrow[];
  /** Ally magic bolts (v0.2.50). */
  allyBolts?: import('./rangedAllies.ts').AllyBolt[];
  treasurePoints?: number;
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
  /** Smashed obstacle footprints — walkable, no cover. */
  rubble: Rect[];
  statsSeed: number;
  pendingExecuteQueue: boolean;
  nextWindupAt: number;
  nextQuickSweepAt: number;
  bossAttackReadyAt: number;
  quickSweepLog: QuickSweepLogEntry[];
  magmaBurstTimer: number;
  screenShake: number;
  version: string;
  tacticalCompanionSelection: TacticalCompanionSelection;
  debugHitboxes: boolean;
  /** When true, `pushScenarioEvent` appends to {@link scenarioEvents}. */
  scenarioRecording: boolean;
  scenarioEvents: ScenarioEvent[];
  /** Monotonic frame index during a scenario run (60 Hz). */
  scenarioTick: number;
}

export const VERSION = 'v0.2.53';

/** Feet-anchor hurtbox: size and center offset above (x, y). */
export interface BodyHurtbox {
  w: number;
  h: number;
  ox: number;
  oy: number;
}

export const BODY_HURTBOXES = {
  hero: { w: 10, h: 14, ox: 0, oy: -13 },
  companion: { w: 10, h: 18, ox: 0, oy: -14 },
  imp: { w: 20, h: 20, ox: 0, oy: -12 },
  boss: { w: 52, h: 58, ox: 0, oy: -32 },
} as const satisfies Record<string, BodyHurtbox>;

export type TacticalCompanionSelection = 'all' | string;

/** Logical arena coordinates (native 16:9, no canvas stretch in sim). */
export const ARENA = { w: 960, h: 540, groundY: 400, pad: 40 };

/** Wall segments drawn as unified shapes (L pockets are two rects each). */
export const ARENA_OBSTACLE_WALLS: Rect[][] = [
  [
    { x: 150, y: 170, w: 130, h: 18 },
    { x: 150, y: 188, w: 18, h: 62 },
  ],
  [
    { x: 680, y: 170, w: 130, h: 18 },
    { x: 792, y: 188, w: 18, h: 62 },
  ],
  [{ x: 330, y: 205, w: 18, h: 75 }],
  [{ x: 612, y: 205, w: 18, h: 75 }],
  [{ x: 230, y: 346, w: 110, h: 18 }],
  [{ x: 620, y: 346, w: 110, h: 18 }],
];

export const ARENA_OBSTACLE_PILLARS: Rect[] = [
  { x: 425, y: 185, w: 22, h: 22 },
  { x: 513, y: 185, w: 22, h: 22 },
  { x: 105, y: 320, w: 22, h: 22 },
  { x: 833, y: 320, w: 22, h: 22 },
  { x: 382, y: 340, w: 20, h: 20 },
  { x: 558, y: 340, w: 20, h: 20 },
];

export const ARENA_OBSTACLES: Rect[] = [...ARENA_OBSTACLE_WALLS.flat(), ...ARENA_OBSTACLE_PILLARS];

const ARENA_OBSTACLE_PILLAR_KEYS = new Set(
  ARENA_OBSTACLE_PILLARS.map((p) => `${p.x},${p.y},${p.w},${p.h}`),
);

export function isArenaObstaclePillar(r: Rect): boolean {
  return ARENA_OBSTACLE_PILLAR_KEYS.has(`${r.x},${r.y},${r.w},${r.h}`);
}

export const COMBAT = {
  heroHp: 160,
  heroHealAmount: 55,
  heroHealCharges: 4,
  heroStrength: 32,
  /** Baseline recharge when agility helper is unused; prefer rechargeDurationFrames(). */
  heroRechargeFrames: 75,
  unchargedJabDamageRatio: 0.25,
  armorBreakDuration: 4.0,
  armorBreakDamageMult: 1.35,
  chopMoveSpeedRatio: 0.5,
  heavyKnockbackPx: 18,
  lightFlinchPx: 0,
  bossHp: 440,
  impHp: 55,
  bodyHero: 14,
  bodyImp: 9,
  bodyBoss: 22,
  critChance: 0.14,
  critMult: 2,
  vulnerableMult: 2.1,
  impChargeDuration: 1.35,
};

export const TIMING = {
  firstWindupAt: 3.5,
  windupDuration: 3.5,
  windupRepeatInterval: 8,
  introBanner: 0.8,
  staggerDuration: 2.5,
};

/** Escalating Magma Slam cadence for a ~50–60 s boss showcase (DR-184, DR-187, DR-193). */
export const BOSS_ENCOUNTER = {
  windupDurations: [3.5, 2.75, 2.1, 1.65] as const,
  /** @deprecated Base gaps live in BOSS_DANGER.slamGapSeconds (v0.2.25). */
  chaseBeforeNext: [9, 8, 7, 6] as const,
  /** Last fraction of the wind-up bar where uncharged jabs can interrupt (DR-188). */
  interruptWindowFrac: 0.2,
  /** Radial telegraph begins; sweep line aims at hero from this progress onward. */
  sweepTelegraphFrom: 0.32,
};

export const MAGMA_SLAM_RADIUS = 118;
/** One roaming support-leader group on Corridors. */
export interface LeaderGroup {
  id: number;
  leaderId: string;
  followerIds: string[];
  /** Patrol waypoints (world). */
  route: { x: number; y: number }[];
  routeIndex: number;
  routeDir: 1 | -1;
  /** Leader trail, newest last, for followers to walk single file. */
  trail: { x: number; y: number }[];
  awake: boolean;
  healTimer: number;
  leaderAlive: boolean;
  scatterLeft: number;
  path: { x: number; y: number }[];
  pathIndex: number;
  pathGoal: string;
}
