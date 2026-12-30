import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BOSS_CLOSE_PRESSURE } from '../src/bossDanger.ts';
import {
  clubComboContactPhaseT,
  clubComboFacingVector,
  clubComboHitsFeet,
  clubComboSwingActive,
  clubComboTipGroundWorld,
  feetBehindBoss,
  farthestForwardHitAlongFacing,
  partyInClubReach,
  clubComboModelFrame,
  clubComboWorldPoints,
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
const BX = 500;
const BY = 320;

function heroInFront(bossX: number, bossY: number, facing: Facing4, dist: number) {
  const fv = clubComboFacingVector(facing);
  return { x: bossX + fv.x * dist, y: bossY + fv.y * dist };
}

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
    s.boss.clubComboSweepAnglePrev = 80;
    const h = heroInFront(s.boss.x, s.boss.y, 'right', 54);
    s.hero.x = h.x;
    s.hero.y = h.y;
    s.boss.state = 'clubStrike1';
    s.boss.clubComboFacing = 'right';
    s.boss.clubComboPhaseTotal = BOSS_CLOSE_PRESSURE.clubStrike1Sec;
    s.boss.clubComboPhaseT = 0.98;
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
    s.boss.clubComboPhaseT = 0.78;
    s.boss.clubComboSweepAnglePrev = 80;
    s.hero.x = s.boss.x + 26;
    s.hero.y = s.boss.y;
    const hpMid = s.hero.hp;
    let hits2 = 0;
    if (clubComboHitsFeet(s.boss, 2, s.hero.x, s.hero.y, 'hero')) {
      resolveClubComboStrikeHits(s, 2);
      hits2 = hpMid - s.hero.hp;
    }
    expect(hits2).toBeGreaterThan(0);
  });

  it('farthest in-front hit distance within 4 units in four directions (each swing)', () => {
    const chops: number[] = [];
    const backs: number[] = [];
    for (const facing of FACINGS) {
      chops.push(
        farthestForwardHitAlongFacing(BX, BY, facing, 1, clubComboContactPhaseT(1)),
      );
      backs.push(
        farthestForwardHitAlongFacing(BX, BY, facing, 2, clubComboContactPhaseT(2)),
      );
    }
    for (const d of chops) {
      expect(d).toBeGreaterThanOrEqual(58);
      expect(d).toBeLessThanOrEqual(76);
    }
    for (const d of backs) {
      expect(d).toBeGreaterThanOrEqual(58);
      expect(d).toBeLessThanOrEqual(72);
    }
    const chopSpread = Math.max(...chops) - Math.min(...chops);
    const backSpread = Math.max(...backs) - Math.min(...backs);
    expect(chopSpread).toBeLessThanOrEqual(4);
    expect(backSpread).toBeLessThanOrEqual(4);
  });

  it('drawn tip ground point matches hit line end at contact', () => {
    for (const facing of FACINGS) {
      for (const swing of [1, 2] as const) {
        const boss = {
          x: BX,
          y: BY,
          state: swing === 1 ? ('clubStrike1' as const) : ('clubStrike2' as const),
          clubComboPhaseT: clubComboContactPhaseT(swing),
          clubComboFacing: facing,
          clubComboSweepAnglePrev: 80,
        };
        const tip = clubComboTipGroundWorld(boss, swing);
        const frame = clubComboModelFrame(boss.state, boss.clubComboPhaseT, facing);
        const pts = clubComboWorldPoints(BX, BY, facing, frame);
        expect(Math.hypot(tip.x - pts.tipGround.x, tip.y - pts.tipGround.y)).toBeLessThan(
          0.01,
        );
      }
    }
  });

  it('left mirrors right (hand and tip world)', () => {
    const t = 0.7;
    const rl = clubComboWorldPoints(
      BX,
      BY,
      'right',
      clubComboModelFrame('clubStrike1', t, 'right'),
    );
    const ll = clubComboWorldPoints(
      BX,
      BY,
      'left',
      clubComboModelFrame('clubStrike1', t, 'left'),
    );
    expect(Math.abs(rl.hand.x - BX - (BX - ll.hand.x))).toBeLessThan(0.5);
    expect(Math.abs(rl.tip.x - BX - (BX - ll.tip.x))).toBeLessThan(0.5);
    expect(Math.abs(rl.hand.y - ll.hand.y)).toBeLessThan(1);
    expect(Math.abs(rl.tip.y - ll.tip.y)).toBeLessThan(1);
    const right = bossClubComboPose('clubStrike1', t, 'right');
    const left = bossClubComboPose('clubStrike1', t, 'left');
    expect(right.torsoLeanX).toBeGreaterThan(0);
    expect(left.torsoLeanX).toBeLessThan(0);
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
        Math.abs(a.torsoLeanX - b.torsoLeanX),
        Math.abs(a.torsoOy - b.torsoOy),
        Math.abs(a.headTiltDeg - b.headTiltDeg),
        Math.abs(a.scaleX - b.scaleX),
        Math.abs(a.scaleY - b.scaleY),
      );
    for (let i = 1; i < samples.length; i++) {
      expect(jump(samples[i - 1]!.shape, samples[i]!.shape)).toBeLessThan(22);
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
    s.boss.clubComboSweepAnglePrev = 40;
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
      s.boss.clubComboPhaseT = 0.98;
      s.boss.clubComboStrike1Resolved = false;
      s.boss.clubComboHitIds = new Set();
      s.boss.clubComboSweepAnglePrev = 80;
      const h = heroInFront(s.boss.x, s.boss.y, 'right', 54);
      s.hero.x = h.x;
      s.hero.y = h.y;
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
      x: BX,
      y: BY,
      facing: 'right' as const,
      state: 'clubStrike1' as const,
      clubComboPhaseT: 0.2,
      clubComboFacing: 'right' as const,
      clubComboSweepAnglePrev: 80,
    };
    const frEarly = clubComboModelFrame(boss.state, 0.2, 'right');
    const frLate = clubComboModelFrame(boss.state, 0.98, 'right');
    expect(clubComboSwingActive('clubStrike1', frEarly, 1)).toBe(false);
    expect(clubComboSwingActive('clubStrike1', frLate, 1)).toBe(true);
    boss.clubComboPhaseT = 0.98;
    expect(
      clubComboHitsFeet(boss, 1, heroInFront(BX, BY, 'right', 52).x, BY, 'hero'),
    ).toBe(true);
    boss.clubComboPhaseT = 0.15;
    expect(
      clubComboHitsFeet(boss, 1, heroInFront(BX, BY, 'right', 52).x, BY, 'hero'),
    ).toBe(false);
  });

  it('party still in club reach uses unified reach', () => {
    expect(partyInClubReach(0, 0, 20, 70, 0, 14)).toBe(true);
    expect(partyInClubReach(0, 0, 20, 200, 0, 14)).toBe(false);
  });
});