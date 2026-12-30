import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  emptyInput,
  queueAction,
  simAdvancePlaying,
  simForceWindup,
  simTickToDetonation,
  simWindupProgress,
  stepSimulation,
} from '../src/sim.ts';
import { BOSS_ENCOUNTER, TIMING } from '../src/types.ts';
import { bossWindupDuration } from '../src/combat.ts';

describe('pause & action queue', () => {
  it('freezes elapsed time and simulation while paused', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = true;
    const before = s.elapsed;
    stepSimulation(s, 0.5, emptyInput());
    expect(s.elapsed).toBe(before);
  });

  it('queues a tactical action only while paused', () => {
    const s = createInitialState();
    s.phase = 'playing';
    expect(queueAction(s, 'interrupt')).toBe(false);
    s.paused = true;
    expect(queueAction(s, 'shield')).toBe(true);
    expect(s.queued?.kind).toBe('shield');
  });
});

describe('wind-up telegraph', () => {
  it('fills radial progress as the slam timer elapses', () => {
    const s = createInitialState();
    s.phase = 'playing';
    simForceWindup(s);
    expect(simWindupProgress(s)).toBe(0);
    stepSimulation(s, TIMING.windupDuration * 0.5, emptyInput());
    expect(simWindupProgress(s)).toBeGreaterThan(0.45);
    expect(simWindupProgress(s)).toBeLessThan(0.55);
  });

  it('reveals sweeping line telegraph after early wind-up progress', () => {
    const s = createInitialState();
    s.phase = 'playing';
    simForceWindup(s);
    stepSimulation(s, s.boss.windupTotal * BOSS_ENCOUNTER.sweepTelegraphFrom + 0.05, emptyInput());
    expect(s.boss.sweepVisible).toBe(true);
    expect(s.boss.sweepHeroX).toBeCloseTo(s.hero.x, 1);
  });

  it('shortens later magma slam wind-ups in sequence', () => {
    const s = createInitialState();
    s.phase = 'playing';
    simForceWindup(s);
    const first = s.boss.windupTotal;
    s.boss.state = 'chase';
    s.boss.windupIndex = 2;
    simForceWindup(s);
    expect(s.boss.windupTotal).toBeLessThan(first);
    expect(s.boss.windupTotal).toBe(bossWindupDuration(2));
  });
});

describe('payoff responses', () => {
  it('interrupt shatters wind-up and staggers the golem', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = true;
    simForceWindup(s);
    queueAction(s, 'interrupt');
    stepSimulation(s, 0.016, { ...emptyInput(), togglePause: true });
    stepSimulation(s, 0.02, emptyInput());
    expect(s.stats.interrupts).toBe(1);
    expect(s.boss.interrupted).toBe(true);
    expect(s.boss.state).toBe('stagger');
    expect(s.boss.vulnerable).toBe(true);
  });

  it('shield blocks magma burst damage', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.shieldActive = 1;
    const hp0 = s.hero.hp;
    simTickToDetonation(s);
    expect(s.hero.hp).toBe(hp0);
    expect(s.stats.blocks).toBe(1);
  });

  it('dodge i-frames avoid magma burst', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.iFrames = 1;
    const hp0 = s.hero.hp;
    simTickToDetonation(s);
    expect(s.hero.hp).toBe(hp0);
    expect(s.stats.dodges).toBe(1);
  });

  it('boba heal restores hero hp', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.hp = 40;
    s.hero.healCharges = 2;
    stepSimulation(s, 0.016, { ...emptyInput(), heal: true });
    expect(s.hero.hp - 40).toBeGreaterThanOrEqual(55);
    expect(s.stats.healsUsed).toBe(1);
  });
});

describe('encounter pacing', () => {
  it('reaches the first magma wind-up before the golem dies in idle combat', () => {
    const s = createInitialState();
    simAdvancePlaying(s, 6);
    expect(s.boss.alive).toBe(true);
    expect(s.stats.windUpsRead + s.stats.closeClubCombos).toBeGreaterThanOrEqual(1);
    expect(s.elapsed).toBeGreaterThanOrEqual(TIMING.firstWindupAt - 0.2);
  });

  it('reaches the first wind-up even under nonstop attack input', () => {
    const s = createInitialState();
    s.phase = 'playing';
    for (let i = 0; i < 5 * 60; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
      if (s.phase !== 'playing') break;
    }
    expect(s.stats.windUpsRead + s.stats.closeClubCombos).toBeGreaterThanOrEqual(1);
    expect(s.boss.alive).toBe(true);
  });
});