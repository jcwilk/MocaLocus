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
  clubComboSwingActive,
  partyInClubReach,
} from './bossClubComboGeometry.ts';
import { facingFromAxes } from './combat.ts';
import type { Boss, Companion, Facing4, Hero, SimState } from './types.ts';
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
  if (boss.lastCloseAttack !== 'club') {
    if (tryStartBossClubCombo(state)) {
      boss.lastCloseAttack = 'club';
      return;
    }
    if (tryStartBossQuickSweep(state)) {
      boss.lastCloseAttack = 'sweep';
    }
    return;
  }
  if (tryStartBossQuickSweep(state)) {
    boss.lastCloseAttack = 'sweep';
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
    if (clubComboSwingActive(boss.state, boss.clubComboPhaseT, 1)) {
      resolveClubComboStrikeHits(state, 1);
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
        boss.clubComboHitIds = new Set();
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
    if (clubComboSwingActive(boss.state, boss.clubComboPhaseT, 2)) {
      resolveClubComboStrikeHits(state, 2);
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

function facingSign(f: Facing4): number {
  return f === 'left' ? -1 : f === 'right' ? 1 : 0;
}

function aimShape(base: BossClubComboShape, facing: Facing4): BossClubComboShape {
  const sign = facingSign(facing);
  const leanMul = facing === 'up' || facing === 'down' ? 0.55 : 1;
  let armDeg = base.armDeg;
  let weaponDeg = base.weaponDeg;
  let offArmDeg = base.offArmDeg;
  if (facing === 'down') {
    armDeg = base.armDeg + 78;
    weaponDeg = base.weaponDeg + 78;
    offArmDeg = base.offArmDeg + 40;
  } else if (facing === 'up') {
    armDeg = base.armDeg - 72;
    weaponDeg = base.weaponDeg - 72;
    offArmDeg = base.offArmDeg - 35;
  } else if (facing === 'left') {
    armDeg = 180 - base.armDeg;
    weaponDeg = 180 - base.weaponDeg;
    offArmDeg = 180 - base.offArmDeg;
  }
  return {
    ...base,
    armDeg,
    weaponDeg,
    offArmDeg,
    torsoLeanX: base.torsoLeanX * sign * leanMul,
    torsoOy:
      base.torsoOy +
      (facing === 'down' ? 4 : facing === 'up' ? -3 : 0) +
      (facing === 'left' || facing === 'right' ? 0 : base.torsoLeanX * 0.08),
    headTiltDeg: base.headTiltDeg + (facing === 'down' ? 6 : facing === 'up' ? -6 : 0),
  };
}

export function bossClubComboPose(
  bossState: Boss['state'],
  t: number,
  facing: Facing4,
  swing: 1 | 2 = 1,
): BossClubComboShape {
  const windup1 = bossState === 'clubWindup1';
  const strike1 = bossState === 'clubStrike1';
  const between = bossState === 'clubBetween';
  const strike2 = bossState === 'clubStrike2';
  const recover = bossState === 'clubRecover';

  const WINDUP: BossClubComboShape = {
    scaleY: 1.08,
    scaleX: 0.94,
    torsoOy: -5,
    torsoLeanX: -14,
    armDeg: -108,
    offArmDeg: 38,
    weaponDeg: -118,
    weaponOx: -4,
    headTiltDeg: -12,
  };
  const CHOP: BossClubComboShape = {
    scaleY: 0.78,
    scaleX: 1.16,
    torsoOy: 8,
    torsoLeanX: 18,
    armDeg: 52,
    offArmDeg: 8,
    weaponDeg: 48,
    weaponOx: 14,
    headTiltDeg: 16,
  };
  const BETWEEN: BossClubComboShape = {
    scaleY: 0.9,
    scaleX: 1.06,
    torsoOy: 6,
    torsoLeanX: -6,
    armDeg: 95,
    offArmDeg: -22,
    weaponDeg: 88,
    weaponOx: 8,
    headTiltDeg: -10,
  };
  const BACKHAND: BossClubComboShape = {
    scaleY: 0.86,
    scaleX: 1.12,
    torsoOy: 5,
    torsoLeanX: -16,
    armDeg: -38,
    offArmDeg: 42,
    weaponDeg: -52,
    weaponOx: -6,
    headTiltDeg: 12,
  };
  const OVERSHOOT: BossClubComboShape = {
    scaleY: 0.92,
    scaleX: 1.04,
    torsoOy: 14,
    torsoLeanX: 2,
    armDeg: 78,
    offArmDeg: -12,
    weaponDeg: 74,
    weaponOx: 6,
    headTiltDeg: -8,
  };
  void swing;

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

  const fWindup = aimShape(WINDUP, facing);
  const fChop = aimShape(CHOP, facing);
  const fBetween = aimShape(BETWEEN, facing);
  const fBack = aimShape(BACKHAND, facing);
  const fOver = aimShape(OVERSHOOT, facing);

  if (windup1) {
    const k = easeOutQuad(Math.min(1, t));
    const n0 = aimShape(neutralClubShape(), facing);
    return lerp({ ...n0, torsoLeanX: 0, headTiltDeg: -4 }, fWindup, k);
  }
  if (strike1) {
    const u = Math.min(1, t);
    const k = u * u * (3 - 2 * u);
    return lerp(fWindup, fChop, k);
  }
  if (between) {
    const k = easeInOut(Math.min(1, t));
    return lerp(fChop, fBetween, k);
  }
  if (strike2) {
    const u = Math.min(1, t);
    const k = u * u * (3 - 2 * u);
    return lerp(fBetween, fBack, k);
  }
  if (recover) {
    const u = Math.min(1, t);
    if (u < 0.45) {
      const k = easeInOut(u / 0.45);
      return lerp(fBack, fOver, k);
    }
    const k = easeOutQuad((u - 0.45) / 0.55);
    return lerp(fOver, aimShape(neutralClubShape(), facing), k);
  }
  return aimShape(neutralClubShape(), facing);
}

export function bossClubComboClawOverlay(
  bossState: Boss['state'],
  t: number,
  facing: Facing4,
): MinimalLimbPose | null {
  if (!isBossClubComboState(bossState)) return null;
  const swing: 1 | 2 =
    bossState === 'clubStrike2' || bossState === 'clubRecover' ? 2 : 1;
  const p = bossClubComboPose(bossState, t, facing, swing);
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
    weaponReach: 38,
    weaponThickness: 16,
  };
}