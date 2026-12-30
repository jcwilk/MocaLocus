import type { Facing4, Hero, SimState } from './types.ts';
import { applyEntityDamage } from './entityDamage.ts';
import {
  HERO_FLINCH_HOLD_SEC,
  beginHeroHurt,
} from './victimHitVisual.ts';

/** Boss / environmental hit on the hero — strong pose for slam and club combo. */
export function applyHeroBossHitHurt(
  state: SimState,
  hero: Hero,
  dmg: number,
  fromFacing: Facing4,
  strong: boolean,
): void {
  state.stats.damageTaken += dmg;
  applyEntityDamage(hero, dmg, false);
  hero.hitReaction = 'flinch';
  hero.hitReactionTimer = HERO_FLINCH_HOLD_SEC;
  beginHeroHurt(hero, fromFacing, strong);
  if (hero.hp <= 0) {
    hero.alive = false;
    state.phase = 'defeat';
  }
}

export function applyHeroLightHurt(
  state: SimState,
  hero: Hero,
  dmg: number,
  fromFacing: Facing4,
): void {
  applyHeroBossHitHurt(state, hero, dmg, fromFacing, false);
}