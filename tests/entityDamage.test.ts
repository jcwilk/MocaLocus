import { describe, expect, it } from 'vitest';
import { applyEntityDamage, mergeDamageNumber } from '../src/entityDamage.ts';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';
import { DEED_STRIKES } from '../src/combat.ts';

describe('immediate entity damage (interim rule)', () => {
  it('merges into an active numeric damage number', () => {
    const entity = {
      hp: 40,
      damageNumber: {
        text: '5',
        frame: 12,
        phase: 'bounce' as const,
        isCrit: false,
        armorBreakTint: false,
      },
      armorBreakTimer: 0,
    };
    applyEntityDamage(entity, 7, false);
    expect(entity.hp).toBe(33);
    expect(entity.damageNumber?.text).toBe('12');
    expect(entity.damageNumber?.frame).toBe(0);
  });

  it('hero chop registers while target shows companion damage (no drop)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    imp.x = s.hero.x + 28;
    imp.y = s.hero.y;
    imp.damageNumber = {
      text: '3',
      frame: 6,
      phase: 'bounce',
      isCrit: false,
      armorBreakTint: false,
    };
    const hp0 = imp.hp;
    s.hero.facing = 'right';
    s.hero.recharge = s.hero.rechargeMax;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = DEED_STRIKES.windupEnd + 1;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.swingHitIds.has(imp.id)).toBe(true);
    expect(imp.hp).toBeLessThan(hp0);
    expect(Number(imp.damageNumber?.text)).toBeGreaterThan(3);
    expect(imp.hitFlash).toBeGreaterThan(0);
  });

  it('mergeDamageNumber restarts bounce for a new stack', () => {
    const entity = { hp: 10, damageNumber: null, armorBreakTimer: 0 };
    mergeDamageNumber(entity, 4, true);
    expect(entity.damageNumber?.text).toBe('4');
    expect(entity.damageNumber?.isCrit).toBe(true);
  });
});