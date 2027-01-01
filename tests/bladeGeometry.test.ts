import { describe, expect, it } from 'vitest';
import { heroChopHitsEntity } from '../src/combat.ts';
import { chopPeakStrikeFrame } from '../src/poseGeometry.ts';
import { BODY_HURTBOXES } from '../src/types.ts';

const FACINGS = ['right', 'left', 'up', 'down'] as const;
const HERO = { x: 400, y: 360 };

function maxContactDistance(facing: (typeof FACINGS)[number]): number | null {
  const fr = chopPeakStrikeFrame(facing);
  let max: number | null = null;
  for (let d = 5; d <= 50; d++) {
    let tx = HERO.x;
    let ty = HERO.y;
    if (facing === 'right') tx += d;
    if (facing === 'left') tx -= d;
    if (facing === 'up') ty -= d;
    if (facing === 'down') ty += d;
    if (heroChopHitsEntity(HERO.x, HERO.y, facing, fr, tx, ty, BODY_HURTBOXES.imp)) {
      max = d;
    }
  }
  return max;
}

function missGap(
  facing: (typeof FACINGS)[number],
  contact: number,
  gap: number,
): boolean {
  const fr = chopPeakStrikeFrame(facing);
  let tx = HERO.x;
  let ty = HERO.y;
  if (facing === 'right') tx += contact + gap;
  if (facing === 'left') tx -= contact + gap;
  if (facing === 'up') ty -= contact + gap;
  if (facing === 'down') ty += contact + gap;
  return !heroChopHitsEntity(HERO.x, HERO.y, facing, fr, tx, ty, BODY_HURTBOXES.imp);
}

describe('blade vs drawn body (4-way)', () => {
  for (const facing of FACINGS) {
    it(`imp contact and clear-air gap facing ${facing}`, () => {
      const contact = maxContactDistance(facing);
      expect(contact).not.toBeNull();
      expect(missGap(facing, contact!, 3)).toBe(true);
    });
  }

  it('boss up-chop contact and clear-air gap', () => {
    const bossY = 260;
    const contactGap = 28;
    const fr = chopPeakStrikeFrame('up');
    expect(
      heroChopHitsEntity(
        480,
        bossY + contactGap,
        'up',
        fr,
        480,
        bossY,
        BODY_HURTBOXES.boss,
      ),
    ).toBe(true);
    expect(
      heroChopHitsEntity(
        480,
        bossY + contactGap + 18,
        'up',
        fr,
        480,
        bossY,
        BODY_HURTBOXES.boss,
      ),
    ).toBe(false);
  });
});