import type { Rect } from './types.ts';

function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function segmentIntersectsRect(ax: number, ay: number, bx: number, by: number, r: Rect): boolean {
  const x2 = r.x + r.w;
  const y2 = r.y + r.h;
  if (ax >= r.x && ax <= x2 && ay >= r.y && ay <= y2) return true;
  if (bx >= r.x && bx <= x2 && by >= r.y && by <= y2) return true;
  return (
    segmentsIntersect(ax, ay, bx, by, r.x, r.y, x2, r.y) ||
    segmentsIntersect(ax, ay, bx, by, x2, r.y, x2, y2) ||
    segmentsIntersect(ax, ay, bx, by, x2, y2, r.x, y2) ||
    segmentsIntersect(ax, ay, bx, by, r.x, y2, r.x, r.y)
  );
}

/** True when a standing obstacle blocks the straight line from the attack origin to the target feet. */
export function attackLineBlockedByObstacles(
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  standingObstacles: Rect[],
): boolean {
  for (const o of standingObstacles) {
    if (segmentIntersectsRect(originX, originY, targetX, targetY, o)) return true;
  }
  return false;
}

export function magmaSlamBreaksObstacle(cx: number, cy: number, slamRadius: number, rect: Rect): boolean {
  return circleRectOverlap(cx, cy, slamRadius, rect);
}

/** Moves slam-touched standing pieces into rubble; returns the new standing list. */
export function smashStandingObstaclesInSlam(
  standing: Rect[],
  rubble: Rect[],
  cx: number,
  cy: number,
  slamRadius: number,
): Rect[] {
  const next: Rect[] = [];
  for (const o of standing) {
    if (magmaSlamBreaksObstacle(cx, cy, slamRadius, o)) {
      rubble.push({ ...o });
    } else {
      next.push(o);
    }
  }
  return next;
}