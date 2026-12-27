import type { Gem, ItemPart, ItemRarity, MagicItem, StatKey, WeaponKind } from './types.ts';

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
  { id: 'chaos_spike', name: 'Chaos Spike', icon: '✦', atkMod: 2, magicMod: 3 },
  { id: 'sun_rivet', name: 'Sun Rivet', icon: '☀', atkMod: 4 },
  { id: 'velvet_grip', name: 'Velvet Grip', icon: '⌁', atkMod: 1, magicMod: 2 },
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
  { id: 'mall_chaos_sip', label: 'Chaos Boba Flask (Storm Sight)', mutationId: 'storm_sight', gold: 140 },
  { id: 'mall_chaos_veil', label: 'Bubble Veil Trinket', mutationId: 'bubble_veil', gold: 175 },
];

export const GEM_POOL: Gem[] = [
  { id: 'sapphire', name: 'Sapphire', color: '#4da6ff', stat: 'mana', value: 8 },
  { id: 'amethyst', name: 'Amethyst', color: '#b366ff', stat: 'magic', value: 3 },
  { id: 'emerald', name: 'Emerald', color: '#3dd68c', stat: 'health', value: 15 },
  { id: 'topaz', name: 'Topaz', color: '#ffb84d', stat: 'charm', value: 2 },
  { id: 'ruby', name: 'Ruby', color: '#ff4d6d', stat: 'strength', value: 2 },
  { id: 'obsidian', name: 'Obsidian', color: '#7b5cff', stat: 'magic', value: 4 },
  { id: 'coral', name: 'Coral', color: '#ff8b9a', stat: 'defense', value: 2 },
];

export const BASE_WEAPON_IDS = [
  'staff_prism_tides',
  'sunforge_glaive',
  'boba_keeper_scepter',
  'obsidian_chaos_blade',
  'velvet_thread_bow',
] as const;

export type BaseWeaponId = (typeof BASE_WEAPON_IDS)[number];

function emptySlots(count: number): null[] {
  return Array(Math.max(0, count)).fill(null);
}

function buildWeapon(
  id: BaseWeaponId,
  name: string,
  rarity: ItemRarity,
  baseDamage: number,
  weaponKind: WeaponKind,
  traits: Pick<MagicItem, 'reach' | 'chaosAffinity' | 'attackSpeed'>,
  prefilledParts = 0,
): MagicItem {
  const slots = slotCountForRarity(rarity);
  const partSlots: (ItemPart | null)[] = [
    ...PART_POOL.slice(0, prefilledParts).map((p) => ({ ...p })),
    ...emptySlots(slots.parts - prefilledParts),
  ];
  const gemSlots: (Gem | null)[] = [
    ...GEM_POOL.slice(0, Math.min(2, slots.gems)).map((g) => ({ ...g })),
    ...emptySlots(Math.max(0, slots.gems - 2)),
  ];
  return {
    id,
    name,
    rarity,
    partSlots,
    gemSlots,
    baseDamage,
    weaponKind,
    ...traits,
  };
}

export function createStaffOfPrismTides(): MagicItem {
  return buildWeapon(
    'staff_prism_tides',
    'Staff of Prism Tides',
    'rare',
    12,
    'staff',
    { reach: 0.1, chaosAffinity: 0.45, attackSpeed: 1 },
    2,
  );
}

export function createSunforgeGlaive(): MagicItem {
  return buildWeapon(
    'sunforge_glaive',
    'Sunforge Glaive',
    'rare',
    16,
    'thrust',
    { reach: 0.35, chaosAffinity: 0.12, attackSpeed: 0.88 },
    1,
  );
}

export function createBobaKeeperScepter(): MagicItem {
  return buildWeapon(
    'boba_keeper_scepter',
    "Boba-Keeper's Scepter",
    'uncommon',
    10,
    'staff',
    { reach: 0, chaosAffinity: 0.72, attackSpeed: 0.95 },
    1,
  );
}

