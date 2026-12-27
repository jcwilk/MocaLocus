import type { Vec2 } from '../game/types.ts';
import { INN_COLLISION_BOXES, INN_WALK_FLOOR } from './innScene.ts';

function clampFloor(pos: Vec2): Vec2 {
  return {
    x: Math.max(INN_WALK_FLOOR.minX, Math.min(INN_WALK_FLOOR.maxX, pos.x)),
    y: Math.max(INN_WALK_FLOOR.minY, Math.min(INN_WALK_FLOOR.maxY, pos.y)),
  };
}

function overlapsBox(pos: Vec2, r: number, box: { minX: number; minY: number; maxX: number; maxY: number }): boolean {
  const nearestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const nearestY = Math.max(box.minY, Math.min(pos.y, box.maxY));
  return Math.hypot(pos.x - nearestX, pos.y - nearestY) < r;
}

/** Axis-separated slide against inn obstacle boxes (DR-150). */
export function moveInnWithSlide(pos: Vec2, dx: number, dy: number, radius = 0.28): Vec2 {
  let next = clampFloor({ x: pos.x + dx, y: pos.y + dy });
  for (const box of INN_COLLISION_BOXES) {
    if (!overlapsBox(next, radius, box)) continue;
    const onlyX = clampFloor({ x: pos.x + dx, y: pos.y });
    if (!overlapsBox(onlyX, radius, box)) {
      next = onlyX;
      continue;
    }
    const onlyY = clampFloor({ x: pos.x, y: pos.y + dy });
    if (!overlapsBox(onlyY, radius, box)) {
      next = onlyY;
      continue;
    }
    next = clampFloor({ x: pos.x, y: pos.y });
  }
  return next;
}