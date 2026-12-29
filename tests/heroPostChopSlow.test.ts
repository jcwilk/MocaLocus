import { describe, expect, it } from 'vitest';
import {
  HERO_POST_CHOP_SLOW_DURATION_SEC,
  HERO_POST_CHOP_SLOW_MULT,
  armHeroPostChopSlow,
  heroWalkSpeedMultiplier,
  tickHeroPostChopSlow,
} from '../src/heroPostChopSlow.ts';
import { WALK_SPEED } from '../src/combat.ts';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';

describe('hero post-chop walk slowdown', () => {
  it('starts at minimum mult when armed and eases to 1 over duration', () => {
    const hero = { postChopSlowTimeLeft: 0 };
    armHeroPostChopSlow(hero);
    expect(heroWalkSpeedMultiplier(hero)).toBeCloseTo(HERO_POST_CHOP_SLOW_MULT, 5);
    tickHeroPostChopSlow(hero, HERO_POST_CHOP_SLOW_DURATION_SEC / 2);
    expect(heroWalkSpeedMultiplier(hero)).toBeCloseTo(
      HERO_POST_CHOP_SLOW_MULT + (1 - HERO_POST_CHOP_SLOW_MULT) * 0.5,
      4,
    );
    tickHeroPostChopSlow(hero, HERO_POST_CHOP_SLOW_DURATION_SEC / 2);
    expect(heroWalkSpeedMultiplier(hero)).toBe(1);
  });

  it('re-arms from full duration when a new chop ends (no deeper stacking)', () => {
    const hero = { postChopSlowTimeLeft: 0.08 };
    armHeroPostChopSlow(hero);
    expect(hero.postChopSlowTimeLeft).toBe(HERO_POST_CHOP_SLOW_DURATION_SEC);
    expect(heroWalkSpeedMultiplier(hero)).toBeCloseTo(HERO_POST_CHOP_SLOW_MULT, 5);
  });

  it('reduces hero walk step speed right after a chop in sim', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.hp = 500;
    s.boss.x = 50;
    s.boss.y = 50;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = 400;
    s.hero.y = 300;
    s.hero.recharge = s.hero.rechargeMax;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    let guard = 0;
    while (s.hero.swingActive && guard++ < 500) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(s.hero.swingActive).toBe(false);
    expect(s.hero.postChopSlowTimeLeft).toBeGreaterThan(0.4);
    const x0 = s.hero.x;
    for (let i = 0; i < 10; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    }
    const slowStep = (s.hero.x - x0) / 10;
    s.hero.postChopSlowTimeLeft = 0;
    const x1 = s.hero.x;
    for (let i = 0; i < 10; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    }
    const fullStep = (s.hero.x - x1) / 10;
    expect(slowStep).toBeLessThan(fullStep * 0.85);
    expect(slowStep).toBeGreaterThan(fullStep * 0.55);
    expect(fullStep).toBeCloseTo(WALK_SPEED, 0.6);
  });
});