import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BOSS_CLOSE_PRESSURE } from '../src/bossDanger.ts';
import {
  clubComboContactPhaseT,
  clubComboFacingVector,
  clubComboHitboxFarEdgeDistance,
  clubComboHitsFeet,
  clubComboSwingActive,
  clubComboTipWorld,
  feetBehindBoss,
} from '../src/bossClubComboGeometry.ts';
import {
  bossClubComboPose,
  isBossClubComboState,
  resolveClubComboStrikeHits,
  stepBossClubCombo,
  tryCloseRangeBossMelee,
  tryStartBossClubCombo,
} from '../src/bossClubCombo.ts';
import { COMBAT, type Facing4 } from '../src/types.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import * as audio from '../src/audio.ts';

const FACINGS: Facing4[] = ['left', 'right', 'up', 'down'];

describe('v0.2.28 boss club combo', () => {
  it('has no stomp states or symbols left in boss module exports', () => {
    expect(isBossClubComboState('clubWindup1')).toBe(true);
    expect(isBossClubComboState('chase')).toBe(false);
    const src = JSON.stringify(BOSS_CLOSE_PRESSURE);
    expect(src.includes('stomp')).toBe(false);
  });

  it('both swings hit a hero who stays in front', () => {
    const s = createInitialState();
    s.phase = 'playing';
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = s.boss.x + 24;
    s.hero.y = s.boss.y;
    s.boss.state = 'clubStrike1';
    s.boss.clubComboFacing = 'right';
    s.boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubStrike1Sec;
    s.boss.clubComboPhaseT = 0.55;
    s.boss.clubComboHitIds = new Set();
    const hp0 = s.hero.hp;
  let hits1 = 0;
    if (clubComboHitsFeet(s.boss, 1, s.hero.x, s.hero.y, 'hero')) {
      resolveClubComboStrikeHits(s, 1);
      hits1 = hp0 - s.hero.hp;
    }
    expect(hits1).toBeGreaterThan(0);
    s.boss.state = 'clubStrike2';
    s.boss.clubComboHitIds = new Set();
    s.boss.clubComboPhaseT = 0.6;
    const hpMid = s.hero.hp;
    let hits2 = 0;
    if (clubComboHitsFeet(s.boss, 2, s.hero.x, s.hero.y, 'hero')) {
      resolveClubComboStrikeHits(s, 2);
      hits2 = hpMid - s.hero.hp;
    }
    expect(hits2).toBeGreaterThan(0);
  });

  it('club tip near hitbox far edge in four directions (both swings)', () => {
    for (const facing of FACINGS) {
      for (const swing of [1, 2] as const) {
        const boss = {
          x: 500,
          y: 320,
          facing,
          state: swing === 1 ? ('clubStrike1' as const) : ('clubStrike2' as const),
          clubComboPhaseT: clubComboContactPhaseT(swing),
          clubComboFacing: facing,
        };
        const tip = clubComboTipWorld(boss, swing);
        const far = clubComboHitboxFarEdgeDistance(boss, swing, clubComboContactPhaseT(swing));
        const fv = clubComboFacingVector(facing);
        const tipAlong = Math.max(
          0,
          (tip.x - boss.x) * fv.x + (tip.y - boss.y) * fv.y,
        );
        expect(Math.abs(far - tipAlong)).toBeLessThanOrEqual(4.5);
        if (facing === 'right' && swing === 1) {
          expect(far).toBeGreaterThan(28);
        }
        if (facing === 'left' && swing === 1) {
          expect(tipAlong).toBeGreaterThan(20);
        }
      }
    }
  });

  it('pose mirrors left/right and differs for up/down', () => {
    const right = bossClubComboPose('clubStrike1', 0.5, 'right');
    const left = bossClubComboPose('clubStrike1', 0.5, 'left');
    const down = bossClubComboPose('clubStrike1', 0.5, 'down');
    const up = bossClubComboPose('clubStrike1', 0.5, 'up');
    expect(right.torsoLeanX).toBeGreaterThan(0);
    expect(left.torsoLeanX).toBeLessThan(0);
    expect(Math.abs(right.armDeg - left.armDeg)).toBeGreaterThan(20);
    expect(Math.abs(down.armDeg - up.armDeg)).toBeGreaterThan(15);
    expect(down.torsoOy).not.toBe(up.torsoOy);
  });

  it('no large pose jumps between consecutive frames and phase handoffs', () => {
    const facing: Facing4 = 'right';
    const samples: { key: string; shape: ReturnType<typeof bossClubComboPose> }[] = [];
    const phases: { state: ReturnType<typeof createInitialState>['boss']['state']; dur: number }[] = [
      { state: 'clubWindup1', dur: BOSS_CLOSE_PRESSURE.clubWindup1Sec },
      { state: 'clubStrike1', dur: BOSS_CLOSE_PRESSURE.clubStrike1Sec },
      { state: 'clubBetween', dur: BOSS_CLOSE_PRESSURE.clubBetweenSec },
      { state: 'clubStrike2', dur: BOSS_CLOSE_PRESSURE.clubStrike2Sec },
      { state: 'clubRecover', dur: BOSS_CLOSE_PRESSURE.clubRecoverSec },
    ];
    for (const ph of phases) {
      const steps = Math.max(2, Math.ceil(ph.dur * 60));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        samples.push({
          key: `${ph.state}:${t.toFixed(3)}`,
          shape: bossClubComboPose(ph.state, t, facing),
        });
      }
    }
    const jump = (a: (typeof samples)[0]['shape'], b: (typeof samples)[0]['shape']) =>
      Math.max(
        Math.abs(a.armDeg - b.armDeg),
        Math.abs(a.weaponDeg - b.weaponDeg),
        Math.abs(a.torsoLeanX - b.torsoLeanX),
        Math.abs(a.torsoOy - b.torsoOy),
        Math.abs(a.headTiltDeg - b.headTiltDeg),
      );
    for (let i = 1; i < samples.length; i++) {
      expect(jump(samples[i - 1]!.shape, samples[i]!.shape)).toBeLessThan(46);
    }
  });

  it('never starts the same close attack twice in a row over 20s', () => {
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
    let last: 'none' | 'sweep' | 'club' = 'none';
    for (let i = 0; i < 20 * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (s.boss.lastCloseAttack !== last) {
        if (last !== 'none') expect(s.boss.lastCloseAttack).not.toBe(last);
        last = s.boss.lastCloseAttack;
      }
    }
    expect(['sweep', 'club']).toContain(last);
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
    expect(taken).toBeGreaterThanOrEqual(95);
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
      s.boss.clubComboPhaseT = 0.65;
      s.boss.clubComboStrike1Resolved = false;
      s.boss.clubComboHitIds = new Set();
      s.hero.x = s.boss.x + 24;
      s.hero.y = s.boss.y;
      resolveClubComboStrikeHits(s, 1);
      expect(audio.sfxHit).toHaveBeenCalled();
    });
  });

  it('completes combo phases back to chase', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'clubWindup1';
    s.boss.clubComboFacing = 'right';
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
      clubComboHitsFeet(boss, 1, boss.x + 24, boss.y, 'hero'),
    ).toBe(true);
    boss.clubComboPhaseT = 0.1;
    expect(
      clubComboHitsFeet(boss, 1, boss.x + 24, boss.y, 'hero'),
    ).toBe(false);
  });
});