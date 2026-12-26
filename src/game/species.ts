import type { SpeciesBonus, SpeciesId } from './types.ts';

export const SPECIES: Record<SpeciesId, { label: string; desc: string; bonus: SpeciesBonus }> = {
  rainbow_goblin: {
    label: 'Rainbow Goblin',
    desc: 'Mischievous chromatic tricksters with bonus skills.',
    bonus: {
      health: 20,
      mana: 10,
      strength: 0,
      magic: 2,
      charm: 3,
      agility: 4,
      defense: 0,
      perception: 2,
      skillBonus: '+Skills',
    },
  },
  elemental_elf: {
    label: 'Elemental Elf',
    desc: 'Living flame or frost with preset elemental mutations.',
    bonus: {
      health: 0,
      mana: 25,
      strength: 0,
      magic: 5,
      charm: 1,
      agility: 2,
      defense: 0,
      perception: 1,
      skillBonus: 'Elemental',
      presetMutations: ['fire_touched'],
    },
  },
  material_gnome: {
    label: 'Material Gnome',
    desc: 'Stone-craft specialists who wield items better.',
    bonus: {
      health: 15,
      mana: 0,
      strength: 2,
      magic: 0,
      charm: 0,
      agility: 0,
      defense: 3,
      perception: 1,
      skillBonus: 'Item Mastery',
    },
  },
  hibi: {
    label: 'Hibi',
    desc: 'Animal–plant hybrid; bonus scales with your animal/plant side.',
    bonus: {
      health: 10,
      mana: 5,
      strength: 1,
      magic: 1,
      charm: 2,
      agility: 3,
      defense: 1,
      perception: 3,
      skillBonus: 'Nature Sense',
    },
  },
  goli: {
    label: 'Goli',
    desc: 'Living golems with high HP and strength.',
    bonus: {
      health: 40,
      mana: -5,
      strength: 5,
      magic: 0,
      charm: -1,
      agility: -2,
      defense: 4,
      perception: 0,
      skillBonus: 'Fortitude',
    },
  },
};

export const SPECIES_CHANGE_COST = 250;