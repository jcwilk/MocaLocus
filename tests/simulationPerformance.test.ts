
import { describe, expect, it } from 'vitest';
import { createInitialState, stepSimulation } from '../src/sim.ts';
import { freshInput } from '../src/scenario/bots.ts';
import { scenarioByName } from '../src/scenario/scenarios.ts';

// About four times the warmed-up average of roughly 0.07 ms per step.
const AVERAGE_BUDGET_MS = 0.3;
const WARMUP_FRAMES = 60;
const MEASURED_FRAMES = 240;

function measureBusyFight(): number {
  const def = scenarioByName('full-fight-bot')!;
  const state = createInitialState();
  state.phase = 'playing';
  state.introTimer = 0;
  state.paused = false;
  const actors = [state.hero, state.boss, ...state.imps, ...state.companions];
  let total = 0;
  let measured = 0;

  for (let f = 0; f < WARMUP_FRAMES + MEASURED_FRAMES; f++) {
    for (const e of actors) {
      if (e.alive && e.hp < e.maxHp * 0.5) e.hp = e.maxHp;
    }
    const input = freshInput();
    input.startPlay = f === 0;
    for (const bot of def.bots ?? []) bot(state, input);

    const start = performance.now();
    stepSimulation(state, 1 / 60, input);
    const elapsed = performance.now() - start;
    if (f >= WARMUP_FRAMES) {
      total += elapsed;
      measured++;
      // Stop promptly if a regression makes every step extremely expensive.
      if (total > AVERAGE_BUDGET_MS * MEASURED_FRAMES * 4) break;
    }
  }

  expect(state.phase).toBe('playing');
  expect(actors.every((e) => e.alive)).toBe(true);
  expect(state.companions.some((c) => c.ko)).toBe(false);
  return total / measured;
}

describe('simulation performance', () => {
  it('keeps a busy fight with every character alive within the step budget', () => {
    measureBusyFight(); // Warm up the JavaScript engine.
    let best = Infinity;
    for (let attempt = 0; attempt < 3; attempt++) {
      best = Math.min(best, measureBusyFight());
      if (best <= AVERAGE_BUDGET_MS) break;
    }
    expect(
      best,
      'average simulation step: ' + best.toFixed(3) + ' ms (budget ' + AVERAGE_BUDGET_MS + ' ms)',
    ).toBeLessThanOrEqual(AVERAGE_BUDGET_MS);
  });
});
