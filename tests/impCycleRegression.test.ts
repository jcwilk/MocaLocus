import { describe, expect, it } from 'vitest';
import { ARENA } from '../src/types.ts';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../src/sim.ts';

const BOUNDS = {
  minX: 40,
  maxX: 920,
  minY: 100,
  maxY: ARENA.groundY,
};

function countImpFullCycles(s: ReturnType<typeof createInitialState>, seconds: number): number[] {
  const counts = s.imps.map(() => 0);
  const phaseBefore = s.imps.map((i) => i.aiPhase);
  const steps = seconds * 60;
  for (let t = 0; t < steps; t++) {
    stepSimulation(s, 1 / 60, emptyInput());
    for (let i = 0; i < s.imps.length; i++) {
      const imp = s.imps[i]!;
      if (phaseBefore[i] === 'retreat' && imp.aiPhase === 'recharge') counts[i]! += 1;
      phaseBefore[i] = imp.aiPhase;
    }
  }
  return counts;
}

function impInArena(imp: { x: number; y: number; bodyR: number }): boolean {
  return (
    imp.x >= BOUNDS.minX &&
    imp.x <= BOUNDS.maxX &&
    imp.y >= BOUNDS.minY &&
    imp.y <= BOUNDS.maxY
  );
}

describe('imp attack cycles (QA blocker regression)', () => {
  function naturalHoldSetup() {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.x = 160;
    s.boss.y = 220;
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.nextWindupAt = 500;
    s.nextQuickSweepAt = 500;
    s.paused = true;
    setPartyCompanionStance(s, 'hold');
    for (const c of s.companions) {
      c.stance = 'hold';
      c.queuedStance = null;
    }
    s.paused = false;
    s.hero.vx = 0;
    s.hero.vy = 0;
    return s;
  }

  it('natural start: each imp completes at least 3 full cycles in 20s (hero still)', () => {
    const s = naturalHoldSetup();
    const counts = countImpFullCycles(s, 20);
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(3);
  });

  it('top-left corner: imps keep cycling without long stalls', () => {
    const s = naturalHoldSetup();
    s.hero.x = 80;
    s.hero.y = 140;
    const counts = countImpFullCycles(s, 20);
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(2);
    for (const imp of s.imps) expect(impInArena(imp)).toBe(true);
  });

  it('bottom-right corner: imps stay outside 18px of hero for at most ~1.5s bursts', () => {
    const s = naturalHoldSetup();
    s.hero.x = 880;
    s.hero.y = ARENA.groundY - 20;
    let nearFrames = 0;
    for (let t = 0; t < 20 * 60; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      for (const imp of s.imps) {
        if (!imp.alive) continue;
        if (Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y) < 18) nearFrames++;
      }
    }
    expect(nearFrames).toBeLessThan(120);
    for (const imp of s.imps) expect(impInArena(imp)).toBe(true);
  });

  it('hero behind obstacle: every imp keeps cycling', () => {
    const s = naturalHoldSetup();
    s.hero.x = 638;
    s.hero.y = 368;
    const counts = countImpFullCycles(s, 20);
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(2);
    for (const imp of s.imps) expect(impInArena(imp)).toBe(true);
  });
});