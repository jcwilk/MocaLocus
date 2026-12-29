import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../src/sim.ts';
import type { CompanionStance } from '../src/types.ts';

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 0.707, y: 0.707 },
  { x: -0.707, y: 0.707 },
  { x: 0.707, y: -0.707 },
  { x: -0.707, y: -0.707 },
] as const;

function companionHitBossWithin(
  stance: CompanionStance,
  startDist: number,
  dir: { x: number; y: number },
  seconds: number,
): boolean {
  const s = createInitialState();
  s.phase = 'playing';
  s.paused = true;
  setPartyCompanionStance(s, stance);
  s.paused = false;
  for (const imp of s.imps) imp.alive = false;
  for (let i = 1; i < s.companions.length; i++) {
    s.companions[i]!.ko = true;
  }
  const comp = s.companions[0]!;
  s.boss.alive = true;
  s.boss.state = 'stagger';
  s.boss.staggerTimer = 30;
  s.boss.x = 640;
  s.boss.y = 220;
  s.hero.x = s.boss.x - 35;
  s.hero.y = s.boss.y;
  comp.x = s.boss.x + dir.x * startDist;
  comp.y = s.boss.y + dir.y * startDist;
  comp.attackCooldown = 0;

  let damaged = false;
  const hpStart = s.boss.hp;
  for (let i = 0; i < seconds * 60 && !damaged; i++) {
    stepSimulation(s, 1 / 60, emptyInput());
    if (s.boss.hp < hpStart - 0.01) damaged = true;
  }
  return damaged;
}

describe('v0.2.20 companion boss approach (8 directions)', () => {
  for (const stance of ['spread', 'aggressive'] as const) {
    it(`${stance}: hits stationary boss within 3s from 8 directions`, () => {
      for (const dir of DIRS) {
        const ok = companionHitBossWithin(stance, 100, dir, 3);
        expect(ok, `dir ${dir.x},${dir.y}`).toBe(true);
      }
    });
  }

  it('hold: does not pursue boss from far away within 3s', () => {
    expect(companionHitBossWithin('hold', 100, { x: 1, y: 0 }, 3)).toBe(false);
  });
});