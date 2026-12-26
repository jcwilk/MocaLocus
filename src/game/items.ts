import type { Gem, ItemPart, ItemRarity, MagicItem, StatKey } from './types.ts';

export function slotCountForRarity(rarity: ItemRarity): { parts: number; gems: number } {
  switch (rarity) {
    case 'common':
      return { parts: 1, gems: 1 };
    case 'uncommon':
      return { parts: 2, gems: 2 };
    case 'rare':
      return { parts: 3, gems: 3 };
    case 'epic':
      return { parts: 4, gems: 4 };
  }
}

export const PART_POOL: ItemPart[] = [
  { id: 'prism_head', name: 'Prism Head', icon: '◇', magicMod: 3 },
  { id: 'golden_guard', name: 'Golden Guard', icon: '⌂', atkMod: 2 },
  { id: 'vine_wrapped', name: 'Vine Wrap', icon: '⌇', atkMod: 1, magicMod: 1 },
  { id: 'tentacle_orb', name: 'Tentacle Orb', icon: '◎', magicMod: 4 },
];

export const GEM_POOL: Gem[] = [
  { id: 'sapphire', name: 'Sapphire', color: '#4da6ff', stat: 'mana', value: 8 },
  { id: 'amethyst', name: 'Amethyst', color: '#b366ff', stat: 'magic', value: 3 },
  { id: 'emerald', name: 'Emerald', color: '#3dd68c', stat: 'health', value: 15 },
  { id: 'topaz', name: 'Topaz', color: '#ffb84d', stat: 'charm', value: 2 },
  { id: 'ruby', name: 'Ruby', color: '#ff4d6d', stat: 'strength', value: 2 },
];

export function createStaffOfPrismTides(): MagicItem {
  const rarity: ItemRarity = 'rare';
  const slots = slotCountForRarity(rarity);
  return {
    id: 'staff_prism_tides',
    name: 'Staff of Prism Tides',
    rarity,
    partSlots: [
      PART_POOL[0] ?? null,
      PART_POOL[1] ?? null,
      ...Array(Math.max(0, slots.parts - 2)).fill(null),
    ],
    gemSlots: [
      GEM_POOL[0] ?? null,
      GEM_POOL[1] ?? null,
      GEM_POOL[2] ?? null,
      ...Array(Math.max(0, slots.gems - 3)).fill(null),
    ],
    baseDamage: 12,
    weaponKind: 'staff',
  };
}

export function statBonusFromItem(item: MagicItem): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  for (const g of item.gemSlots) {
    if (!g) continue;
    out[g.stat] = (out[g.stat] ?? 0) + g.value;
  }
  return out;
}

export function damageFromItem(item: MagicItem): number {
  let d = item.baseDamage;
  for (const p of item.partSlots) {
    if (p?.atkMod) d += p.atkMod;
    if (p?.magicMod) d += p.magicMod * 0.5;
  }
  return d;
}