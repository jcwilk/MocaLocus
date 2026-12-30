import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyHeroBossHitHurt } from './heroHurt.ts';
import { BOSS_CLOSE_PRESSURE } from './bossDanger.ts';
import { bossAttackWarningAllowed, scheduleBossAttackGap } from './bossAttackGap.ts';
import { bossAttackAimPoint } from './bossCompanionBlock.ts';
import { entityInBossCloseRange } from './bossCloseRange.ts';
import { isBossQuickSweepState, tryStartBossQuickSweep } from './bossQuickSweep.ts';
import {
  clubComboHitsFeet,
  partyInClubReach,
} from './bossClubComboGeometry.ts';
import { facingFromAxes } from './combat.ts';
import type { Boss, Companion, Hero, SimState } from './types.ts';
import { COMBAT } from './types.ts';
import { bossClawPose, type MinimalLimbPose } from './animation.ts';
import * as audio from './audio.ts';
import {
  beginVictimStrongHit,
  facingAwayFromPoint,
} from './victimHitVisual.ts';

export function isBossClubComboState(state: Boss['state']): boolean {
  return (
    state === 'clubWindup1' ||
    state === 'clubStrike1' ||
    state === 'clubBetween' ||
    state === 'clubStrike2' ||
    state === 'clubRecover'
  );
}

export function bossClubComboBlocked(state: SimState): boolean {
  const b = state.boss;
  return (
    b.state === 'windup' ||
    b.state === 'detonate' ||
    b.state === 'stagger' ||
    isBossQuickSweepState(b.state) ||
    isBossClubComboState(b.state) ||
    state.magmaBurstTimer > 0
  );
}

function aimBossAtTarget(state: SimState): void {
  const aim = bossAttackAimPoint(state);
  const b = state.boss;
  const dx = aim.x - b.x;
  const dy = aim.y - b.y;
  if (Math.hypot(dx, dy) > 0.5) {
    b.facing = facingFromAxes(dx, dy, b.facing);
  }
}

/** Alternate sweep and club when party is in close range (never same attack twice in a row). */
export function tryCloseRangeBossMelee(state: SimState): void {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return;
  const preferClub = boss.lastCloseAttack !== 'club';
  if (preferClub) {
    if (tryStartBossClubCombo(state)) {
      boss.lastCloseAttack = 'club';
      return;
    }
    if (tryStartBossQuickSweep(state)) {
      boss.lastCloseAttack = 'sweep';
    }
  } else {
    if (tryStartBossQuickSweep(state)) {
      boss.lastCloseAttack = 'sweep';
      return;
    }
    if (tryStartBossClubCombo(state)) {
      boss.lastCloseAttack = 'club';
    }
  }
}

export function tryStartBossClubCombo(state: SimState): boolean {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return false;
  if (bossClubComboBlocked(state)) return false;
  if (!bossAttackWarningAllowed(state)) return false;
  if (state.elapsed + 0.001 < boss.nextClubComboAt) return false;
  if (boss.closeRangeHeroTimer < BOSS_CLOSE_PRESSURE.clubTriggerLingerSec) {
    return false;
  }
  const hero = state.hero;
  let inReach = false;
  if (
    hero.alive &&
    partyInClubReach(boss.x, boss.y, boss.bodyR, hero.x, hero.y, COMBAT.bodyHero)
  ) {
    inReach = true;
  }
  if (!inReach) {
    for (const c of state.companions) {
      if (c.ko || !c.alive) continue;
      if (
        partyInClubReach(boss.x, boss.y, boss.bodyR, c.x, c.y, c.bodyR)
      ) {
        inReach = true;
        break;
      }
    }
  }
  if (!inReach) return false;

  aimBossAtTarget(state);
  boss.state = 'clubWindup1';
  boss.clubComboFacing = boss.facing;
  boss.clubComboHitIds = new Set();
  boss.clubComboStrike1Resolved = false;
  boss.clubComboStrike2Resolved = false;
  boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubWindup1Sec;
  boss.clubComboTimer = boss.clubComboPhaseTotal;
  boss.clubComboPhaseT = 0;
  return true;
}

