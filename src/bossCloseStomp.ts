import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyEnemyHitFeel } from './hitFeel.ts';
import { BOSS_CLOSE_PRESSURE } from './bossDanger.ts';
import { bossAttackWarningAllowed, scheduleBossAttackGap } from './bossAttackGap.ts';
import { entityInBossCloseRange } from './bossCloseRange.ts';
import { isBossQuickSweepState } from './bossQuickSweep.ts';
import type { Boss, Companion, Hero, SimState } from './types.ts';
import { COMBAT } from './types.ts';
import type { MinimalLimbPose } from './animation.ts';

export function isBossCloseStompState(state: Boss['state']): boolean {
  return state === 'stompWindup' || state === 'stompStrike' || state === 'stompRecover';
}

export function bossCloseStompBlocked(state: SimState): boolean {
  const b = state.boss;
  return (
    b.state === 'windup' ||
    b.state === 'detonate' ||
    b.state === 'stagger' ||
    isBossQuickSweepState(b.state) ||
    isBossCloseStompState(b.state) ||
    state.magmaBurstTimer > 0
  );
}

function heroInCloseRangeForStomp(state: SimState): boolean {
  const h = state.hero;
  const b = state.boss;
  return (
    h.alive &&
    entityInBossCloseRange(b.x, b.y, b.bodyR, h.x, h.y, COMBAT.bodyHero)
  );
}

export function tryStartBossCloseStomp(state: SimState): boolean {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return false;
  if (bossCloseStompBlocked(state)) return false;
  if (!bossAttackWarningAllowed(state)) return false;
  if (state.elapsed + 0.001 < boss.nextStompAt) return false;
  if (boss.closeRangeHeroTimer < BOSS_CLOSE_PRESSURE.stompTriggerLingerSec) return false;

  boss.state = 'stompWindup';
  boss.stompHitIds = new Set();
  boss.stompStrikeResolved = false;
  boss.stompPhaseTotal = BOSS_CLOSE_PRESSURE.stompWindupSec;
  boss.stompTimer = boss.stompPhaseTotal;
  boss.stompPhaseT = 0;
  return true;
}

function pointInStompCircle(boss: Boss, px: number, py: number): boolean {
  const dx = px - boss.x;
  const dy = py - boss.y;
  return dx * dx + dy * dy <= BOSS_CLOSE_PRESSURE.stompRadius ** 2;
}

function applyStompHero(state: SimState, hero: Hero): void {
  if (hero.iFrames > 0) {
    state.stats.dodges += 1;
    return;
  }
  const dmg = BOSS_CLOSE_PRESSURE.stompHeroDamage;
  state.stats.damageTaken += dmg;
  applyEntityDamage(hero, dmg, false);
  applyEnemyHitFeel(hero, 'flinch', { movementLock: false });
  if (hero.hp <= 0) {
    hero.alive = false;
    state.phase = 'defeat';
  }
}

function applyStompCompanion(comp: Companion, dmg: number): void {
  applyEntityDamage(comp, dmg, false);
  comp.hurtTintFrames = 3;
  comp.hitFlash = 0.2;
  comp.hitReaction = 'flinch';
  comp.hitReactionTimer = 0;
  if (comp.hp <= 0) {
    comp.hp = 0;
    comp.ko = true;
  }
}

export function resolveBossCloseStompHits(state: SimState): number {
  const boss = state.boss;
  let hits = 0;
  state.stats.closeStomps += 1;
  const hero = state.hero;
  if (hero.alive && !boss.stompHitIds.has(hero.id)) {
    if (
      pointInStompCircle(boss, hero.x, hero.y) &&
      !attackLineBlockedByObstacles(boss.x, boss.y, hero.x, hero.y, state.obstacles)
    ) {
      boss.stompHitIds.add(hero.id);
      hits += 1;
      applyStompHero(state, hero);
    }
  }
  for (const comp of state.companions) {
    if (comp.ko || !comp.alive || boss.stompHitIds.has(comp.id)) continue;
    if (!pointInStompCircle(boss, comp.x, comp.y)) continue;
    if (attackLineBlockedByObstacles(boss.x, boss.y, comp.x, comp.y, state.obstacles)) {
      continue;
    }
    boss.stompHitIds.add(comp.id);
    hits += 1;
    applyStompCompanion(comp, BOSS_CLOSE_PRESSURE.stompCompanionDamage);
  }
  state.stats.closeStompPartyHits += hits;
  return hits;
}

export function stepBossCloseStomp(state: SimState, dt: number): void {
  const boss = state.boss;
  if (!isBossCloseStompState(boss.state)) return;

  const total = boss.stompPhaseTotal;
  boss.stompTimer -= dt;
  boss.stompPhaseT = total > 0 ? 1 - Math.max(0, boss.stompTimer) / total : 1;

  if (boss.state === 'stompWindup' && boss.stompTimer <= 0) {
    boss.state = 'stompStrike';
    boss.stompPhaseTotal = BOSS_CLOSE_PRESSURE.stompStrikeSec;
    boss.stompTimer = boss.stompPhaseTotal;
    boss.stompPhaseT = 0;
    boss.stompStrikeResolved = false;
  } else if (boss.state === 'stompStrike') {
    if (!boss.stompStrikeResolved && boss.stompPhaseT >= 0.98) {
      resolveBossCloseStompHits(state);
      boss.stompStrikeResolved = true;
    }
    if (boss.stompTimer <= 0) {
      boss.state = 'stompRecover';
      boss.stompPhaseTotal = BOSS_CLOSE_PRESSURE.stompRecoverSec;
      boss.stompTimer = boss.stompPhaseTotal;
      boss.stompPhaseT = 0;
    }
  } else if (boss.state === 'stompRecover' && boss.stompTimer <= 0) {
    boss.state = 'chase';
    boss.stompHitIds = new Set();
    boss.nextStompAt = state.elapsed + BOSS_CLOSE_PRESSURE.stompCooldownSec;
    scheduleBossAttackGap(state);
  }
}

