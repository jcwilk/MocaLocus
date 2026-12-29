import { describe, expect, it } from 'vitest';
import { CHOP_STRIKE_FRAME, heroChopHitsEntity } from '../src/combat.ts';
import { BODY_HURTBOXES } from '../src/types.ts';
import { HERO_CHOP } from '../src/animation.ts';

const STRIKE_FRAME = CHOP_STRIKE_FRAME;

/** Center-to-center offsets that overlap the drawn blade on each facing at STRIKE_FRAME. */
const IMP_EDGE_OFFSET: Record<'right' | 'left' | 'up' | 'down', { dx: number; dy: number }> = {
  right: { dx: 36, dy: 0 },
  left: { dx: -26, dy: 0 },
  up: { dx: 0, dy: -36 },
  down: { dx: 0, dy: 25 },
};

describe('edge hit overlap (4 directions)', () => {
  const facings = ['right', 'left', 'up', 'down'] as const;

  for (const facing of facings) {
    it(`imp edge reach facing ${facing}`, () => {
      const heroX = 400;
      const heroY = 360;
      const off = IMP_EDGE_OFFSET[facing];
      const hit = heroChopHitsEntity(
        heroX,
        heroY,
        facing,
        STRIKE_FRAME,
        heroX + off.dx,
        heroY + off.dy,
        BODY_HURTBOXES.imp,
      );
      expect(hit).toBe(true);
    });
  }

  it('boss up-chop at tightened vertical gap', () => {
    const heroX = 480;
    const bossY = 260;
    const heroY = bossY + 38;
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