import type { Boss, Imp } from './types.ts';

/** Force boss and imp navigation to replan after standing obstacles change. */
export function invalidateActorPathsAfterObstacleChange(boss: Boss, imps: Imp[]): void {
  boss.chasePath = [];
  boss.chasePathIndex = 0;
  boss.chasePathRecalcAt = 0;
  for (const imp of imps) {
    imp.navPath = [];
    imp.navPathIndex = 0;
    imp.navPathUntil = 0;
  }
}