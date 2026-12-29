import type { Facing4, Hero, Imp } from './types.ts';
import type { SimState } from './types.ts';
import { circlesOverlap, facingFromAxes } from './combat.ts';
import { heroChopHitFrame } from './animation.ts';
import { bladeHitsDrawnBody } from './poseGeometry.ts';
/** Max distance to consider an imp for melee-facing decisions (overlap-only auto-turn). */
export const HERO_CLOSE_AUTO_FACE_RANGE = 27;
const HERO_FRONT_CHOP_THREAT_DIST = 42;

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

function impThreatInFrontOfHero(hero: Hero, imp: Imp): boolean {
  const d = heroImpTouchDistance(hero, imp);
  if (d > HERO_FRONT_CHOP_THREAT_DIST) return false;
  return impInFrontOfFacing(hero.facing, hero.x, hero.y, imp.x, imp.y);
}

function heroHasFrontChopThreat(state: SimState, hero: Hero): boolean {
  if (heroEngagingBossMelee(state, hero)) return true;
  for (const imp of state.imps) {
    if (!imp.alive) continue;
    if (impThreatInFrontOfHero(hero, imp)) return true;
  }
  return false;
}

/** Pick swing facing at chop start: only auto-turn for overlapping imps when nothing is in front. */
export function pickHeroCloseSwingFacing(state: SimState, hero: Hero): Facing4 {
  if (heroHasFrontChopThreat(state, hero)) return hero.facing;

  for (const imp of state.imps) {
    if (!imp.alive) continue;
    if (impOverlapsHero(hero, imp)) {
      return facingFromAxes(imp.x - hero.x, imp.y - hero.y, hero.facing);
    }
  }
  return hero.facing;
}

export function heroChopConnectsToImp(
  hx: number,
  hy: number,
  swingFacing: Facing4,
  swingFrame: number,
  hero: Hero,
  imp: Imp,
): boolean {
  const drawn = bladeHitsDrawnBody(hx, hy, swingFacing, swingFrame, imp.x, imp.y, 'imp');
  if (drawn) {
    if (impOverlapsHero(hero, imp)) return true;
    return impInFrontOfFacing(swingFacing, hx, hy, imp.x, imp.y);
  }
  if (!heroChopHitFrame(swingFrame)) return false;
  if (!heroImpTouching(hero, imp)) return false;
  if (impOverlapsHero(hero, imp)) return true;
  return impInFrontOfFacing(swingFacing, hx, hy, imp.x, imp.y);
}