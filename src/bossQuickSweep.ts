import { bodyHurtboxRect, hitboxForFacing, rectsOverlap } from './combat.ts';
import {
  onBossQuickSweepEnded,
  onBossQuickSweepWindupStart,
  tallySpreadSweepAvoidance,
} from './companionSpreadSweepDodge.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyHeroLightHurt } from './heroHurt.ts';
import { beginVictimLightHit } from './victimHitVisual.ts';
import { bossQuickSweepDirWithFocus } from './bossCompanionBlock.ts';
import { BOSS_DANGER, bossScaledQuickSweepCadence } from './bossDanger.ts';
import { bossAttackWarningAllowed, scheduleBossAttackGap } from './bossAttackGap.ts';
import { heroInBossSweepReach, heroStackedOnBoss } from './bossCloseRange.ts';
import { isBossClubComboState } from './bossClubCombo.ts';
import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import type { Boss, Companion, Facing4, Hero, Rect, SimState } from './types.ts';
import { BODY_HURTBOXES, COMBAT } from './types.ts';
import type { MinimalLimbPose } from './animation.ts';
import * as audio from './audio.ts';

export const BOSS_QUICK_SWEEP = {
  windupMin: 0.48,
  windupMax: 0.58,
  strikeMin: 0.18,
  strikeMax: 0.24,
  recoverMin: 0.4,
  recoverMax: 0.5,
  /** Between-sweep spacing; see BOSS_DANGER (wind-up phases below stay fixed). */
  cadenceMin: BOSS_DANGER.quickSweepCadenceMin,
  cadenceMax: BOSS_DANGER.quickSweepCadenceMax,
  /** Do not start a sweep this many seconds before a scheduled magma windup. */
  preChargeBuffer: 1.25,
  /** Symmetric horizontal reach (fixes legacy 48 vs 60 chop asymmetry for this attack). */
  reach: 54,
  thickness: 76,
  anchorOy: -14,
  heroDamage: BOSS_DANGER.quickSweepHeroDamage,
  companionDamage: 12,
} as const;

export const BOSS_SWEEP_SIDES: Facing4[] = ['left', 'right', 'up', 'down'];

export function bossQuickSweepAnchorY(bossY: number): number {
  return bossY + BOSS_QUICK_SWEEP.anchorOy;
}

export function bossQuickSweepHitRect(bossX: number, bossY: number, dir: Facing4): Rect {
  const ay = bossQuickSweepAnchorY(bossY);
  return hitboxForFacing(bossX, ay, dir, BOSS_QUICK_SWEEP.reach, BOSS_QUICK_SWEEP.thickness);
}

