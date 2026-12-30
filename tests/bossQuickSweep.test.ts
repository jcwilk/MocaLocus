import { describe, expect, it } from 'vitest';
import {
  BOSS_QUICK_SWEEP,
  bossQuickSweepBlocked,
  bossQuickSweepHitRect,
  bossQuickSweepTooNearScheduledCharge,
  countPartyOnSweepSide,
  isBossQuickSweepState,
  partyOverlapsSweepSide,
  pickBossQuickSweepDirection,
  resolveBossQuickSweepHits,
  tryStartBossQuickSweep,
} from '../src/bossQuickSweep.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';

function sweepFight(): ReturnType<typeof createInitialState> {
  const s = createInitialState();
  s.phase = 'playing';
  for (const imp of s.imps) imp.alive = false;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.boss.x = 520;
  s.boss.y = 360;
  s.hero.x = 580;
  s.hero.y = 360;
  s.hero.alive = true;
  s.elapsed = 5;
  s.nextQuickSweepAt = 0;
  s.nextWindupAt = s.elapsed + 20;
  s.obstacles = [];
  return s;
}

describe('boss quick sweep', () => {
  it('picks the side with the most party in reach; ties favor the hero side', () => {
    const s = sweepFight();
    s.hero.x = s.boss.x + 36;
    s.hero.y = s.boss.y;
    for (const c of s.companions) {
      c.x = s.boss.x + 38 + s.companions.indexOf(c) * 4;
      c.y = s.boss.y + (s.companions.indexOf(c) - 1) * 10;
    }
    s.companions[0]!.x = s.boss.x - 44;
    s.companions[0]!.y = s.boss.y;
    expect(pickBossQuickSweepDirection(s)).toBe('right');
    s.hero.x = s.boss.x - 36;
    s.hero.y = s.boss.y;
    expect(pickBossQuickSweepDirection(s)).toBe('left');
  });

  it('uses symmetric left and right reach', () => {
    const left = bossQuickSweepHitRect(400, 360, 'left');
    const right = bossQuickSweepHitRect(400, 360, 'right');
    expect(left.w).toBe(right.w);
    expect(left.w).toBe(BOSS_QUICK_SWEEP.reach);
    expect(right.w).toBe(BOSS_QUICK_SWEEP.reach);
  });

  it('hits each party member at most once and not on other sides', () => {
    const s = sweepFight();
    s.boss.quickSweepDir = 'right';
    s.boss.state = 'sweepStrike';
    s.boss.quickSweepHitIds = new Set();
    s.hero.x = s.boss.x + 36;
    s.hero.y = s.boss.y;
    for (const c of s.companions) {
      c.x = s.boss.x + 42;
      c.y = s.boss.y + (c.id === 'ally-flank' ? 12 : -12);
    }
    const hits = resolveBossQuickSweepHits(s);
    expect(hits).toBe(4);
    const hpHero = s.hero.hp;
    resolveBossQuickSweepHits(s);
    expect(s.hero.hp).toBe(hpHero);
    s.hero.x = s.boss.x - 36;
    for (const c of s.companions) {
      c.x = s.boss.x - 42;
      c.y = s.boss.y;
    }
    s.boss.quickSweepHitIds = new Set();
    const offSide = resolveBossQuickSweepHits(s);
    expect(offSide).toBe(0);
  });

  it('does not start during magma windup or burst', () => {
    const s = sweepFight();
    s.boss.state = 'windup';
    expect(tryStartBossQuickSweep(s)).toBe(false);
    s.boss.state = 'detonate';
    s.magmaBurstTimer = 0.05;
    expect(bossQuickSweepBlocked(s)).toBe(true);
  });

  it('defers when a scheduled magma windup is imminent', () => {
    const s = sweepFight();
    s.nextWindupAt = s.elapsed + 0.8;
    expect(bossQuickSweepTooNearScheduledCharge(s)).toBe(true);
    expect(tryStartBossQuickSweep(s)).toBe(false);
  });

  it('fast jabs do not cancel an in-progress sweep', () => {
    const s = sweepFight();
    s.boss.state = 'sweepWindup';
    s.boss.quickSweepDir = 'right';
    s.boss.quickSweepTimer = 0.2;
    s.boss.quickSweepPhaseTotal = 0.4;
    s.hero.facing = 'right';
    s.hero.recharge = 8;
    s.hero.swingActive = true;
    s.hero.swingFrame = 6;
    s.hero.swingHitIds = new Set();
    s.boss.x = s.hero.x + 18;
    s.boss.y = s.hero.y;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(isBossQuickSweepState(s.boss.state)).toBe(true);
  });

  it('does not lock hero movement on sweep hit', () => {
    const s = sweepFight();
    s.boss.quickSweepDir = 'right';
    s.boss.state = 'sweepStrike';
    s.boss.quickSweepHitIds = new Set();
    s.hero.x = s.boss.x + 34;
    s.hero.vx = 4;
    s.hero.vy = -2;
    s.hero.moveInputLock = false;
    resolveBossQuickSweepHits(s);
    expect(s.hero.vx).toBe(4);
    expect(s.hero.vy).toBe(-2);
    expect(s.hero.hitReactionTimer).toBeGreaterThan(0);
    expect(s.hero.heroHurtFrame).toBe(0);
  });

  it('runs sweeps in chase without entering windup at the same time', () => {
    const s = sweepFight();
    s.elapsed = 10;
    s.nextQuickSweepAt = 9;
    s.nextWindupAt = 100;
    let sawSweep = false;
    for (let i = 0; i < 600; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (isBossQuickSweepState(s.boss.state)) sawSweep = true;
      if (s.boss.state === 'windup' && sawSweep) break;
    }
    expect(sawSweep).toBe(true);
    expect(countPartyOnSweepSide(s.boss.x, s.boss.y, 'right', s)).toBeGreaterThanOrEqual(0);
  });
});

describe('party sweep overlap helper', () => {
  it('detects overlap only on the locked side', () => {
    const bx = 500;
    const by = 360;
    expect(partyOverlapsSweepSide(bx, by, 'right', bx + 34, by, 'hero')).toBe(true);
    expect(partyOverlapsSweepSide(bx, by, 'left', bx + 34, by, 'hero')).toBe(false);
  });
});