function applyClubHitHero(state: SimState, hero: Hero): void {
  if (hero.iFrames > 0) {
    state.stats.dodges += 1;
    return;
  }
  audio.sfxHit();
  applyHeroBossHitHurt(
    state,
    hero,
    BOSS_CLOSE_PRESSURE.clubHeroDamage,
    state.boss.clubComboFacing,
    true,
  );
}

function applyClubHitCompanion(state: SimState, comp: Companion, dmg: number): void {
  applyEntityDamage(comp, dmg, false);
  comp.hurtTintFrames = 3;
  comp.hitFlash = 0.2;
  audio.sfxHit();
  const away = facingAwayFromPoint(
    state.boss.x,
    state.boss.y,
    comp.x,
    comp.y,
    comp.facing,
  );
  beginVictimStrongHit(comp, away);
  if (comp.hp <= 0) {
    comp.hp = 0;
    comp.ko = true;
  }
}

export function resolveClubComboStrikeHits(state: SimState, swing: 1 | 2): number {
  const boss = state.boss;
  let hits = 0;
  if (swing === 1) state.stats.closeClubCombos += 1;
  const hero = state.hero;
  if (hero.alive && !boss.clubComboHitIds.has(hero.id)) {
    const covered = attackLineBlockedByObstacles(
      boss.x,
      boss.y,
      hero.x,
      hero.y,
      state.obstacles,
    );
    if (
      !covered &&
      clubComboHitsFeet(boss, swing, hero.x, hero.y, 'hero')
    ) {
      boss.clubComboHitIds.add(hero.id);
      hits += 1;
      applyClubHitHero(state, hero);
    }
  }
  for (const comp of state.companions) {
    if (comp.ko || !comp.alive || boss.clubComboHitIds.has(comp.id)) continue;
    if (
      attackLineBlockedByObstacles(boss.x, boss.y, comp.x, comp.y, state.obstacles)
    ) {
      continue;
    }
    if (!clubComboHitsFeet(boss, swing, comp.x, comp.y, 'companion')) continue;
    boss.clubComboHitIds.add(comp.id);
    hits += 1;
    state.stats.closeClubPartyHits += 1;
    applyClubHitCompanion(state, comp, BOSS_CLOSE_PRESSURE.clubCompanionDamage);
  }
  return hits;
}

function partyStillInClubReach(state: SimState): boolean {
  const b = state.boss;
  if (
    state.hero.alive &&
    entityInBossCloseRange(b.x, b.y, b.bodyR, state.hero.x, state.hero.y, COMBAT.bodyHero)
  ) {
    return true;
  }
  for (const c of state.companions) {
    if (c.ko || !c.alive) continue;
    if (entityInBossCloseRange(b.x, b.y, b.bodyR, c.x, c.y, c.bodyR)) return true;
  }
  return false;
}