export function partySideOfBoss(bossX: number, bossY: number, px: number, py: number): Facing4 {
  const ax = bossX;
  const ay = bossQuickSweepAnchorY(bossY);
  const dx = px - ax;
  const dy = py - ay;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

function livingParty(
  state: SimState,
): { id: string; x: number; y: number; kind: 'hero' | 'companion'; bodyR: number }[] {
  const out: {
    id: string;
    x: number;
    y: number;
    kind: 'hero' | 'companion';
    bodyR: number;
  }[] = [];
  if (state.hero.alive) {
    out.push({
      id: state.hero.id,
      x: state.hero.x,
      y: state.hero.y,
      kind: 'hero',
      bodyR: COMBAT.bodyHero,
    });
  }
  for (const c of state.companions) {
    if (!c.ko && c.alive) {
      out.push({ id: c.id, x: c.x, y: c.y, kind: 'companion', bodyR: c.bodyR });
    }
  }
  return out;
}

function entityTouchesBoss(
  bossX: number,
  bossY: number,
  bossBodyR: number,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  return Math.hypot(feetX - bossX, feetY - bossY) <= bossBodyR + bodyR + 2;
}

export function sweepHitsPartyMember(
  bossX: number,
  bossY: number,
  bossBodyR: number,
  dir: Facing4,
  feetX: number,
  feetY: number,
  bodyR: number,
  kind: 'hero' | 'companion',
): boolean {
  const rect = bossQuickSweepHitRect(bossX, bossY, dir);
  const box = bodyHurtboxRect(feetX, feetY, BODY_HURTBOXES[kind]);
  if (rectsOverlap(rect, box)) return true;
  if (
    kind === 'hero' &&
    Math.hypot(feetX - bossX, feetY - bossY) <= bossBodyR + bodyR - 1
  ) {
    return true;
  }
  if (!entityTouchesBoss(bossX, bossY, bossBodyR, feetX, feetY, bodyR)) return false;
  return partySideOfBoss(bossX, bossY, feetX, feetY) === dir;
}

export function countPartyOnSweepSide(
  bossX: number,
  bossY: number,
  dir: Facing4,
  state: SimState,
): number {
  const bossBodyR = state.boss.bodyR;
  let n = 0;
  for (const m of livingParty(state)) {
    if (sweepHitsPartyMember(bossX, bossY, bossBodyR, dir, m.x, m.y, m.bodyR, m.kind)) {
      n += 1;
    }
  }
  return n;
}

/** Side with the most party in reach; ties favor the hero's side. */
export function pickBossQuickSweepDirection(state: SimState): Facing4 | null {
  const boss = state.boss;
  if (!boss.alive) return null;
  const heroSide = partySideOfBoss(boss.x, boss.y, state.hero.x, state.hero.y);
  let best: Facing4 | null = null;
  let bestN = 0;
  for (const dir of BOSS_SWEEP_SIDES) {
    const n = countPartyOnSweepSide(boss.x, boss.y, dir, state);
    if (n === 0) continue;
    if (n > bestN || (n === bestN && dir === heroSide)) {
      bestN = n;
      best = dir;
    }
  }
  return bossQuickSweepDirWithFocus(boss, state.companions, best, (dir) =>
    countPartyOnSweepSide(boss.x, boss.y, dir, state),
  );
}

function phaseDuration(min: number, max: number, seed: number): number {
  return min + (seed % 10) * ((max - min) / 10);
}

export function scheduleNextQuickSweep(state: SimState, atElapsed = state.elapsed): void {
  const seed =
    state.boss.windupIndex * 5 +
    Math.floor(atElapsed * 3) +
    state.boss.id.charCodeAt(0);
  const inClose = heroInBossSweepReach(state);
  state.nextQuickSweepAt =
    atElapsed + bossScaledQuickSweepCadence(state.boss, seed, inClose);
}

export function bossQuickSweepBlocked(state: SimState): boolean {
  const b = state.boss;
  return (
    b.state === 'windup' ||
    b.state === 'detonate' ||
    b.state === 'stagger' ||
    isBossClubComboState(b.state) ||
    state.magmaBurstTimer > 0
  );
}

export function bossQuickSweepTooNearScheduledCharge(state: SimState): boolean {
  const buffer = heroStackedOnBoss(state) ? 0.2 : BOSS_QUICK_SWEEP.preChargeBuffer;
  return state.elapsed + buffer >= state.nextWindupAt - 0.02;
}

export function isBossQuickSweepState(state: Boss['state']): boolean {
  return state === 'sweepWindup' || state === 'sweepStrike' || state === 'sweepRecover';
}

export function tryStartBossQuickSweep(state: SimState): boolean {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return false;
  if (bossQuickSweepBlocked(state)) return false;
  if (!bossAttackWarningAllowed(state)) return false;
  if (state.elapsed + 0.001 < state.nextQuickSweepAt) return false;
  if (bossQuickSweepTooNearScheduledCharge(state)) {
    state.nextQuickSweepAt = state.elapsed + 0.4;
    return false;
  }
  const dir = pickBossQuickSweepDirection(state);
  if (!dir) {
    state.nextQuickSweepAt = state.elapsed + 0.45;
    return false;
  }
  const seed = boss.windupIndex + boss.id.length + Math.floor(state.elapsed);
  boss.state = 'sweepWindup';
  boss.quickSweepDir = dir;
  boss.facing = dir;
  boss.quickSweepHitIds = new Set();
  boss.quickSweepStrikeResolved = false;
  boss.quickSweepPhaseTotal = phaseDuration(
    BOSS_QUICK_SWEEP.windupMin,
    BOSS_QUICK_SWEEP.windupMax,
    seed,
  );
  boss.quickSweepTimer = boss.quickSweepPhaseTotal;
  boss.quickSweepPhaseT = 0;
  onBossQuickSweepWindupStart(state);
  return true;
}

function applySweepHitToHero(state: SimState, hero: Hero): void {
  if (hero.iFrames > 0) {
    state.stats.dodges += 1;
    return;
  }
  const dmg = BOSS_QUICK_SWEEP.heroDamage;
  state.stats.damageTaken += dmg;
  applyHeroLightHurt(state, hero, dmg, state.boss.facing);
}

function applySweepHitToCompanion(
  boss: SimState['boss'],
  comp: Companion,
  dmg: number,
): void {
  applyEntityDamage(comp, dmg, false);
  comp.hurtTintFrames = 3;
  comp.hitFlash = 0.2;
  audio.sfxHit();
  beginVictimLightHit(
    comp,
    boss.quickSweepDir === 'left' || boss.quickSweepDir === 'up' ? 'left' : 'right',
  );
  if (comp.hp <= 0) {
    comp.hp = 0;
    comp.ko = true;
  }
}

export function resolveBossQuickSweepHits(state: SimState): number {
  const boss = state.boss;
  let hits = 0;
  let damage = 0;
  const hero = state.hero;
  const sweepOx = boss.x;
  const sweepOy = boss.y;
  if (hero.alive && !boss.quickSweepHitIds.has(hero.id)) {
    const covered = attackLineBlockedByObstacles(
      sweepOx,
      sweepOy,
      hero.x,
      hero.y,
      state.obstacles,
    );
    const inSweep = sweepHitsPartyMember(
      boss.x,
      boss.y,
      boss.bodyR,
      boss.quickSweepDir,
      hero.x,
      hero.y,
      COMBAT.bodyHero,
      'hero',
    );
    if (inSweep && !covered) {
      boss.quickSweepHitIds.add(hero.id);
      hits += 1;
      const before = hero.hp;
      applySweepHitToHero(state, hero);
      damage += before - hero.hp;
    }
  }
  for (const comp of state.companions) {
    if (comp.ko || !comp.alive || boss.quickSweepHitIds.has(comp.id)) continue;
    if (
      !sweepHitsPartyMember(
        boss.x,
        boss.y,
        boss.bodyR,
        boss.quickSweepDir,
        comp.x,
        comp.y,
        comp.bodyR,
        'companion',
      )
    ) {
      continue;
    }
    if (
      attackLineBlockedByObstacles(sweepOx, sweepOy, comp.x, comp.y, state.obstacles)
    ) {
      continue;
    }
    boss.quickSweepHitIds.add(comp.id);
    hits += 1;
    const before = comp.hp;
    applySweepHitToCompanion(boss, comp, BOSS_QUICK_SWEEP.companionDamage);
    damage += before - comp.hp;
  }
  tallySpreadSweepAvoidance(state);
  state.stats.quickSweeps += 1;
  state.stats.quickSweepPartyHits += hits;
  state.quickSweepLog.push({
    elapsed: state.elapsed,
    dir: boss.quickSweepDir,
    partyHits: hits,
    damage,
  });
  return hits;
}

export function stepBossQuickSweep(state: SimState, dt: number): void {
  const boss = state.boss;
  if (!isBossQuickSweepState(boss.state)) return;

  const total = boss.quickSweepPhaseTotal;
  boss.quickSweepTimer -= dt;
  boss.quickSweepPhaseT = total > 0 ? 1 - Math.max(0, boss.quickSweepTimer) / total : 1;

  if (boss.state === 'sweepWindup' && boss.quickSweepTimer <= 0) {
    const seed = boss.windupIndex + Math.floor(state.elapsed * 10);
    boss.state = 'sweepStrike';
    boss.quickSweepPhaseTotal = phaseDuration(
      BOSS_QUICK_SWEEP.strikeMin,
      BOSS_QUICK_SWEEP.strikeMax,
      seed + 1,
    );
    boss.quickSweepTimer = boss.quickSweepPhaseTotal;
    boss.quickSweepPhaseT = 0;
    boss.quickSweepStrikeResolved = false;
  } else if (boss.state === 'sweepStrike') {
    if (!boss.quickSweepStrikeResolved && boss.quickSweepPhaseT >= 0.72) {
      resolveBossQuickSweepHits(state);
      boss.quickSweepStrikeResolved = true;
    }
    if (boss.quickSweepTimer <= 0) {
      const seed = boss.windupIndex + Math.floor(state.elapsed * 7);
      boss.state = 'sweepRecover';
      boss.quickSweepPhaseTotal = phaseDuration(
        BOSS_QUICK_SWEEP.recoverMin,
        BOSS_QUICK_SWEEP.recoverMax,
        seed + 2,
      );
      boss.quickSweepTimer = boss.quickSweepPhaseTotal;
      boss.quickSweepPhaseT = 0;
    }
  } else if (boss.state === 'sweepRecover' && boss.quickSweepTimer <= 0) {
    boss.state = 'chase';
    boss.quickSweepHitIds = new Set();
    onBossQuickSweepEnded(state);
    scheduleBossAttackGap(state);
    scheduleNextQuickSweep(state);
  }
}

/** Claw pose for quick sweep (distinct from magma windup). */
export function bossQuickSweepClawPose(
  dir: Facing4,
  bossState: Boss['state'],
  t: number,
): MinimalLimbPose {
  const windup = bossState === 'sweepWindup';
  const strike = bossState === 'sweepStrike';
  const lean = windup ? -6 - t * 8 : strike ? 4 + t * 6 : -2 + (1 - t) * 2;
  const armPull = windup ? -95 - t * 25 : strike ? -20 + t * 70 : -35;
  const weapon = windup ? -88 - t * 20 : strike ? 15 + t * 55 : 10;
  const head = dir === 'up' ? -14 : dir === 'down' ? 10 : dir === 'left' ? -8 : 8;
  const torsoLeanX =
    dir === 'left' ? -8 - t * 6 : dir === 'right' ? 8 + t * 6 : dir === 'up' ? 0 : 0;
  return {
    torsoOx: 0,
    torsoLeanX,
    torsoOy: windup ? 2 + t * 3 : strike ? -1 : 1,
    bodyRotDeg: 0,
    headTiltDeg: head + (strike ? t * 12 : 0),
    armDeg: armPull,
    offArmDeg: 22,
    legDegL: 176,
    legDegR: 184,
    weaponDeg: weapon,
    weaponReach: 0,
    weaponThickness: 0,
    hurtboxShiftX: 0,
    hurtboxShiftY: lean * 0.2,
    weaponOx: dir === 'left' ? -10 : 4,
    weaponOy: windup ? -14 : -4,
  };
}

export function partyOverlapsSweepSide(
  bossX: number,
  bossY: number,
  dir: Facing4,
  feetX: number,
  feetY: number,
  kind: 'hero' | 'companion',
): boolean {
  const rect = bossQuickSweepHitRect(bossX, bossY, dir);
  const box = bodyHurtboxRect(feetX, feetY, BODY_HURTBOXES[kind]);
  return rectsOverlap(rect, box);
}