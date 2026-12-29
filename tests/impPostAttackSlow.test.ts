import { afterEach, describe, expect, it } from 'vitest';
import { cancelImpChargeForFastHit, beginImpRetreat } from '../src/impAI.ts';
import {
  HERO_POST_CHOP_SLOW_DURATION_SEC,
  HERO_POST_CHOP_SLOW_MULT,
  armPostChopSlow,
  heroWalkSpeedMultiplier,
  impWalkSpeedMultiplier,
  postChopWalkSpeedMultiplier,
  tickPostChopSlow,
  __testSetImpPostAttackSlowOverride,
} from '../src/heroPostChopSlow.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';

afterEach(() => {
  __testSetImpPostAttackSlowOverride(null);
});

describe('imp post-lunge walk slowdown', () => {
  it('matches the shared eased curve after a completed lunge', () => {
    const hero = { postChopSlowTimeLeft: 0 };
    const imp = { postChopSlowTimeLeft: 0, aiPhase: 'retreat' as const };
    armPostChopSlow(hero);
    armPostChopSlow(imp);
    for (const dt of [0.12, 0.18]) {
      tickPostChopSlow(hero, dt);
      tickPostChopSlow(imp, dt);
      expect(impWalkSpeedMultiplier(imp)).toBeCloseTo(heroWalkSpeedMultiplier(hero), 6);
    }
  });

  it('does not slow during charge or lunge travel', () => {
    const imp = { postChopSlowTimeLeft: 0.5, aiPhase: 'charge' as const };
    expect(impWalkSpeedMultiplier(imp)).toBe(1);
    imp.aiPhase = 'lunge';
    expect(impWalkSpeedMultiplier(imp)).toBe(1);
    imp.aiPhase = 'retreat';
    expect(impWalkSpeedMultiplier(imp)).toBeLessThan(1);
  });

  it('arms only when a lunge finishes, not on interrupted charge backoff', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    const imp = s.imps[0]!;
    const target = { id: s.hero.id, x: s.hero.x, y: s.hero.y };
    imp.aiPhase = 'charge';
    imp.charging = true;
    cancelImpChargeForFastHit(imp, target);
    expect(imp.aiPhase).toBe('retreat');
    expect(imp.postChopSlowTimeLeft).toBe(0);

    imp.aiPhase = 'lunge';
    imp.postChopSlowTimeLeft = 0;
    beginImpRetreat(imp, target, { postAttackSlow: true });
    expect(imp.postChopSlowTimeLeft).toBe(HERO_POST_CHOP_SLOW_DURATION_SEC);
    expect(impWalkSpeedMultiplier(imp)).toBeCloseTo(HERO_POST_CHOP_SLOW_MULT, 5);
  });

  it('boss type has no post-attack slow field', () => {
    const s = createInitialState();
    expect('postChopSlowTimeLeft' in s.boss).toBe(false);
    expect(s.boss).not.toHaveProperty('postChopSlowTimeLeft');
  });

  it('sim cancelImpCharge path does not arm imp slow (DR-226 backoff)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    imp.aiPhase = 'charge';
    imp.charging = true;
    imp.chargeTimer = 0.3;
    imp.postChopSlowTimeLeft = 0;
    const target = { id: s.hero.id, x: s.hero.x, y: s.hero.y };
    beginImpRetreat(imp, target, { postAttackSlow: false });
    expect(imp.aiPhase).toBe('retreat');
    expect(imp.postChopSlowTimeLeft).toBe(0);
  });
});