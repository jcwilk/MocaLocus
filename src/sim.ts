import { updateAllyLabels } from './allyLabels.ts';
import {
  applyCompanionStrikeDamage,
  easeCompanionOutOfBossOverlap,
  COMPANION_DAMAGE,
  COMPANION_STRIKE,
  isCompanionActionBusy,
  requestCompanionStance,
  tryApplyQueuedStance,
} from './companions.ts';
import {
  clampCompanionFeet,
  companionStrikeHitsTarget,
  onCompanionSwingEnded,
  pickCompanionTargetResolved,
  planCompanionMelee,
  recordHeroTrail,
  separateCorridorFollowersFromHero,
  separateCorridorFollowersFromEachOther,
} from './companionMelee.ts';
import { isBossQuickSweepState, stepBossQuickSweep } from './bossQuickSweep.ts';
import {
  isBossClubComboState,
  stepBossClubCombo,
  tickBossCloseRangeHeroLinger,
  tryCloseRangeBossMelee,
} from './bossClubCombo.ts';
import { bossAttackWarningAllowed, scheduleBossAttackGap } from './bossAttackGap.ts';
import { heroStackedOnBoss } from './bossCloseRange.ts';
import {
  noteSpreadSweepDodgeMove,
  spreadSweepDodgeLateralNudge,
  spreadSweepDodgeStep,
} from './companionSpreadSweepDodge.ts';
import { actorsBlockingImp } from './movementPolicy.ts';
import {
  applyCompanionContactMove,
  applyCompanionDodgeContactMove,
  applyHeroContactMove,
} from './tickContactMove.ts';
import { stepBossChaseMovement } from './bossChase.ts';
import {
  bossAttackAimPoint,
  bossChaseGoalPoint,
  isBossCompanionFocusAttackState,
  onBossCompanionFocusAttackEnd,
  onBossCompanionFocusAttackStart,
  tickBossCompanionFocus,
  updateBossCompanionBlockFocus,
} from './bossCompanionBlock.ts';
import { BOSS_CLOSE_PRESSURE, BOSS_DANGER, bossSlamGapSeconds } from './bossDanger.ts';
import {
  attackLineBlockedByObstacles,
  smashStandingObstaclesInSlam,
  magmaSlamBreaksObstacle,
} from './obstacleCover.ts';
import { invalidateActorPathsAfterObstacleChange } from './obstaclePaths.ts';
import { CORRIDOR_CELL } from './levels.ts';
import { partyNotices } from './notice.ts';
import { activeLevel, buildCorridorLevel, levelById, randomSeed, setActiveLevelForState, type LevelId } from './levels.ts';
import { clampBossFeetForVisual } from './bossVisual.ts';
import { bladeHitsDrawnBody } from './poseGeometry.ts';
import {
  armHeroPostChopSlow,
  heroWalkSpeedMultiplier,
  scaleCompanionMeleeStep,
  tickHeroPostChopSlow,
  tickPostChopSlow,
} from './heroPostChopSlow.ts';
import { applyEntityDamage } from './entityDamage.ts';
import {
  applyBossHitFeel,
  applyEnemyHitFeel,
  applyImpHitFeel,
  tickHurtTint,
} from './hitFeel.ts';
import * as audio from './audio.ts';
import { applyHeroBossHitHurt } from './heroHurt.ts';
import {
  beginDeathAnim,
  beginVictimStrongHit,
  facingAwayFromPoint,
  knockbackTravelDeltaPx,
  KNOCKBACK_TRAVEL_FRAMES,
  tickHeroHurtFrame,
  tickVictimVisualFrame,
  victimVisualDefaults,
} from './victimHitVisual.ts';
import {
  ARENA,

  BOSS_ENCOUNTER,
  COMBAT,
  MAGMA_SLAM_RADIUS,
  TIMING,
  VERSION,
  type Boss,
  type Companion,
  type CompanionStance,
  type DamageNumber,
  type Hero,
  type TacticalCompanionSelection,
  type Imp,
  type Particle,
  type QueuedActionKind,
  type SimState,
  type Vec2,
} from './types.ts';
import {
  bossInterruptWindowOpen,
  bossWindupDuration,
  DEED_STRIKES,
  damageNumberOffset,
  damageWithArmorBreak,
  axisVelocity,
  facingFromAxes,
  heroSwingMoveInputLocked,
  chopMoveSpeedMultiplier,
  isDamageNumberSettling,
  isFullRechargeSwing,
  rechargeDurationFrames,
  seededUnit,
  stepDamageNumber,
  swingAllowsCrit,
  swingDamage,
  swingHitReaction,
  swingPushPower,
  feetOverlapObstacle,
  nudgeFeetOutOfObstaclesGradual,
  pushFeetFromFacingClipped,
  trySlideMove,
  WALK_SPEED,
  WALK_SPOT_ARRIVAL_RADIUS,
  type AxisInput,
  type ActorBody,
} from './combat.ts';
import {
  beginImpRetreat,
  enforceImpSoftSeparation,
  initImpAiFields,
  pickImpTarget,
  stepImpAi,
  type ImpAiDeps,
} from './impAI.ts';
import { heroChopHitFrame } from './animation.ts';
import {
  heroChopConnectsToImp,
} from './heroCloseMelee.ts';
import { pushScenarioEvent } from './scenarioEvents.ts';
import { finishPauseStance, notePauseStance, orderFollow, orderHold } from './companionOrders.ts';
import { separateCorridorSpawns } from './spawnSpacing.ts';
import { groupControlsImp, spawnLeaderGroups, stepLeaderGroups } from './leaderGroup.ts';
import { stepLivingWands, stepWandProjectiles } from './livingWand.ts';
import { stepChargers, stepChargerSlashes } from './charger.ts';
import { stepArchers, stepArcherArrows } from './archer.ts';
import { stepAllyBolts, stepRangedAllies } from './rangedAllies.ts';

const IMP_IDS = ['imp0', 'imp1', 'imp2'] as const;

export interface SimInput {
  moveAxis: AxisInput;
  attack: boolean;
  dodge: boolean;
  interrupt: boolean;
  shield: boolean;
  heal: boolean;
  dodgeAim: Vec2 | null;
  togglePause: boolean;
  restart: boolean;
  startPlay: boolean;
  /** Level chosen on the start screen (splash only). */
  startLevel?: LevelId | null;
  /** Seed for a corridors start chosen from the URL. */
  startSeed?: number | null;
  /** Set/clamp hero walk-to-spot target this frame (pointer drag outside hero tap radius). */
  walkSpotSet: Vec2 | null;
  /** Clear walk-to-spot and stop movement (tap hero while moving). */
  clearWalkSpot: boolean;
  setCompanionStance: CompanionStance | null;
  selectCompanion: TacticalCompanionSelection | null;
  toggleHitboxes: boolean;
  /** v0.2.40: Hold order (H / Hold button). */
  orderHold?: boolean;
  /** v0.2.40: Follow order (F / Follow button). */
  orderFollow?: boolean;
}

export const emptyInput = (): SimInput => ({
  moveAxis: { x: 0, y: 0 },
  attack: false,
  dodge: false,
  interrupt: false,
  shield: false,
  heal: false,
  dodgeAim: null,
  togglePause: false,
  restart: false,
  startPlay: false,
  startLevel: null,
  walkSpotSet: null,
  clearWalkSpot: false,
  setCompanionStance: null,
  selectCompanion: null,
  toggleHitboxes: false,
});