export function tickBossCloseRangeHeroLinger(state: SimState, dt: number): void {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return;
  if (heroInCloseRangeForStomp(state)) {
    boss.closeRangeHeroTimer += dt;
  } else {
    boss.closeRangeHeroTimer = 0;
  }
}

export type BossCloseStompShape = {
  scaleY: number;
  scaleX: number;
  torsoOy: number;
  legLift: number;
  armDeg: number;
  offArmDeg: number;
};

function easeInQuad(u: number): number {
  return u * u;
}

/** Feet stay on the boss ground anchor; shadow drawn separately at feet. */
export function bossCloseStompPose(bossState: Boss['state'], t: number): BossCloseStompShape {
  const windup = bossState === 'stompWindup';
  const strike = bossState === 'stompStrike';
  const recover = bossState === 'stompRecover';

  const CROUCH: BossCloseStompShape = {
    scaleY: 0.85,
    scaleX: 1.12,
    torsoOy: 5,
    legLift: 0,
    armDeg: 38,
    offArmDeg: -38,
  };
  const TALL: BossCloseStompShape = {
    scaleY: 1.12,
    scaleX: 0.93,
    torsoOy: -6,
    legLift: 18,
    armDeg: -72,
    offArmDeg: 72,
  };
  const LAND: BossCloseStompShape = {
    scaleY: 0.8,
    scaleX: 1.2,
    torsoOy: 8,
    legLift: 0,
    armDeg: 52,
    offArmDeg: -52,
  };

  if (windup) {
    const u = Math.max(0, Math.min(1, t));
    if (u < 1 / 3) {
      const k = u / (1 / 3);
      return {
        scaleY: 1 + (CROUCH.scaleY - 1) * k,
        scaleX: 1 + (CROUCH.scaleX - 1) * k,
        torsoOy: CROUCH.torsoOy * k,
        legLift: 0,
        armDeg: CROUCH.armDeg * k,
        offArmDeg: CROUCH.offArmDeg * k,
      };
    }
    if (u < 2 / 3) {
      const k = (u - 1 / 3) / (1 / 3);
      return {
        scaleY: CROUCH.scaleY + (TALL.scaleY - CROUCH.scaleY) * k,
        scaleX: CROUCH.scaleX + (TALL.scaleX - CROUCH.scaleX) * k,
        torsoOy: CROUCH.torsoOy + (TALL.torsoOy - CROUCH.torsoOy) * k,
        legLift: TALL.legLift * k,
        armDeg: CROUCH.armDeg + (TALL.armDeg - CROUCH.armDeg) * k,
        offArmDeg: CROUCH.offArmDeg + (TALL.offArmDeg - CROUCH.offArmDeg) * k,
      };
    }
    return { ...TALL };
  }

  if (strike) {
    const drop = easeInQuad(Math.max(0, Math.min(1, t)));
    return {
      scaleY: TALL.scaleY + (LAND.scaleY - TALL.scaleY) * drop,
      scaleX: TALL.scaleX + (LAND.scaleX - TALL.scaleX) * drop,
      torsoOy: TALL.torsoOy + (LAND.torsoOy - TALL.torsoOy) * drop,
      legLift: TALL.legLift * (1 - drop),
      armDeg: TALL.armDeg + (LAND.armDeg - TALL.armDeg) * drop,
      offArmDeg: TALL.offArmDeg + (LAND.offArmDeg - TALL.offArmDeg) * drop,
    };
  }

  if (recover) {
    const holdEnd = 0.08 / BOSS_CLOSE_PRESSURE.stompRecoverSec;
    if (t < holdEnd) return { ...LAND };
    const k = (t - holdEnd) / (1 - holdEnd);
    return {
      scaleY: LAND.scaleY + (1 - LAND.scaleY) * k,
      scaleX: LAND.scaleX + (1 - LAND.scaleX) * k,
      torsoOy: LAND.torsoOy * (1 - k),
      legLift: 0,
      armDeg: LAND.armDeg * (1 - k),
      offArmDeg: LAND.offArmDeg * (1 - k),
    };
  }

  return { scaleY: 1, scaleX: 1, torsoOy: 0, legLift: 0, armDeg: 0, offArmDeg: 0 };
}

export function bossCloseStompClawOverlay(
  bossState: Boss['state'],
  t: number,
): MinimalLimbPose | null {
  if (!isBossCloseStompState(bossState)) return null;
  const p = bossCloseStompPose(bossState, t);
  return {
    torsoOx: 0,
    torsoLeanX: 0,
    torsoOy: p.torsoOy,
    headTiltDeg: bossState === 'stompStrike' && t > 0.5 ? 12 : -6,
    armDeg: p.armDeg,
    offArmDeg: p.offArmDeg,
    legDegL: 190 - p.legLift,
    legDegR: 170 + p.legLift * 0.4,
    weaponDeg: 0,
    weaponReach: 0,
    weaponThickness: 0,
    hurtboxShiftX: 0,
    hurtboxShiftY: 0,
    weaponOx: 0,
    weaponOy: -8,
  };
}