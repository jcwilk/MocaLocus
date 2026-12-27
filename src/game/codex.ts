export interface CodexEntry {
  id: string;
  title: string;
  category: 'city' | 'war' | 'chaos' | 'trade';
  body: string;
}

export const CODEX_ENTRIES: Record<string, CodexEntry> = {
  rumor_regions_ring: {
    id: 'rumor_regions_ring',
    title: 'Six Walled Regions',
    category: 'city',
    body:
      'Six walled Regions ring the Wilds, each sealed by social rank. Sunlit Outskirts welcome Wanderers; deeper wards demand Apprentice, Guildsmith, Archon, Paragon, and Sovereign standing.',
  },
  region_sapphire_paragon: {
    id: 'region_sapphire_paragon',
    title: 'Sapphire Paragon Gardens',
    category: 'chaos',
    body:
      'Azure glasshouses filter Chaos into cyan harmonics. Paragon-ranked caravans report singing moss and loot that tastes faintly of bergamot.',
  },
  region_sovereign_tide: {
    id: 'region_sovereign_tide',
    title: 'Sovereign Tide Bastion',
    category: 'chaos',
    body:
      'Ember surf claws at coral battlements where only Sovereign Legends may camp. The wall here hums tide-runes and old war drums.',
  },
  rumor_chaos_wars: {
    id: 'rumor_chaos_wars',
    title: 'Chaos Wars Truce',
    category: 'war',
    body:
      'Elf arches once volleyed at Gnome anvils until Hibis and Goli brokered mandatory tea breaks. The truce still holds — barely — wherever boba steam rises.',
  },
  rumor_portal_mall: {
    id: 'rumor_portal_mall',
    title: 'Portal Mall Customs',
    category: 'trade',
    body:
      'Upscale Mall guards sniff fear, expired coupons, and unsocketed gear. A Mall Pass or Apprentice rank earns marble halls and boutique chaos.',
  },
  rumor_arena_rank: {
    id: 'rumor_arena_rank',
    title: 'Arena Bow Etiquette',
    category: 'city',
    body:
      'Friendly Inn arena spars count toward guild rank if you bow afterward. Slippers beyond the pit rail remain mandatory.',
  },
  rumor_deity_innkeeper: {
    id: 'rumor_deity_innkeeper',
    title: 'Bubble-Tea Deity',
    category: 'city',
    body:
      'The Innkeeper claims bubble-tea divinity until paperwork arrived. They still pour prophecies with taro pearls.',
  },
  rumor_crystal_fox: {
    id: 'rumor_crystal_fox',
    title: 'Crystal Fox Mascot',
    category: 'city',
    body:
      'A crystal fox mascot naps beside any hearth after your first full Wilds run — warm stone, cooler ego.',
  },
  relic_war_banner: {
    id: 'relic_war_banner',
    title: 'Cracked War Banner',
    category: 'war',
    body:
      'A sun-faded banner plaque lists three failed sieges on the Velvet Canal. The fourth line simply reads “refill boba”.',
  },
  relic_trade_seal: {
    id: 'relic_trade_seal',
    title: 'Gilded Trade Seal',
    category: 'trade',
    body:
      'An obelisk trade-seal binds Portal Mall tolls to Abobatheosis Inn ledgers. Touching it hums with encrypted pearl tariffs.',
  },
  relic_wilds_monolith: {
    id: 'relic_wilds_monolith',
    title: 'Ancient Wilds Monolith',
    category: 'chaos',
    body:
      'Runes describe Chaos Magic bleeding through region walls. Semi-permanent mutations are the price of curiosity — unless you pay the Innkeeper healer.',
  },
  relic_chaos_shrine: {
    id: 'relic_chaos_shrine',
    title: 'Chaos Surge Shrine',
    category: 'chaos',
    body:
      'A roadside shrine stores unstable Chaos surges. Offerings awaken mutations that linger across expeditions until cleansed or locked in.',
  },
};

/** Innkeeper rumor line index → codex entry unlocked when heard. */
export const RUMOR_CODEX_UNLOCK: (string | null)[] = [
  'rumor_deity_innkeeper',
  'rumor_regions_ring',
  'rumor_chaos_wars',
  'rumor_portal_mall',
  'rumor_arena_rank',
  'rumor_crystal_fox',
];

export function codexTitle(id: string): string {
  return CODEX_ENTRIES[id]?.title ?? id;
}