function companionDefaults(
  partial: Omit<
    Companion,
    | 'stance'
    | 'queuedStance'
    | 'actionBusy'
    | 'ko'
    | 'targetId'
    | 'swingFrame'
    | 'swingActive'
    | 'swingChopFull'
    | 'holdAnchorX'
    | 'holdAnchorY'
    | 'meleePhase'
    | 'standX'
    | 'standY'
    | 'stuckTime'
    | 'reachWaitTime'
    | 'recoverTime'
    | 'approachSide'
    | 'spreadSlot'
    | 'sweepDodgePhase'
    | 'sweepDodgeReactAt'
    | 'sweepDodgeThreatDir'
    | 'sweepDodgeGoalX'
    | 'sweepDodgeGoalY'
    | 'sweepDodgeBlockedSteps'
    | 'sweepDodgeTravel'
    | 'postChopSlowTimeLeft'
    | 'moveHeadingX'
    | 'moveHeadingY'
    | 'moveHeadingTicks'
    | 'lastMoveDist'
    | 'calmBreathPhase'
    | 'blockerFocusId'
    | 'standGoalX'
    | 'standGoalY'
    | 'moveGoalPrevX'
    | 'moveGoalPrevY'
  >,
): Companion {
  return {
    ...partial,
    stance: 'aggressive',
    queuedStance: null,
    actionBusy: false,
    ko: false,
    targetId: null,
    swingFrame: 0,
    swingActive: false,
    swingChopFull: true,
    holdAnchorX: partial.x,
    holdAnchorY: partial.y,
    meleePhase: 'seek',
    standX: partial.x,
    standY: partial.y,
    stuckTime: 0,
    reachWaitTime: 0,
    recoverTime: 0,
    approachSide: partial.role === 'front' ? 0 : partial.role === 'flank' ? 2 : 4,
    spreadSlot: -1,
    sweepDodgePhase: 'idle',
    sweepDodgeReactAt: 0,
    sweepDodgeThreatDir: null,
    sweepDodgeGoalX: partial.x,
    sweepDodgeGoalY: partial.y,
    sweepDodgeBlockedSteps: 0,
    sweepDodgeTravel: 0,
    postChopSlowTimeLeft: 0,
    moveHeadingX: 0,
    moveHeadingY: 0,
    moveHeadingTicks: 0,
    lastMoveDist: 0,
    calmBreathPhase: 0,
    blockerFocusId: null,
    standGoalX: partial.x,
    standGoalY: partial.y,
    moveGoalPrevX: partial.x,
    moveGoalPrevY: partial.y,
  };
}

function vec(x: number, y: number): Vec2 {
  return { x, y };
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function norm(v: Vec2): Vec2 {
  const d = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / d, y: v.y / d };
}

function spawnParticle(
  state: SimState,
  x: number,
  y: number,
  kind: Particle['kind'],
  hue: number,
  count = 8,
): void {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const sp = 40 + Math.random() * 120;
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 30,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      kind,
      hue,
      size: 2 + Math.random() * 4,
    });
  }
}

function entitySettling(entity: { damageNumber: DamageNumber | null }): boolean {
  return isDamageNumberSettling(entity.damageNumber);
}

function spawnDamageNumber(
  entity: { damageNumber: DamageNumber | null; armorBreakTimer?: number },
  text: string,
  isCrit: boolean,
): void {
  const armorBreakTint = (entity.armorBreakTimer ?? 0) > 0;
  entity.damageNumber = { text, frame: 0, phase: 'bounce', isCrit, armorBreakTint };
}

function tickDamageNumbers(entity: {
  damageNumber: DamageNumber | null;
  hitReaction: Hero['hitReaction'];
  hitReactionTimer: number;
  armorBreakTimer: number;
  armorBreakFlash: number;
  hurtTintFrames: number;
}): void {
  if (entity.hitReactionTimer > 0) {
    entity.hitReactionTimer -= 1 / 60;
    if (entity.hitReactionTimer <= 0) entity.hitReaction = 'none';
  }
  if (entity.armorBreakTimer > 0) {
    entity.armorBreakTimer = Math.max(0, entity.armorBreakTimer - 1 / 60);
  }
  if (entity.armorBreakFlash > 0) {
    entity.armorBreakFlash = Math.max(0, entity.armorBreakFlash - 1 / 60);
  }
  if (entity.damageNumber) {
    entity.damageNumber = stepDamageNumber(entity.damageNumber);
  }
  tickHurtTint(entity);
}

function pushKnockbackClipped(
  state: SimState,
  target: { id: string; x: number; y: number; bodyR: number },
  facing: Hero['facing'],
  power: number,
): void {
  pushFeetFromFacingClipped(
    target,
    facing,
    power,
    state.obstacles,
    actorsBlockingMover(state, target.id),
    moveBoundsNow(),
  );
}

function stepKnockbackVictims(state: SimState): void {
  const victims = [
    state.boss,
    ...state.imps,
    ...state.companions.filter((c) => c.alive && !c.ko),
  ];
  for (const victim of victims) {
    if (victim.hitReaction !== 'knockback') continue;
    if (victim.knockbackTravelFrame >= KNOCKBACK_TRAVEL_FRAMES) continue;
    const delta = knockbackTravelDeltaPx(
      victim.knockbackTravelFrame,
      victim.knockbackTravelTotal,
    );
    if (delta > 0) {
      pushKnockbackClipped(state, victim, victim.hitFromFacing, delta);
    }
    victim.knockbackTravelFrame += 1;
  }
}

/** Collision actors for a mover; only the hero passes through party and enemies. */
function actorsBlockingMover(state: SimState, selfId: string): ActorBody[] {
  if (selfId === state.hero.id) return [];
  const out: ActorBody[] = [];
  const moverIsImp = state.imps.some((i) => i.alive && i.id === selfId);
  if (moverIsImp && state.hero.alive) {
    out.push({
      id: state.hero.id,
      x: state.hero.x,
      y: state.hero.y,
      r: state.hero.bodyR,
    });
  }
  if (state.boss.alive && state.boss.id !== selfId) {
    out.push({ id: state.boss.id, x: state.boss.x, y: state.boss.y, r: state.boss.bodyR });
  }
  for (const c of state.companions) {
    if (c.alive && !c.ko && c.id !== selfId) {
      out.push({ id: c.id, x: c.x, y: c.y, r: c.bodyR });
    }
  }
  for (const imp of state.imps) {
    if (imp.alive && imp.id !== selfId) out.push({ id: imp.id, x: imp.x, y: imp.y, r: imp.bodyR });
  }
  return out;
}

function moveBoundsNow() {
  return activeLevel().walkBounds;
}

