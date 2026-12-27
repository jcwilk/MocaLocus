import type { Vec2 } from '../game/types.ts';
import { moveInnWithSlide } from './innCollision.ts';

export type InnZone =
  | 'portal'
  | 'quest_board'
  | 'magic_bench'
  | 'party_camp'
  | 'arena'
  | 'species_machine'
  | 'merchant_gear'
  | 'merchant_parts'
  | 'recruit'
  | 'bar'
  | 'dance'
  | 'rest';

export interface InnInteractable {
  zone: InnZone;
  pos: Vec2;
  radius: number;
  label: string;
  action?: string;
}

/** Walkable Abobatheosis hall — procedural spatial hub (DR-157). */
export const INN_HALL = {
  minX: 4,
  maxX: 40,
  minY: 5,
  maxY: 18,
  danceCenter: { x: 22, y: 12 } as Vec2,
};

export const INN_WALK_FLOOR = {
  minX: 8.85,
  maxX: 34.5,
  minY: 6.4,
  maxY: 16.8,
};

/** Solid obstacles — bar, pillars, tables (DR-150). */
export const INN_COLLISION_BOXES: { minX: number; minY: number; maxX: number; maxY: number }[] = [
  { minX: 16.4, minY: 5.6, maxX: 27.8, maxY: 7.15 },
  { minX: 8.6, minY: 7.2, maxX: 9.35, maxY: 8.8 },
  { minX: 30.2, minY: 5.2, maxX: 33.8, maxY: 8.2 },
  { minX: 30.8, minY: 12.9, maxX: 33.8, maxY: 15.8 },
  { minX: 19, minY: 14.35, maxX: 20.1, maxY: 15.25 },
  { minX: 24, minY: 15.05, maxX: 25.1, maxY: 15.95 },
  { minX: 27.4, minY: 11.05, maxX: 28.5, maxY: 11.95 },
  { minX: 11.8, minY: 14.5, maxX: 14.2, maxY: 16.2 },
];

export const INN_INTERACTABLES: InnInteractable[] = [
  { zone: 'portal', pos: { x: 9.5, y: 11.0 }, radius: 2.35, label: 'Portal Archway', action: 'Enter Wilds' },
  { zone: 'bar', pos: { x: 22, y: 7.1 }, radius: 2.2, label: 'Bar & Boba Counter', action: 'Buy potions / lore' },
  { zone: 'quest_board', pos: { x: 14.2, y: 9.6 }, radius: 1.5, label: 'Quest Board', action: 'View quests' },
  { zone: 'party_camp', pos: { x: 28.5, y: 9.8 }, radius: 1.7, label: 'Party Roster', action: 'Recruit & manage' },
  { zone: 'dance', pos: { x: 22, y: 12 }, radius: 1.8, label: 'Dance Floor', action: 'Celebrate' },
  { zone: 'rest', pos: { x: 32, y: 6.8 }, radius: 1.6, label: 'Rest Alcove / Hearth', action: 'Full heal' },
  {
    zone: 'species_machine',
    pos: { x: 32.4, y: 14.2 },
    radius: 1.4,
    label: 'Species-Change Machine',
    action: 'Swap species',
  },
  { zone: 'merchant_gear', pos: { x: 20, y: 16.2 }, radius: 1.5, label: 'Merchant Stall', action: 'Shop gear' },
  { zone: 'arena', pos: { x: 12.8, y: 15.2 }, radius: 1.7, label: 'Friendly Arena Ring', action: 'Duel' },
  { zone: 'magic_bench', pos: { x: 30, y: 11.2 }, radius: 1.35, label: 'Magic Item Bench', action: 'Socket gems' },
];

/** Companions gathered for portrait visibility (412×915). */
export const INN_NPC_HOME: { id: string; pos: Vec2 }[] = [
  { id: 'npc_ember', pos: { x: 15.8, y: 11.2 } },
  { id: 'npc_boulder', pos: { x: 16.2, y: 13.4 } },
  { id: 'npc_fenn', pos: { x: 24.5, y: 10.8 } },
  { id: 'npc_prism', pos: { x: 25.2, y: 13.6 } },
  { id: 'npc_granite', pos: { x: 22.8, y: 10.2 } },
];

export function clampInnPos(pos: Vec2): Vec2 {
  return moveInnWithSlide(pos, 0, 0);
}

export function innInteractableAt(world: Vec2, padding = 0.55): InnInteractable | undefined {
  return INN_INTERACTABLES.find(
    (z) => Math.hypot(z.pos.x - world.x, z.pos.y - world.y) < z.radius + padding,
  );
}

export function innNpcAt(world: Vec2, npcPositions: Map<string, Vec2>, padding = 0.95): string | null {
  for (const [id, pos] of npcPositions) {
    if (Math.hypot(pos.x - world.x, pos.y - world.y) < padding) return id;
  }
  return null;
}