import { describe, expect, it } from 'vitest';
import { applyCompanionStrikeDamage } from '../src/companions.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';

describe('imp interrupt damage number merge', () => {
  it('merges ally and hero partial damage instead of STOP! overlay', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    imp.alive = true;
    imp.x = s.hero.x + 28;
    imp.y = s.hero.y;
    imp.aiPhase = 'charge';
    imp.charging = true;
    imp.chargeTimer = 0.2;
    for (const other of s.imps) if (other !== imp) other.alive = false;

    const comp = s.companions[0]!;
    comp.alive = true;
    comp.ko = false;
    const allyDmg = applyCompanionStrikeDamage(s, comp, imp.id);
    expect(imp.damageNumber?.text).toBe(String(allyDmg));

    s.hero.facing = 'right';
    s.hero.recharge = 10;
    s.hero.swingActive = true;
    s.hero.swingFrame = 6;
    s.hero.swingHitIds = new Set();
    stepSimulation(s, 1 / 60, emptyInput());

    expect(imp.damageNumber?.text).toBe(String(allyDmg + 8));
    expect(imp.damageNumber?.text).not.toBe('STOP!');
  });
});