export function createObsidianChaosBlade(): MagicItem {
  return buildWeapon(
    'obsidian_chaos_blade',
    'Obsidian Chaos Blade',
    'epic',
    18,
    'blade',
    { reach: 0.15, chaosAffinity: 0.92, attackSpeed: 1.12 },
    2,
  );
}

export function createVelvetThreadBow(): MagicItem {
  return buildWeapon(
    'velvet_thread_bow',
    'Velvet Thread Bow',
    'uncommon',
    11,
    'bow',
    { reach: 0.55, chaosAffinity: 0.22, attackSpeed: 0.82 },
    0,
  );
}

export const WEAPON_FACTORIES: Record<BaseWeaponId, () => MagicItem> = {
  staff_prism_tides: createStaffOfPrismTides,
  sunforge_glaive: createSunforgeGlaive,
  boba_keeper_scepter: createBobaKeeperScepter,
  obsidian_chaos_blade: createObsidianChaosBlade,
  velvet_thread_bow: createVelvetThreadBow,
};

export function createMagicItemById(id: string): MagicItem | null {
  if ((BASE_WEAPON_IDS as readonly string[]).includes(id)) {
    return WEAPON_FACTORIES[id as BaseWeaponId]();
  }
  return null;
}

export function cloneMagicItem(item: MagicItem): MagicItem {
  return {
    ...item,
    partSlots: item.partSlots.map((p) => (p ? { ...p } : null)),
    gemSlots: item.gemSlots.map((g) => (g ? { ...g } : null)),
  };
}

export function clonePart(part: ItemPart): ItemPart {
  return { ...part, id: `${part.id}_loot_${Math.floor(Math.random() * 1e6)}` };
}

export function cloneGem(gem: Gem): Gem {
  return { ...gem, id: `${gem.id}_loot_${Math.floor(Math.random() * 1e6)}` };
}

export type GroundLootKind = 'part' | 'gem' | 'weapon' | 'mana' | 'stamina';

export interface GroundLootRoll {
  kind: GroundLootKind;
  label: string;
  payloadId?: string;
  amount?: number;
  weaponId?: BaseWeaponId;
}

export function rollEnemyGroundLoot(rng: () => number, miniboss: boolean): GroundLootRoll[] {
  const out: GroundLootRoll[] = [];
  if (miniboss) {
    const wid = BASE_WEAPON_IDS[Math.floor(rng() * BASE_WEAPON_IDS.length)]!;
    const w = WEAPON_FACTORIES[wid]();
    out.push({ kind: 'weapon', label: w.name, weaponId: wid });
    out.push({
      kind: 'part',
      label: PART_POOL[Math.floor(rng() * PART_POOL.length)]!.name,
      payloadId: 'pool',
    });
    return out;
  }
  const roll = rng();
  if (roll < 0.22) {
    out.push({
      kind: 'part',
      label: PART_POOL[Math.floor(rng() * PART_POOL.length)]!.name,
      payloadId: 'pool',
    });
  } else if (roll < 0.38) {
    const g = GEM_POOL[Math.floor(rng() * GEM_POOL.length)]!;
    out.push({ kind: 'gem', label: g.name, payloadId: g.id });
  } else if (roll < 0.44) {
    const wid = BASE_WEAPON_IDS[Math.floor(rng() * BASE_WEAPON_IDS.length)]!;
    out.push({ kind: 'weapon', label: WEAPON_FACTORIES[wid]().name, weaponId: wid });
  } else {
    out.push({
      kind: rng() > 0.5 ? 'mana' : 'stamina',
      label: 'Spirit orb',
      amount: 8 + Math.floor(rng() * 6),
    });
  }
  return out;
}

export function rollChestGroundLoot(rng: () => number, stacks: number): GroundLootRoll[] {
  const out: GroundLootRoll[] = [];
  for (let i = 0; i < stacks; i++) {
    const r = rng();
    if (r < 0.35) {
      out.push({
        kind: 'part',
        label: PART_POOL[Math.floor(rng() * PART_POOL.length)]!.name,
        payloadId: 'pool',
      });
    } else if (r < 0.65) {
      const g = GEM_POOL[Math.floor(rng() * GEM_POOL.length)]!;
      out.push({ kind: 'gem', label: g.name, payloadId: g.id });
    } else if (r < 0.78) {
      const wid = BASE_WEAPON_IDS[Math.floor(rng() * BASE_WEAPON_IDS.length)]!;
      out.push({ kind: 'weapon', label: WEAPON_FACTORIES[wid]().name, weaponId: wid });
    } else {
      out.push({ kind: 'mana', label: 'Cache sparkle', amount: 12 });
    }
  }
  return out;
}

