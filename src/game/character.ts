import { createStaffOfPrismTides } from './items.ts';
import { MUTATIONS, DEFAULT_STARTING_MUTATIONS } from './mutations.ts';
import { SPECIES } from './species.ts';
import type { Character, Companion, SpeciesId, StatKey } from './types.ts';

const BASE_STATS: Record<StatKey, number> = {
  health: 80,
  mana: 40,
  strength: 5,
  magic: 5,
  charm: 5,
  agility: 5,
  defense: 5,
  perception: 5,
};

export const STAT_POINTS_AT_CREATE = 20;

export function createBlankStats(allocated: Partial<Record<StatKey, number>>): Record<StatKey, number> {
  const stats = { ...BASE_STATS };
  for (const k of Object.keys(BASE_STATS) as StatKey[]) {
    stats[k] += allocated[k] ?? 0;
  }
  return stats;
}

export function applySpeciesBonus(
  stats: Record<StatKey, number>,
  species: SpeciesId,
): Record<StatKey, number> {
  const b = SPECIES[species].bonus;
  return {
    health: stats.health + b.health,
    mana: stats.mana + b.mana,
    strength: stats.strength + b.strength,
    magic: stats.magic + b.magic,
    charm: stats.charm + b.charm,
    agility: stats.agility + b.agility,
    defense: stats.defense + b.defense,
    perception: stats.perception + b.perception,
  };
}

export function createPlayer(
  name: string,
  species: SpeciesId,
  palette: number,
  allocated: Partial<Record<StatKey, number>>,
): Character {
  let mutationIds = [...DEFAULT_STARTING_MUTATIONS];
  const preset = SPECIES[species].bonus.presetMutations;
  if (preset) {
    for (const m of preset) {
      if (!mutationIds.includes(m)) mutationIds.push(m);
    }
  }
  mutationIds = mutationIds.filter((id) => MUTATIONS[id]);

  return {
    id: 'player',
    name: name || 'Wanderer',
    species,
    palette,
    level: 1,
    xp: 0,
    skillPoints: 0,
    stats: applySpeciesBonus(createBlankStats(allocated), species),
    mutationIds,
    magicItem: createStaffOfPrismTides(),
    gold: 1250,
    socialClass: 'Wanderer',
    socialProgress: 0,
    relationships: {},
    healingPotions: 5,
    bobaBuff: null,
    portalMallPass: false,
    mutationBindings: {},
    codexUnlocked: [],
    activeRegionId: 'sunlit_outskirts',
  };
}

export function maxHpFromStats(c: Character): number {
  let hp = 40 + c.stats.health + c.level * 8;
  if (c.bobaBuff === 'taro_shield') hp += 25;
  return hp;
}

export function maxManaFromStats(c: Character): number {
  return 20 + c.stats.mana + c.level * 4;
}

export function createNpcCompanion(
  id: string,
  name: string,
  species: SpeciesId,
  level: number,
): Companion {
  const base = createPlayer(name, species, Math.floor(Math.random() * 6), {
    strength: 2,
    magic: 2,
    health: 1,
  });
  base.id = id;
  base.level = level;
  base.gold = 0;
  return { ...base, stance: 'attack', recruited: false, formationSlot: 'flank' };
}

export const INN_NPCS: { id: string; name: string; species: SpeciesId }[] = [
  { id: 'npc_ember', name: 'Ember Vale', species: 'elemental_elf' },
  { id: 'npc_boulder', name: 'Boulder Kit', species: 'material_gnome' },
  { id: 'npc_fenn', name: 'Fenn Brush', species: 'hibi' },
  { id: 'npc_prism', name: 'Prism Jinx', species: 'rainbow_goblin' },
  { id: 'npc_granite', name: 'Granite Moss', species: 'goli' },
];