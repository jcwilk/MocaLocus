import { describe, expect, it } from 'vitest';
import {
  HURT_TINT_FRAMES,
  applyBossHitFeel,
  applyImpHitFeel,
  tickHurtTint,
} from '../src/hitFeel.ts';
import { swingDamage, swingHitChance } from '../src/combat.ts';

describe('DR-216/217 hurt flash', () => {
  it('sets 3-frame tint on imp hit', () => {
    const imp = {
      hitReaction: 'none' as const,
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
    };
    applyImpHitFeel(imp, 'flinch');
    expect(imp.hurtTintFrames).toBe(HURT_TINT_FRAMES);
    expect(imp.hitReaction).toBe('flinch');
    expect(imp.hitReactionTimer).toBeCloseTo(14 / 60, 5);
  });

  it('fast flinch can skip movement lock', () => {
    const imp = {
      hitReaction: 'none' as const,
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
    };
    applyImpHitFeel(imp, 'flinch', { movementLock: false });
    expect(imp.hurtTintFrames).toBe(HURT_TINT_FRAMES);
    expect(imp.hitReaction).toBe('flinch');
    expect(imp.hitReactionTimer).toBeCloseTo(14 / 60, 5);
  });

  it('boss wind-up gets tint without long pose interrupt', () => {
    const boss = {
      state: 'windup' as const,
      hitReaction: 'none' as const,
      hitReactionTimer: 0,
      hitFlash: 0,
      hurtTintFrames: 0,
    };
    applyBossHitFeel(boss, 'knockback');
    expect(boss.hurtTintFrames).toBe(HURT_TINT_FRAMES);
    expect(boss.hitReaction).toBe('none');
    tickHurtTint(boss);
    expect(boss.hurtTintFrames).toBe(2);
  });
});

describe('DR-219 stamina gauge', () => {
  it('partial swing uses fixed jab ratio with minimum 1, never misses', () => {
    expect(swingHitChance(10, 100)).toBe(1);
    expect(swingDamage(32, 50, 100)).toBe(8);
    expect(swingDamage(32, 1, 100)).toBe(8);
    expect(swingDamage(2, 1, 100)).toBe(1);
  });

  it('full swing uses full strength', () => {
    expect(swingDamage(32, 100, 100)).toBe(32);
  });
});