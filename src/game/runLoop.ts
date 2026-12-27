import type { Character, MutationBinding } from './types.ts';
import { DEFAULT_STARTING_MUTATIONS } from './mutations.ts';
import { runGrantedEphemeralMutations } from './mutationBindings.ts';
import { nextWildsSeed } from '../scenes/wildsScene.ts';

export interface RunLootLedger {
  runLoot: number;
  runXpEarned: number;
  goldKeptValue: number;
}

export interface GhostDimensionLoss {
  runLoot: number;
  goldLostValue: number;
  chaosMutationsLost: string[];
  chaosMutationsKept: string[];
}

export function goldFromRunLoot(runLoot: number): number {
  return runLoot * 5;
}

export function xpEarnedSinceRunStart(player: Character, runStartXp: number): number {
  return Math.max(0, player.xp - runStartXp);
}

/** Mutations gained during the current wilds run (not present at run start). */
export function runGrantedMutations(
  current: string[],
  runStartMutations: string[],
): string[] {
  const start = new Set(runStartMutations);
  return current.filter((id) => !start.has(id));
}

export function ghostDimensionLoss(
  runLoot: number,
  playerMutations: string[],
  runStartMutations: string[],
  mutationBindings?: Record<string, MutationBinding>,
): GhostDimensionLoss {
  const lost = runGrantedEphemeralMutations(
    playerMutations,
    runStartMutations,
    mutationBindings,
  );
  const kept = playerMutations.filter((id) => !lost.includes(id));
  return {
    runLoot,
    goldLostValue: goldFromRunLoot(runLoot),
    chaosMutationsLost: lost,
    chaosMutationsKept: kept.length ? kept : [...DEFAULT_STARTING_MUTATIONS].filter((id) =>
      playerMutations.includes(id),
    ),
  };
}

export function applyGhostResurrectionMutations(
  playerMutations: string[],
  runStartMutations: string[],
  mutationBindings?: Record<string, MutationBinding>,
): string[] {
  const lost = new Set(
    runGrantedEphemeralMutations(playerMutations, runStartMutations, mutationBindings),
  );
  return playerMutations.filter((id) => !lost.has(id));
}

export function partyWiped(partyHp: number[]): boolean {
  return partyHp.length > 0 && partyHp.every((hp) => hp <= 0);
}

/** Advance counters once when a wilds run ends (return portal or ghost resurrection). */
export function advanceRunForNextPortal(
  runNumber: number,
  wildsSeed: number,
): { runNumber: number; wildsSeed: number } {
  return {
    runNumber: runNumber + 1,
    wildsSeed: nextWildsSeed(wildsSeed),
  };
}