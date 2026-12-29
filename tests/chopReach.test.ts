import { describe, expect, it } from 'vitest';
import { CHOP_STRIKE_FRAME, heroChopHitsEntity } from '../src/combat.ts';
import { BODY_HURTBOXES } from '../src/types.ts';

const STRIKE = CHOP_STRIKE_FRAME;

describe('hero blade reach', () => {
  it('does not hit imp center beyond visible blade range', () => {
    const heroX = 400;
    const heroY = 360;
    expect(
      heroChopHitsEntity(heroX, heroY, 'right', STRIKE, heroX + 62, heroY, BODY_HURTBOXES.imp),
    ).toBe(false);
  });

  it('still hits imp body at edge overlap distance', () => {
    const heroX = 400;
    const heroY = 360;
    expect(
      heroChopHitsEntity(heroX, heroY, 'right', STRIKE, heroX + 34, heroY, BODY_HURTBOXES.imp),
    ).toBe(true);
  });

  it('does not hit boss beyond blade reach', () => {
    const heroX = 480;
    const heroY = 360;
    expect(
      heroChopHitsEntity(heroX, heroY, 'right', STRIKE, heroX + 76, heroY, BODY_HURTBOXES.boss),
    ).toBe(false);
  });
});