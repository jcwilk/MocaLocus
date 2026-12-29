import { describe, expect, it } from 'vitest';
import { partyOverlapsSweepSide } from '../src/bossQuickSweep.ts';
import {
  onBossQuickSweepWindupStart,
  spreadSweepDodgeStep,
} from '../src/companionSpreadSweepDodge.ts';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';

function setStanceDirect(s: ReturnType<typeof createInitialState>, stance: 'aggressive' | 'spread' | 'hold') {
  for (const c of s.companions) {
    c.stance = stance;
    c.queuedStance = null;
  }
}

function bossSweepSetup(stance: 'aggressive' | 'spread' | 'hold') {
  const s = createInitialState();
  s.phase = 'playing';
  s.elapsed = 6;
  for (const imp of s.imps) imp.alive = false;
  s.boss.alive = true;
  s.boss.state = 'sweepWindup';
  s.boss.x = 500;
  s.boss.y = 360;
  s.boss.quickSweepDir = 'right';
  s.boss.quickSweepTimer = 0.35;
  s.boss.quickSweepPhaseTotal = 0.4;
  s.boss.quickSweepPhaseT = 0.1;
  s.hero.x = 560;
  s.hero.y = 360;
  setStanceDirect(s, stance);
  s.companions[0]!.x = 545;
  s.companions[0]!.y = 350;
  s.companions[1]!.x = 548;
  s.companions[1]!.y = 368;
  s.companions[2]!.x = 542;
  s.companions[2]!.y = 360;
  onBossQuickSweepWindupStart(s);
  return s;
}

describe('spread companion boss sweep dodge', () => {
  it('arms dodge only for Spread companions on the swept side', () => {
    const spread = bossSweepSetup('spread');
    const aggressive = bossSweepSetup('aggressive');
    const hold = bossSweepSetup('hold');
    expect(spread.companions.some((c) => c.sweepDodgePhase === 'pending')).toBe(true);
    expect(aggressive.companions.every((c) => c.sweepDodgePhase === 'idle')).toBe(true);
    expect(hold.companions.every((c) => c.sweepDodgePhase === 'idle')).toBe(true);
  });

  it('Spread companions move out of the sweep after the reaction delay', () => {
    const s = bossSweepSetup('spread');
    const comp = s.companions[0]!;
    expect(comp.sweepDodgePhase).toBe('pending');
    comp.swingActive = false;
    s.elapsed = comp.sweepDodgeReactAt + 0.02;
    const beforeX = comp.x;
    const step = spreadSweepDodgeStep(s, comp, 1 / 60);
    expect(step).not.toBeNull();
    expect((step?.dx ?? 0) !== 0 || (step?.dy ?? 0) !== 0).toBe(true);
    expect(comp.sweepDodgePhase).toBe('moving');
    for (let i = 0; i < 24; i++) {
      const st = spreadSweepDodgeStep(s, comp, 1 / 60);
      if (st) {
        comp.x += st.dx;
        comp.y += st.dy;
      }
    }
    expect(comp.x).toBeLessThan(beforeX);
    expect(
      partyOverlapsSweepSide(s.boss.x, s.boss.y, 'right', comp.x, comp.y, 'companion'),
    ).toBe(false);
  });

  it('returns to attacking after the sweep ends', () => {
    const s = bossSweepSetup('spread');
    s.elapsed = 8;
    s.boss.state = 'chase';
    s.boss.quickSweepTimer = 0;
    for (let i = 0; i < 90; i++) stepSimulation(s, 1 / 60, emptyInput());
    const c = s.companions[0]!;
    expect(c.sweepDodgePhase).toBe('idle');
    expect(c.swingActive || c.attackCooldown < 1.2).toBe(true);
  });

  it('tracks threatened Spread companions that avoid sweeps', () => {
    const s = bossSweepSetup('spread');
    s.elapsed = 7;
    s.boss.state = 'sweepStrike';
    s.boss.quickSweepPhaseT = 0.5;
    for (const c of s.companions) {
      c.swingActive = false;
      c.sweepDodgePhase = 'moving';
      c.x = s.boss.x - 50;
      c.y = s.boss.y;
    }
    s.boss.quickSweepHitIds = new Set();
    const threatened = s.boss.quickSweepThreatenedSpreadIds.size;
    expect(threatened).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) stepSimulation(s, 1 / 60, emptyInput());
    expect(s.stats.spreadSweepThreats).toBeGreaterThanOrEqual(threatened);
    const rate =
      s.stats.spreadSweepThreats > 0
        ? s.stats.spreadSweepAvoided / s.stats.spreadSweepThreats
        : 0;
    expect(rate).toBeGreaterThanOrEqual(0);
  });

});

describe('spread boss damage with sweeps', () => {
  it('deals at least 60% of default stance boss damage over 14s', () => {
    function bossHpAfter(stance: 'aggressive' | 'spread') {
      const s = createInitialState();
      s.phase = 'playing';
      for (const imp of s.imps) imp.alive = false;
      s.boss.state = 'stagger';
      s.boss.staggerTimer = 30;
      s.boss.x = 535;
      s.boss.y = 360;
      s.hero.x = 505;
      s.hero.y = 360;
      s.nextQuickSweepAt = 2.5;
      s.nextWindupAt = 200;
      setStanceDirect(s, stance);
      const hp0 = s.boss.hp;
      for (let i = 0; i < 14 * 60; i++) stepSimulation(s, 1 / 60, emptyInput());
      return hp0 - s.boss.hp;
    }
    const aggDmg = bossHpAfter('aggressive');
    const sprDmg = bossHpAfter('spread');
    expect(sprDmg).toBeGreaterThanOrEqual(aggDmg * 0.6 - 1);
  });
});