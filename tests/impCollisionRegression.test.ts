import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../src/sim.ts';

function overlapFrames(
  s: ReturnType<typeof createInitialState>,
  seconds: number,
): { hero: number; companions: number } {
  let hero = 0;
  let companions = 0;
  const steps = seconds * 60;
  for (let t = 0; t < steps; t++) {
    stepSimulation(s, 1 / 60, emptyInput());
    for (const imp of s.imps) {
      if (!imp.alive) continue;
      const dHero = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
      const penHero = imp.bodyR + s.hero.bodyR - dHero;
      if (penHero > 1.5) hero++;
      for (const c of s.companions) {
        if (c.ko || !c.alive) continue;
        const d = Math.hypot(imp.x - c.x, imp.y - c.y);
        const pen = imp.bodyR + c.bodyR - d;
        if (pen > 1.5) companions++;
      }
    }
  }
  return { hero, companions };
}

describe('imp body collision (blocker 2 regression)', () => {
  it('hold center: imps do not sustain overlap with hero', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.x = 160;
    s.boss.y = 220;
    s.nextWindupAt = 500;
    s.nextQuickSweepAt = 500;
    s.paused = true;
    setPartyCompanionStance(s, 'hold');
    for (const c of s.companions) {
      c.stance = 'hold';
      c.queuedStance = null;
    }
    s.paused = false;
    const { hero } = overlapFrames(s, 20);
    expect(hero).toBeLessThan(30);
  });

  it('QA obstacle hold: no sustained hero overlap while approaching', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.x = 900;
    s.boss.y = 110;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.paused = true;
    setPartyCompanionStance(s, 'hold');
    s.hero.x = 145;
    s.hero.y = 322;
    for (const c of s.companions) {
      c.stance = 'hold';
      c.queuedStance = null;
      c.holdAnchorX = c.x;
      c.holdAnchorY = c.y;
    }
    s.paused = false;
    const { hero, companions } = overlapFrames(s, 20);
    expect(hero).toBeLessThan(45);
    expect(companions).toBeLessThan(120);
  });

  it('lunge stops at hero body without pass-through displacement', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    const imp = s.imps[0]!;
    s.hero.x = 400;
    s.hero.y = 300;
    imp.x = s.hero.x - (imp.bodyR + s.hero.bodyR + 1);
    imp.y = s.hero.y;
    imp.aiPhase = 'lunge';
    imp.animFrame = 6;
    imp.lungeDirX = 1;
    imp.lungeDirY = 0;
    imp.lungeHitIds = new Set();
    imp.charging = true;
    imp.animKind = 'lunge';
    for (const c of s.companions) {
      c.ko = true;
    }
    const heroX0 = s.hero.x;
    for (let t = 0; t < 25; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(Math.abs(s.hero.x - heroX0)).toBeLessThan(0.5);
    const d = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
    expect(d).toBeGreaterThanOrEqual(imp.bodyR + s.hero.bodyR - 1.5);
    expect(imp.x).toBeLessThan(s.hero.x);
  });
});