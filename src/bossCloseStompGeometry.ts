import { BOSS_CLOSE_PRESSURE } from './bossDanger.ts';

/**
 * World Y of the hero torso draw anchor above feet (`drawHero` uses feetY - this).
 * Feet / oval shadow stay at the entity's sim `(x, y)`; stomp damage uses the same feet point.
 */
export const HERO_DRAW_FEET_ANCHOR_LIFT = 14;

/** Stomp AoE centre: boss feet world position (matches shadow and `pointInStompCircle`). */
export function stompAoECenterWorld(boss: { x: number; y: number }): { x: number; y: number } {
  return { x: boss.x, y: boss.y };
}

export function stompAoERadiusWorld(): number {
  return BOSS_CLOSE_PRESSURE.stompRadius;
}

/** Party member feet in world space vs stomp damage disc. */
export function partyFeetInStompAoE(
  boss: { x: number; y: number },
  feetX: number,
  feetY: number,
): boolean {
  const c = stompAoECenterWorld(boss);
  const r = stompAoERadiusWorld();
  const dx = feetX - c.x;
  const dy = feetY - c.y;
  return dx * dx + dy * dy <= r * r;
}

export interface StompAoEScreenCircle {
  cx: number;
  cy: number;
  radiusPx: number;
}

/** Screen-space true circle for the stomp telegraph (same world radius all axes). */
export function stompAoEScreenCircle(
  boss: { x: number; y: number },
  worldToScreen: (x: number, y: number) => { x: number; y: number },
  scaleWorld: (world: number) => number,
): StompAoEScreenCircle {
  const c = stompAoECenterWorld(boss);
  const p = worldToScreen(c.x, c.y);
  return { cx: p.x, cy: p.y, radiusPx: scaleWorld(stompAoERadiusWorld()) };
}