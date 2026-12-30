import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';
import { swingPushPower } from '../src/combat.ts';
import { COMBAT } from '../src/types.ts';
import {
  knockbackTravelDeltaPx,
  KNOCKBACK_TRAVEL_FRAMES,
  LIGHT_HIT_FRAMES,
  beginVictimKnockback,
  beginVictimLightHit,
  beginHeroHurt,
  HERO_HURT_FRAMES,
} from '../src/victimHitVisual.ts';
import { HERO_FLINCH_HOLD_SEC } from '../src/victimHitVisual.ts';

describe('v0.2.26 hit reactions', () => {
  it('light flinch restarts visual frame and clears after hold', () => {
    const imp = {
      hitReaction: 'none' as const,
      hitReactionTimer: 0,
      victimVisualFrame: 9,
      hitFromFacing: 'left' as const,
      knockbackTravelFrame: 0,
      knockbackTravelTotal: 0,
      deathAnimFrame: -1,
    };
    beginVictimLightHit(imp, 'right');
    expect(imp.victimVisualFrame).toBe(0);
    expect(imp.hitReactionTimer).toBeCloseTo(LIGHT_HIT_FRAMES / 60, 5);
    for (let i = 0; i < 20; i++) {
      imp.hitReactionTimer = Math.max(0, imp.hitReactionTimer - 1 / 60);
    }
    expect(imp.hitReactionTimer).toBe(0);
  });

  it('knockback travel sums to full push distance', () => {
    const total = swingPushPower(100, 100);
    let sum = 0;
    for (let f = 0; f < KNOCKBACK_TRAVEL_FRAMES; f++) {
      sum += knockbackTravelDeltaPx(f, total);
    }
    expect(sum).toBeCloseTo(total, 4);
  });

  it('hero hurt timer restarts on hit', () => {
    const hero = createInitialState().hero;
    hero.heroHurtFrame = 12;
    hero.hitReactionTimer = 0.01;
    beginHeroHurt(hero, 'left', false);
    expect(hero.heroHurtFrame).toBe(0);
    expect(hero.hitReactionTimer).toBe(HERO_FLINCH_HOLD_SEC);
  });

  it('dead imp does not block hero movement', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    s.hero.x = imp.x;
    s.hero.y = imp.y;
    imp.hp = 0;
    imp.alive = false;
    imp.deathAnimFrame = 0;
    s.hero.vx = 0;
    s.hero.vy = 0;
    const x0 = s.hero.x;
    for (let i = 0; i < 30; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    }
    expect(s.hero.x).toBeGreaterThan(x0);
  });

  it('light hit does not start knockback travel on imp', () => {
    const imp = createInitialState().imps[0]!;
    beginVictimLightHit(imp, 'right');
    expect(imp.knockbackTravelTotal).toBe(0);
    expect(imp.knockbackTravelFrame).toBe(0);
  });

  it('knockback sets travel total without instant full displacement in feel', () => {
    const imp = createInitialState().imps[0]!;
    beginVictimKnockback(imp, 'left', COMBAT.heavyKnockbackPx);
    expect(imp.knockbackTravelTotal).toBe(COMBAT.heavyKnockbackPx);
    expect(imp.hitReaction).toBe('knockback');
  });
});