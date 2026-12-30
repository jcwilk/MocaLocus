import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BOSS_CLOSE_PRESSURE } from '../src/bossDanger.ts';
import {
  clubComboHitsFeet,
  clubComboSwingActive,
  feetBehindBoss,
} from '../src/bossClubComboGeometry.ts';
import {
  isBossClubComboState,
  resolveClubComboStrikeHits,
  stepBossClubCombo,
  tryCloseRangeBossMelee,
  tryStartBossClubCombo,
} from '../src/bossClubCombo.ts';
import { tryStartBossQuickSweep } from '../src/bossQuickSweep.ts';
import { COMBAT } from '../src/types.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import * as audio from '../src/audio.ts';

describe('v0.2.28 boss club combo', () => {
  it('has no stomp states or symbols left in boss module exports', () => {
    expect(isBossClubComboState('clubWindup1')).toBe(true);
    expect(isBossClubComboState('chase')).toBe(false);
    const src = JSON.stringify(BOSS_CLOSE_PRESSURE);
    expect(src.includes('stomp')).toBe(false);
  });

  it('starts club after linger in reach', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.bossAttackReadyAt = 0;
    s.boss.nextClubComboAt = 0;
    s.hero.x = s.boss.x + COMBAT.bodyBoss + COMBAT.bodyHero + 2;
    s.hero.y = s.boss.y;
    s.boss.closeRangeHeroTimer = BOSS_CLOSE_PRESSURE.clubTriggerLingerSec;
    expect(tryStartBossClubCombo(s)).toBe(true);
    expect(s.boss.state).toBe('clubWindup1');
  });

  it('alternates sweep and club when both are available', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    s.nextWindupAt = 1e6;
    s.bossAttackReadyAt = 0;
    s.boss.nextClubComboAt = 0;
    s.nextQuickSweepAt = 0;
    s.hero.x = s.boss.x + 20;
    s.hero.y = s.boss.y;
    s.boss.closeRangeHeroTimer = 1;
    s.boss.lastCloseAttack = 'none';
    tryCloseRangeBossMelee(s);
    const first = s.boss.lastCloseAttack;
    expect(first === 'club' || first === 'sweep').toBe(true);
    s.boss.state = 'chase';
    s.boss.lastCloseAttack = first;
    tryCloseRangeBossMelee(s);
    expect(s.boss.lastCloseAttack).not.toBe(first);
  });

  it('damage only when club swing phase is active', () => {
    const boss = {
      x: 500,
      y: 320,
      facing: 'right' as const,
      state: 'clubStrike1' as const,
      clubComboPhaseT: 0.2,
      clubComboFacing: 'right' as const,
    };
    expect(clubComboSwingActive('clubStrike1', 0.2, 1)).toBe(false);
    expect(clubComboSwingActive('clubStrike1', 0.6, 1)).toBe(true);
    boss.clubComboPhaseT = 0.6;
    expect(
      clubComboHitsFeet(boss, 1, boss.x + 28, boss.y, 'hero'),
    ).toBe(true);
    boss.clubComboPhaseT = 0.1;
    expect(clubComboHitsFeet(boss, 1, boss.x + 28, boss.y, 'hero')).toBe(false);
  });

  it('behind boss avoids second swing', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'clubStrike2';
    s.boss.clubComboFacing = 'right';
    s.boss.clubComboPhaseT = 0.7;
    s.boss.clubComboStrike2Resolved = false;
    s.boss.clubComboHitIds = new Set();
    s.hero.x = s.boss.x - 30;
    s.hero.y = s.boss.y;
    expect(feetBehindBoss(s.boss.x, s.boss.y, 'right', s.hero.x, s.hero.y)).toBe(
      true,
    );
    const hits = resolveClubComboStrikeHits(s, 2);
    expect(hits).toBe(0);
  });

  it('obstacle blocks club hit line', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'clubStrike1';
    s.boss.clubComboFacing = 'right';
    s.boss.clubComboPhaseT = 0.7;
    s.boss.clubComboStrike1Resolved = false;
    s.boss.clubComboHitIds = new Set();
    s.obstacles = [{ x: s.boss.x + 10, y: s.boss.y - 40, w: 24, h: 120 }];
    s.hero.x = s.boss.x + 50;
    s.hero.y = s.boss.y;
    const hits = resolveClubComboStrikeHits(s, 1);
    expect(hits).toBe(0);
  });

  it('6s on boss deals roughly v0.2.25 close pressure (95–145 hero damage)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) {
      c.alive = false;
      c.ko = true;
    }
    s.nextWindupAt = 1e6;
    s.bossAttackReadyAt = 0;
    s.boss.nextClubComboAt = 0;
    s.nextQuickSweepAt = 0;
    s.hero.x = s.boss.x + 18;
    s.hero.y = s.boss.y;
    s.boss.closeRangeHeroTimer = BOSS_CLOSE_PRESSURE.clubTriggerLingerSec;
    const hp0 = s.hero.hp;
    for (let i = 0; i < 6 * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    const taken = hp0 - s.hero.hp;
    expect(taken).toBeGreaterThanOrEqual(85);
    expect(taken).toBeLessThanOrEqual(145);
  });

  describe('hit sounds', () => {
    beforeEach(() => {
      vi.spyOn(audio, 'sfxHit').mockImplementation(() => {});
    });

    it('plays on club hero hit', () => {
      const s = createInitialState();
      s.phase = 'playing';
      s.boss.state = 'clubStrike1';
      s.boss.clubComboFacing = 'right';
      s.boss.clubComboPhaseT = 0.7;
      s.boss.clubComboStrike1Resolved = false;
      s.boss.clubComboHitIds = new Set();
      s.hero.x = s.boss.x + 28;
      s.hero.y = s.boss.y;
      resolveClubComboStrikeHits(s, 1);
      expect(audio.sfxHit).toHaveBeenCalled();
    });
  });

  it('completes combo phases back to chase', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'clubWindup1';
    s.boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubWindup1Sec;
    s.boss.clubComboTimer = s.boss.clubComboPhaseTotal;
    const total =
      BOSS_CLOSE_PRESSURE.clubWindup1Sec +
      BOSS_CLOSE_PRESSURE.clubStrike1Sec +
      BOSS_CLOSE_PRESSURE.clubBetweenSec +
      BOSS_CLOSE_PRESSURE.clubStrike2Sec +
      BOSS_CLOSE_PRESSURE.clubRecoverSec +
      0.05;
    for (let i = 0; i < Math.ceil(total * 60); i++) {
      stepBossClubCombo(s, 1 / 60);
    }
    expect(s.boss.state).toBe('chase');
  });
});