export function createInitialState(levelId: LevelId = 'arena', seed?: number): SimState {
  const level =
    levelId === 'corridors' ? buildCorridorLevel(seed ?? randomSeed()) : levelById(levelId);
  setActiveLevelForState({ levelId: level.id, levelSeed: level.seed });
  const rechargeMax = rechargeDurationFrames(50);
  const hero: Hero = {
    id: 'hero',
    x: ARENA.w * 0.5,
    y: ARENA.groundY - 36,
    hp: COMBAT.heroHp,
    maxHp: COMBAT.heroHp,
    alive: true,
    bodyR: COMBAT.bodyHero,
    damageNumber: null,
    hitReaction: 'none',
    hitReactionTimer: 0,
    hitFlash: 0,
    hurtTintFrames: 0,
    armorBreakTimer: 0,
    armorBreakFlash: 0,
    ...victimVisualDefaults(),
    state: 'idle',
    stateTimer: 0,
    dodgeDir: vec(1, 0),
    iFrames: 0,
    shieldActive: 0,
    healCharges: COMBAT.heroHealCharges,
    facing: 'down',
    strength: COMBAT.heroStrength,
    agility: 50,
    recharge: rechargeMax,
    rechargeMax,
    rechargeReadyFlash: 0,
    swingFrame: 0,
    swingActive: false,
    swingChopFull: true,
    swingHitIds: new Set(),
    moveInputLock: false,
    vx: 0,
    vy: 0,
    walkSpotTarget: null,
    walkCycleFrame: 0,
    flinchAnimFrame: 0,
    heroHurtFrame: 0,
    heroHurtStrong: false,
    heroHurtFromFacing: 'down',
    weaponReadyFlash: 0,
    postChopSlowTimeLeft: 0,
    moveHeadingX: 0,
    moveHeadingY: 0,
    moveHeadingTicks: 0,
    lastMoveDist: 0,
    calmBreathPhase: 0,
    moveGoalPrevX: 400,
    moveGoalPrevY: ARENA.groundY - 20,
  };

  const companions: Companion[] = [
    companionDefaults({
      id: 'comp-front',
      role: 'front',
      x: hero.x,
      y: hero.y + 32,
      hp: 60,
      maxHp: 60,
      alive: true,
      bodyR: 10,
      damageNumber: null,
      hitReaction: 'none',
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
      armorBreakTimer: 0,
      armorBreakFlash: 0,
      ...victimVisualDefaults(),
      attackCooldown: 0.6,
      animPhase: 0,
      facing: 'down',
    }),
    companionDefaults({
      id: 'comp-flank',
      role: 'flank',
      x: hero.x - 48,
      y: hero.y + 6,
      hp: 45,
      maxHp: 45,
      alive: true,
      bodyR: 10,
      damageNumber: null,
      hitReaction: 'none',
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
      armorBreakTimer: 0,
      armorBreakFlash: 0,
      ...victimVisualDefaults(),
      attackCooldown: 0.8,
      animPhase: 0.3,
      facing: 'left',
    }),
    companionDefaults({
      id: 'comp-back',
      role: 'back',
      x: hero.x,
      y: hero.y + 64,
      hp: 50,
      maxHp: 50,
      alive: true,
      bodyR: 10,
      damageNumber: null,
      hitReaction: 'none',
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
      armorBreakTimer: 0,
      armorBreakFlash: 0,
      ...victimVisualDefaults(),
      attackCooldown: 1.1,
      animPhase: 0.6,
      facing: 'down',
    }),
  ];

  const boss: Boss = {
    id: 'golem',
    x: ARENA.w * 0.5,
    y: ARENA.groundY - 92,
    hp: COMBAT.bossHp,
    maxHp: COMBAT.bossHp,
    alive: true,
    bodyR: COMBAT.bodyBoss,
    damageNumber: null,
    hitReaction: 'none',
    hitReactionTimer: 0,
    hitFlash: 0,
    hurtTintFrames: 0,
    armorBreakTimer: 0,
    armorBreakFlash: 0,
    ...victimVisualDefaults(),
    state: 'chase',
    windupTimer: 0,
    windupTotal: TIMING.windupDuration,
    ringProgress: 0,
    staggerTimer: 0,
    vulnerable: false,
    vulnerableTimer: 0,
    interrupted: false,
    facing: 'down',
    windupIndex: 0,
    sweepHeroX: hero.x,
    sweepHeroY: hero.y,
    sweepVisible: false,
    quickSweepDir: 'right',
    quickSweepTimer: 0,
    quickSweepPhaseTotal: 0,
    quickSweepPhaseT: 0,
    quickSweepHitIds: new Set(),
    quickSweepStrikeResolved: false,
    quickSweepThreatenedSpreadIds: new Set(),
    chasePath: [],
    chasePathIndex: 0,
    chasePathGoalX: 0,
    chasePathGoalY: 0,
    chasePathRecalcAt: 0,
    chaseFocusCompanionId: null,
    chaseFocusUntil: 0,
    chaseStuckCompanionId: null,
    chaseStuckTimer: 0,
    chaseFocusAttackOpen: false,
    chaseFocusExpireAfterAttack: false,
    closeRangeHeroTimer: 0,
    lastCloseAttack: 'none',
    nextClubComboAt: 0,
    clubComboTimer: 0,
    clubComboPhaseTotal: 0,
    clubComboPhaseT: 0,
    clubComboFacing: 'down',
    clubComboHitIds: new Set(),
    clubComboStrike1Resolved: false,
    clubComboStrike2Resolved: false,
    clubComboSweepAnglePrev: 80,
  };

  const impIds: string[] = level.id === 'arena' ? [...IMP_IDS] : level.impSpawns.map((_, i) => 'imp' + i);
  const imps: Imp[] = impIds.map((id, i) => {
    const spawnX = ARENA.w * 0.28 + (i % 2) * ARENA.w * 0.44;
    const spawnY = ARENA.groundY - 70 - Math.floor(i / 2) * 36;
    const imp: Imp = {
      id,
      x: spawnX,
      y: spawnY,
      hp: COMBAT.impHp,
      maxHp: COMBAT.impHp,
      alive: true,
      bodyR: COMBAT.bodyImp,
      damageNumber: null,
      hitReaction: 'none',
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
      armorBreakTimer: 0,
      armorBreakFlash: 0,
      ...victimVisualDefaults(),
      hopPhase: i * 0.7,
      lungeCooldown: 0.8 + i * 0.2,
      facing: 'down',
      charging: false,
      chargeTimer: 0,
      chargeTotal: COMBAT.impChargeDuration,
      animFrame: 0,
      animKind: 'idle',
      aiPhase: 'approach',
      targetId: null,
      lungeDirX: 0,
      lungeDirY: 0,
      lungeHitIds: new Set(),
      rechargeTimer: 0,
      rechargePhaseTotal: 0,
      retreatTimeLeft: 0,
      retreatStuckFrames: 0,
      retreatHeadingSlot: 0,
      approachStuckFrames: 0,
      approachStuckBestDist: 0,
      approachWaypointActive: false,
      approachWaypointX: 0,
      approachWaypointY: 0,
      retreatStartX: 0,
      retreatStartY: 0,
      retreatStartDistFromTarget: 0,
      lungeDirLocked: false,
      retreatTangentSign: 1,
      approachStuckSince: 0,
      approachStuckAnchorDist: 0,
      approachDetourUntil: 0,
      approachDetourDirX: 0,
      approachDetourDirY: 0,
      alternateTargetId: null,
      alternateTargetUntil: 0,
      postChopSlowTimeLeft: 0,
      approachNoGainSince: 0,
      navPath: [],
      navPathIndex: 0,
      navPathUntil: 0,
      moveHeadingX: 0,
      moveHeadingY: 0,
      moveHeadingTicks: 0,
      lastMoveDist: 0,
      calmBreathPhase: 0,
      moveGoalPrevX: spawnX,
      moveGoalPrevY: spawnY,
    };
    initImpAiFields(imp, i);
    return imp;
  });

  if (level.id !== 'arena') {
    hero.x = level.heroSpawn.x;
    hero.y = level.heroSpawn.y;
    hero.moveGoalPrevX = hero.x;
    hero.moveGoalPrevY = hero.y;
    companions.forEach((c, i) => {
      const sp = level.companionSpawns[i];
      if (!sp) return;
      c.x = sp.x;
      c.y = sp.y;
      c.holdAnchorX = sp.x;
      c.holdAnchorY = sp.y;
    });
    imps.forEach((imp, i) => {
      const sp = level.impSpawns[i];
      if (!sp) return;
      imp.x = sp.x;
      imp.y = sp.y;
      imp.moveGoalPrevX = sp.x;
      imp.moveGoalPrevY = sp.y;
    });
    boss.alive = level.bossPresent;
    const gen = level.generated;
    if (gen) {
      const room = gen.rooms[gen.bossRoom]!;
      boss.x = (room.cx + 0.5) * CORRIDOR_CELL;
      boss.y = (room.cy + 0.5) * CORRIDOR_CELL;
      boss.state = 'idle';
    }
    imps.forEach((imp) => {
      imp.dormant = true;
    });
  }

  const state: SimState = {
    phase: 'splash',
    paused: false,
    elapsed: 0,
    introTimer: TIMING.introBanner,
    hero,
    companions,
    boss,
    imps,
    queued: null,
    dodgeAim: null,
    stats: {
      windUpsRead: 0,
      interrupts: 0,
      dodges: 0,
      blocks: 0,
      damageTaken: 0,
      healsUsed: 0,
      quickSweeps: 0,
      quickSweepPartyHits: 0,
      spreadSweepThreats: 0,
      spreadSweepAvoided: 0,
      spreadSweepCompHits: 0,
      spreadSweepFailLog: [],
      closeClubCombos: 0,
      closeClubPartyHits: 0,
    },
    particles: [],
    obstacles: level.obstacles.map((o) => ({ ...o })),
    levelId: level.id,
    levelSeed: level.seed,
    treasures:
      level.id === 'corridors' && level.generated
        ? level.generated.treasureSpots.map((s) => ({
            x: (s.x + 0.5) * CORRIDOR_CELL,
            y: (s.y + 0.5) * CORRIDOR_CELL,
            collected: false,
          }))
        : [],
    treasuresFound: 0,
    treasurePoints: 0,
    rubble: [],
    statsSeed: 1,
    pendingExecuteQueue: false,
    nextWindupAt: TIMING.firstWindupAt,
    nextQuickSweepAt: 2.75,
    bossAttackReadyAt: 0,
    quickSweepLog: [],
    magmaBurstTimer: 0,
    screenShake: 0,
    version: VERSION,
    tacticalCompanionSelection: 'all',
    debugHitboxes: false,
    scenarioRecording: false,
    scenarioEvents: [],
    scenarioTick: 0,
  };
  if (level.id !== 'arena' && level.generated && imps.length) {
    const template = imps[0]!;
    spawnLeaderGroups(state, (id, x, y) => {
      const imp: Imp = structuredClone(template);
      imp.id = id;
      imp.x = x;
      imp.y = y;
      imp.hp = imp.maxHp;
      imp.alive = true;
      imp.lungeHitIds = new Set();
      imp.dormant = false;
      imp.moveGoalPrevX = x;
      imp.moveGoalPrevY = y;
      initImpAiFields(imp, state.imps.length);
      return imp;
    });
  }
  if (level.id !== 'arena') separateCorridorSpawns(state);
  for (const g of state.leaderGroups ?? []) {
    const l = state.imps.find((i) => i.id === g.leaderId);
    if (l) g.trail = [{ x: l.x, y: l.y }];
  }
  return state;
}

