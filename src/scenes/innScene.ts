import type { Vec2 } from '../game/types.ts';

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
}

/** Scrolling Abobatheosis hall — logical world bounds (DR-111). */
export const INN_HALL = {
  minX: 4,
  maxX: 40,
  minY: 6,
  maxY: 18,
  danceCenter: { x: 22, y: 12 } as Vec2,
};

/**
 * Walkable floor interior inside the painted inn walls (world coords matching hub JPEG at 44ppu @ 1280w).
 * Tighter than INN_HALL so the hero cannot walk into the bed alcove or past wall paint into void space.
 */
export const INN_WALK_FLOOR = {
  minX: 9.2,
  maxX: 35.2,
  minY: 5.8,
  maxY: 17.4,
};

/** Stations around the central dance floor (DR-113). */
export const INN_INTERACTABLES: InnInteractable[] = [
  /** West arch inside INN_WALK_FLOOR — reachable at minX; radius covers painted arch ~x7 for tap hits. */
  { zone: 'portal', pos: { x: 9.6, y: 12 }, radius: 2.25, label: 'Portal to the Wilds' },
  { zone: 'quest_board', pos: { x: 14, y: 8.2 }, radius: 1.4, label: 'Quest Board' },
  { zone: 'magic_bench', pos: { x: 30, y: 8.2 }, radius: 1.5, label: 'Magic Item Bench' },
  { zone: 'party_camp', pos: { x: 30, y: 15 }, radius: 1.8, label: 'Party Roster' },
  { zone: 'arena', pos: { x: 14, y: 15 }, radius: 1.8, label: 'Sparring Ring' },
];

/** Home positions for recruitable adventurers visible in the hub (v0.5.0). */
export const INN_NPC_HOME: { id: string; pos: Vec2 }[] = [
  { id: 'npc_ember', pos: { x: 17.2, y: 9.8 } },
  { id: 'npc_boulder', pos: { x: 17.4, y: 14.6 } },
  { id: 'npc_fenn', pos: { x: 26.8, y: 9.6 } },
  { id: 'npc_prism', pos: { x: 26.4, y: 14.4 } },
  { id: 'npc_granite', pos: { x: 22, y: 8.6 } },
];

export function clampInnPos(pos: Vec2): Vec2 {
  return {
    x: Math.max(INN_WALK_FLOOR.minX, Math.min(INN_WALK_FLOOR.maxX, pos.x)),
    y: Math.max(INN_WALK_FLOOR.minY, Math.min(INN_WALK_FLOOR.maxY, pos.y)),
  };
}