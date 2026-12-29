import { describe, expect, it } from 'vitest';
import { heroChopHitsEntity } from '../src/combat.ts';
import { chopPeakStrikeFrame } from '../src/poseGeometry.ts';
import { BODY_HURTBOXES } from '../src/types.ts';
import { HERO_CHOP } from '../src/animation.ts';

describe('edge hit overlap (4 directions)', () => {
  const facings = ['right', 'left', 'up', 'down'] as const;

  for (const facing of facings) {
    it(`imp edge reach facing ${facing}`, () => {
      const heroX = 400;
      const heroY = 360;
      const fr = chopPeakStrikeFrame(facing);
      let contact = 0;
      for (let d = 5; d <= 40; d++) {
        let tx = heroX;
        let ty = heroY;
        if (facing === 'right') tx += d;
        if (facing === 'left') tx -= d;
        if (facing === 'up') ty -= d;
        if (facing === 'down') ty += d;
        if (
          heroChopHitsEntity(heroX, heroY, facing, fr, tx, ty, BODY_HURTBOXES.imp)
        ) {
          contact = d;
          break;
        }
      }
      expect(contact).toBeGreaterThan(0);
    });
  }

  it('boss up-chop contact at peak frame', () => {
    const bossY = 260;
    const heroY = bossY + 24;
    const fr = chopPeakStrikeFrame('up');
    expect(
      heroChopHitsEntity(480, heroY, 'up', fr, 480, bossY, BODY_HURTBOXES.boss),
    ).toBe(true);
  });

  it('peak strike frames stay inside 15-frame chop', () => {
    for (const f of ['right', 'left', 'up', 'down'] as const) {
      expect(chopPeakStrikeFrame(f)).toBeLessThan(HERO_CHOP.totalFrames);
    }
  });
});