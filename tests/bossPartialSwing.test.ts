import { describe, expect, it } from 'vitest';
import { CHOP_STRIKE_FRAME } from '../src/combat.ts';
import { COMBAT } from '../src/types.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';

describe('boss partial swings (DR-217 / DR-219)', () => {
  it('deals fixed jab damage during boss chase', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const boss = s.boss;
    boss.alive = true;
    boss.state = 'chase';
    boss.x = s.hero.x + 20;
    boss.y = s.hero.y;
    const hp0 = boss.hp;
    s.hero.facing = 'right';
    s.hero.recharge = 0;
    s.hero.rechargeMax = COMBAT.heroRechargeFrames;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = CHOP_STRIKE_FRAME;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(boss.hp).toBeLessThan(hp0);
    expect(hp0 - boss.hp).toBeGreaterThanOrEqual(1);
  });

  it('still interrupts wind-up in the telegraph window', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const boss = s.boss;
    boss.alive = true;
    boss.state = 'windup';
    boss.ringProgress = 0.9;
    boss.x = s.hero.x + 20;
    boss.y = s.hero.y;
    s.hero.facing = 'right';
    s.hero.recharge = 0;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = CHOP_STRIKE_FRAME;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(boss.state).toBe('chase');
    expect(boss.vulnerable).toBe(false);
  });
});