import { describe, expect, it } from 'vitest';
import {
  BOSS_DANGER,
  bossAttackGapMultiplier,
  bossChaseSpeedMultiplier,
  bossEnrageT,
} from '../src/bossDanger.ts';
import { bossWindupDuration } from '../src/combat.ts';
import { BOSS_QUICK_SWEEP } from '../src/bossQuickSweep.ts';
import { BOSS_ENCOUNTER } from '../src/types.ts';
import { createInitialState, emptyInput, setPartyCompanionStance, stepSimulation } from '../src/sim.ts';

const BOSS_HP = 440;

describe('v0.2.25 boss danger ramp', () => {
  it('enrage multipliers at 100%, 50%, and 25% HP', () => {
    expect(bossEnrageT(BOSS_HP, BOSS_HP)).toBe(0);
    expect(bossChaseSpeedMultiplier(BOSS_HP, BOSS_HP)).toBeCloseTo(1, 5);
    expect(bossAttackGapMultiplier(BOSS_HP, BOSS_HP)).toBeCloseTo(1, 5);

    const half = BOSS_HP * 0.5;
    expect(bossEnrageT(half, BOSS_HP)).toBeCloseTo(2 / 3, 4);
    expect(bossChaseSpeedMultiplier(half, BOSS_HP)).toBeCloseTo(1 + (2 / 3) * 0.25, 3);
    expect(bossAttackGapMultiplier(half, BOSS_HP)).toBeCloseTo(1 - (2 / 3) * 0.3, 3);

    const low = BOSS_HP * 0.25;
    expect(bossEnrageT(low, BOSS_HP)).toBe(1);
    expect(bossChaseSpeedMultiplier(low, BOSS_HP)).toBeCloseTo(BOSS_DANGER.chaseSpeedMaxMultiplier, 5);
    expect(bossAttackGapMultiplier(low, BOSS_HP)).toBeCloseTo(BOSS_DANGER.attackGapMinMultiplier, 5);
  });

  it('keeps slam wind-up and sweep warning phase durations unchanged', () => {
    expect(BOSS_ENCOUNTER.windupDurations).toEqual([3.5, 2.75, 2.1, 1.65]);
    expect(bossWindupDuration(0)).toBe(3.5);
    expect(BOSS_QUICK_SWEEP.windupMin).toBe(0.48);
    expect(BOSS_QUICK_SWEEP.windupMax).toBe(0.58);
    expect(BOSS_QUICK_SWEEP.strikeMin).toBe(0.18);
    expect(BOSS_ENCOUNTER.sweepTelegraphFrom).toBe(0.32);
  });

  it('uses higher hero-only slam and sweep damage constants', () => {
    expect(BOSS_DANGER.magmaSlamHeroDamage).toBe(42);
    expect(BOSS_DANGER.quickSweepHeroDamage).toBe(28);
    expect(BOSS_DANGER.slamGapSeconds[0]).toBeGreaterThanOrEqual(6);
    expect(BOSS_DANGER.slamGapSeconds[3]).toBeLessThanOrEqual(9);
  });
});

function seededJitter(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function runBossDangerFightMetrics(seed: number) {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.state = 'chase';
  for (const imp of s.imps) imp.alive = false;
  s.statsSeed = 500 + seed;
  s.hero.x = 420 + seededJitter(seed) * 24;
  s.hero.y = 360 + seededJitter(seed + 7) * 20;
  s.boss.x = s.hero.x + 95 + seededJitter(seed + 3) * 10;
  s.boss.y = s.hero.y;
  s.elapsed = 1;
  setPartyCompanionStance(s, 'aggressive');
  let windups = 0;
  let lastState = s.boss.state;
  const maxS = 90;
  for (let i = 0; i < maxS * 60; i++) {
    stepSimulation(s, 1 / 60, emptyInput());
    if (lastState !== 'windup' && s.boss.state === 'windup') windups += 1;
    lastState = s.boss.state;
    if (!s.boss.alive || !s.hero.alive) break;
  }
  return {
    seed,
    windups,
    sweeps: s.stats.quickSweeps,
    heroDamage: s.stats.damageTaken,
    elapsed: s.elapsed,
    result: !s.hero.alive ? 'defeat' : !s.boss.alive ? 'victory' : 'timeout',
  };
}

describe('v0.2.25 boss danger fight samples', () => {
  it('seeded fights complete with measurable boss pressure (seeds 1-3)', () => {
    for (const seed of [1, 2, 3]) {
      const m = runBossDangerFightMetrics(seed);
      expect(m.windups + m.sweeps).toBeGreaterThan(0);
      expect(m.heroDamage).toBeGreaterThan(0);
    }
  });
});