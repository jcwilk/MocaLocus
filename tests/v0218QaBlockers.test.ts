import { describe, expect, it } from 'vitest';
import { chopPeakStrikeFrame } from '../src/poseGeometry.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { nudgeImpOutOfObstacles } from '../src/impAI.ts';

const moveBounds = {
  minX: 40,
  minY: 100,
  maxX: 920,
  maxY: 500,
};

describe('v0.2.18 QA blockers (40d9fa6 failures)', () => {
  it('live portrait corner: diagonal overlapping imp takes chop damage (54,378) vs (49,391)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0]!;
    s.hero.x = 54;
    s.hero.y = 378.3;
    s.hero.facing = 'down';
    imp.x = 49;
    imp.y = 391;
    imp.hp = 80;
    imp.aiPhase = 'approach';
    s.hero.recharge = s.hero.rechargeMax;
    const hp0 = imp.hp;
    let hits = 0;
    for (let round = 0; round < 12 && imp.alive; round++) {
      for (let i = 0; i < 40; i++) {
        stepSimulation(s, 1 / 60, { ...emptyInput(), attack: i === 0 });
        if (s.hero.swingActive && s.hero.swingFrame === chopPeakStrikeFrame(s.hero.facing)) {
          if (imp.hp < hp0) hits += 1;
        }
        if (!s.hero.swingActive && s.hero.recharge >= s.hero.rechargeMax * 0.98) break;
      }
      let rechargeGuard = 0;
      while (s.hero.recharge < s.hero.rechargeMax * 0.95 && rechargeGuard++ < 8000) {
        stepSimulation(s, 1 / 60, emptyInput());
      }
      expect(s.hero.recharge).toBeGreaterThanOrEqual(s.hero.rechargeMax * 0.95);
      s.hero.recharge = s.hero.rechargeMax;
    }
    expect(imp.hp).toBeLessThan(hp0);
    expect(hits).toBeGreaterThan(0);
  });

  it('live corner imp completes an attack cycle within 20s at (49,391) vs hero (54,378)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.x = 400;
    s.boss.y = 200;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0]!;
    s.hero.x = 54;
    s.hero.y = 378.3;
    imp.x = 49;
    imp.y = 391;
    imp.aiPhase = 'approach';
    let phases = new Set<string>();
    for (let i = 0; i < 20 * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      phases.add(imp.aiPhase);
      if (phases.has('lunge') && phases.has('retreat')) break;
    }
    expect(phases.has('lunge')).toBe(true);
    expect(phases.has('retreat')).toBe(true);
  });

  it('obstacle neighbor (154,348) imp does not jitter forever beside obstacle (108,340)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.x = 500;
    s.boss.y = 200;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0]!;
    s.hero.x = 154;
    s.hero.y = 348;
    imp.x = 198;
    imp.y = 348;
    imp.aiPhase = 'approach';
    let reversals = 0;
    let prevX = imp.x;
    let prevY = imp.y;
    let sawLunge = false;
    for (let i = 0; i < 20 * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      const dx = imp.x - prevX;
      const dy = imp.y - prevY;
      if (Math.hypot(dx, dy) > 0.2) {
        if (prevX !== imp.x && Math.sign(dx) !== Math.sign(imp.x - prevX)) reversals += 1;
      }
      prevX = imp.x;
      prevY = imp.y;
      if (imp.aiPhase === 'lunge') sawLunge = true;
      if (sawLunge && imp.aiPhase === 'recharge') break;
    }
    expect(sawLunge).toBe(true);
    expect(reversals).toBeLessThan(550);
  });

  it('imp deep inside obstacle (200,329) exits gradually without a snap', () => {
    const block = LEGACY_ARENA_OBSTACLES[0]!;
    const imp = {
      x: block.x + block.w / 2,
      y: block.y + block.h / 2,
      bodyR: 11,
    } as import('../src/types.ts').Imp;
    const x0 = imp.x;
    const y0 = imp.y;
    let maxStep = 0;
    let inside = true;
    for (let f = 0; f < 40 && inside; f++) {
      const px = imp.x;
      const py = imp.y;
      nudgeImpOutOfObstacles(imp, LEGACY_ARENA_OBSTACLES, moveBounds);
      maxStep = Math.max(maxStep, Math.hypot(imp.x - px, imp.y - py));
      inside = false;
      for (const o of LEGACY_ARENA_OBSTACLES) {
        if (
          imp.x > o.x - imp.bodyR &&
          imp.x < o.x + o.w + imp.bodyR &&
          imp.y > o.y - imp.bodyR &&
          imp.y < o.y + o.h + imp.bodyR
        ) {
          inside = true;
        }
      }
    }
    expect(maxStep).toBeLessThanOrEqual(7.01);
    expect(maxStep).toBeGreaterThan(0);
    expect(Math.hypot(imp.x - x0, imp.y - y0)).toBeLessThan(35);
    expect(inside).toBe(false);
  });
});