import { trySlideMove, type ActorBody, type MoveBounds } from './combat.ts';
import type { Boss, Hero, Rect } from './types.ts';

const CHASE_STEP = 1.1;
const WAYPOINT_PAD = 4;
const WAYPOINT_REACH = 14;

function d(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function norm(dx: number, dy: number): { x: number; y: number } {
  const m = Math.hypot(dx, dy);
  if (m < 1e-6) return { x: 0, y: 0 };
  return { x: dx / m, y: dy / m };
}

function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

function segmentHitsExpandedRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: Rect,
  pad: number,
): boolean {
  const minX = r.x - pad;
  const maxX = r.x + r.w + pad;
  const minY = r.y - pad;
  const maxY = r.y + r.h + pad;
  if (ax >= minX && ax <= maxX && ay >= minY && ay <= maxY) return true;
  if (bx >= minX && bx <= maxX && by >= minY && by <= maxY) return true;
  const steps = Math.max(2, Math.ceil(d(ax, ay, bx, by) / 8));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    if (px >= minX && px <= maxX && py >= minY && py <= maxY) return true;
  }
  return false;
}

function obstacleBlockingPath(
  x: number,
  y: number,
  bodyR: number,
  gx: number,
  gy: number,
  obstacles: Rect[],
): Rect | null {
  for (const o of obstacles) {
    if (circleRectOverlap(x, y, bodyR, o)) return o;
    if (segmentHitsExpandedRect(x, y, gx, gy, o, bodyR - 1)) return o;
  }
  return null;
}

function obstacleCornerWaypoints(rect: Rect, pad: number): { x: number; y: number }[] {
  return [
    { x: rect.x - pad, y: rect.y - pad },
    { x: rect.x + rect.w + pad, y: rect.y - pad },
    { x: rect.x - pad, y: rect.y + rect.h + pad },
    { x: rect.x + rect.w + pad, y: rect.y + rect.h + pad },
  ];
}

function bossDetourLegGoal(
  boss: Boss,
  block: Rect,
  gx: number,
  gy: number,
): { x: number; y: number } {
  const pad = boss.bodyR + WAYPOINT_PAD;
  const westX = block.x - pad;
  const eastX = block.x + block.w + pad;
  const southY = block.y + block.h + pad;
  const northY = block.y - pad;
  const goalWest = gx < block.x + block.w * 0.5;
  const goalNorth = gy < boss.y - 4;
  const southOfBlock = boss.y > block.y + block.h - boss.bodyR - 2;
  const onEastFace = boss.x >= block.x + block.w - boss.bodyR - 1;
  const onWestFace = boss.x <= block.x + boss.bodyR + 1;
  if (southOfBlock && goalWest && boss.x > block.x + 4) {
    if (boss.x > westX + 6) return { x: westX, y: boss.y };
    return { x: westX, y: southY };
  }
  if (onEastFace && goalWest) {
    if (boss.y < southY - 2) return { x: boss.x, y: southY };
    return { x: westX, y: Math.max(boss.y, southY - 2) };
  }
  if (onWestFace && !goalWest) {
    if (boss.y < southY - 2) return { x: boss.x, y: southY };
    return { x: eastX, y: boss.y };
  }
  if (goalNorth && boss.y > northY) return { x: boss.x, y: northY };
  if (goalWest) return { x: westX, y: boss.y };
  return { x: eastX, y: boss.y };
}

