import type { Vec2 } from '../game/types.ts';
import { innHubPixelsPerUnit } from '../render/sceneSpace.ts';
import { mallWorldHallBounds } from '../render/mallProcedural.ts';

export type MallZone = 'return_inn' | 'boutique' | 'mall_expedition' | 'lounge';

export interface MallInteractable {
  zone: MallZone;
  pos: Vec2;
  standPoint: Vec2;
  radius: number;
  label: string;
  action?: string;
}

export const MALL_HALL = {
  minX: 6,
  maxX: 38,
  minY: 6,
  maxY: 17,
  center: { x: 22, y: 11.5 } as Vec2,
};

export const MALL_WALK_FLOOR = {
  minX: 9,
  maxX: 35,
  minY: 7,
  maxY: 16.5,
};

export const MALL_COLLISION_BOXES: { minX: number; minY: number; maxX: number; maxY: number }[] = [
  { minX: 18, minY: 6.2, maxX: 26, maxY: 7.3 },
  { minX: 8.5, minY: 12.5, maxX: 11.5, maxY: 14.8 },
  { minX: 32, minY: 12.5, maxX: 35, maxY: 14.8 },
  { minX: 19.5, minY: 14.8, maxX: 24.5, maxY: 16 },
];

export const MALL_INTERACTABLES: MallInteractable[] = [
  {
    zone: 'return_inn',
    pos: { x: 22, y: 6.6 },
    standPoint: { x: 22, y: 8.4 },
    radius: 2,
    label: 'Return Archway',
    action: 'Back to Inn',
  },
  {
    zone: 'boutique',
    pos: { x: 10, y: 11 },
    standPoint: { x: 12, y: 11 },
    radius: 1.9,
    label: 'Socket & Gear Boutique',
    action: 'Epic wares',
  },
  {
    zone: 'mall_expedition',
    pos: { x: 34, y: 11 },
    standPoint: { x: 32, y: 11 },
    radius: 2.1,
    label: 'Mall Expedition Gate',
    action: 'High-risk Wilds',
  },
  {
    zone: 'lounge',
    pos: { x: 22, y: 14.5 },
    standPoint: { x: 22, y: 15.5 },
    radius: 1.75,
    label: 'Arcade Lounge',
    action: 'People-watch',
  },
];

export interface MallProp {
  id: string;
  pos: Vec2;
  standPoint: Vec2;
  radius: number;
  label: string;
}

export const MALL_PROPS: MallProp[] = [
  {
    id: 'relic_trade_seal',
    pos: { x: 22, y: 12.2 },
    standPoint: { x: 22, y: 13.15 },
    radius: 1.25,
    label: 'Gilded Trade-Seal Obelisk',
  },
];

export const MALL_NPC_SPOTS: {
  id: string;
  pos: Vec2;
  role: 'guard' | 'tourist' | 'merchant';
  species: import('../game/types.ts').SpeciesId;
}[] = [
  { id: 'mall_guard_l', pos: { x: 18.5, y: 8.2 }, role: 'guard', species: 'goli' },
  { id: 'mall_guard_r', pos: { x: 25.5, y: 8.2 }, role: 'guard', species: 'goli' },
  { id: 'mall_tourist_1', pos: { x: 16, y: 12.5 }, role: 'tourist', species: 'hibi' },
  { id: 'mall_tourist_2', pos: { x: 26, y: 13 }, role: 'tourist', species: 'elemental_elf' },
  { id: 'mall_vendor', pos: { x: 9.5, y: 10.2 }, role: 'merchant', species: 'material_gnome' },
];

export function clampMallPos(pos: Vec2): Vec2 {
  let next = {
    x: Math.max(MALL_WALK_FLOOR.minX, Math.min(MALL_WALK_FLOOR.maxX, pos.x)),
    y: Math.max(MALL_WALK_FLOOR.minY, Math.min(MALL_WALK_FLOOR.maxY, pos.y)),
  };
  const boxes = MALL_COLLISION_BOXES;
  for (const box of boxes) {
    const nearestX = Math.max(box.minX, Math.min(next.x, box.maxX));
    const nearestY = Math.max(box.minY, Math.min(next.y, box.maxY));
    if (Math.hypot(next.x - nearestX, next.y - nearestY) < 0.28) {
      next = { x: next.x - 0.15, y: next.y };
    }
  }
  return next;
}

export function moveMallWithSlide(pos: Vec2, dx: number, dy: number): Vec2 {
  const r = 0.28;
  let next = clampMallPos({ x: pos.x + dx, y: pos.y + dy });
  for (const box of MALL_COLLISION_BOXES) {
    const nearestX = Math.max(box.minX, Math.min(next.x, box.maxX));
    const nearestY = Math.max(box.minY, Math.min(next.y, box.maxY));
    if (Math.hypot(next.x - nearestX, next.y - nearestY) >= r) continue;
    const onlyX = clampMallPos({ x: pos.x + dx, y: pos.y });
    const nearestX2 = Math.max(box.minX, Math.min(onlyX.x, box.maxX));
    const nearestY2 = Math.max(box.minY, Math.min(onlyX.y, box.maxY));
    if (Math.hypot(onlyX.x - nearestX2, onlyX.y - nearestY2) >= r) {
      next = onlyX;
      continue;
    }
    next = clampMallPos({ x: pos.x, y: pos.y + dy });
  }
  return next;
}

export function mallInteractableAt(world: Vec2, padding = 0.45): MallInteractable | undefined {
  return MALL_INTERACTABLES.find(
    (z) => Math.hypot(z.standPoint.x - world.x, z.standPoint.y - world.y) < z.radius + padding,
  );
}

export function clampMallCamera(cam: Vec2, viewW: number, viewH: number): Vec2 {
  const bg = mallWorldHallBounds();
  const ppu = innHubPixelsPerUnit(viewW, viewH);
  const halfViewW = viewW / (2 * ppu);
  const halfViewH = viewH / (2 * ppu);
  const cx =
    bg.maxX - bg.minX <= halfViewW * 2
      ? (bg.minX + bg.maxX) / 2
      : Math.max(bg.minX + halfViewW, Math.min(bg.maxX - halfViewW, cam.x));
  const cy =
    bg.maxY - bg.minY <= halfViewH * 2
      ? (bg.minY + bg.maxY) / 2
      : Math.max(bg.minY + halfViewH, Math.min(bg.maxY - halfViewH, cam.y));
  return { x: cx, y: cy };
}

export function mallPropTapHit(world: Vec2): MallProp | undefined {
  let best: MallProp | undefined;
  let bestD = Infinity;
  for (const p of MALL_PROPS) {
    const d = Math.min(
      Math.hypot(p.pos.x - world.x, p.pos.y - world.y),
      Math.hypot(p.standPoint.x - world.x, p.standPoint.y - world.y),
    );
    if (d < p.radius + 0.5 && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

export function mallStationTapHit(world: Vec2): MallInteractable | undefined {
  let best: MallInteractable | undefined;
  let bestScore = Infinity;
  for (const z of MALL_INTERACTABLES) {
    const d = Math.min(
      Math.hypot(z.standPoint.x - world.x, z.standPoint.y - world.y),
      Math.hypot(z.pos.x - world.x, z.pos.y - world.y),
    );
    if (d < z.radius + 0.55 && d < bestScore) {
      best = z;
      bestScore = d;
    }
  }
  return best;
}