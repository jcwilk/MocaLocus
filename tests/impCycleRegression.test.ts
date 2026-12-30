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

/** QA impcyc216: retreat→recharge counts when the imp moved ≥6 from retreat start (matches retreatComplete). */
function countQaImpCycles(s: ReturnType<typeof createInitialState>, seconds: number): number[] {
  const counts = s.imps.map(() => 0);
  const phaseBefore = s.imps.map((i) => i.aiPhase);
  const retreatStart = s.imps.map(() => null as null | { x: number; y: number });
  const steps = seconds * 60;
  for (let t = 0; t < steps; t++) {
    stepSimulation(s, 1 / 60, emptyInput());
    for (let i = 0; i < s.imps.length; i++) {
      const imp = s.imps[i]!;
      if (phaseBefore[i] === 'retreat' && imp.aiPhase === 'recharge') {
        const rs = retreatStart[i];
        if (rs && Math.hypot(imp.x - rs.x, imp.y - rs.y) >= 6) counts[i]! += 1;
      }
      if (imp.aiPhase === 'retreat' && phaseBefore[i] !== 'retreat') {
        retreatStart[i] = { x: imp.x, y: imp.y };
      }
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

function qaObstacleHoldSetup() {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.x = 900;
  s.boss.y = 110;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
  s.boss.nextClubComboAt = 1e9;
  s.boss.closeRangeHeroTimer = 0;
  s.paused = true;
  setPartyCompanionStance(s, 'hold');
  for (const c of s.companions) {
    c.stance = 'hold';
    c.queuedStance = null;
  }
  s.hero.x = 145;
  s.hero.y = 322;
  const cp = [
    [90, 160],
    [140, 160],
    [190, 160],
  ];
  s.companions.forEach((c, i) => {
    c.x = cp[i]![0]!;
    c.y = cp[i]![1]!;
    c.holdAnchorX = c.x;
    c.holdAnchorY = c.y;
  });
  s.paused = false;
  s.hero.vx = 0;
  s.hero.vy = 0;
  return s;
}

function naturalHoldSetup() {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.x = 160;
  s.boss.y = 220;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.nextWindupAt = 500;
  s.nextQuickSweepAt = 500;
  s.boss.nextClubComboAt = 1e9;
  s.boss.closeRangeHeroTimer = 0;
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

describe('imp attack cycles (QA blocker regression)', () => {
  it('natural start: imps keep cycling in 20s with post-attack retreat slow (hero still)', () => {
    const s = naturalHoldSetup();
    const counts = countQaImpCycles(s, 20);
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(2);
    expect(counts.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(8);
  });

  it('top-left corner: imps keep cycling without long stalls', () => {
    const s = naturalHoldSetup();
    s.hero.x = 80;
    s.hero.y = 140;
    const counts = countQaImpCycles(s, 20);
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

  it('QA obstacle hold: hero at 145,322 — each imp ≥3 real cycles in 20s', () => {
    const s = qaObstacleHoldSetup();
    const counts = countQaImpCycles(s, 20);
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(3);
    for (const imp of s.imps) expect(impInArena(imp)).toBe(true);
  });
});