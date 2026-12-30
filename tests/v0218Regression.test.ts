import { describe, expect, it } from 'vitest';
import {
  HERO_POST_CHOP_SLOW_MULT,
  armHeroPostChopSlow,
  heroWalkSpeedMultiplier,
} from '../src/heroPostChopSlow.ts';
import { VERSION } from '../src/types.ts';

describe('v0.2.20 regression', () => {
  it('version label matches boss pathing release', () => {
    expect(VERSION).toBe('v0.2.28');
  });

  it('post-chop slow never drops below configured floor', () => {
    const hero = { postChopSlowTimeLeft: 0.5 };
    armHeroPostChopSlow(hero);
    expect(heroWalkSpeedMultiplier(hero)).toBeGreaterThanOrEqual(HERO_POST_CHOP_SLOW_MULT);
  });
});