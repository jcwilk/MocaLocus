import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import type { Rect, SimState } from './types.ts';

/** Corridor dwellers notice the party within this distance, or with line of sight up to the sight distance. */
export const NOTICE_NEAR_RADIUS = 110;
export const NOTICE_SIGHT_RADIUS = 260;

export function partyNotices(
  x: number,
  y: number,
  state: SimState,
  obstacles: Rect[] = state.obstacles,
): boolean {
  const party = [
    ...(state.hero.alive ? [state.hero] : []),
    ...state.companions.filter((c) => c.alive && !c.ko),
  ];
  for (const p of party) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= NOTICE_NEAR_RADIUS) return true;
    if (d <= NOTICE_SIGHT_RADIUS && !attackLineBlockedByObstacles(x, y, p.x, p.y, obstacles)) return true;
  }
  return false;
}
