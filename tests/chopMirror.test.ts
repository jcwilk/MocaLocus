import { describe, expect, it } from 'vitest';
import { HERO_CHOP } from '../src/animation.ts';
import { heroChopWeaponChain } from '../src/poseGeometry.ts';

const HX = 400;
const HY = 360;

describe('left/right chop mirror', () => {
  for (let frame = 0; frame < HERO_CHOP.totalFrames; frame++) {
    it(`mirrors blade tip on frame ${frame}`, () => {
      const r = heroChopWeaponChain(HX, HY, 'right', frame);
      const l = heroChopWeaponChain(HX, HY, 'left', frame);
      expect(l.tip.x - HX).toBeCloseTo(-(r.tip.x - HX), 0);
      expect(l.tip.y).toBeCloseTo(r.tip.y, 0);
      expect(Math.abs(r.tip.x - HX)).toBeGreaterThan(2);
    });
  }
});