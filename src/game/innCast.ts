import type { SpeciesId } from './types.ts';
import { mulberry32 } from '../scenes/wildsScene.ts';
export type InnAdventurerBehavior = 'stroll' | 'relax' | 'dance' | 'chat';

export interface InnAdventurer {
  id: string;
  name: string;
  species: SpeciesId;
  behavior: InnAdventurerBehavior;
  /** Mill waypoint affinity for strollers. */
  waypointBias: number;
  palette: number;
}

export interface InnMascotDef {
  id: string;
  name: string;
  flavor: string[];
  /** Unlock after N completed runs, or when a walled region id was cleared once. */
  unlock: { kind: 'runs'; count: number } | { kind: 'region'; regionId: string };
}

export const INN_MASCOT_DEFS: InnMascotDef[] = [
  {
    id: 'mascot_crystal_fox',
    name: 'Crystal Fox',
    flavor: [
      '*prism tail swish* Warm hearth, cooler ego.',
      '*nose boop* Your loot sparkles today.',
      '*yawn* Expedition dreams taste like starlight boba.',
    ],
    unlock: { kind: 'runs', count: 1 },
  },
  {
    id: 'mascot_canal_otter',
    name: 'Velvet Otter',
    flavor: [
      '*splish* Canal mist approved your socks.',
      '*offers pearl* Trade you this for one gossip.',
    ],
    unlock: { kind: 'region', regionId: 'velvet_canal' },
  },
  {
    id: 'mascot_spire_owl',
    name: 'Gilded Owl',
    flavor: [
      '*hoot* Terraces whisper you climb politely.',
      '*blinks* Socket discipline noted. Gold star.',
    ],
    unlock: { kind: 'region', regionId: 'gilded_spire' },
  },
  {
    id: 'mascot_obsidian_moth',
    name: 'Obsidian Moth',
    flavor: [
      '*flutter* Violet lightning tickles politely.',
      '*dust shimmer* Archon-tier fuzz on your pauldrons.',
    ],
    unlock: { kind: 'region', regionId: 'obsidian_crown' },
  },
  {
    id: 'mascot_paragon_koi',
    name: 'Sapphire Koi',
    flavor: [
      '*bubble* Paragon gardens hum in D-major.',
      '*sip* You smell like disciplined chaos.',
    ],
    unlock: { kind: 'region', regionId: 'sapphire_paragon' },
  },
  {
    id: 'mascot_sovereign_turtle',
    name: 'Sovereign Turtle',
    flavor: [
      '*slow blink* Tide bastion remembers every coupon.',
      '*shell gleam* Legend ranks may nap on me.',
    ],
    unlock: { kind: 'region', regionId: 'sovereign_tide' },
  },
];

const ADVENTURER_NAMES = [
  'Mica Thorn',
  'Brio Kettle',
  'Lumen Vale',
  'Patch Cord',
  'Saffron Pike',
  'Tide Lacquer',
  'Echo Bannister',
  'Cori Glist',
  'Nori Flint',
  'Petal Woo',
  'Rune Cassia',
  'Juniper Fable',
];

const SPECIES_POOL: SpeciesId[] = [
  'hibi',
  'goli',
  'material_gnome',
  'elemental_elf',
  'rainbow_goblin',
];

const CHAT_LINES = [
  '“Heard the Mall obelisk hum again — tariffs incoming.”',
  '“My boots still smell like Sunlit mist. Worth it.”',
  '“Anyone seen the crystal fox? Asking for my ego.”',
  '“Guild rank is just social HP with paperwork.”',
  '“I only duel in slippers. Arena rules, not mine.”',
  '“Boba first, portal second, drama never.”',
];

const RELAX_LINES = [
  '“*sighs* This table understands my quest log trauma.”',
  '“*nuzzles mug* Cozy counts as progression.”',
  '“*stretches* My shoulders left the Chaos Wars in 404.”',
];

const DANCE_LINES = [
  '“*twirl* The floor approves your rhythm!”',
  '“*clap* More sparkle! The stage lives for this!”',
];

export function randomCastLine(behavior: InnAdventurerBehavior): string {
  if (behavior === 'dance') return DANCE_LINES[Math.floor(Math.random() * DANCE_LINES.length)]!;
  if (behavior === 'relax') return RELAX_LINES[Math.floor(Math.random() * RELAX_LINES.length)]!;
  return CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)]!;
}

export function generateInnCast(seed: number, count = 9): InnAdventurer[] {
  const rng = mulberry32(seed ^ 0x1aac057);
  const behaviors: InnAdventurerBehavior[] = ['stroll', 'relax', 'dance', 'chat'];
  const used = new Set<string>();
  const speciesOrder = [...SPECIES_POOL];
  for (let i = speciesOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [speciesOrder[i], speciesOrder[j]] = [speciesOrder[j]!, speciesOrder[i]!];
  }
  const out: InnAdventurer[] = [];
  for (let i = 0; i < count; i++) {
    let name = ADVENTURER_NAMES[Math.floor(rng() * ADVENTURER_NAMES.length)]!;
    let guard = 0;
    while (used.has(name) && guard++ < 12) {
      name = `${name} II`;
    }
    used.add(name);
    const species = speciesOrder[i % speciesOrder.length]!;
    const behavior = behaviors[Math.floor(rng() * behaviors.length)]!;
    out.push({
      id: `cast_${i}`,
      name,
      species,
      behavior,
      waypointBias: Math.floor(rng() * 5),
      palette: (i + Math.floor(rng() * 3)) % 6,
    });
  }
  return out;
}

export function mascotDef(id: string): InnMascotDef | undefined {
  return INN_MASCOT_DEFS.find((m) => m.id === id);
}

export function unlockedMascotIds(
  completedRuns: number,
  regionsCleared: string[],
): string[] {
  const ids: string[] = [];
  for (const m of INN_MASCOT_DEFS) {
    if (m.unlock.kind === 'runs' && completedRuns >= m.unlock.count) ids.push(m.id);
    if (m.unlock.kind === 'region' && regionsCleared.includes(m.unlock.regionId)) ids.push(m.id);
  }
  return ids;
}

export function innCastTapHit(
  world: { x: number; y: number },
  positions: Map<string, { x: number; y: number }>,
  padding = 0.72,
): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const [id, pos] of positions) {
    const d = Math.hypot(pos.x - world.x, pos.y - world.y);
    if (d < padding && d < bestD) {
      best = id;
      bestD = d;
    }
  }
  return best;
}

export function innMascotTapHit(
  world: { x: number; y: number },
  mascots: { id: string; pos: { x: number; y: number } }[],
  padding = 0.85,
): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const m of mascots) {
    const d = Math.hypot(m.pos.x - world.x, m.pos.y - world.y);
    if (d < padding && d < bestD) {
      best = m.id;
      bestD = d;
    }
  }
  return best;
}

export function mascotHomeOffset(index: number): { x: number; y: number } {
  const ring = [
    { x: -2.05, y: 1.05 },
    { x: -1.1, y: 0.55 },
    { x: 0.45, y: -0.85 },
    { x: -0.65, y: -0.45 },
    { x: 1.75, y: -0.25 },
    { x: -1.55, y: 0.1 },
  ];
  return ring[index % ring.length]!;
}