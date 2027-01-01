import { circleRectOverlap } from './combat.ts';
import type { Rect } from './types.ts';

export function corridorSegmentClear(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
  obstacles: readonly Rect[],
): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
  const minX = Math.min(ax, bx) - r;
  const maxX = Math.max(ax, bx) + r;
  const minY = Math.min(ay, by) - r;
  const maxY = Math.max(ay, by) + r;
  for (const o of obstacles) {
    if (o.x > maxX || o.x + o.w < minX || o.y > maxY || o.y + o.h < minY) continue;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (circleRectOverlap(ax + (bx - ax) * t, ay + (by - ay) * t, r, o)) return false;
    }
  }
  return true;
}

/** Stop a direct enemy displacement at a corridor wall, or slide it along that wall. */
export function clipCorridorEnemyMove(
  entity: { x: number; y: number; bodyR: number },
  ax: number,
  ay: number,
  obstacles: readonly Rect[],
): void {
  const bx = entity.x;
  const by = entity.y;
  if (ax === bx && ay === by) return;
  const clear = (x: number, y: number) => corridorSegmentClear(ax, ay, x, y, entity.bodyR, obstacles);
  if (clear(bx, by)) return;
  const candidates = [
    [bx, ay],
    [ax, by],
  ] as const;
  let best = { x: ax, y: ay };
  let bestD = 0;
  for (const [x, y] of candidates) {
    const d = Math.hypot(x - ax, y - ay);
    if (d > bestD && clear(x, y)) {
      best = { x, y };
      bestD = d;
    }
  }
  entity.x = best.x;
  entity.y = best.y;
}
