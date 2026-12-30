import { describe, expect, it } from 'vitest';
import { heroIdlePose } from '../src/animation.ts';
import { humanoidNormalizedFootGeometry } from '../src/humanoidRenderGeometry.ts';
import {
  HERO_DRAW_FEET_ANCHOR_LIFT,
  partyFeetInStompAoE,
  stompAoECenterWorld,
  stompAoERadiusWorld,
} from '../src/bossCloseStompGeometry.ts';

describe('boss close stomp AoE geometry', () => {
  const boss = { x: 500, y: 320 };
  const R = stompAoERadiusWorld();

  it('centres on boss feet world position', () => {
    expect(stompAoECenterWorld(boss)).toEqual({ x: 500, y: 320 });
  });

  it('hero feet on shadow anchor: just inside is hit, just outside is not (4 axes)', () => {
    const c = stompAoECenterWorld(boss);
    const eps = 1;
    const dirs = [
      { dx: R - eps, dy: 0 },
      { dx: -(R - eps), dy: 0 },
      { dx: 0, dy: R - eps },
      { dx: 0, dy: -(R - eps) },
    ];
    for (const { dx, dy } of dirs) {
      expect(partyFeetInStompAoE(boss, c.x + dx, c.y + dy)).toBe(true);
    }
    const outside = [
      { dx: R + eps, dy: 0 },
      { dx: -(R + eps), dy: 0 },
      { dx: 0, dy: R + eps },
      { dx: 0, dy: -(R + eps) },
    ];
    for (const { dx, dy } of outside) {
      expect(partyFeetInStompAoE(boss, c.x + dx, c.y + dy)).toBe(false);
    }
  });

  it('drawn hero feet align with sim feet Y at idle (shadow / damage point)', () => {
    const feetY = 360;
    const pose = heroIdlePose();
    const feet = humanoidNormalizedFootGeometry(pose, 1);
    const torsoY = feetY - HERO_DRAW_FEET_ANCHOR_LIFT;
    const groundFromTorso = torsoY + Math.max(feet.footLy, feet.footRy);
    expect(groundFromTorso).toBeCloseTo(feetY, 1);
  });
});