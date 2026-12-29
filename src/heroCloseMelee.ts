import type { Facing4, Hero, Imp } from './types.ts';
import type { SimState } from './types.ts';
import { circlesOverlap, facingFromAxes } from './combat.ts';
import { heroChopHitFrame } from './animation.ts';
import { bladeHitsDrawnBody } from './poseGeometry.ts';
/** Within this distance, swing facing can auto-adjust toward nearby imps. */
export const HERO_CLOSE_AUTO_FACE_RANGE = 27;

const TOUCH_SLACK = 4;

export function heroImpTouchDistance(hero: Hero, imp: Imp): number {
  return Math.hypot(hero.x - imp.x, hero.y - imp.y);
}

export function heroImpTouching(hero: Hero, imp: Imp): boolean {
  return (
    circlesOverlap(hero.x, hero.y, hero.bodyR, imp.x, imp.y, imp.bodyR) ||
    heroImpTouchDistance(hero, imp) < hero.bodyR + imp.bodyR + TOUCH_SLACK
  );
}

export function impInFrontOfFacing(
  facing: Facing4,
  hx: number,
  hy: number,
  ix: number,
  iy: number,
): boolean {
  const dx = ix - hx;
  const dy = iy - hy;
  switch (facing) {
    case 'right':
      return dx >= -3;
    case 'left':
      return dx <= 3;
    case 'down':
      return dy >= -3;
    case 'up':
      return dy <= 3;
    default:
      return true;
  }
}

function impOverlapsHero(hero: Hero, imp: Imp): boolean {
  return circlesOverlap(hero.x, hero.y, hero.bodyR, imp.x, imp.y, imp.bodyR);
}

function heroEngagingBossMelee(state: SimState, hero: Hero): boolean {
  const boss = state.boss;
  if (!boss.alive || boss.state === 'dead') return false;
  const d = Math.hypot(boss.x - hero.x, boss.y - hero.y);
  if (d > 52) return false;
  return impInFrontOfFacing(hero.facing, hero.x, hero.y, boss.x, boss.y);
}

function scoreCloseImp(hero: Hero, imp: Imp): number {
  const d = heroImpTouchDistance(hero, imp);
  if (!heroImpTouching(hero, imp)) return 1e9;
  let score = d;
  if (impOverlapsHero(hero, imp)) score -= 20;
  if (impInFrontOfFacing(hero.facing, hero.x, hero.y, imp.x, imp.y)) score -= 12;
  return score;
}

/** Pick swing facing at chop start: prefer touching imp in front; do not turn off boss. */
export function pickHeroCloseSwingFacing(state: SimState, hero: Hero): Facing4 {
  if (heroEngagingBossMelee(state, hero)) {
    for (const imp of state.imps) {
      if (!imp.alive) continue;
      if (impOverlapsHero(hero, imp)) {
        return facingFromAxes(imp.x - hero.x, imp.y - hero.y, hero.facing);
      }
    }
    return hero.facing;
  }

  let best: Imp | null = null;
  let bestScore = 1e9;
  for (const imp of state.imps) {
    if (!imp.alive) continue;
    if (heroImpTouchDistance(hero, imp) > HERO_CLOSE_AUTO_FACE_RANGE) continue;
    const s = scoreCloseImp(hero, imp);
    if (s < bestScore) {
      bestScore = s;
      best = imp;
    }
  }
  if (!best) return hero.facing;
  return facingFromAxes(best.x - hero.x, best.y - hero.y, hero.facing);
}

export function heroChopConnectsToImp(
  hx: number,
  hy: number,
  swingFacing: Facing4,
  swingFrame: number,
  hero: Hero,
  imp: Imp,
): boolean {
  if (bladeHitsDrawnBody(hx, hy, swingFacing, swingFrame, imp.x, imp.y, 'imp')) {
    return true;
  }
  if (!heroChopHitFrame(swingFrame)) return false;
  if (!heroImpTouching(hero, imp)) return false;
  if (impOverlapsHero(hero, imp)) return true;
  return impInFrontOfFacing(swingFacing, hx, hy, imp.x, imp.y);
}