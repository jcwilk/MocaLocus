import { describe, expect, it } from 'vitest';
import { CHOP_STRIKE_FRAME, swingDamage } from '../src/combat.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { COMBAT } from '../src/types.ts';

describe('partial boss interrupt damage (DR-219)', () => {
  it('does not apply vulnerable multiplier on early interrupt jabs', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const boss = s.boss;
    boss.state = 'windup';
    boss.ringProgress = 0.92;
    boss.vulnerable = true;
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
    const jab = swingDamage(s.hero.strength, 0, s.hero.rechargeMax);
    expect(hp0 - boss.hp).toBe(jab);
    expect(jab).toBe(8);
  });
});