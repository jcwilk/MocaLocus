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
  /** Visual anchor on the structure. */
  pos: Vec2;
  /** Walk-to point in front of the station (outside collision). */
  standPoint: Vec2;
  radius: number;
  label: string;
  action?: string;
}

export interface InnProp {
  id: string;
  pos: Vec2;
  standPoint: Vec2;
  radius: number;
  label: string;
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

/** Solid furniture / walls — standPoints stay outside these (DR-150). */
export const INN_COLLISION_BOXES: { minX: number; minY: number; maxX: number; maxY: number }[] = [
  { minX: 16.4, minY: 5.55, maxX: 27.8, maxY: 7.05 },
  { minX: 8.55, minY: 7.0, maxX: 9.45, maxY: 9.0 },
  { minX: 30.35, minY: 5.25, maxX: 33.65, maxY: 7.85 },
  { minX: 31.05, minY: 13.05, maxX: 34.0, maxY: 15.45 },
  { minX: 11.85, minY: 14.65, maxX: 13.85, maxY: 16.35 },
  { minX: 18.85, minY: 14.25, maxX: 20.35, maxY: 15.35 },
  { minX: 23.75, minY: 14.85, maxX: 25.35, maxY: 16.05 },
  { minX: 27.15, minY: 10.85, maxX: 28.55, maxY: 11.95 },
  { minX: 19.3, minY: 14.15, maxX: 20.65, maxY: 15.05 },
  { minX: 24.2, minY: 14.75, maxX: 25.45, maxY: 15.65 },
];

export const INN_INTERACTABLES: InnInteractable[] = [
  {
    zone: 'portal',
    pos: { x: 9.1, y: 8.2 },
    standPoint: { x: 10.9, y: 11.0 },
    radius: 1.9,
    label: 'Portal Archway',
    action: 'Enter Wilds',
  },
  {
    zone: 'bar',
    pos: { x: 22, y: 6.6 },
    standPoint: { x: 22, y: 8.35 },
    radius: 2.0,
    label: 'Bar & Boba Counter',
    action: 'Buy potions / lore',
  },
  {
    zone: 'quest_board',
    pos: { x: 14.2, y: 9.0 },
    standPoint: { x: 14.2, y: 10.2 },
    radius: 1.75,
    label: 'Quest Board',
    action: 'View quests',
  },
  {
    zone: 'party_camp',
    pos: { x: 28.5, y: 9.4 },
    standPoint: { x: 27.2, y: 10.4 },
    radius: 1.85,
    label: 'Party Roster',
    action: 'Recruit & manage',
  },
  {
    zone: 'dance',
    pos: { x: 22, y: 12 },
    standPoint: { x: 22, y: 13.15 },
    radius: 2.0,
    label: 'Dance Floor',
    action: 'Celebrate',
  },
  {
    zone: 'rest',
    pos: { x: 32, y: 6.5 },
    standPoint: { x: 29.8, y: 8.4 },
    radius: 1.9,
    label: 'Rest Alcove / Hearth',
    action: 'Full heal',
  },
  {
    zone: 'species_machine',
    pos: { x: 32.4, y: 14.0 },
    standPoint: { x: 29.9, y: 14.2 },
    radius: 1.85,
    label: 'Species-Change Machine',
    action: 'Swap species',
  },
  {
    zone: 'merchant_gear',
    pos: { x: 20, y: 15.5 },
    standPoint: { x: 20, y: 16.45 },
    radius: 1.85,
    label: 'Merchant Stall',
    action: 'Shop gear',
  },
  {
    zone: 'arena',
    pos: { x: 12.8, y: 15.0 },
    standPoint: { x: 12.8, y: 16.55 },
    radius: 1.9,
    label: 'Friendly Arena Ring',
    action: 'Duel',
  },
  {
    zone: 'magic_bench',
    pos: { x: 30, y: 11.0 },
    standPoint: { x: 28.8, y: 11.8 },
    radius: 1.75,
    label: 'Magic Item Bench',
    action: 'Socket gems',
  },
];

export const INN_PROPS: InnProp[] = [
  { id: 'table_n', pos: { x: 19.6, y: 14.7 }, standPoint: { x: 19.6, y: 15.65 }, radius: 1.35, label: 'Tavern Table' },
  { id: 'table_s', pos: { x: 24.4, y: 15.4 }, standPoint: { x: 24.4, y: 16.3 }, radius: 1.35, label: 'Tavern Table' },
  { id: 'table_e', pos: { x: 27.9, y: 11.4 }, standPoint: { x: 27.9, y: 12.3 }, radius: 1.35, label: 'Boba Table' },
];

export const INN_NPC_HOME: { id: string; pos: Vec2 }[] = [
  { id: 'npc_ember', pos: { x: 15.8, y: 11.2 } },
  { id: 'npc_boulder', pos: { x: 16.2, y: 13.4 } },
  { id: 'npc_fenn', pos: { x: 24.5, y: 10.8 } },
  { id: 'npc_prism', pos: { x: 25.2, y: 13.6 } },
  { id: 'npc_granite', pos: { x: 22.8, y: 10.2 } },
];

const MILL_MIN_FROM_STAND = 1.5;

function pushMillPointAwayFromStations(pt: Vec2): Vec2 {
  let out = { ...pt };
  for (const z of INN_INTERACTABLES) {
    const d = Math.hypot(out.x - z.standPoint.x, out.y - z.standPoint.y);
    if (d < MILL_MIN_FROM_STAND && d > 0.01) {
      const a = Math.atan2(out.y - z.standPoint.y, out.x - z.standPoint.x);
      out = {
        x: z.standPoint.x + Math.cos(a) * MILL_MIN_FROM_STAND,
        y: z.standPoint.y + Math.sin(a) * MILL_MIN_FROM_STAND,
      };
    }
  }
  return out;
}

/** Milling paths stay clear of station stand points (DR-158). */
export const INN_MILL_WAYPOINTS: Vec2[] = [
  { x: 17.2, y: 12.4 },
  { x: 20.5, y: 13.8 },
  { x: 20.2, y: 10.2 },
  { x: 26.2, y: 12.6 },
  { x: 23.5, y: 15.6 },
].map(pushMillPointAwayFromStations);

export function clampInnPos(pos: Vec2): Vec2 {
  return moveInnWithSlide(pos, 0, 0);
}

export function innInteractableAt(world: Vec2, padding = 0.45): InnInteractable | undefined {
  return INN_INTERACTABLES.find(
    (z) => Math.hypot(z.standPoint.x - world.x, z.standPoint.y - world.y) < z.radius + padding,
  );
}

/** Tap hit on station structure or stand point — stations beat nearby NPCs (DR-152). */
export function innStationTapHit(world: Vec2): InnInteractable | undefined {
  let best: InnInteractable | undefined;
  let bestScore = Infinity;
  for (const z of INN_INTERACTABLES) {
    const dStand = Math.hypot(z.standPoint.x - world.x, z.standPoint.y - world.y);
    const dPos = Math.hypot(z.pos.x - world.x, z.pos.y - world.y);
    const d = Math.min(dStand, dPos);
    const reach = z.radius + 0.55;
    if (d < reach && d < bestScore) {
      best = z;
      bestScore = d;
    }
  }
  return best;
}

export function innPropAt(world: Vec2, padding = 0.4): InnProp | undefined {
  return INN_PROPS.find(
    (p) => Math.hypot(p.standPoint.x - world.x, p.standPoint.y - world.y) < p.radius + padding,
  );
}

export function innNpcAt(world: Vec2, npcPositions: Map<string, Vec2>, padding = 0.95): string | null {
  for (const [id, pos] of npcPositions) {
    if (Math.hypot(pos.x - world.x, pos.y - world.y) < padding) return id;
  }
  return null;
}