function pickBossDetourWaypoint(
  boss: Boss,
  gx: number,
  gy: number,
  block: Rect,
  obstacles: Rect[],
): { x: number; y: number } {
  const pad = boss.bodyR + WAYPOINT_PAD;
  const goalWest = gx < block.x + block.w * 0.5;
  const goalNorth = gy < block.y + block.h * 0.5;
  let best = { x: gx, y: gy };
  let bestScore = Infinity;
  for (const c of obstacleCornerWaypoints(block, pad)) {
    let inside = false;
    for (const o of obstacles) {
      if (o === block) continue;
      if (circleRectOverlap(c.x, c.y, boss.bodyR, o)) {
        inside = true;
        break;
      }
    }
    if (inside) continue;
    let sideBonus = 0;
    if (goalWest && c.x > block.x + block.w) sideBonus += 80;
    if (!goalWest && c.x < block.x) sideBonus += 80;
    if (goalNorth && c.y > block.y + block.h) sideBonus += 40;
    if (!goalNorth && c.y < block.y) sideBonus += 40;
    const score =
      d(boss.x, boss.y, c.x, c.y) + d(c.x, c.y, gx, gy) * 0.85 + sideBonus;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function bossMoveAlong(
  boss: Boss,
  dx: number,
  dy: number,
  speed: number,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
): number {
  const mag = Math.hypot(dx, dy);
  if (mag < 0.01) return 0;
  const step = mag <= 1.05 ? speed : Math.min(speed, mag);
  const n = norm(dx, dy);
  const prevX = boss.x;
  const prevY = boss.y;
  const moved = trySlideMove(
    boss.x,
    boss.y,
    n.x * step,
    n.y * step,
    boss.bodyR,
    obstacles,
    actors,
    bounds,
    boss.id,
  );
  boss.x = moved.x;
  boss.y = moved.y;
  return d(prevX, prevY, boss.x, boss.y);
}

/** Chase the hero with obstacle waypoints; imps do not block the boss. */
export function stepBossChaseMovement(
  boss: Boss,
  hero: Hero,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
): void {
  const gx = hero.x;
  const gy = hero.y + 16;
  let goalX = gx;
  let goalY = gy;

  if (boss.chaseWaypointActive) {
    const atWp = d(boss.x, boss.y, boss.chaseWaypointX, boss.chaseWaypointY) < WAYPOINT_REACH;
    const pathClear = !obstacleBlockingPath(boss.x, boss.y, boss.bodyR, gx, gy, obstacles);
    if (atWp || pathClear) {
      boss.chaseWaypointActive = false;
    } else {
      goalX = boss.chaseWaypointX;
      goalY = boss.chaseWaypointY;
    }
  }

  const block = obstacleBlockingPath(boss.x, boss.y, boss.bodyR, goalX, goalY, obstacles);
  if (!boss.chaseWaypointActive && block) {
    const wp = pickBossDetourWaypoint(boss, gx, gy, block, obstacles);
    boss.chaseWaypointX = wp.x;
    boss.chaseWaypointY = wp.y;
    boss.chaseWaypointActive = true;
    goalX = wp.x;
    goalY = wp.y;
  }

  const moved = bossMoveAlong(
    boss,
    goalX - boss.x,
    goalY - boss.y,
    CHASE_STEP,
    obstacles,
    actors,
    bounds,
  );

  if (moved < 0.1) boss.chaseStuckFrames += 1;
  else boss.chaseStuckFrames = 0;

  const pathBlocked = obstacleBlockingPath(boss.x, boss.y, boss.bodyR, gx, gy, obstacles);
  if (pathBlocked && (boss.chaseStuckFrames >= 2 || moved < 0.12)) {
    const leg = bossDetourLegGoal(boss, pathBlocked, gx, gy);
    boss.chaseWaypointX = leg.x;
    boss.chaseWaypointY = leg.y;
    boss.chaseWaypointActive = true;
    bossMoveAlong(
      boss,
      leg.x - boss.x,
      leg.y - boss.y,
      CHASE_STEP,
      obstacles,
      actors,
      bounds,
    );
  } else if (!boss.chaseWaypointActive && pathBlocked) {
    const wp = pickBossDetourWaypoint(boss, gx, gy, pathBlocked, obstacles);
    boss.chaseWaypointX = wp.x;
    boss.chaseWaypointY = wp.y;
    boss.chaseWaypointActive = true;
  }
}