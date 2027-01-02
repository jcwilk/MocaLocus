import { describe, expect, it } from 'vitest';
import { createInitialState, emptyInput, setPartyCompanionStance, stepSimulation } from '../src/sim.ts';

function countCompanionSwingStarts(state: ReturnType<typeof createInitialState>, seconds: number): number {
  let swings = 0;
  const steps = Math.floor(seconds * 60);
  for (let i = 0; i < steps; i++) {
    const before = state.companions.map((c) => c.allyCast === 'cast');
    stepSimulation(state, 1 / 60, emptyInput());
    for (let j = 0; j < state.companions.length; j++) {
      if (!before[j] && state.companions[j]!.allyCast === 'cast') swings++;
    }
  }
  return swings;
}

function setupBossFight(heroNearBoss: boolean) {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.alive = true;
  s.boss.state = 'stagger';
  s.boss.staggerTimer = 20;
  for (const imp of s.imps) imp.alive = false;
  s.hero.x = 420;
  s.hero.y = 360;
  if (heroNearBoss) {
    s.boss.x = 535;
    s.boss.y = 360;
    s.hero.x = 505;
    s.hero.y = 360;
  } else {
    s.boss.x = s.hero.x + 120;
    s.boss.y = s.hero.y;
  }
  return s;
}

describe('spread companion attack rate', () => {
  it('each companion swings at least twice in 10s near the boss', () => {
    const s = setupBossFight(true);
    setPartyCompanionStance(s, 'spread');
    const perComp = new Map<string, number>();
    for (let i = 0; i < 10 * 60; i++) {
      const before = s.companions.map((c) => ({ id: c.id, swing: c.allyCast === 'cast' }));
      stepSimulation(s, 1 / 60, emptyInput());
      for (const row of before) {
        const c = s.companions.find((x) => x.id === row.id)!;
        if (!row.swing && c.allyCast === 'cast') {
          perComp.set(c.id, (perComp.get(c.id) ?? 0) + 1);
        }
      }
    }
    for (const c of s.companions) {
      if (c.ko) continue;
      expect(perComp.get(c.id) ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it('spread totals at least one third of aggressive over 10s (near and far)', () => {
    const scenarios = [true, false] as const;
    for (const near of scenarios) {
      const aggressive = setupBossFight(near);
      setPartyCompanionStance(aggressive, 'aggressive');
      const aggSwings = countCompanionSwingStarts(aggressive, 10);

      const spread = setupBossFight(near);
      setPartyCompanionStance(spread, 'spread');
      const sprSwings = countCompanionSwingStarts(spread, 10);

      expect(sprSwings).toBeGreaterThanOrEqual(Math.floor(aggSwings / 3));
    }
  });
});

describe('default stance back companion', () => {
  it('attacks the boss while the hero is not swinging', () => {
    const s = setupBossFight(false);
    setPartyCompanionStance(s, 'aggressive');
    s.hero.swingActive = false;
  const back = s.companions.find((c) => c.role === 'back')!;
    let backSwings = 0;
    for (let i = 0; i < 8 * 60; i++) {
      const was = back.allyCast === 'cast';
      stepSimulation(s, 1 / 60, emptyInput());
      if (!was && back.allyCast === 'cast') backSwings++;
    }
    expect(backSwings).toBeGreaterThanOrEqual(1);
  });
});