import { describe, expect, it } from 'vitest';
import { ARENA, COMBAT } from '../src/types.ts';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';
import { IMP_RETREAT_BUDGET_SEC } from '../src/impAI.ts';

describe('imp lunge contact & retreat cap (c1a007e regression)', () => {
  it('standing hero takes damage from most body-contact lunges', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) {
      c.ko = true;
    }
    for (const o of s.imps) {
      if (o.id !== 'imp0') o.alive = false;
    }
    s.hero.x = 400;
    s.hero.y = 300;
    s.hero.vx = 0;
    s.hero.vy = 0;
    const touchGap = () =>
      Math.hypot(s.imps[0]!.x - s.hero.x, s.imps[0]!.y - s.hero.y) -
      (s.imps[0]!.bodyR + s.hero.bodyR);
    for (let t = 0; t < 28 * 60; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    const heroHits = s.stats.damageTaken / 4;
    expect(heroHits).toBeGreaterThanOrEqual(4);
  });

  it('body contact at hurtbox gap still deals lunge damage once', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) {
      c.ko = true;
    }
    const imp = s.imps[0]!;
    for (const o of s.imps) {
      if (o.id !== imp.id) o.alive = false;
    }
    s.hero.x = 400;
    s.hero.y = 300;
    imp.x = s.hero.x - (imp.bodyR + s.hero.bodyR) - 0.3;
    imp.y = s.hero.y;
    imp.aiPhase = 'lunge';
    imp.animFrame = 7;
    imp.lungeDirX = 1;
    imp.lungeDirY = 0;
    imp.lungeHitIds = new Set();
    imp.charging = true;
    imp.animKind = 'lunge';
    const hp0 = s.hero.hp;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.hp).toBe(hp0 - 4);
    expect(s.stats.damageTaken).toBeGreaterThanOrEqual(4);
  });

  it('retreat ends within budget with hero standing on imp at bottom edge', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    const imp = s.imps[0]!;
    for (const o of s.imps) {
      if (o.id !== imp.id) o.alive = false;
    }
    imp.aiPhase = 'retreat';
    imp.retreatTimeLeft = IMP_RETREAT_BUDGET_SEC;
    imp.retreatStartX = imp.x;
    imp.retreatStartY = imp.y;
    imp.retreatStartDistFromTarget = 40;
    imp.y = ARENA.groundY - imp.bodyR - 1;
    imp.x = 500;
    s.hero.x = imp.x + 2;
    s.hero.y = imp.y - 2;
    s.hero.alive = true;
    let retreatFrames = 0;
    let maxStreak = 0;
    let streak = 0;
    const capFrames = Math.ceil(IMP_RETREAT_BUDGET_SEC * 60) + 15;
    for (let t = 0; t < capFrames + 60; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (imp.aiPhase === 'retreat') {
        retreatFrames++;
        streak++;
        maxStreak = Math.max(maxStreak, streak);
      } else {
        streak = 0;
        if (imp.aiPhase === 'recharge') break;
      }
    }
    expect(imp.aiPhase).not.toBe('retreat');
    expect(maxStreak).toBeLessThanOrEqual(Math.ceil(3.05 * 60));
    expect(retreatFrames).toBeLessThanOrEqual(Math.ceil(3.05 * 60));
    const overlap = COMBAT.bodyHero + COMBAT.bodyImp - Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
    // Blocked by the edge, it attacks instead of sliding away (DR-254), so it may stay close.
    expect(overlap).toBeLessThan(20);
  });
});