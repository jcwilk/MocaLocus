import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';
import {
  IMP_LUNGE_RANGE,
  IMP_RECHARGE_EARLY_CHARGE_SEC,
  IMP_RETREAT_MAX_TRAVEL,
  beginImpRetreat,
  impRetreatGoalDistFromTarget,
  initImpAiFields,
} from '../src/impAI.ts';
import { ARENA } from '../src/types.ts';

function loneImpSetup() {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.alive = false;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
  for (const c of s.companions) {
    c.alive = false;
    c.ko = false;
  }
  for (let i = 1; i < s.imps.length; i++) s.imps[i]!.alive = false;
  const imp = s.imps[0]!;
  initImpAiFields(imp, 0);
  imp.lungeCooldown = 0;
  return { s, imp };
}

describe('v0.2.27 imp stay close', () => {
  it('short retreat: imp stays within travel cap and goal distance from hero start', () => {
    const { s, imp } = loneImpSetup();
    s.hero.x = 500;
    s.hero.y = 360;
    const heroStartX = s.hero.x;
    const heroStartY = s.hero.y;
    imp.x = s.hero.x + 22;
    imp.y = s.hero.y;
    beginImpRetreat(imp, { id: s.hero.id, x: s.hero.x, y: s.hero.y, isHero: true });

    let maxFromHeroStart = 0;
    let maxRetreatTravel = 0;
    const rs = { x: imp.x, y: imp.y };

    for (let t = 0; t < 60 * 3; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (imp.aiPhase === 'retreat') {
        maxFromHeroStart = Math.max(
          maxFromHeroStart,
          Math.hypot(imp.x - heroStartX, imp.y - heroStartY),
        );
        maxRetreatTravel = Math.max(maxRetreatTravel, Math.hypot(imp.x - rs.x, imp.y - rs.y));
      }
      if (imp.aiPhase === 'recharge' || imp.aiPhase === 'approach') break;
    }

    expect(imp.aiPhase).not.toBe('retreat');
    expect(maxRetreatTravel).toBeLessThanOrEqual(IMP_RETREAT_MAX_TRAVEL + 3);
    expect(maxFromHeroStart).toBeLessThanOrEqual(52);
    expect(impRetreatGoalDistFromTarget(0)).toBeGreaterThanOrEqual(38);
    expect(impRetreatGoalDistFromTarget(0)).toBeLessThanOrEqual(46);
  });

  it('hero beside recharging imp gets charged within ~0.75s; retreat still short', () => {
    const { s, imp } = loneImpSetup();
    s.hero.x = 500;
    s.hero.y = ARENA.groundY - 90;
    imp.x = s.hero.x + 28;
    imp.y = s.hero.y;
    imp.aiPhase = 'recharge';
    imp.rechargeTimer = 1.2;
    imp.rechargePhaseTotal = 1.2;
    imp.lungeCooldown = 0;

    const rechargeStartElapsed = s.elapsed;
    let chargedAt: number | null = null;

    for (let t = 0; t < 55; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (imp.aiPhase === 'charge' && chargedAt == null) {
        chargedAt = s.elapsed - rechargeStartElapsed;
      }
    }

    expect(chargedAt).not.toBeNull();
    expect(chargedAt!).toBeGreaterThanOrEqual(IMP_RECHARGE_EARLY_CHARGE_SEC - 0.02);
    expect(chargedAt!).toBeLessThanOrEqual(0.82);
  });

  it('standing hero beside one imp refills chop gauge fully between imp hits', () => {
    const { s, imp } = loneImpSetup();
    s.hero.x = 500;
    s.hero.y = ARENA.groundY - 90;
    imp.x = s.hero.x + 24;
    imp.y = s.hero.y;
    imp.aiPhase = 'approach';
    imp.lungeCooldown = 0;

    let dmgTaken = s.stats.damageTaken;
    let hitCount = 0;
    let gapHadFull = true;

    for (let t = 0; t < 60 * 25 && hitCount < 4; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (s.stats.damageTaken > dmgTaken) {
        expect(gapHadFull).toBe(true);
        hitCount += 1;
        dmgTaken = s.stats.damageTaken;
        gapHadFull = false;
      }
      if (s.hero.recharge >= s.hero.rechargeMax * 0.98) {
        gapHadFull = true;
      }
    }

    expect(hitCount).toBeGreaterThanOrEqual(2);
  });

  it('full cycle repeats after chase with early recharge charge', () => {
    const { s, imp } = loneImpSetup();
    s.hero.x = 500;
    s.hero.y = 360;
    imp.x = s.hero.x + IMP_LUNGE_RANGE.stand;
    imp.y = s.hero.y;
    imp.aiPhase = 'approach';

    let cycles = 0;
    let lastPhase = imp.aiPhase;

    for (let t = 0; t < 60 * 40; t++) {
      const move = emptyInput();
      const dx = imp.x - s.hero.x;
      const dy = imp.y - s.hero.y;
      const mag = Math.hypot(dx, dy) || 1;
      move.moveAxis = { x: dx / mag, y: dy / mag };
      stepSimulation(s, 1 / 60, move);
      if (lastPhase === 'recharge' && imp.aiPhase === 'approach') cycles += 1;
      if (lastPhase === 'recharge' && imp.aiPhase === 'charge') cycles += 1;
      lastPhase = imp.aiPhase;
      if (cycles >= 2) break;
    }
    expect(cycles).toBeGreaterThanOrEqual(2);
  });
});