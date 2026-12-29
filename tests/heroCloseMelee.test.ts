import { describe, expect, it } from 'vitest';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { chopPeakStrikeFrame } from '../src/poseGeometry.ts';

describe('hero close melee', () => {
  it('hits diagonal touching imp at QA live portrait position', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0]!;
    s.hero.x = 54;
    s.hero.y = 378.3;
    s.hero.facing = 'down';
    imp.x = 49;
    imp.y = 391;
    imp.hp = 80;
    s.hero.recharge = s.hero.rechargeMax;
    const hp0 = imp.hp;
    for (let i = 0; i < 40; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), attack: i === 0 });
      if (s.hero.swingActive && s.hero.swingFrame === chopPeakStrikeFrame('down')) break;
    }
    expect(imp.hp).toBeLessThan(hp0);
  });
});