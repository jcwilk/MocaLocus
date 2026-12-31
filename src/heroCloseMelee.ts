import type { Facing4, Hero, Imp } from './types.ts';
import { circlesOverlap } from './combat.ts';
import { heroChopHitFrame } from './animation.ts';
import { bladeHitsDrawnBody } from './poseGeometry.ts';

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

/** Overlap + roughly level with hero center counts as "in front" for chops. */
export function impChopInFront(facing: Facing4, hero: Hero, imp: Imp): boolean {
  if (impInFrontOfFacing(facing, hero.x, hero.y, imp.x, imp.y)) return true;
  if (impOverlapsHero(hero, imp) && Math.abs(imp.y - hero.y) <= 3) return true;
  return false;
}

export function heroChopConnectsToImp(
  hx: number,
  hy: number,
  swingFacing: Facing4,
  swingFrame: number,
  hero: Hero,
  imp: Imp,
  fullFollowThrough = true,
): boolean {
  const drawn = bladeHitsDrawnBody(
    hx,
    hy,
    swingFacing,
    swingFrame,
    imp.x,
    imp.y,
    'imp',
    undefined,
    fullFollowThrough,
  );
  if (drawn) return impChopInFront(swingFacing, hero, imp);
  if (!heroChopHitFrame(swingFrame)) return false;
  if (!heroImpTouching(hero, imp)) return false;
  return impChopInFront(swingFacing, hero, imp);
}