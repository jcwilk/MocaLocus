export type SpeciesId =
  | 'rainbow_goblin'
  | 'elemental_elf'
  | 'material_gnome'
  | 'hibi'
  | 'goli';

export type StatKey =
  | 'health'
  | 'mana'
  | 'strength'
  | 'magic'
  | 'charm'
  | 'agility'
  | 'defense'
  | 'perception';

export type Stance = 'attack' | 'defend' | 'heal';

export type SocialClass = 'Wanderer' | 'Apprentice' | 'Journeyman' | 'Master' | 'Legend';

export type BobaBuffKind = 'taro_shield' | 'matcha_flow' | 'mango_dash';

export type HubScene = 'inn' | 'mall';

export interface SpeciesBonus {
  health: number;
  mana: number;
  strength: number;
  magic: number;
  charm: number;
  agility: number;
  defense: number;
  perception: number;
  skillBonus: string;
  presetMutations?: string[];
}

export interface Mutation {
  id: string;
  name: string;
  activeName: string;
  passiveName: string;
  visualTag?: string;
}

export type MutationBinding = 'semi' | 'locked';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export interface ItemPart {
  id: string;
  name: string;
  icon: string;
  atkMod?: number;
  magicMod?: number;
}

export interface Gem {
  id: string;
  name: string;
  color: string;
  stat: StatKey;
  value: number;
}

export type WeaponKind = 'swing' | 'thrust' | 'staff' | 'bow' | 'blade';

export interface MagicItem {
  id: string;
  name: string;
  rarity: ItemRarity;
  partSlots: (ItemPart | null)[];
  gemSlots: (Gem | null)[];
  baseDamage: number;
  weaponKind: WeaponKind;
  /** Melee reach bonus in world units (DR-05). */
  reach?: number;
  /** 0–1 chaos skill & loot bias. */
  chaosAffinity?: number;
  /** Attack cooldown multiplier (<1 = faster). */
  attackSpeed?: number;
}

export interface Character {
  id: string;
  name: string;
  species: SpeciesId;
  palette: number;
  level: number;
  xp: number;
  skillPoints: number;
  stats: Record<StatKey, number>;
  mutationIds: string[];
  magicItem: MagicItem;
  gold: number;
  socialClass: SocialClass;
  socialProgress: number;
  relationships: Record<string, number>;
  healingPotions?: number;
  /** Boba buff for the next Wilds / Mall expedition (DR-164). */
  bobaBuff?: BobaBuffKind | null;
  /** Skip Apprentice gate for Portal Mall playtests (DR-165). */
  portalMallPass?: boolean;
  /** Semi-permanent / locked chaos traits (DR-178). */
  mutationBindings?: Record<string, MutationBinding>;
  /** Lore Codex entry ids unlocked in play (DR-177). */
  codexUnlocked?: string[];
  /** Active walled region for quests & Wilds mood (DR-176). */
  activeRegionId?: string;
  /** Stable seed for procedural inn wanderers (DR-168). */
  innCastSeed?: number;
}

export type FormationSlot = 'front' | 'flank' | 'back';

export interface Companion extends Character {
  stance: Stance;
  recruited: boolean;
  formationSlot?: FormationSlot;
}

export type QuestKind = 'exploration' | 'personal_conflict';

export interface Quest {
  id: string;
  kind: QuestKind;
  title: string;
  description: string;
  objective: string;
  completed: boolean;
  active: boolean;
}

export interface SaveSlot {
  id: number;
  label: string;
  timestamp: number;
  data: GameSnapshot | null;
}

export interface GameSnapshot {
  version: number;
  player: Character;
  companions: Companion[];
  partyIds: string[];
  quests: Quest[];
  inventoryParts: ItemPart[];
  inventoryGems: Gem[];
  inventoryWeapons?: MagicItem[];
  runLoot: number;
  wildsSeed: number;
  runNumber: number;
  completedRuns: number;
  scene: 'inn' | 'wilds' | 'create' | 'mall';
  explorationDone: boolean;
  wildsRunMode?: 'standard' | 'mall_expedition';
  rumorIndex?: number;
  activeRegionId?: string;
  codexUnlocked?: string[];
  innCastSeed?: number;
  /** Region ids cleared at least once (unlocks mascots, DR-168). */
  regionsCleared?: string[];
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  isPlayer: boolean;
  isEnemy: boolean;
  species?: SpeciesId;
  name: string;
  attackCooldown: number;
  windup?: { timer: number; max: number; radius: number };
  stunned: number;
  dashCooldown: number;
  invuln: number;
  healCooldown?: number;
  shieldBubble?: number;
  /** Patrol roam index for Wilds enemies (DR-154). */
  patrolId?: string;
  patrolWp?: number;
  aggro?: boolean;
}