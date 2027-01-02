import { describe, expect, it } from 'vitest';
import {
  COMPANION_STRIKE,
  SPREAD_MIN_HERO_DIST,
  SPREAD_MIN_PEER_DIST,
} from '../src/companions.ts';
import { ARENA_INSET, companionStrikeHitsTarget, PARTY_SOFT_MIN_DIST } from '../src/companionMelee.ts';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
  type GameInput,
} from '../src/sim.ts';
import type { CompanionStance, SimState } from '../src/types.ts';
import { allyLog } from '../src/rangedAllies.ts';

const DURATION_S = 14;
const STEPS = DURATION_S * 60;
const SEEDS = [1, 2, 3, 4, 5] as const;
type Scenario = 'near' | 'far' | 'moving';

function seededJitter(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function prepBossArena(s: SimState, scenario: Scenario, seed: number): void {
  s.phase = 'playing';
  s.boss.alive = true;
  s.boss.state = 'stagger';
  s.boss.staggerTimer = 60;
  for (const imp of s.imps) imp.alive = false;
  s.statsSeed = 1000 + seed;
  s.hero.x = 420 + seededJitter(seed) * 24;
  s.hero.y = 360 + seededJitter(seed + 7) * 20;
  if (scenario === 'near') {
    s.boss.x = s.hero.x + 95 + seededJitter(seed + 3) * 10;
    s.boss.y = s.hero.y;
  } else {
    s.boss.x = s.hero.x + 155 + seededJitter(seed + 3) * 30;
    s.boss.y = s.hero.y + seededJitter(seed + 5) * 12;
  }
}

function scriptedInput(state: SimState, scenario: Scenario): GameInput {
  const base = emptyInput();
  const hero = state.hero;
  const boss = state.boss;
  if (!boss.alive) return base;
  const dx = boss.x - hero.x;
  const dy = boss.y - hero.y;
  const d = Math.hypot(dx, dy) || 1;
  const wantDist = scenario === 'far' ? 72 : 44;
  if (scenario === 'moving' || d > wantDist) {
    base.moveAxis = { x: dx / d, y: dy / d };
  }
  base.attack = false;
  return base;
}

interface CompRow {
  swings: number;
  damagingHits: number;
  damage: number;
}

function runMeleeQa(stance: CompanionStance, scenario: Scenario, seed: number) {
  const s = createInitialState();
  prepBossArena(s, scenario, seed);
  s.paused = true;
  setPartyCompanionStance(s, stance);
  s.paused = false;
  const perComp = new Map<string, CompRow>();
  for (const c of s.companions) perComp.set(c.id, { swings: 0, damagingHits: 0, damage: 0 });
  let spacingChecks = 0;
  let spacingViolations = 0;
  let outOfArena = 0;
  const logStart = allyLog.length;

  for (let i = 0; i < STEPS; i++) {
    const swingBefore = s.companions.map((c) => c.swingActive);
    const castBefore = s.companions.map((c) => c.allyCast);
    const bossHpBefore = s.boss.hp;
    stepSimulation(s, 1 / 60, scriptedInput(s, scenario));

    for (const c of s.companions) {
      const row = perComp.get(c.id)!;
      const idx = s.companions.indexOf(c);
      void swingBefore;
      // v0.2.50: ranged allies cast instead of swinging; count cast starts as "swings".
      if (castBefore[idx] !== 'cast' && c.allyCast === 'cast') row.swings++;
      // v0.2.50: a bolt hit is credited to the ally whose bolt landed (boss HP drop on that step).
      if (s.boss.hp < bossHpBefore && allyLog.slice(logStart).some((e) => e.kind === 'hit' && e.allyId === c.id && Math.abs(e.t - s.elapsed) < 1e-6)) {
        row.damagingHits++;
        row.damage += bossHpBefore - s.boss.hp;
      }
      if (
        c.x < ARENA_INSET.x - 2 ||
        c.x > ARENA_INSET.maxX + 2 ||
        c.y < ARENA_INSET.y - 2 ||
        c.y > ARENA_INSET.maxY + 2
      ) {
        outOfArena++;
      }
    }

    if (stance === 'spread') {
      const live = s.companions.filter((c) => !c.ko && c.alive);
      for (const c of live) {
        spacingChecks++;
        if (Math.hypot(c.x - s.hero.x, c.y - s.hero.y) < PARTY_SOFT_MIN_DIST - 4) {
          spacingViolations++;
        }
      }
      for (let a = 0; a < live.length; a++) {
        for (let b = a + 1; b < live.length; b++) {
          spacingChecks++;
          const d = Math.hypot(live[a]!.x - live[b]!.x, live[a]!.y - live[b]!.y);
          if (d < PARTY_SOFT_MIN_DIST - 4) spacingViolations++;
        }
      }
    }
  }

  return { s, perComp, spacingChecks, spacingViolations, outOfArena };
}

describe('companion melee QA (stepSimulation, real spawn)', () => {
  for (const stance of ['aggressive', 'spread'] as const) {
    for (const scenario of ['near'] as Scenario[]) {
      const seeds = stance === 'spread' ? SEEDS.slice(0, 3) : SEEDS;
      it(
        `${stance} / ${scenario}: ${seeds.length} starts × ${DURATION_S}s`,
        () => {
        for (const seed of seeds) {
          const { s, perComp, spacingChecks, spacingViolations, outOfArena } = runMeleeQa(
            stance,
            scenario,
            seed,
          );
          expect(outOfArena).toBe(0);
          let totalSwings = 0;
          let totalHits = 0;
          for (const c of s.companions) {
            if (c.ko || !c.alive) continue;
            const row = perComp.get(c.id)!;
            totalSwings += row.swings;
            totalHits += row.damagingHits;
            const minHits = scenario === 'near' ? 3 : 1;
            if (row.swings > 0) {
              expect(row.damagingHits).toBeGreaterThanOrEqual(minHits);
              expect(row.damagingHits / row.swings).toBeGreaterThanOrEqual(0.8);
            }
          }
          expect(totalSwings).toBeGreaterThan(scenario === 'near' ? 6 : 2);
          expect(totalHits).toBeGreaterThanOrEqual(scenario === 'near' ? 4 : 2);
          if (stance === 'spread' && spacingChecks > 30) {
            // Allies may pass through each other (DR-249), so brief overlap is expected.
            expect(spacingViolations / spacingChecks).toBeLessThan(0.3);
          }
        }
      },
        stance === 'spread' ? 14_000 : 8_000,
      );
    }
  }

  for (const scenario of ['far', 'moving'] as Scenario[]) {
    it(`${scenario}: party reaches boss and companions contribute damage`, () => {
      let hits = 0;
      for (const seed of SEEDS) {
        const { perComp } = runMeleeQa('aggressive', scenario, seed);
        for (const row of perComp.values()) hits += row.damagingHits;
      }
      expect(hits).toBeGreaterThan(8);
    });
  }

  it('spread near-boss damage at least ~60% of aggressive (3 seeds)', { timeout: 16_000 }, () => {
    let aggD = 0;
    let sprD = 0;
    for (const seed of SEEDS.slice(0, 3)) {
      const agg = runMeleeQa('aggressive', 'near', seed);
      const spr = runMeleeQa('spread', 'near', seed);
      for (const row of agg.perComp.values()) aggD += row.damage;
      for (const row of spr.perComp.values()) sprD += row.damage;
    }
    expect(sprD).toBeGreaterThanOrEqual(aggD * 0.6);
  });
});