export function resolveGroundLoot(roll: GroundLootRoll): {
  kind: GroundLootKind;
  label: string;
  part?: ItemPart;
  gem?: Gem;
  weapon?: MagicItem;
  amount?: number;
} {
  if (roll.kind === 'part') {
    const base = PART_POOL[Math.floor(Math.random() * PART_POOL.length)]!;
    return { kind: 'part', label: base.name, part: clonePart(base) };
  }
  if (roll.kind === 'gem') {
    const base = GEM_POOL.find((g) => g.id === roll.payloadId) ?? GEM_POOL[0]!;
    return { kind: 'gem', label: base.name, gem: cloneGem(base) };
  }
  if (roll.kind === 'weapon' && roll.weaponId) {
    const w = WEAPON_FACTORIES[roll.weaponId]();
    return { kind: 'weapon', label: w.name, weapon: cloneMagicItem(w) };
  }
  return {
    kind: roll.kind,
    label: roll.label,
    amount: roll.amount ?? 8,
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

export function meleeReachForItem(item: MagicItem, base = 2.55): number {
  return base + (item.reach ?? 0);
}

export function damageFromItem(item: MagicItem): number {
  let d = item.baseDamage;
  for (const p of item.partSlots) {
    if (p?.atkMod) d += p.atkMod;
    if (p?.magicMod) d += p.magicMod * 0.5;
  }
  const chaos = item.chaosAffinity ?? 0;
  d *= 1 + chaos * 0.08;
  return d;
}

export function attackCooldownForItem(item: MagicItem, base = 0.35): number {
  return base * (item.attackSpeed ?? 1);
}

export function baseWeaponIdFromInstance(id: string): BaseWeaponId | null {
  for (const bid of BASE_WEAPON_IDS) {
    if (id === bid || id.startsWith(`${bid}_loot`)) return bid;
  }
  return null;
}

/** Re-apply factory base traits so equip/display always match the weapon archetype. */
export function applyCanonicalWeaponTraits(item: MagicItem): MagicItem {
  const bid = baseWeaponIdFromInstance(item.id);
  if (!bid) return cloneMagicItem(item);
  const canon = WEAPON_FACTORIES[bid]();
  const cloned = cloneMagicItem(item);
  return {
    ...cloned,
    id: cloned.id,
    name: canon.name,
    baseDamage: canon.baseDamage,
    weaponKind: canon.weaponKind,
    reach: canon.reach,
    chaosAffinity: canon.chaosAffinity,
    attackSpeed: canon.attackSpeed,
    rarity: canon.rarity,
  };
}

export function weaponStyleLabel(kind: WeaponKind): string {
  switch (kind) {
    case 'thrust':
      return 'thrust';
    case 'swing':
      return 'swing';
    case 'blade':
      return 'slash';
    case 'bow':
      return 'ranged';
    case 'staff':
      return 'cast';
  }
}

export function weaponStatLine(item: MagicItem): string {
  const chaos = Math.round((item.chaosAffinity ?? 0) * 100);
  return `Dmg ${damageFromItem(item).toFixed(0)} · ${weaponStyleLabel(item.weaponKind)} · Chaos ${chaos}%`;
}

/** Compact equip button copy — name plus damage and Chaos (omit attack verb). */
export function weaponStashButtonLabel(item: MagicItem): string {
  const w = applyCanonicalWeaponTraits(item);
  const chaos = Math.round((w.chaosAffinity ?? 0) * 100);
  return `${w.name} · Dmg ${damageFromItem(w).toFixed(0)} · Chaos ${chaos}%`;
}