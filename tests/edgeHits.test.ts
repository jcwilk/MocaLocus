import { describe, expect, it } from 'vitest';
import { heroChopHitsEntity } from '../src/combat.ts';
import { BODY_HURTBOXES } from '../src/types.ts';
import { HERO_CHOP } from '../src/animation.ts';

const STRIKE_FRAME = 7;

describe('edge hit overlap (4 directions)', () => {
  const facings = ['right', 'left', 'up', 'down'] as const;

  for (const facing of facings) {
    it(`imp edge reach facing ${facing}`, () => {
      const heroX = 400;
      const heroY = 360;
      let tx = heroX;
      let ty = heroY;
      if (facing === 'right') tx += 44;
      if (facing === 'left') tx -= 44;
      if (facing === 'up') ty -= 44;
      if (facing === 'down') ty += 44;
      const hit = heroChopHitsEntity(
        heroX,
        heroY,
        facing,
        STRIKE_FRAME,
        tx,
        ty,
        BODY_HURTBOXES.imp,
      );
      expect(hit).toBe(true);
    });
  }

  it('boss up-chop at 60px vertical gap', () => {
    const heroX = 480;
    const bossY = 260;
    const heroY = bossY + 60;
    expect(
      heroChopHitsEntity(
        heroX,
        heroY,
        'up',
        STRIKE_FRAME,
        heroX,
        bossY,
        BODY_HURTBOXES.boss,
      ),
    ).toBe(true);
  });

  it('strike frame stays inside 15-frame chop', () => {
    expect(STRIKE_FRAME).toBeLessThan(HERO_CHOP.totalFrames);
  });
});