function resetCombat(state: SimState): void {
  Object.assign(
    state,
    createInitialState(
      state.levelId ?? 'arena',
      state.levelId === 'corridors' ? randomSeed() : undefined,
    ),
  );
  delete state.allyLabels;
}

export function setPartyCompanionStance(state: SimState, stance: CompanionStance): boolean {
  return applyTacticalCompanionStance(state, stance);
}

export function selectTacticalCompanion(
  state: SimState,
  id: TacticalCompanionSelection,
): boolean {
  if (!state.paused || state.phase !== 'playing') return false;
  if (id !== 'all' && !state.companions.some((c) => c.id === id && !c.ko)) return false;
  state.tacticalCompanionSelection = id;
  return true;
}

export function applyTacticalCompanionStance(
  state: SimState,
  stance: CompanionStance,
): boolean {
  if (!state.paused || state.phase !== 'playing') return false;
  const sel = state.tacticalCompanionSelection;
  const targets =
    sel === 'all'
      ? state.companions.filter((c) => !c.ko)
      : state.companions.filter((c) => c.id === sel && !c.ko);
  for (const comp of targets) {
    notePauseStance(state, comp, stance);
    requestCompanionStance(comp, stance);
  }
  // v0.2.40: pause-menu Hold uses the same hold spots in front of the hero.
  finishPauseStance(state);
  return targets.length > 0;
}

function koCompanion(comp: Companion): void {
  comp.hp = 0;
  comp.ko = true;
  comp.alive = false;
  comp.swingActive = false;
  comp.swingFrame = 0;
  comp.actionBusy = false;
  comp.targetId = null;
  comp.queuedStance = null;
}

function tryStartHeroSwing(hero: Hero): void {
  if (hero.swingActive || hero.state === 'dodge' || hero.state === 'interrupt') return;
  hero.walkSpotTarget = null;
  hero.swingChopFull = isFullRechargeSwing(hero.recharge, hero.rechargeMax);
  hero.swingFrame = 0;
  hero.swingActive = true;
  hero.swingHitIds = new Set();
  hero.moveInputLock = heroSwingMoveInputLocked(0, true);
  hero.state = 'attack';
}

function finishHeroSwing(hero: Hero): void {
  hero.swingActive = false;
  hero.moveInputLock = false;
  hero.swingFrame = 0;
  hero.recharge = 0;
  if (hero.state === 'attack') hero.state = 'idle';
  armHeroPostChopSlow(hero);
}

function tickHeroRecharge(hero: Hero): void {
  if (hero.swingActive) return;
  if (hero.weaponReadyFlash > 0) {
    hero.weaponReadyFlash -= 1;
  }
  if (hero.recharge < hero.rechargeMax) {
    hero.recharge = Math.min(hero.rechargeMax, hero.recharge + 1);
    if (hero.recharge >= hero.rechargeMax) {
      hero.weaponReadyFlash = 12;
    }
  }
}

function cancelImpCharge(state: SimState, imp: Imp, _fromJab: boolean): void {
  if (imp.aiPhase !== 'charge' && !imp.charging) return;
  const target = pickImpTarget(state, imp);
  if (target) beginImpRetreat(imp, target, { postAttackSlow: false });
  else imp.aiPhase = 'recharge';
  imp.chargeTimer = 0;
  imp.lungeCooldown = 0.85;
  imp.hitFlash = 0.25;
  spawnParticle(state, imp.x, imp.y - 10, 'spark', 210, 10);
}

function interruptBossWindupFromJab(state: SimState): void {
  const boss = state.boss;
  if (boss.state !== 'windup') return;
  boss.state = 'chase';
  boss.windupTimer = 0;
  boss.ringProgress = 0;
  boss.sweepVisible = false;
  state.stats.interrupts += 1;
  spawnParticle(state, boss.x, boss.y - 20, 'spark', 45, 12);
}

function applyArmorBreakFromFullChop(state: SimState, target: Imp | Boss): void {
  target.armorBreakTimer = COMBAT.armorBreakDuration;
  target.armorBreakFlash = 0.35;
  spawnParticle(state, target.x, target.y - 18, 'shatter', 48, 14);
}

