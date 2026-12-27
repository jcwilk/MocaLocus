import type { Character, Quest, SocialClass } from './types.ts';
import { SOCIAL_CLASS_ORDER } from './socialClass.ts';

export interface ExpeditionRegion {
  id: string;
  name: string;
  /** Flavor title shown on lock badges (e.g. Guildsmith, Archon). */
  rankTitle: string;
  requiredClass: SocialClass;
  rewardMultiplier: number;
  /** Wilds ambience tint (hue degrees, screen blend strength). */
  wildsHue: number;
  wildsTintStrength: number;
  /** Enemy HP multiplier in regional Wilds (DR-176). */
  enemyHpScale: number;
  description: string;
}

export const EXPEDITION_REGIONS: ExpeditionRegion[] = [
  {
    id: 'sunlit_outskirts',
    name: 'Sunlit Outskirts',
    rankTitle: 'Wanderer',
    requiredClass: 'Wanderer',
    rewardMultiplier: 1,
    wildsHue: 145,
    wildsTintStrength: 0.22,
    enemyHpScale: 1,
    description: 'Gentle groves and tutorial mist — the default caravan route.',
  },
  {
    id: 'velvet_canal',
    name: 'Velvet Canal District',
    rankTitle: 'Apprentice',
    requiredClass: 'Apprentice',
    rewardMultiplier: 1.15,
    wildsHue: 280,
    wildsTintStrength: 0.26,
    enemyHpScale: 1.12,
    description: 'Lavender fog over pearl barges — richer loot for guild novices.',
  },
  {
    id: 'gilded_spire',
    name: 'Gilded Spire Terraces',
    rankTitle: 'Guildsmith',
    requiredClass: 'Journeyman',
    rewardMultiplier: 1.35,
    wildsHue: 42,
    wildsTintStrength: 0.28,
    enemyHpScale: 1.28,
    description: 'Gilded terraces and forge-wind — journeyman contracts only.',
  },
  {
    id: 'obsidian_crown',
    name: 'Obsidian Crown Ward',
    rankTitle: 'Archon',
    requiredClass: 'Master',
    rewardMultiplier: 1.55,
    wildsHue: 265,
    wildsTintStrength: 0.32,
    enemyHpScale: 1.45,
    description: 'Obsidian ramparts and violet lightning — master-ranked expeditions.',
  },
  {
    id: 'sapphire_paragon',
    name: 'Sapphire Paragon Gardens',
    rankTitle: 'Paragon',
    requiredClass: 'Master',
    rewardMultiplier: 1.78,
    wildsHue: 198,
    wildsTintStrength: 0.36,
    enemyHpScale: 1.62,
    description:
      'Azure conservatories and chorus moss — master Paragon contracts with surging Chaos cyan.',
  },
  {
    id: 'sovereign_tide',
    name: 'Sovereign Tide Bastion',
    rankTitle: 'Sovereign',
    requiredClass: 'Legend',
    rewardMultiplier: 2.05,
    wildsHue: 12,
    wildsTintStrength: 0.4,
    enemyHpScale: 1.85,
    description:
      'Coral ramparts and ember surf — Legend Sovereign trials where the wall meets the sea.',
  },
];

export function regionEnemyHpScale(regionId: string): number {
  return regionById(regionId)?.enemyHpScale ?? 1;
}

export const DEFAULT_REGION_ID = 'sunlit_outskirts';

export function regionById(id: string): ExpeditionRegion | undefined {
  return EXPEDITION_REGIONS.find((r) => r.id === id);
}

export function canAccessRegion(player: Character, regionId: string): boolean {
  const region = regionById(regionId);
  if (!region) return false;
  const need = SOCIAL_CLASS_ORDER.indexOf(region.requiredClass);
  const have = SOCIAL_CLASS_ORDER.indexOf(player.socialClass);
  return have >= need;
}

export function questsForRegion(regionId: string): Quest[] {
  const region = regionById(regionId) ?? regionById(DEFAULT_REGION_ID)!;
  const mul = region.rewardMultiplier;
  const mulLabel = mul > 1 ? ` (${Math.round((mul - 1) * 100)}% loot bonus)` : '';
  return [
    {
      id: `q_${region.id}_explore`,
      kind: 'exploration',
      title: `${region.name}: Survey Run`,
      description: `Chart the walled wilds beyond ${region.name}.${mulLabel}`,
      objective: 'Reach the regional landmark',
      completed: false,
      active: false,
    },
    {
      id: `q_${region.id}_conflict`,
      kind: 'personal_conflict',
      title: `${region.name}: Canal Spat`,
      description: `Settle a boba-fueled grudge tied to ${region.rankTitle} contracts.`,
      objective: 'Resolve peacefully or fight',
      completed: false,
      active: false,
    },
    {
      id: `q_${region.id}_scout`,
      kind: 'exploration',
      title: `${region.name}: Chaos Census`,
      description: `Log Chaos hues for the Inn ledger in ${region.name}.`,
      objective: 'Complete regional objective',
      completed: false,
      active: false,
    },
  ];
}