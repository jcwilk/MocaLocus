import { describe, expect, it } from 'vitest';
import { heroChopHitsEntity } from '../src/combat.ts';
import { chopPeakStrikeFrame } from '../src/poseGeometry.ts';
import { BODY_HURTBOXES } from '../src/types.ts';

describe('left/right chop reach symmetry', () => {
  const HX = 400;
  const HY = 360;
  const fr = chopPeakStrikeFrame('right');

  it('matches imp hit distance on left and right', () => {
    let maxL = 0;
    let maxR = 0;
    for (let d = 8; d <= 40; d++) {
      if (heroChopHitsEntity(HX, HY, 'right', fr, HX + d, HY, BODY_HURTBOXES.imp)) maxR = d;
      if (heroChopHitsEntity(HX, HY, 'left', fr, HX - d, HY, BODY_HURTBOXES.imp)) maxL = d;
    }
    expect(maxL).toBeGreaterThan(0);
    expect(maxR).toBe(maxL);
  });

  it('matches boss hit distance on left and right', () => {
    let maxL = 0;
    let maxR = 0;
    for (let d = 8; d <= 45; d++) {
      if (heroChopHitsEntity(HX, HY, 'right', fr, HX + d, HY, BODY_HURTBOXES.boss)) maxR = d;
      if (heroChopHitsEntity(HX, HY, 'left', fr, HX - d, HY, BODY_HURTBOXES.boss)) maxL = d;
    }
    expect(maxL).toBeGreaterThan(0);
    expect(maxR).toBe(maxL);
  });
});