function applyMeleeToTarget(
  state: SimState,
  attackerFacing: Hero['facing'],
  hitId: string,
  target: Hero | Imp | Boss,
  attackerStrength: number,
  recharge: number,
  rechargeMax: number,
  swingHits: Set<string>,
): boolean {
  if (!target.alive || swingHits.has(hitId)) return false;
  const hx = state.hero.x;
  const hy = state.hero.y;
  const frame = state.hero.swingFrame;
  const chopFull = state.hero.swingChopFull;
  const connects =
    target === state.boss
      ? bladeHitsDrawnBody(
          hx,
          hy,
          attackerFacing,
          frame,
          target.x,
          target.y,
          'boss',
          undefined,
          chopFull,
        )
      : 'hopPhase' in target
        ? heroChopConnectsToImp(
            hx,
            hy,
            attackerFacing,
            frame,
            state.hero,
            target,
            chopFull,
          )
        : false;
  if (!connects) return false;

  const full = isFullRechargeSwing(recharge, rechargeMax);
  const partialBossInterrupt =
    !full &&
    target === state.boss &&
    state.boss.state === 'windup' &&
    bossInterruptWindowOpen(state.boss.ringProgress);

  swingHits.add(hitId);

  if (partialBossInterrupt) {
    interruptBossWindupFromJab(state);
  }

  if (!full && 'hopPhase' in target) {
  const impTarget = target as Imp;
    if (impTarget.aiPhase === 'charge' || impTarget.charging) {
      cancelImpCharge(state, impTarget, true);
    }
  }

  let dmg = swingDamage(attackerStrength, recharge, rechargeMax);
  dmg = damageWithArmorBreak(dmg, target.armorBreakTimer);
  if (full && target === state.boss && state.boss.vulnerable) dmg *= COMBAT.vulnerableMult;
  const impCharging =
    'hopPhase' in target && (target.aiPhase === 'charge' || target.charging);
  const willApplyDamage = full || !impCharging;
  if (willApplyDamage) {
    const isCrit =
      swingAllowsCrit(recharge, rechargeMax) && seededUnit(state.statsSeed++) < COMBAT.critChance;
    if (isCrit) dmg *= COMBAT.critMult;
    applyEntityDamage(target, dmg, isCrit);
    pushScenarioEvent(state, {
      kind: 'hit_landed',
      attacker: 'hero',
      target: hitId,
      damage: dmg,
      fullGauge: full,
      crit: isCrit,
    });
  }
  if (full && willApplyDamage) {
    if (target === state.boss || 'hopPhase' in target) {
      applyArmorBreakFromFullChop(state, target as Imp | Boss);
    }
  }
  const reaction = swingHitReaction(recharge, rechargeMax);
  const fast = !full;
  const knock = full ? swingPushPower(recharge, rechargeMax) : 0;
  if (target === state.boss) {
    applyBossHitFeel(target, reaction, { movementLock: false });
    const boss = state.boss;
    const bossBusy =
      boss.state === 'windup' ||
      boss.state === 'detonate' ||
      boss.state === 'sweepWindup' ||
      boss.state === 'sweepStrike' ||
      boss.state === 'sweepRecover' ||
      isBossClubComboState(boss.state);
    const knockPx =
      reaction === 'knockback' ? (bossBusy ? 0 : knock) : undefined;
    applyEnemyHitFeel(target, reaction, {
      fromFacing: attackerFacing,
      knockbackPx: knockPx,
      movementLock: false,
    });
  } else if ('hopPhase' in target) {
    applyImpHitFeel(target, reaction, {
      movementLock: !fast && reaction !== 'flinch',
      fromFacing: attackerFacing,
      knockbackPx: knock > 0 ? knock : undefined,
    });
  }
  if (willApplyDamage) {
    audio.sfxHit();
  }
  spawnParticle(state, target.x, target.y - 16, 'spark', 42, 8);
  if (target.hp <= 0) {
    target.hp = 0;
    beginDeathAnim(target);
    target.alive = false;
    if (target === state.boss) state.boss.state = 'dead';
    pushScenarioEvent(state, { kind: 'death', target: hitId });
  }
  return true;
}

function heroMeleeHitFrame(state: SimState, hero: Hero): void {
  if (!heroChopHitFrame(hero.swingFrame)) return;
  applyMeleeToTarget(
    state,
    hero.facing,
    state.boss.id,
    state.boss,
    hero.strength,
    hero.recharge,
    hero.rechargeMax,
    hero.swingHitIds,
  );
  for (const imp of state.imps) {
    applyMeleeToTarget(
      state,
      hero.facing,
      imp.id,
      imp,
      hero.strength,
      hero.recharge,
      hero.rechargeMax,
      hero.swingHitIds,
    );
  }
}

function scheduleNextWindup(state: SimState): void {
  state.nextWindupAt = state.elapsed + bossSlamGapSeconds(state.boss);
}

function startBossWindup(state: SimState): void {
  const dur = bossWindupDuration(state.boss.windupIndex);
  state.boss.state = 'windup';
  state.boss.windupTimer = dur;
  state.boss.windupTotal = dur;
  state.boss.ringProgress = 0;
  state.boss.interrupted = false;
  state.boss.sweepVisible = false;
  const aim = bossAttackAimPoint(state);
  state.boss.sweepHeroX = aim.x;
  state.boss.sweepHeroY = aim.y;
  state.boss.windupIndex += 1;
  state.stats.windUpsRead += 1;
  clampBossFeetForVisual(state.boss);
}

function tryStartScheduledWindup(state: SimState): void {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return;
  if (state.elapsed + 0.001 < state.nextWindupAt) return;
  if (!bossAttackWarningAllowed(state)) return;
  if (
    heroStackedOnBoss(state) &&
    boss.closeRangeHeroTimer >= BOSS_CLOSE_PRESSURE.clubTriggerLingerSec
  ) {
    state.nextWindupAt = state.elapsed + 0.85;
    return;
  }
  startBossWindup(state);
}

export function resolveMagmaBurst(state: SimState): void {
  const cx = state.boss.x;
  const cy = state.boss.y + 28;
  const standingForCover = state.obstacles;
  const standingCount = state.obstacles.length;
  const rubbleBefore = state.rubble.length;
  // DR-273: only marked Corridors objects break; cavern walls remain solid.
  const broken = (state.levelId ?? 'arena') === 'corridors'
    ? state.obstacles.filter((o) => {
        if (!o.breakable || !magmaSlamBreaksObstacle(cx, cy, MAGMA_SLAM_RADIUS, o)) return true;
        state.rubble.push({ ...o });
        return false;
      })
    : smashStandingObstaclesInSlam(state.obstacles, state.rubble, cx, cy, MAGMA_SLAM_RADIUS);
  state.obstacles = broken;
  if (broken.length < standingCount) {
    for (let i = rubbleBefore; i < state.rubble.length; i++) {
      const piece = state.rubble[i]!;
      spawnParticle(
        state,
        piece.x + piece.w / 2,
        piece.y + piece.h * 0.55,
        'shatter',
        28,
        8,
      );
    }
    invalidateActorPathsAfterObstacleChange(state.boss, state.imps);
  }

  spawnParticle(state, cx, cy, 'magma', 25, 16);
  state.screenShake = 0.35;

  if (state.hero.shieldActive > 0) {
    state.stats.blocks += 1;
    spawnDamageNumber(state.hero, 'BLOCK', false);
    spawnParticle(state, state.hero.x, state.hero.y, 'spark', 48, 16);
    return;
  }

  if (state.hero.iFrames > 0) {
    state.stats.dodges += 1;
    spawnDamageNumber(state.hero, 'DODGE', false);
    return;
  }

  const coverOx = state.boss.x;
  const coverOy = state.boss.y;
  const heroDist = dist(state.hero, { x: cx, y: cy });
  const heroCovered =
    heroDist <= MAGMA_SLAM_RADIUS &&
    attackLineBlockedByObstacles(coverOx, coverOy, state.hero.x, state.hero.y, standingForCover);
  if (heroDist <= MAGMA_SLAM_RADIUS && !entitySettling(state.hero) && !heroCovered) {
    const dmg = BOSS_DANGER.magmaSlamHeroDamage;
    spawnDamageNumber(state.hero, `-${dmg}`, false);
    audio.sfxHit();
    applyHeroBossHitHurt(state, state.hero, dmg, state.boss.facing, true);
  }

  for (const comp of state.companions) {
    if (comp.ko || !comp.alive) continue;
    const cd = dist(comp, { x: cx, y: cy });
    const covered =
      cd <= MAGMA_SLAM_RADIUS &&
      attackLineBlockedByObstacles(coverOx, coverOy, comp.x, comp.y, standingForCover);
    if (cd <= MAGMA_SLAM_RADIUS && !entitySettling(comp) && !covered) {
      const dmg = COMPANION_DAMAGE.magmaSlam;
      comp.hp = Math.max(0, comp.hp - dmg);
      spawnDamageNumber(comp, `-${dmg}`, false);
      audio.sfxHit();
      const away = facingAwayFromPoint(state.boss.x, state.boss.y, comp.x, comp.y, comp.facing);
      beginVictimStrongHit(comp, away);
      comp.hurtTintFrames = 3;
      comp.hitFlash = 0.35;
      if (comp.hp <= 0) koCompanion(comp);
    }
  }
}

