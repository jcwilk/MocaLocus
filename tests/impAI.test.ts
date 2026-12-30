import { describe, expect, it } from 'vitest';
import {
  IMP_CHARGE_SECONDS,
  IMP_LUNGE_RANGE,
  IMP_RETREAT_DIST,
  pickImpTarget,
  stepImpAi,
  initImpAiFields,
} from '../src/impAI.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { ARENA, COMBAT } from '../src/types.ts';

describe('imp AI state machine', () => {
  it('pickImpTarget prefers hero when similarly close', () => {
    const s = createInitialState();
    s.hero.x = 400;
    s.hero.y = 360;
    const imp = s.imps[0]!;
    imp.x = 360;
    imp.y = 360;
    const c = s.companions[0]!;
    c.x = 320;
    c.y = 300;
    expect(pickImpTarget(s, imp)?.isHero).toBe(true);
  });

  it('approaches to lunge range instead of standing on the hero', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 400;
    s.hero.y = 360;
    const imp = s.imps[0]!;
    initImpAiFields(imp, 0);
    imp.x = s.hero.x;
    imp.y = s.hero.y;
    imp.aiPhase = 'approach';
    const deps = {
      obstacles: s.obstacles,
      state: s,
      bodiesFor: () => [],
      bounds: { minX: 40, maxX: 920, minY: 100, maxY: ARENA.groundY },
    };
    for (let i = 0; i < 150; i++) stepImpAi(imp, s, 1 / 60, deps, 0);
    const d = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
    expect(d).toBeGreaterThanOrEqual(IMP_LUNGE_RANGE.min);
    expect(d).toBeGreaterThan(8);
  });

  it('lets every imp charge when each reaches lunge range (no turn-taking)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 500;
    s.hero.y = 360;
    const deps = {
      obstacles: s.obstacles,
      state: s,
      bodiesFor: () => [],
      bounds: { minX: 40, maxX: 920, minY: 100, maxY: ARENA.groundY },
    };
    for (let i = 0; i < s.imps.length; i++) {
      const imp = s.imps[i]!;
      initImpAiFields(imp, i);
      imp.lungeCooldown = 0;
      imp.x = s.hero.x - IMP_LUNGE_RANGE.stand + (i - 1) * 14;
      imp.y = s.hero.y + (i - 1) * 10;
      imp.aiPhase = 'approach';
    }
    for (let t = 0; t < 45; t++) {
      for (let i = 0; i < s.imps.length; i++) {
        stepImpAi(s.imps[i]!, s, 1 / 60, deps, i);
      }
    }
    const charging = s.imps.filter(
      (imp) => imp.alive && (imp.aiPhase === 'charge' || imp.aiPhase === 'lunge'),
    ).length;
    expect(charging).toBe(s.imps.length);
  });

  it('retreats to at least IMP_RETREAT_DIST after a lunge cycle', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    initImpAiFields(imp, 0);
    s.hero.x = 500;
    s.hero.y = 360;
    imp.x = s.hero.x - IMP_LUNGE_RANGE.stand;
    imp.y = s.hero.y;
    imp.aiPhase = 'lunge';
    imp.charging = true;
    imp.animFrame = 24;
    imp.lungeDirX = 1;
    imp.lungeDirY = 0;
    imp.lungeHitIds = new Set();
    const deps = {
      obstacles: s.obstacles,
      state: s,
      bodiesFor: () => [],
      bounds: { minX: 40, maxX: 920, minY: 100, maxY: ARENA.groundY },
    };
    stepImpAi(imp, s, 1 / 60, deps, 0);
    expect(imp.aiPhase).toBe('retreat');
    for (let i = 0; i < 90; i++) stepImpAi(imp, s, 1 / 60, deps, 0);
    const d = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
    expect(imp.aiPhase === 'recharge' || imp.aiPhase === 'approach').toBe(true);
    expect(d).toBeGreaterThanOrEqual(IMP_RETREAT_DIST.min - 8);
  });

  it('uses a ~0.35 s charge window with per-imp variation', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 500;
    s.hero.y = 360;
    const deps = {
      obstacles: s.obstacles,
      state: s,
      bodiesFor: () => [],
      bounds: { minX: 40, maxX: 920, minY: 100, maxY: ARENA.groundY },
    };
  for (const imp of s.imps) {
      initImpAiFields(imp, s.imps.indexOf(imp));
      imp.lungeCooldown = 0;
      imp.x = s.hero.x - IMP_LUNGE_RANGE.stand;
      imp.y = s.hero.y + s.imps.indexOf(imp) * 8;
      imp.aiPhase = 'approach';
    }
    stepImpAi(s.imps[0]!, s, 1 / 60, deps, 0);
    for (const imp of s.imps) {
      if (imp.aiPhase !== 'charge') continue;
      expect(imp.chargeTotal).toBeGreaterThanOrEqual(IMP_CHARGE_SECONDS.min - 0.001);
      expect(imp.chargeTotal).toBeLessThanOrEqual(IMP_CHARGE_SECONDS.max + 0.001);
    }
  });

  it('fast jab cancels an imp charge in live sim', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    imp.x = s.hero.x + 28;
    imp.y = s.hero.y;
    imp.aiPhase = 'charge';
    imp.charging = true;
    imp.chargeTimer = 0.2;
    imp.chargeTotal = 0.35;
    s.hero.facing = 'right';
    s.hero.recharge = 10;
    s.hero.swingActive = true;
    s.hero.swingFrame = 6;
    s.hero.swingHitIds = new Set();
    for (const other of s.imps) if (other !== imp) other.alive = false;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(imp.aiPhase === 'retreat' || imp.aiPhase === 'recharge').toBe(true);
    expect(imp.charging).toBe(false);
  });
});

describe('partial boss jab interrupt', () => {
  it('boss resumes chase with no vulnerability bonus after a fast jab interrupt', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const boss = s.boss;
    boss.state = 'windup';
    boss.ringProgress = 0.92;
    boss.x = s.hero.x + 24;
    boss.y = s.hero.y;
    s.hero.facing = 'right';
    s.hero.recharge = 0;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = 6;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(boss.state).toBe('chase');
    expect(boss.vulnerable).toBe(false);
    expect(boss.vulnerableTimer).toBe(0);
    expect(boss.damageNumber?.text).not.toBe('JAB!');
  });
});