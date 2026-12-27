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

/** Mall boutique stock (DR-174) — purchased items land in inventory. */
export const BOUTIQUE_PART_OFFERS: { part: ItemPart; gold: number }[] = [
  {
    part: { id: 'mall_rare_sigil', name: 'Rare Socket Sigil', icon: '✦', atkMod: 3, magicMod: 2 },
    gold: 95,
  },
  {
    part: { id: 'mall_epic_halo', name: 'Epic Halo Crest', icon: '◈', magicMod: 5, atkMod: 2 },
    gold: 165,
  },
  {
    part: { id: 'mall_epic_tines', name: 'Epic Star Tines', icon: '✧', atkMod: 4, magicMod: 4 },
    gold: 195,
  },
];

export const BOUTIQUE_CHAOS_OFFERS: {
  id: string;
  label: string;
  mutationId: string;
  gold: number;
}[] = [
  { id: 'mall_chaos_sip', label: 'Chaos Boba Flask (Spark Touched)', mutationId: 'fire_touched', gold: 140 },
  { id: 'mall_chaos_veil', label: 'Void Veil Trinket (Crystal Arm)', mutationId: 'crystal_arm', gold: 175 },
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