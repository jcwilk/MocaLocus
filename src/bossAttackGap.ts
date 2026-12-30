import { BOSS_CLOSE_PRESSURE, bossAttackGapMultiplier } from './bossDanger.ts';
import type { SimState } from './types.ts';

export function bossAttackWarningAllowed(state: SimState): boolean {
  return state.elapsed + 0.001 >= state.bossAttackReadyAt;
}

/** Call when an attack sequence fully ends (recover / detonate resolve). */
export function scheduleBossAttackGap(state: SimState): void {
  const b = state.boss;
  const gap = BOSS_CLOSE_PRESSURE.attackGapSec * bossAttackGapMultiplier(b.hp, b.maxHp);
  state.bossAttackReadyAt = state.elapsed + gap;
}