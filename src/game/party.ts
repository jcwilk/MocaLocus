import { createNpcCompanion, maxHpFromStats, maxManaFromStats } from './character.ts';
import { SPECIES } from './species.ts';
import { partyWiped } from './runLoop.ts';
import type { Character, Companion, Entity, Stance, Vec2 } from './types.ts';

export const MAX_PARTY_COMPANIONS = 3;

const PARTY_ACTION_PREFIXES = [
  'roster_recruit_',
  'roster_dismiss_',
  'inspect_recruit_',
  'inspect_dismiss_',
] as const;

/** Resolve companion id from roster / inspect UI region ids (`npc_ember`, not `ember`). */
export function companionIdFromPartyAction(actionId: string): string | null {
  for (const prefix of PARTY_ACTION_PREFIXES) {
    if (actionId.startsWith(prefix)) return actionId.slice(prefix.length);
  }
  return null;
}

export function partyArchetype(species: Companion['species']): string {
  return SPECIES[species]?.bonus.skillBonus ?? 'Adventurer';
}

export function canAddCompanion(partyIds: string[]): boolean {
  return partyIds.length < MAX_PARTY_COMPANIONS;
}

export function scaleCompanionToPlayerLevel(companion: Companion, playerLevel: number): void {
  const priorItem = companion.magicItem;
  const priorMutations = [...companion.mutationIds];
  const priorStance = companion.stance;
  const priorRecruited = companion.recruited;
  const fresh = createNpcCompanion(companion.id, companion.name, companion.species, playerLevel);
  companion.level = playerLevel;
  companion.stats = { ...fresh.stats };
  companion.xp = fresh.xp;
  companion.skillPoints = fresh.skillPoints;
  companion.magicItem = priorItem;
  companion.mutationIds = priorMutations;
  companion.stance = priorStance;
  companion.recruited = priorRecruited;
}

export function recruitCompanion(
  companion: Companion,
  partyIds: string[],
  playerLevel: number,
): string[] {
  if (partyIds.includes(companion.id)) return partyIds;
  if (!canAddCompanion(partyIds)) return partyIds;
  scaleCompanionToPlayerLevel(companion, playerLevel);
  companion.recruited = true;
  return [...partyIds, companion.id];
}

export function dismissCompanion(companion: Companion, partyIds: string[]): string[] {
  companion.recruited = false;
  return partyIds.filter((id) => id !== companion.id);
}

export function isPartyMemberKo(entity: Entity | undefined): boolean {
  return !!entity && !entity.isEnemy && entity.hp <= 0;
}

export function canSwitchToPartyIndex(
  index: number,
  party: Character[],
  entities: Entity[],
): boolean {
  const member = party[index];
  if (!member) return false;
  const ent = entities.find((e) => e.id === member.id);
  return !isPartyMemberKo(ent);
}

export function clampPartySwitchIndex(
  requested: number,
  party: Character[],
  entities: Entity[],
  current: number,
): number {
  const idx = Math.max(0, Math.min(requested, party.length - 1));
  if (canSwitchToPartyIndex(idx, party, entities)) return idx;
  return current;
}

export function setCompanionStance(
  companions: Companion[],
  partyIds: string[],
  stance: Stance,
  targetId?: string | null,
): void {
  const ids = targetId ? [targetId] : partyIds;
  for (const id of ids) {
    const c = companions.find((x) => x.id === id);
    if (c) c.stance = stance;
  }
}

export function syncEntitiesFullHp(party: Character[], entities: Entity[]): void {
  for (const c of party) {
    const ent = entities.find((e) => e.id === c.id);
    if (!ent) continue;
    ent.maxHp = maxHpFromStats(c);
    ent.hp = ent.maxHp;
    ent.maxMana = maxManaFromStats(c);
    ent.mana = ent.maxMana;
  }
}

export type FormationRole = 'front_guard' | 'flanker' | 'backline';

const FORMATION_LAYOUT: { role: FormationRole; ox: number; oy: number }[] = [
  { role: 'front_guard', ox: -0.55, oy: 0 },
  { role: 'flanker', ox: -1.05, oy: 0.55 },
  { role: 'flanker', ox: -1.05, oy: -0.55 },
  { role: 'backline', ox: -1.65, oy: 0 },
];

/** Named party formation (DR-149): Front Guard, Flankers, Backline. */
export function namedFormationTargets(leader: Vec2, count: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const slot = FORMATION_LAYOUT[i % FORMATION_LAYOUT.length]!;
    out.push({ x: leader.x + slot.ox, y: leader.y + slot.oy });
  }
  return out;
}

export function trailingFormationTargets(leader: Vec2, count: number, _spacing = 0.85): Vec2[] {
  return namedFormationTargets(leader, count);
}

export function formationRoleLabel(index: number): string {
  const role = FORMATION_LAYOUT[index % FORMATION_LAYOUT.length]?.role ?? 'backline';
  switch (role) {
    case 'front_guard':
      return 'Front Guard';
    case 'flanker':
      return 'Flanker';
    case 'backline':
      return 'Backline';
  }
}

export function shouldEnterGhostDimension(allyEntities: Entity[]): boolean {
  const hp = allyEntities.map((e) => e.hp);
  return partyWiped(hp);
}

export function activePartyEntities(party: Character[], entities: Entity[]): Entity[] {
  return party
    .map((c) => entities.find((e) => e.id === c.id))
    .filter((e): e is Entity => !!e);
}