export function stepBossClubCombo(state: SimState, dt: number): void {
  const boss = state.boss;
  if (!isBossClubComboState(boss.state)) return;

  const total = boss.clubComboPhaseTotal;
  boss.clubComboTimer -= dt;
  if (boss.clubComboTimer < 1e-6) boss.clubComboTimer = 0;
  boss.clubComboPhaseT = total > 0 ? 1 - Math.max(0, boss.clubComboTimer) / total : 1;

  if (boss.state === 'clubWindup1' && boss.clubComboTimer <= 0) {
    boss.facing = boss.clubComboFacing;
    boss.state = 'clubStrike1';
    boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubStrike1Sec;
    boss.clubComboTimer = boss.clubComboPhaseTotal;
    boss.clubComboPhaseT = 0;
    boss.clubComboStrike1Resolved = false;
  } else if (boss.state === 'clubStrike1') {
    if (!boss.clubComboStrike1Resolved && boss.clubComboPhaseT >= 0.5) {
      resolveClubComboStrikeHits(state, 1);
      boss.clubComboStrike1Resolved = true;
    }
    if (boss.clubComboTimer <= 0) {
      boss.state = 'clubBetween';
      boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubBetweenSec;
      boss.clubComboTimer = boss.clubComboPhaseTotal;
      boss.clubComboPhaseT = 0;
    }
  } else if (boss.state === 'clubBetween') {
    if (boss.clubComboTimer <= boss.clubComboPhaseTotal * 0.4) {
      aimBossAtTarget(state);
      boss.clubComboFacing = boss.facing;
    }
    if (boss.clubComboTimer <= 0) {
      if (partyStillInClubReach(state)) {
        boss.state = 'clubStrike2';
        boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubStrike2Sec;
        boss.clubComboTimer = boss.clubComboPhaseTotal;
        boss.clubComboPhaseT = 0;
        boss.clubComboStrike2Resolved = false;
      } else {
        boss.state = 'clubRecover';
        boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubRecoverSec;
        boss.clubComboTimer = boss.clubComboPhaseTotal;
        boss.clubComboPhaseT = 0;
      }
    }
  } else if (boss.state === 'clubStrike2') {
    if (!boss.clubComboStrike2Resolved && boss.clubComboPhaseT >= 0.5) {
      resolveClubComboStrikeHits(state, 2);
      boss.clubComboStrike2Resolved = true;
    }
    if (boss.clubComboTimer <= 0) {
      boss.state = 'clubRecover';
      boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubRecoverSec;
      boss.clubComboTimer = boss.clubComboPhaseTotal;
      boss.clubComboPhaseT = 0;
    }
  } else if (boss.state === 'clubRecover' && boss.clubComboTimer <= 0) {
    boss.state = 'chase';
    boss.clubComboHitIds = new Set();
    boss.nextClubComboAt = state.elapsed + BOSS_CLOSE_PRESSURE.clubComboCooldownSec;
    scheduleBossAttackGap(state);
  }
}

export function tickBossCloseRangeHeroLinger(state: SimState, dt: number): void {
  const boss = state.boss;
  if (heroInCloseRangeForClub(state)) {
    boss.closeRangeHeroTimer += dt;
  } else {
    boss.closeRangeHeroTimer = 0;
  }
}

function heroInCloseRangeForClub(state: SimState): boolean {
  const h = state.hero;
  const b = state.boss;
  return (
    h.alive &&
    entityInBossCloseRange(b.x, b.y, b.bodyR, h.x, h.y, COMBAT.bodyHero)
  );
}

function easeOutQuad(u: number): number {
  return 1 - (1 - u) ** 2;
}

function easeInOut(u: number): number {
  return u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
}

export interface BossClubComboShape {
  scaleY: number;
  scaleX: number;
  torsoOy: number;
  torsoLeanX: number;
  armDeg: number;
  offArmDeg: number;
  weaponDeg: number;
  weaponOx: number;
  headTiltDeg: number;
}

function neutralClubShape(): BossClubComboShape {
  const n = bossClawPose(0);
  return {
    scaleY: 1,
    scaleX: 1,
    torsoOy: n.torsoOy,
    torsoLeanX: n.torsoLeanX,
    armDeg: n.armDeg,
    offArmDeg: n.offArmDeg,
    weaponDeg: n.weaponDeg,
    weaponOx: n.weaponOx,
    headTiltDeg: n.headTiltDeg,
  };
}

