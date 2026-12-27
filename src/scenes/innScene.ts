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
  | 'rest'
  | 'hearth';

export interface InnInteractable {
  zone: InnZone;
  pos: Vec2;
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
  kind: 'table' | 'chair' | 'clutter' | 'hearth' | 'relic';
}

/** Sunlit Abobatheosis hall — DR-163 / DR-169 layout (north portal, west bar, east dance). */
export const INN_HALL = {
  minX: 4,
  maxX: 40,
  minY: 5,
  maxY: 18,
  danceCenter: { x: 33.2, y: 11.2 } as Vec2,
  portalCenter: { x: 22, y: 6.4 } as Vec2,
  hearthCenter: { x: 22, y: 12.1 } as Vec2,
};

export const INN_WALK_FLOOR = {
  minX: 8.85,
  maxX: 34.5,
  minY: 6.4,
  maxY: 16.8,
};

export const INN_COLLISION_BOXES: { minX: number; minY: number; maxX: number; maxY: number }[] = [
  { minX: 19.8, minY: 5.5, maxX: 24.2, maxY: 6.95 },
  { minX: 8.2, minY: 9.2, maxX: 11.2, maxY: 11.8 },
  { minX: 32.5, minY: 9.5, maxX: 35.2, maxY: 12.5 },
  { minX: 19.8, minY: 11.2, maxX: 24.4, maxY: 12.8 },
  { minX: 14.2, minY: 14.8, maxX: 16.8, maxY: 16.2 },
  { minX: 20.5, minY: 14.6, maxX: 23.5, maxY: 16 },
  { minX: 27.2, minY: 14.8, maxX: 29.8, maxY: 16.2 },
  { minX: 10.5, minY: 15.2, maxX: 13.5, maxY: 16.4 },
  { minX: 30.5, minY: 13.5, maxX: 33.5, maxY: 15.2 },
];

export const INN_INTERACTABLES: InnInteractable[] = [
  {
    zone: 'portal',
    pos: { x: 22, y: 6.35 },
    standPoint: { x: 22, y: 8.15 },
    radius: 2.15,
    label: 'Portal Archway',
    action: 'Wilds / Mall travel',
  },
  {
    zone: 'bar',
    pos: { x: 9.8, y: 10.6 },
    standPoint: { x: 12.1, y: 10.6 },
    radius: 2,
    label: 'Boba Bar & Innkeeper',
    action: 'Buffs & rumors',
  },
  {
    zone: 'dance',
    pos: { x: 33.4, y: 11.1 },
    standPoint: { x: 31.2, y: 11.1 },
    radius: 2.05,
    label: 'Dance Floor & Stage',
    action: 'Celebrate',
  },
  {
    zone: 'rest',
    pos: { x: 22, y: 11.75 },
    standPoint: { x: 22, y: 12.02 },
    radius: 1.05,
    label: 'Warm Hearth',
    action: 'Full heal & cozy rest',
  },
  {
    zone: 'quest_board',
    pos: { x: 15.4, y: 15.6 },
    standPoint: { x: 15.4, y: 16.45 },
    radius: 1.75,
    label: 'Quest Board',
    action: 'View quests',
  },
  {
    zone: 'merchant_gear',
    pos: { x: 22, y: 15.4 },
    standPoint: { x: 22, y: 16.35 },
    radius: 1.85,
    label: 'Gear / Socket Stall',
    action: 'Shop & socket',
  },
  {
    zone: 'party_camp',
    pos: { x: 28.6, y: 15.6 },
    standPoint: { x: 27.1, y: 16.35 },
    radius: 1.9,
    label: 'Companion Lounge',
    action: 'Recruit & manage',
  },
  {
    zone: 'arena',
    pos: { x: 12, y: 15.8 },
    standPoint: { x: 12, y: 16.65 },
    radius: 1.9,
    label: 'Sparring Arena Pit',
    action: 'Friendly duel',
  },
  {
    zone: 'magic_bench',
    pos: { x: 32.2, y: 14.2 },
    standPoint: { x: 30.5, y: 14.9 },
    radius: 1.75,
    label: 'Socket Bench',
    action: 'Socket gems',
  },
];

