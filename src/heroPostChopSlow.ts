import type { Hero } from './types.ts';

/** Lowest walk multiplier immediately after a chop finishes. */
export const HERO_POST_CHOP_SLOW_MULT = 0.7;
/** Seconds to ease from {@link HERO_POST_CHOP_SLOW_MULT} back to 1.0 after swing end. */
export const HERO_POST_CHOP_SLOW_DURATION_SEC = 0.5;

/** Flip on when Nathan wants the same rule on companions (uses companion post-chop fields when added). */
export const POST_CHOP_SLOW_APPLY_TO_COMPANIONS = false;

export function armHeroPostChopSlow(hero: Pick<Hero, 'postChopSlowTimeLeft'>): void {
  hero.postChopSlowTimeLeft = HERO_POST_CHOP_SLOW_DURATION_SEC;
}

export function tickHeroPostChopSlow(hero: Pick<Hero, 'postChopSlowTimeLeft'>, dt: number): void {
  if (hero.postChopSlowTimeLeft <= 0) return;
  hero.postChopSlowTimeLeft = Math.max(0, hero.postChopSlowTimeLeft - dt);
}

/** 1.0 = full speed; never returns below {@link HERO_POST_CHOP_SLOW_MULT} while active. */
export function heroWalkSpeedMultiplier(hero: Pick<Hero, 'postChopSlowTimeLeft'>): number {
  const left = hero.postChopSlowTimeLeft;
  if (left <= 0) return 1;
  const phase = left / HERO_POST_CHOP_SLOW_DURATION_SEC;
  return HERO_POST_CHOP_SLOW_MULT + (1 - HERO_POST_CHOP_SLOW_MULT) * (1 - phase);
}