function executeQueued(state: SimState): void {
  const q = state.queued;
  state.queued = null;
  state.pendingExecuteQueue = false;
  if (!q) return;

  const boss = state.boss;
  const hero = state.hero;
  switch (q.kind) {
    case 'interrupt': {
      hero.state = 'interrupt';
      hero.stateTimer = 0.42;
      hero.moveInputLock = true;
      const dir = norm({ x: boss.x - hero.x, y: boss.y - hero.y });
      hero.x += dir.x * 48;
      hero.y += dir.y * 48;
      if (boss.state === 'windup') {
        boss.state = 'stagger';
        boss.staggerTimer = TIMING.staggerDuration;
        boss.vulnerable = true;
        boss.windupTimer = 0;
        boss.interrupted = true;
        boss.ringProgress = 0;
        state.stats.interrupts += 1;
        spawnDamageNumber(boss, 'BREAK!', false);
        spawnParticle(state, boss.x, boss.y - 20, 'spark', 45, 20);
        state.screenShake = 0.25;
      }
      break;
    }
    case 'shield': {
      hero.state = 'shield';
      hero.stateTimer = 0.35;
      hero.shieldActive = 1.0;
      break;
    }
    case 'dodge': {
      const dir = q.dodgeDir ? norm(q.dodgeDir) : hero.dodgeDir;
      hero.dodgeDir = dir;
      hero.state = 'dodge';
      hero.stateTimer = 0.38;
      hero.iFrames = 0.55;
      hero.moveInputLock = true;
      const bodies = actorsBlockingMover(state, hero.id);
      const moved = trySlideMove(
        hero.x,
        hero.y,
        dir.x * 96,
        dir.y * 72,
        hero.bodyR,
        state.obstacles,
        bodies,
        moveBoundsNow(),
        hero.id,
      );
      hero.x = moved.x;
      hero.y = moved.y;
      break;
    }
    case 'heal': {
      if (hero.healCharges > 0) {
        hero.healCharges -= 1;
        const heal = COMBAT.heroHealAmount;
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        state.stats.healsUsed += 1;
        pushScenarioEvent(state, {
          kind: 'heal_applied',
          target: hero.id,
          amount: heal,
          fromQueue: true,
        });
        spawnDamageNumber(hero, `+${heal}`, false);
        spawnParticle(state, hero.x, hero.y, 'heal', 130, 12);
      }
      break;
    }
  }
}

export function queueAction(
  state: SimState,
  kind: QueuedActionKind,
  dodgeDir: Vec2 | null = null,
): boolean {
  if (!state.paused || state.phase !== 'playing') return false;
  state.queued = { kind, dodgeDir };
  return true;
}

export function stepSimulation(state: SimState, dt: number, input: SimInput): void {
  const frameDt = 1 / 60;
  const steps = Math.max(1, Math.round(dt / frameDt));
  for (let s = 0; s < steps; s++) {
    stepSimulationFrame(state, frameDt, input);
    if (state.phase !== 'playing' && state.phase !== 'intro' && state.phase !== 'splash') break;
  }
}

