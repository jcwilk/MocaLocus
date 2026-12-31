import type { SimState } from '../types.ts';
import type { ScenarioEvent } from '../scenarioEvents.ts';

export type CharacterId = string;

export interface ReversalTracker {
  note(dx: number, dy: number, tick: number): void;
  total(): number;
}

/** Same rule as `scripts/qa-v0229/reversal-seven.mjs`. */
export function createReversalTracker(): ReversalTracker {
  const hist: { ux: number; uy: number; t: number }[] = [];
  let count = 0;
  return {
    note(dx, dy, tick) {
      const mag = Math.hypot(dx, dy);
      if (mag < 0.3) return;
      const ux = dx / mag;
      const uy = dy / mag;
      for (const p of hist) {
        if (tick - p.t > 3) continue;
        const dot = p.ux * ux + p.uy * uy;
        if (dot < -0.5) {
          count += 1;
          break;
        }
      }
      hist.push({ ux, uy, t: tick });
      while (hist.length > 8) hist.shift();
    },
    total: () => count,
  };
}

export interface RunMetrics {
  simSeconds: number;
  outcome: SimState['phase'];
  heroDamageTaken: number;
  bossDamageTaken: number;
  hitsByAttacker: Record<string, number>;
  reversals: Record<string, number>;
  maxStuckSeconds: number;
  allyTimeToFirstHit: Record<string, number | null>;
}

export function collectMetricsFromEvents(
  state: SimState,
  events: ScenarioEvent[],
  extras: {
    reversals: Record<string, number>;
    maxStuckSeconds: number;
    allyTimeToFirstHit: Record<string, number | null>;
  },
): RunMetrics {
  const hitsByAttacker: Record<string, number> = {};
  let bossHpLost = 0;
  for (const e of events) {
    if (e.kind === 'hit_landed') {
      hitsByAttacker[e.attacker] = (hitsByAttacker[e.attacker] ?? 0) + 1;
      if (e.target === state.boss.id) bossHpLost += e.damage;
    }
  }
  return {
    simSeconds: state.elapsed,
    outcome: state.phase,
    heroDamageTaken: state.stats.damageTaken,
    bossDamageTaken: bossHpLost,
    hitsByAttacker,
    reversals: extras.reversals,
    maxStuckSeconds: extras.maxStuckSeconds,
    allyTimeToFirstHit: extras.allyTimeToFirstHit,
  };
}