export function bossClubComboPose(bossState: Boss['state'], t: number): BossClubComboShape {
  const windup1 = bossState === 'clubWindup1';
  const strike1 = bossState === 'clubStrike1';
  const between = bossState === 'clubBetween';
  const strike2 = bossState === 'clubStrike2';
  const recover = bossState === 'clubRecover';

  const WINDUP: BossClubComboShape = {
    scaleY: 1.08,
    scaleX: 0.94,
    torsoOy: -4,
    torsoLeanX: -6,
    armDeg: -95,
    offArmDeg: 42,
    weaponDeg: -88,
    weaponOx: -8,
    headTiltDeg: -8,
  };
  const CHOP: BossClubComboShape = {
    scaleY: 0.82,
    scaleX: 1.14,
    torsoOy: 6,
    torsoLeanX: 10,
    armDeg: 58,
    offArmDeg: 12,
    weaponDeg: 52,
    weaponOx: 12,
    headTiltDeg: 14,
  };
  const BETWEEN: BossClubComboShape = {
    scaleY: 0.92,
    scaleX: 1.05,
    torsoOy: 10,
    torsoLeanX: -4,
    armDeg: 118,
    offArmDeg: -28,
    weaponDeg: 105,
    weaponOx: 6,
    headTiltDeg: -12,
  };
  const BACKHAND: BossClubComboShape = {
    scaleY: 0.88,
    scaleX: 1.1,
    torsoOy: 4,
    torsoLeanX: -8,
    armDeg: -42,
    offArmDeg: 38,
    weaponDeg: -48,
    weaponOx: -10,
    headTiltDeg: 10,
  };
  const RECOVER_LOW: BossClubComboShape = {
    scaleY: 0.9,
    scaleX: 1.02,
    torsoOy: 12,
    torsoLeanX: 0,
    armDeg: 72,
    offArmDeg: -8,
    weaponDeg: 68,
    weaponOx: 4,
    headTiltDeg: -4,
  };

  const lerp = (a: BossClubComboShape, b: BossClubComboShape, k: number): BossClubComboShape => ({
    scaleY: a.scaleY + (b.scaleY - a.scaleY) * k,
    scaleX: a.scaleX + (b.scaleX - a.scaleX) * k,
    torsoOy: a.torsoOy + (b.torsoOy - a.torsoOy) * k,
    torsoLeanX: a.torsoLeanX + (b.torsoLeanX - a.torsoLeanX) * k,
    armDeg: a.armDeg + (b.armDeg - a.armDeg) * k,
    offArmDeg: a.offArmDeg + (b.offArmDeg - a.offArmDeg) * k,
    weaponDeg: a.weaponDeg + (b.weaponDeg - a.weaponDeg) * k,
    weaponOx: a.weaponOx + (b.weaponOx - a.weaponOx) * k,
    headTiltDeg: a.headTiltDeg + (b.headTiltDeg - a.headTiltDeg) * k,
  });

  if (windup1) {
    const k = easeOutQuad(Math.min(1, t));
    const n0 = neutralClubShape();
    return lerp({ ...n0, torsoLeanX: 0, headTiltDeg: -4 }, WINDUP, k);
  }
  if (strike1) {
    const k = easeInOut(Math.min(1, t));
    return lerp(WINDUP, CHOP, k);
  }
  if (between) {
    const k = easeInOut(Math.min(1, t));
    return lerp(CHOP, BETWEEN, k);
  }
  if (strike2) {
    const k = easeInOut(Math.min(1, t));
    return lerp(BETWEEN, BACKHAND, k);
  }
  if (recover) {
    const settleStart = 1 / 3;
    if (t < settleStart) {
      const k = t / settleStart;
      return lerp(BACKHAND, RECOVER_LOW, k * 1.1);
    }
    const k = (t - settleStart) / (1 - settleStart);
    return lerp(RECOVER_LOW, neutralClubShape(), easeOutQuad(k));
  }
  return neutralClubShape();
}

export function bossClubComboClawOverlay(
  bossState: Boss['state'],
  t: number,
): MinimalLimbPose | null {
  if (!isBossClubComboState(bossState)) return null;
  const p = bossClubComboPose(bossState, t);
  const base = bossClawPose(0);
  return {
    ...base,
    torsoOx: 0,
    torsoLeanX: p.torsoLeanX,
    torsoOy: p.torsoOy,
    headTiltDeg: p.headTiltDeg,
    armDeg: p.armDeg,
    offArmDeg: p.offArmDeg,
    legDegL: 178,
    legDegR: 182,
    weaponDeg: p.weaponDeg,
    weaponOx: p.weaponOx,
  };
}