function stepSimulationFrame(state: SimState, dt: number, input: SimInput): void {
  setActiveLevelForState(state);
  if (input.restart && (state.phase === 'victory' || state.phase === 'defeat')) {
    resetCombat(state);
    state.phase = 'playing';
    state.introTimer = 0;
    return;
  }

  if (state.phase === 'splash' && input.startPlay) {
    if (input.startLevel && input.startLevel !== (state.levelId ?? 'arena')) {
      const fresh = createInitialState(input.startLevel, input.startSeed ?? undefined);
      fresh.debugHitboxes = state.debugHitboxes;
      Object.assign(state, fresh);
      delete state.allyLabels;
    }
    state.phase = 'intro';
    state.introTimer = TIMING.introBanner;
    return;
  }

  if (state.phase === 'intro') {
    state.introTimer -= dt;
    if (state.introTimer <= 0) state.phase = 'playing';
    return;
  }

  if (state.phase !== 'playing') return;

  if (state.scenarioRecording) state.scenarioTick += 1;

  if (input.togglePause) {
    if (state.paused && state.queued) {
      state.paused = false;
      state.pendingExecuteQueue = true;
    } else {
      state.paused = !state.paused;
    }
  }

  if (state.paused) {
    if (input.dodgeAim) state.dodgeAim = input.dodgeAim;
    if (input.interrupt) queueAction(state, 'interrupt');
    if (input.shield) queueAction(state, 'shield');
    if (input.dodge) queueAction(state, 'dodge', state.dodgeAim ?? state.hero.dodgeDir);
    if (input.heal) queueAction(state, 'heal');
    if (input.selectCompanion) selectTacticalCompanion(state, input.selectCompanion);
    if (input.setCompanionStance) applyTacticalCompanionStance(state, input.setCompanionStance);
    return;
  }

  if (input.toggleHitboxes) state.debugHitboxes = !state.debugHitboxes;
  if (input.orderHold) orderHold(state);
  if (input.orderFollow) orderFollow(state);

  if (state.pendingExecuteQueue) executeQueued(state);

  state.elapsed += dt;
  state.screenShake = Math.max(0, state.screenShake - dt * 2.5);

  const hero = state.hero;
  if (hero.iFrames > 0) hero.iFrames -= dt;
  if (hero.shieldActive > 0) hero.shieldActive -= dt;
  tickHeroPostChopSlow(hero, dt);

  if (hero.stateTimer > 0) {
    hero.stateTimer -= dt;
    if (hero.stateTimer <= 0 && ['dodge', 'shield', 'interrupt'].includes(hero.state)) {
      hero.moveInputLock = false;
      hero.state = 'idle';
    }
  }

  const tickFlash = (e: { hitFlash: number }) => {
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
  };

  tickHeroHurtFrame(hero, dt);
  stepKnockbackVictims(state);
  for (const imp of state.imps) tickVictimVisualFrame(imp, dt);
  tickVictimVisualFrame(state.boss, dt);
  for (const comp of state.companions) tickVictimVisualFrame(comp, dt);
  tickDamageNumbers(hero);
  tickDamageNumbers(state.boss);
  for (const imp of state.imps) tickDamageNumbers(imp);
  tickFlash(hero);
  tickFlash(state.boss);
  for (const imp of state.imps) tickFlash(imp);
  for (const comp of state.companions) tickFlash(comp);

  if (input.clearWalkSpot) {
    hero.walkSpotTarget = null;
    hero.vx = 0;
    hero.vy = 0;
    if (hero.state === 'move') hero.state = 'idle';
  }

  if (input.walkSpotSet) {
    hero.walkSpotTarget = clampWalkSpotToArena(input.walkSpotSet);
  }

  const keyboardMoving = input.moveAxis.x !== 0 || input.moveAxis.y !== 0;
  if (keyboardMoving) {
    hero.walkSpotTarget = null;
  }

  if (input.attack && !hero.swingActive) {
    hero.walkSpotTarget = null;
    if (keyboardMoving) {
      hero.facing = facingFromAxes(input.moveAxis.x, input.moveAxis.y, hero.facing);
    }
    tryStartHeroSwing(hero);
  }

  if (hero.swingActive) {
    hero.moveInputLock = heroSwingMoveInputLocked(hero.swingFrame, true);
    heroMeleeHitFrame(state, hero);
    hero.swingFrame += 1;
    if (hero.swingFrame >= DEED_STRIKES.total) {
      finishHeroSwing(hero);
    }
  } else {
    tickHeroRecharge(hero);
  }

  const canMove = !hero.moveInputLock;

  if (canMove) {
      let stepVx = 0;
      let stepVy = 0;
      const speedScale = hero.swingActive
        ? chopMoveSpeedMultiplier(true)
        : heroWalkSpeedMultiplier(hero);
      if (keyboardMoving) {
        const vel = axisVelocity(input.moveAxis);
        stepVx = vel.vx * speedScale;
        stepVy = vel.vy * speedScale;
      } else if (hero.walkSpotTarget) {
        const dx = hero.walkSpotTarget.x - hero.x;
        const dy = hero.walkSpotTarget.y - hero.y;
        const d = Math.hypot(dx, dy);
        if (d <= WALK_SPOT_ARRIVAL_RADIUS) {
          hero.walkSpotTarget = null;
        } else {
          stepVx = Math.sign(dx) * Math.min(WALK_SPEED * speedScale, Math.abs(dx));
          stepVy = Math.sign(dy) * Math.min(WALK_SPEED * speedScale, Math.abs(dy));
        }
      }

      hero.vx = stepVx;
      hero.vy = stepVy;
      if (stepVx !== 0 || stepVy !== 0) {
        if (!hero.swingActive) {
          hero.facing = facingFromAxes(stepVx, stepVy, hero.facing);
        }
        hero.state = hero.swingActive ? 'attack' : 'move';
        if (hero.lastMoveDist > 0.08 || stepVx !== 0 || stepVy !== 0) {
          hero.walkCycleFrame += 1;
        }
        const moved = applyHeroContactMove(state, hero, stepVx, stepVy, moveBoundsNow());
        if (moved.moved < 0.01 && (stepVx !== 0 || stepVy !== 0)) {
          hero.walkSpotTarget = null;
          hero.vx = 0;
          hero.vy = 0;
          hero.state = 'idle';
        }
      } else {
        hero.vx = 0;
        hero.vy = 0;
        if (hero.state === 'move') hero.state = 'idle';
      }
  } else if (!hero.swingActive || hero.moveInputLock) {
      hero.vx = 0;
      hero.vy = 0;
  }

  if (input.heal && hero.healCharges > 0) {
    hero.healCharges -= 1;
    const heal = COMBAT.heroHealAmount;
    hero.hp = Math.min(hero.maxHp, hero.hp + heal);
    state.stats.healsUsed += 1;
    pushScenarioEvent(state, {
      kind: 'heal_applied',
      target: hero.id,
      amount: heal,
      fromQueue: false,
    });
    spawnDamageNumber(hero, `+${heal}`, false);
    spawnParticle(state, hero.x, hero.y, 'heal', 130, 10);
  }

  recordHeroTrail(state);
  // v0.2.50 / DR-279: allies are ranged; the melee loop below is kept but not run.
  for (const comp of state.companions) {
    tickDamageNumbers(comp);
    tryApplyQueuedStance(comp);
    if (comp.hp <= 0) koCompanion(comp);
  }
  stepRangedAllies(state, dt, moveBoundsNow());
  stepAllyBolts(state, dt);
  for (const comp of [] as typeof state.companions) {
    tickDamageNumbers(comp);
    tryApplyQueuedStance(comp);
    comp.actionBusy = isCompanionActionBusy(comp);
    if (comp.ko || !comp.alive) {
      comp.actionBusy = false;
      continue;
    }
    tickPostChopSlow(comp, dt);

    const tgtId = pickCompanionTargetResolved(state, comp, comp.stance);
    comp.targetId = tgtId;

    if (comp.swingActive) {
      comp.swingFrame += 1;
      if (comp.swingFrame === COMPANION_STRIKE.windupEnd && tgtId) {
        const entity =
          state.boss.id === tgtId ? state.boss : state.imps.find((i) => i.id === tgtId);
        if (entity && companionStrikeHitsTarget(comp, state, entity as Imp | Boss)) {
          applyCompanionStrikeDamage(state, comp, tgtId);
        }
      }
      if (comp.swingFrame >= COMPANION_STRIKE.total) {
        comp.swingActive = false;
        comp.swingFrame = 0;
        comp.attackCooldown = comp.role === 'front' ? 1.35 : comp.role === 'flank' ? 0.95 : 1.55;
        onCompanionSwingEnded(comp, comp.stance);
      }
      if (comp.stance === 'spread' && isBossQuickSweepState(state.boss.state)) {
        const dodgeStep = spreadSweepDodgeStep(state, comp, dt);
        if (dodgeStep && comp.sweepDodgePhase === 'moving') {
          const scaled = scaleCompanionMeleeStep(comp, dodgeStep);
          const prevX = comp.x;
          const prevY = comp.y;
          const lat = spreadSweepDodgeLateralNudge(comp);
          applyCompanionDodgeContactMove(
            state,
            comp,
            scaled.dx,
            scaled.dy,
            lat.dx,
            lat.dy,
            moveBoundsNow(),
          );
          noteSpreadSweepDodgeMove(comp, comp.x, comp.y, prevX, prevY);
        }
      }
      clampCompanionFeet(comp);
      comp.calmBreathPhase += dt * 0.35;
      if (comp.swingActive) comp.calmBreathPhase = 0;
      comp.animPhase = comp.lastMoveDist > 0.08 ? comp.animPhase + dt * 3 : comp.animPhase * 0.85;
      comp.actionBusy = isCompanionActionBusy(comp);
      continue;
    }

    comp.attackCooldown -= dt;
    const dodgeStep = spreadSweepDodgeStep(state, comp, dt);
    const rawStep = dodgeStep ?? planCompanionMelee(state, comp, comp.stance, dt);
    const step = scaleCompanionMeleeStep(comp, rawStep);
    if (step.facing) comp.facing = step.facing;
    const prevX = comp.x;
    const prevY = comp.y;
    if (comp.sweepDodgePhase === 'moving' && dodgeStep) {
      const lat = spreadSweepDodgeLateralNudge(comp);
      applyCompanionDodgeContactMove(state, comp, step.dx, step.dy, lat.dx, lat.dy, moveBoundsNow());
      noteSpreadSweepDodgeMove(comp, comp.x, comp.y, prevX, prevY);
    } else {
      applyCompanionContactMove(state, comp, step.dx, step.dy, moveBoundsNow());
    }
    clampCompanionFeet(comp);
    comp.animPhase = comp.lastMoveDist > 0.08 ? comp.animPhase + dt * 3 : comp.animPhase * 0.85;
    comp.calmBreathPhase += dt * 0.35;
    if (comp.swingActive) comp.calmBreathPhase = 0;

    if (step.startSwing) {
      comp.swingActive = true;
      comp.swingFrame = 0;
      comp.swingChopFull = true;
    }
    comp.actionBusy = isCompanionActionBusy(comp);
    if (comp.hp <= 0) koCompanion(comp);
  }

  const impDeps: ImpAiDeps = {
    state,
    obstacles: state.obstacles,
    bodiesFor: (id) => actorsBlockingImp(state, id),
    bounds: moveBoundsNow(),
  };
  stepLeaderGroups(state, dt, moveBoundsNow());
  for (let impIndex = 0; impIndex < state.imps.length; impIndex++) {
    const imp = state.imps[impIndex]!;
    if (!imp.alive) continue;
    imp.hopPhase += dt * 6;
    imp.lungeCooldown -= dt;
    if (!imp.lungeHitIds) imp.lungeHitIds = new Set();
    if (!groupControlsImp(state, imp)) stepImpAi(imp, state, dt, impDeps, impIndex);
    if (imp.hp <= 0) {
      imp.hp = 0;
      imp.alive = false;
    }
  }
  stepLivingWands(state, dt, moveBoundsNow());
  stepWandProjectiles(state, dt);
  stepChargers(state, dt, moveBoundsNow());
  stepArchers(state, dt, moveBoundsNow());
  stepArcherArrows(state, dt);
  stepChargerSlashes(state, dt);
  // v0.2.51: enemies can squeeze an ally into a wall; ease overlapping allies back out.
  if (state.imps.some((i) => i.groupRole === 'charger')) for (const comp of state.companions) {
    if (comp.alive && !comp.ko) nudgeFeetOutOfObstaclesGradual(comp, state.obstacles, moveBoundsNow());
  }
  separateCorridorFollowersFromHero(state);
  separateCorridorFollowersFromEachOther(state);
  separateCorridorFollowersFromHero(state);
  enforceImpSoftSeparation(state, moveBoundsNow());

  const boss = state.boss;
  if (boss.alive && boss.state === 'idle' && (state.levelId ?? 'arena') === 'corridors') {
    if (boss.hp < boss.maxHp || partyNotices(boss.x, boss.y, state)) boss.state = 'chase';
  }
  if (boss.alive && !(boss.state === 'idle' && (state.levelId ?? 'arena') === 'corridors')) {
    const bossStateBefore = boss.state;
    if (boss.vulnerableTimer > 0) {
      boss.vulnerableTimer = Math.max(0, boss.vulnerableTimer - dt);
      if (boss.vulnerableTimer <= 0) boss.vulnerable = false;
    }
    if (boss.state === 'stagger') {
      boss.staggerTimer -= dt;
      if (boss.staggerTimer <= 0) {
        boss.vulnerable = false;
        boss.state = 'chase';
        scheduleNextWindup(state);
      }
    }
    if (isBossQuickSweepState(boss.state)) {
      stepBossQuickSweep(state, dt);
      clampBossFeetForVisual(boss);
    } else if (isBossClubComboState(boss.state)) {
      stepBossClubCombo(state, dt);
      clampBossFeetForVisual(boss);
    } else if (boss.state === 'chase') {
      tickBossCloseRangeHeroLinger(state, dt);
      tryCloseRangeBossMelee(state);
      tryStartScheduledWindup(state);
      const bossChaseActors = actorsBlockingMover(state, boss.id).filter((b) =>
        state.companions.some((c) => c.alive && !c.ko && c.id === b.id),
      );
      const chaseGoal = bossChaseGoalPoint(boss, hero, state.companions);
      const chaseStep = stepBossChaseMovement(
        boss,
        chaseGoal.x,
        chaseGoal.y,
        hero,
        state.obstacles,
        moveBoundsNow(),
        state.elapsed,
        bossChaseActors,
      );
      updateBossCompanionBlockFocus(
        boss,
        state.companions,
        bossChaseActors,
        state.elapsed,
        dt,
        chaseStep.moved,
        chaseStep.intentX,
        chaseStep.intentY,
      );
      if (chaseStep.moved > 0.5) {
        for (const comp of state.companions) {
          if (!comp.ko && comp.alive) easeCompanionOutOfBossOverlap(state, comp);
        }
      }
      clampBossFeetForVisual(boss);
    } else if (boss.state === 'windup') {
      boss.windupTimer -= dt;
      boss.ringProgress = 1 - boss.windupTimer / boss.windupTotal;
      clampBossFeetForVisual(boss);
      if (boss.ringProgress >= BOSS_ENCOUNTER.sweepTelegraphFrom) {
        boss.sweepVisible = true;
        const aimWind = bossAttackAimPoint(state);
        boss.sweepHeroX = aimWind.x;
        boss.sweepHeroY = aimWind.y;
      }
      if (boss.windupTimer <= 0) {
        boss.state = 'detonate';
        state.magmaBurstTimer = 0.12;
      }
    } else if (boss.state === 'detonate') {
      state.magmaBurstTimer -= dt;
      if (state.magmaBurstTimer <= 0) {
        resolveMagmaBurst(state);
        boss.state = boss.interrupted ? 'stagger' : 'chase';
        scheduleBossAttackGap(state);
        if (!boss.interrupted) scheduleNextWindup(state);
      }
    }
    if (feetOverlapObstacle(boss.x, boss.y, boss.bodyR, state.obstacles)) {
      nudgeFeetOutOfObstaclesGradual(boss, state.obstacles, moveBoundsNow());
    }
    if (boss.hp <= 0) {
      boss.hp = 0;
      boss.alive = false;
      boss.state = 'dead';
    }

    tickBossCompanionFocus(boss, state.companions, state.elapsed);
    const enteredAttack =
      !isBossCompanionFocusAttackState(bossStateBefore) &&
      isBossCompanionFocusAttackState(boss.state);
    const leftAttack =
      isBossCompanionFocusAttackState(bossStateBefore) && boss.state === 'chase';
    if (enteredAttack) onBossCompanionFocusAttackStart(boss);
    if (leftAttack) onBossCompanionFocusAttackEnd(boss, state.elapsed);
  }

  state.particles = state.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 180 * dt;
    return p.life > 0;
  });

  collectTreasures(state);
  updateAllyLabels(state, dt);
  const corridors = (state.levelId ?? 'arena') === 'corridors';
  const impsDead = corridors || state.imps.every((i) => !i.alive);
  if (impsDead && !boss.alive && state.phase === 'playing') {
    state.phase = 'victory';
    pushScenarioEvent(state, { kind: 'outcome', phase: 'victory' });
  }
}

