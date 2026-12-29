import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../src/sim.ts';
import type { CompanionStance, SimState } from '../src/types.ts';

/** Live v0.2.19 averages from QA report220c, ×0.9 floor. */
const LIVE_AVG_90 = {
  spread: { near: 60.1, far: 43.2 },
  aggressive: { near: 77.9, far: 60.3 },
} as const;

const STEPS = 14 * 60;

function prepBossArena(s: SimState, scenario: 'near' | 'far', seed: number): void {
  s.phase = 'playing';
  s.boss.alive = true;
  s.boss.state = 'stagger';
  s.boss.staggerTimer = 60;
  for (const imp of s.imps) imp.alive = false;
  s.hero.x = 420 + (seed % 5) * 4;
  s.hero.y = 360;
  if (scenario === 'near') {
    s.boss.x = s.hero.x + 98;
    s.boss.y = s.hero.y;
  } else {
    s.boss.x = s.hero.x + 170;
    s.boss.y = s.hero.y + 6;
  }
}

function totalBossDamage(stance: CompanionStance, scenario: 'near' | 'far', seeds: number[]): number {
  let sum = 0;
  for (const seed of seeds) {
    const s = createInitialState();
    prepBossArena(s, scenario, seed);
    s.paused = true;
    setPartyCompanionStance(s, stance);
    s.paused = false;
    const hp0 = s.boss.hp;
    for (let i = 0; i < STEPS; i++) stepSimulation(s, 1 / 60, emptyInput());
    sum += Math.max(0, hp0 - s.boss.hp);
  }
  return sum;
}

describe('v0.2.20 companion boss damage vs live floors (14s sim)', () => {
  for (const stance of ['spread', 'aggressive'] as const) {
    for (const scenario of ['near', 'far'] as const) {
      it(
        `${stance} / ${scenario}: average across 2 seeds ≥ 90% of live v0.2.19`,
        { timeout: 60_000 },
        () => {
          const dmg = totalBossDamage(stance, scenario, [1, 2]);
          const avg = dmg / 2;
          expect(avg).toBeGreaterThanOrEqual(LIVE_AVG_90[stance][scenario] - 1);
        },
      );
    }
  }
});