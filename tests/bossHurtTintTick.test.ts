import { describe, expect, it } from 'vitest';
import { HURT_TINT_FRAMES, applyBossHitFeel } from '../src/hitFeel.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';

describe('boss hurt tint duration', () => {
  it('ticks once per sim frame like imps (3 frames total)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    applyBossHitFeel(s.boss, 'flinch');
    expect(s.boss.hurtTintFrames).toBe(HURT_TINT_FRAMES);
    for (let i = 0; i < 3; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(s.boss.hurtTintFrames).toBe(0);
  });
});