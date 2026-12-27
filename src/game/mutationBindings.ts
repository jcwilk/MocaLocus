import type { Character } from './types.ts';

export type MutationBinding = 'semi' | 'locked';

export const MUTATION_CLEANSE_FEE = 85;
export const MUTATION_LOCK_IN_FEE = 160;

export function ensureMutationBindings(player: Character): Record<string, MutationBinding> {
  if (!player.mutationBindings) player.mutationBindings = {};
  return player.mutationBindings;
}

export function markMutationSemi(player: Character, mutationId: string): void {
  const bindings = ensureMutationBindings(player);
  if (bindings[mutationId] === 'locked') return;
  bindings[mutationId] = 'semi';
}

export function markMutationLocked(player: Character, mutationId: string): void {
  ensureMutationBindings(player)[mutationId] = 'locked';
}

export function mutationBindingLabel(player: Character, mutationId: string): string {
  const b = player.mutationBindings?.[mutationId];
  if (b === 'locked') return 'Locked In';
  if (b === 'semi') return 'Semi-permanent';
  return '';
}

export function isSemiOrLocked(player: Character, mutationId: string): boolean {
  const b = player.mutationBindings?.[mutationId];
  return b === 'semi' || b === 'locked';
}

export function cleanseMutation(player: Character, mutationId: string): boolean {
  const bindings = ensureMutationBindings(player);
  if (bindings[mutationId] === 'locked') return false;
  if (bindings[mutationId] !== 'semi') return false;
  if (player.gold < MUTATION_CLEANSE_FEE) return false;
  player.gold -= MUTATION_CLEANSE_FEE;
  player.mutationIds = player.mutationIds.filter((id) => id !== mutationId);
  delete bindings[mutationId];
  return true;
}

export function lockInMutation(player: Character, mutationId: string): boolean {
  const bindings = ensureMutationBindings(player);
  if (bindings[mutationId] !== 'semi') return false;
  if (player.gold < MUTATION_LOCK_IN_FEE) return false;
  player.gold -= MUTATION_LOCK_IN_FEE;
  bindings[mutationId] = 'locked';
  return true;
}

/** Run-granted mutations lost on ghost unless semi or locked. */
export function runGrantedEphemeralMutations(
  current: string[],
  runStart: string[],
  bindings: Record<string, MutationBinding> | undefined,
): string[] {
  const start = new Set(runStart);
  return current.filter((id) => {
    if (start.has(id)) return false;
    const b = bindings?.[id];
    return b !== 'semi' && b !== 'locked';
  });
}