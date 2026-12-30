import { describe, expect, it } from 'vitest';
import {
  bossVisualBounds,
  clampBossFeetForVisual,
  PLAY_SURFACE_TOP,
} from '../src/bossVisual.ts';
import type { Boss } from '../src/types.ts';

function windupBoss(y: number, ringProgress: number): Boss {
  return {
    id: 'golem',
    x: 520,
    y,
    hp: 100,
    maxHp: 100,
    alive: true,
    bodyR: 28,
    damageNumber: null,
    hitReaction: 'none',
    hitReactionTimer: 0,
    hitFlash: 0,
    armorBreakTimer: 0,
    armorBreakFlash: 0,
    state: 'windup',
    windupTimer: 0.5,
    windupTotal: 1,
    ringProgress,
    staggerTimer: 0,
    vulnerable: false,
    interrupted: false,
    facing: 'down',
    windupIndex: 1,
    sweepHeroX: 480,
    sweepHeroY: 360,
    sweepVisible: false,
    vulnerableTimer: 0,
    hurtTintFrames: 0,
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
}

describe('boss visual clamp', () => {
  it('keeps wind-up claws inside play surface top', () => {
    const boss = windupBoss(260, 0.5);
    clampBossFeetForVisual(boss);
    const b = bossVisualBounds(boss);
    expect(b.minY).toBeGreaterThanOrEqual(PLAY_SURFACE_TOP - 0.5);
  });

  it('artifact claw pose at y=318 stays fully in bounds', () => {
    const boss = windupBoss(318, 0.48);
    clampBossFeetForVisual(boss);
    const b = bossVisualBounds(boss);
    expect(b.minY).toBeGreaterThanOrEqual(PLAY_SURFACE_TOP - 0.5);
  });
});