export function simWindupProgress(state: SimState): number {
  return state.boss.ringProgress;
}

export function simForceWindup(state: SimState): void {
  startBossWindup(state);
}

export function simAdvancePlaying(state: SimState, seconds: number): void {
  state.phase = 'playing';
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i++) {
    stepSimulation(state, 1 / 60, emptyInput());
    if (state.phase !== 'playing') break;
  }
}

export function simTickToDetonation(state: SimState): void {
  if (state.boss.state !== 'windup') startBossWindup(state);
  state.boss.windupTimer = 0.001;
  for (let i = 0; i < 24; i++) {
    stepSimulation(state, 0.02, emptyInput());
    if (state.boss.state !== 'windup' && state.boss.state !== 'detonate') break;
  }
}

export function clampWalkSpotToArena(p: Vec2): Vec2 {
  return {
    x: Math.min(moveBoundsNow().maxX, Math.max(moveBoundsNow().minX, p.x)),
    y: Math.min(moveBoundsNow().maxY, Math.max(moveBoundsNow().minY, p.y)),
  };
}

/** Test helper: export movement slide with arena defaults. */
export function simTryHeroMove(
  state: SimState,
  dx: number,
  dy: number,
): { x: number; y: number } {
  return trySlideMove(
    state.hero.x,
    state.hero.y,
    dx,
    dy,
    state.hero.bodyR,
    state.obstacles,
    actorsBlockingMover(state, state.hero.id),
    moveBoundsNow(),
    state.hero.id,
  );
}

export { damageNumberOffset };
export const TREASURE_POINTS = 100;

/** Walking over a corridor treasure collects it. */
function collectTreasures(state: SimState): void {
  if (!state.treasures || state.treasures.length === 0 || !state.hero.alive) return;
  for (const tr of state.treasures) {
    if (tr.collected) continue;
    if (Math.hypot(tr.x - state.hero.x, tr.y - state.hero.y) <= state.hero.bodyR + 12) {
      tr.collected = true;
      state.treasuresFound = (state.treasuresFound ?? 0) + 1;
      state.treasurePoints = (state.treasurePoints ?? 0) + TREASURE_POINTS;
    }
  }
}
