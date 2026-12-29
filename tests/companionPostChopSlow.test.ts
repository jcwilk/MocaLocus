import { afterEach, describe, expect, it } from 'vitest';
import { COMPANION_STRIKE } from '../src/companions.ts';
import {
  HERO_POST_CHOP_SLOW_DURATION_SEC,
  HERO_POST_CHOP_SLOW_MULT,
  __testSetCompanionPostChopSlowOverride,
  armPostChopSlow,
  companionWalkSpeedMultiplier,
  heroWalkSpeedMultiplier,
  postChopWalkSpeedMultiplier,
  tickPostChopSlow,
} from '../src/heroPostChopSlow.ts';
import { onCompanionSwingEnded as onSwingEndedMelee } from '../src/companionMelee.ts';
import type { CompanionStance } from '../src/types.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';

afterEach(() => {
  __testSetCompanionPostChopSlowOverride(null);
});

describe('companion post-chop walk slowdown', () => {
  it('uses the same eased curve as the hero', () => {
    const hero = { postChopSlowTimeLeft: 0 };
    const comp = { postChopSlowTimeLeft: 0 };
    armPostChopSlow(hero);
    armPostChopSlow(comp);
    for (const dt of [0.1, 0.2, 0.35]) {
      tickPostChopSlow(hero, dt);
      tickPostChopSlow(comp, dt);
      expect(companionWalkSpeedMultiplier(comp)).toBeCloseTo(heroWalkSpeedMultiplier(hero), 6);
      expect(postChopWalkSpeedMultiplier(comp)).toBe(postChopWalkSpeedMultiplier(hero));
    }
  });

  it('arms on swing end from full duration', () => {
    const s = createInitialState();
    const comp = s.companions[0]!;
    comp.postChopSlowTimeLeft = 0.08;
    onSwingEndedMelee(comp);
    expect(comp.postChopSlowTimeLeft).toBe(HERO_POST_CHOP_SLOW_DURATION_SEC);
    expect(companionWalkSpeedMultiplier(comp)).toBeCloseTo(HERO_POST_CHOP_SLOW_MULT, 5);
  });

  for (const stance of ['aggressive', 'spread', 'hold'] as CompanionStance[]) {
    it(`reduces travel after a chop in ${stance} stance`, () => {
      const s = createInitialState();
      s.phase = 'playing';
      s.boss.alive = true;
      s.boss.hp = 800;
      s.boss.x = 480;
      s.boss.y = 250;
      s.nextWindupAt = 1e6;
      s.nextQuickSweepAt = 1e6;
      for (const imp of s.imps) imp.alive = false;
      s.hero.x = 480;
      s.hero.y = 364;
      for (const c of s.companions) {
        c.stance = stance;
        c.queuedStance = null;
        c.ko = false;
        c.hp = c.maxHp;
        c.x = 480 + (c.role === 'front' ? 0 : c.role === 'flank' ? 40 : -40);
        c.y = 320;
        c.swingActive = true;
        c.swingFrame = COMPANION_STRIKE.total - 1;
        c.postChopSlowTimeLeft = 0;
      }
      const comp = s.companions[0]!;
      stepSimulation(s, 1 / 60, emptyInput());
      expect(comp.swingActive).toBe(false);
      expect(comp.postChopSlowTimeLeft).toBeGreaterThan(0.45);
      const x0 = comp.x;
      for (let i = 0; i < 8; i++) stepSimulation(s, 1 / 60, emptyInput());
      const slowStep = (comp.x - x0) / 8;
      comp.postChopSlowTimeLeft = 0;
      const x1 = comp.x;
      for (let i = 0; i < 8; i++) stepSimulation(s, 1 / 60, emptyInput());
      const fullStep = (comp.x - x1) / 8;
      if (Math.abs(fullStep) > 0.5) {
        expect(Math.abs(slowStep)).toBeLessThan(Math.abs(fullStep) * 0.9);
      }
    });
  }

  it('does not arm or slow imps or the boss', () => {
    const s = createInitialState();
    s.phase = 'playing';
    for (const imp of s.imps) {
      expect('postChopSlowTimeLeft' in imp).toBe(false);
    }
    expect('postChopSlowTimeLeft' in s.boss).toBe(false);
    s.boss.alive = true;
    for (const imp of s.imps) {
      imp.alive = true;
      imp.hp = imp.maxHp;
    }
    const bossX0 = s.boss.x;
    const impX0 = s.imps[0]!.x;
    for (let i = 0; i < 120; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(s.boss.x).not.toBe(bossX0);
    expect(s.imps[0]!.x).not.toBe(impX0);
    for (const c of s.companions) {
      if (!c.ko) expect(c.postChopSlowTimeLeft).toBeGreaterThanOrEqual(0);
    }
  });

  it('spread natural dodge stays at least 60% with companion slow on vs off', { timeout: 45_000 }, () => {
    const rates: { on: number; off: number } = { on: 0, off: 0 };
    for (const slowOn of [true, false] as const) {
      __testSetCompanionPostChopSlowOverride(slowOn ? null : false);
      let threats = 0;
      let avoided = 0;
      for (let run = 0; run < 3; run++) {
        const s = createInitialState();
        s.phase = 'playing';
        s.elapsed = 4;
        s.nextQuickSweepAt = 3;
        s.nextWindupAt = 120;
        for (const imp of s.imps) imp.alive = false;
        s.boss.state = 'chase';
        s.boss.x = 480;
        s.boss.y = 250;
        s.hero.x = 480;
        s.hero.y = 364;
        s.stats.spreadSweepThreats = 0;
        s.stats.spreadSweepAvoided = 0;
        for (const c of s.companions) {
          c.stance = 'spread';
          c.ko = false;
          c.hp = c.maxHp;
        }
        for (let i = 0; i < 55 * 60 && s.stats.spreadSweepThreats < 20; i++) {
          stepSimulation(s, 1 / 60, emptyInput());
        }
        threats += s.stats.spreadSweepThreats;
        avoided += s.stats.spreadSweepAvoided;
      }
      const rate = threats > 0 ? avoided / threats : 0;
      if (slowOn) rates.on = rate;
      else rates.off = rate;
    }
    expect(rates.on).toBeGreaterThanOrEqual(0.6);
    expect(rates.off).toBeGreaterThanOrEqual(0.6);
    expect(rates.on).toBeGreaterThanOrEqual(rates.off - 0.08);
  });

  it('spread boss damage over 14s: reports lower with companion slow than without', { timeout: 20_000 }, () => {
    function bossDamageTaken(slowOn: boolean): number {
      __testSetCompanionPostChopSlowOverride(slowOn ? null : false);
      const s = createInitialState();
      s.phase = 'playing';
      s.elapsed = 2;
      s.nextWindupAt = 1e6;
      s.nextQuickSweepAt = 1e6;
      for (const imp of s.imps) imp.alive = false;
      s.boss.alive = true;
      s.boss.hp = 431;
      s.boss.x = 520;
      s.boss.y = 280;
      s.hero.x = 420;
      s.hero.y = 320;
      for (const c of s.companions) {
        c.stance = 'spread';
        c.ko = false;
        c.hp = c.maxHp;
      }
      const hp0 = s.boss.hp;
      for (let i = 0; i < 14 * 60; i++) stepSimulation(s, 1 / 60, emptyInput());
      return hp0 - s.boss.hp;
    }
    const withSlow = bossDamageTaken(true);
    const withoutSlow = bossDamageTaken(false);
    expect(withSlow).toBeGreaterThan(0);
    expect(withoutSlow).toBeGreaterThan(withSlow - 15);
  });
});