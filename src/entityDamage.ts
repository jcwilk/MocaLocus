import type { DamageNumber } from './types.ts';

export type EntityDamageMode = 'immediate' | 'held';

/** Interim rule until SoM recovery is settled; switch to `'held'` to defer HP. */
export const ENTITY_DAMAGE_MODE: EntityDamageMode = 'immediate';

export interface EntityDamageTarget {
  hp: number;
  damageNumber: DamageNumber | null;
  armorBreakTimer?: number;
}

function armorBreakTint(entity: EntityDamageTarget): boolean {
  return (entity.armorBreakTimer ?? 0) > 0;
}

function parseStackedDamage(text: string): number | null {
  if (text.startsWith('+') || text.startsWith('-')) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Merge into an active numeric floater, or start a new bounce. */
export function mergeDamageNumber(
  entity: EntityDamageTarget,
  amount: number,
  isCrit: boolean,
): void {
  const add = Math.round(amount);
  const active = entity.damageNumber;
  const stacked = active ? parseStackedDamage(active.text) : null;
  const canMerge =
    stacked !== null &&
    active &&
    (active.phase === 'bounce' || active.phase === 'rest');
  const text = canMerge ? String(Math.round(stacked! + add)) : String(add);
  const crit = canMerge && active ? active.isCrit || isCrit : isCrit;
  entity.damageNumber = {
    text,
    frame: 0,
    phase: 'bounce',
    isCrit: crit,
    armorBreakTint: armorBreakTint(entity),
  };
}

/**
 * Apply combat damage to an entity. Mode is controlled by {@link ENTITY_DAMAGE_MODE}.
 */
export function applyEntityDamage(
  entity: EntityDamageTarget,
  amount: number,
  isCrit: boolean,
): void {
  if (amount <= 0) return;
  if (ENTITY_DAMAGE_MODE === 'immediate') {
    entity.hp = Math.max(0, entity.hp - amount);
    mergeDamageNumber(entity, amount, isCrit);
    return;
  }
  throw new Error('held entity damage not implemented');
}