export const INN_PROPS: InnProp[] = [
  {
    id: 'table_center_n',
    pos: { x: 20.2, y: 13.2 },
    standPoint: { x: 20.2, y: 14.05 },
    radius: 1.3,
    label: 'Tavern Table',
    kind: 'table',
  },
  {
    id: 'table_center_s',
    pos: { x: 23.8, y: 13.4 },
    standPoint: { x: 23.8, y: 14.2 },
    radius: 1.3,
    label: 'Tavern Table',
    kind: 'table',
  },
  {
    id: 'chair_w',
    pos: { x: 19.1, y: 12.6 },
    standPoint: { x: 19.4, y: 13.2 },
    radius: 1.1,
    label: 'Cozy Chair',
    kind: 'chair',
  },
  {
    id: 'clutter_boba',
    pos: { x: 11.5, y: 9.8 },
    standPoint: { x: 12, y: 10.4 },
    radius: 1.05,
    label: 'Boba Clutter',
    kind: 'clutter',
  },
  {
    id: 'hearth_log',
    pos: { x: 22, y: 11.5 },
    standPoint: { x: 21.2, y: 12.4 },
    radius: 1.2,
    label: 'Hearth Logs',
    kind: 'hearth',
  },
  {
    id: 'relic_war_banner',
    pos: { x: 13.2, y: 9.6 },
    standPoint: { x: 13.8, y: 10.35 },
    radius: 1.15,
    label: 'War-Banner Plaque',
    kind: 'relic',
  },
  {
    id: 'prop_notice_board',
    pos: { x: 14.9, y: 15.3 },
    standPoint: { x: 14.2, y: 16.2 },
    radius: 1.2,
    label: 'Notice Board',
    kind: 'clutter',
  },
  {
    id: 'prop_travel_packs',
    pos: { x: 20.8, y: 7.2 },
    standPoint: { x: 20.5, y: 8.05 },
    radius: 1.15,
    label: 'Stacked Travel Packs',
    kind: 'clutter',
  },
  {
    id: 'prop_spice_shelf',
    pos: { x: 10.8, y: 9.2 },
    standPoint: { x: 11.5, y: 9.85 },
    radius: 1.1,
    label: 'Spice & Boba Shelf',
    kind: 'clutter',
  },
];

export const INN_NPC_HOME: { id: string; pos: Vec2 }[] = [
  { id: 'npc_ember', pos: { x: 16.0, y: 14.9 } },
  { id: 'npc_boulder', pos: { x: 27.8, y: 15.4 } },
  { id: 'npc_fenn', pos: { x: 31.8, y: 13.6 } },
  { id: 'npc_prism', pos: { x: 15.8, y: 16.4 } },
  { id: 'npc_granite', pos: { x: 28.2, y: 10.8 } },
];

export const INN_AMBIENT_NPCS: {
  id: string;
  pos: Vec2;
  role: 'innkeeper' | 'patron' | 'dancer' | 'spectator' | 'merchant';
  species: import('../game/types.ts').SpeciesId;
}[] = [
  { id: 'ambient_keeper', pos: { x: 10.2, y: 10.2 }, role: 'innkeeper', species: 'rainbow_goblin' },
  { id: 'ambient_patron', pos: { x: 14.8, y: 11.2 }, role: 'patron', species: 'hibi' },
  { id: 'ambient_dancer', pos: { x: 32.2, y: 11.8 }, role: 'dancer', species: 'elemental_elf' },
  { id: 'ambient_spectator', pos: { x: 11.8, y: 16.1 }, role: 'spectator', species: 'material_gnome' },
  { id: 'ambient_merchant', pos: { x: 24.5, y: 15.8 }, role: 'merchant', species: 'goli' },
];

export const INN_WANDERERS: { id: string; species: import('../game/types.ts').SpeciesId }[] = [
  { id: 'wander_1', species: 'hibi' },
  { id: 'wander_2', species: 'goli' },
  { id: 'wander_3', species: 'material_gnome' },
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

export const INN_MILL_WAYPOINTS: Vec2[] = [
  { x: 17.5, y: 11.5 },
  { x: 22, y: 10.5 },
  { x: 26.5, y: 12.2 },
  { x: 24, y: 14.5 },
  { x: 18, y: 14.8 },
].map(pushMillPointAwayFromStations);

export function clampInnPos(pos: Vec2): Vec2 {
  return moveInnWithSlide(pos, 0, 0);
}

export function innInteractableAt(world: Vec2, padding = 0.45): InnInteractable | undefined {
  return INN_INTERACTABLES.find(
    (z) => Math.hypot(z.standPoint.x - world.x, z.standPoint.y - world.y) < z.radius + padding,
  );
}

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

/** Tap hit on prop furniture (pos + stand); wins over zone stations (DR-166). */
export function innPropTapHit(world: Vec2): InnProp | undefined {
  let best: InnProp | undefined;
  let bestD = Infinity;
  for (const p of INN_PROPS) {
    const dPos = Math.hypot(p.pos.x - world.x, p.pos.y - world.y);
    const dStand = Math.hypot(p.standPoint.x - world.x, p.standPoint.y - world.y);
    const d = Math.min(dPos, dStand);
    const reach = p.radius + 0.5;
    if (d < reach && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

export function innNpcAt(world: Vec2, npcPositions: Map<string, Vec2>, padding = 0.95): string | null {
  for (const [id, pos] of npcPositions) {
    if (Math.hypot(pos.x - world.x, pos.y - world.y) < padding) return id;
  }
  return null;
}

export function isOnDanceFloor(pos: Vec2): boolean {
  const dc = INN_HALL.danceCenter;
  return Math.hypot(pos.x - dc.x, pos.y - dc.y) < 2.1;
}