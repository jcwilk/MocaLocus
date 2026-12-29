import { describe, expect, it } from 'vitest';
import { PLAY_FIELD_WALK_BOUNDS } from '../src/playField.ts';
import { ARENA_OBSTACLES } from '../src/types.ts';

function clipObstacleToPlaySurface(ob: (typeof ARENA_OBSTACLES)[0]) {
  const minX = PLAY_FIELD_WALK_BOUNDS.minX;
  const maxX = PLAY_FIELD_WALK_BOUNDS.maxX;
  const minY = PLAY_FIELD_WALK_BOUNDS.minY;
  const maxY = PLAY_FIELD_WALK_BOUNDS.maxY;
  const x = Math.max(ob.x, minX);
  const y = Math.max(ob.y, minY);
  const x2 = Math.min(ob.x + ob.w, maxX);
  const y2 = Math.min(ob.y + ob.h, maxY);
  if (x2 <= x || y2 <= y) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}

describe('arena scenery clip', () => {
  it('clips every obstacle inside the play surface bounds', () => {
    const minX = PLAY_FIELD_WALK_BOUNDS.minX;
    const maxX = PLAY_FIELD_WALK_BOUNDS.maxX;
    const minY = PLAY_FIELD_WALK_BOUNDS.minY;
    const maxY = PLAY_FIELD_WALK_BOUNDS.maxY;
    for (const ob of ARENA_OBSTACLES) {
      const c = clipObstacleToPlaySurface(ob);
      expect(c).not.toBeNull();
      expect(c!.x).toBeGreaterThanOrEqual(minX);
      expect(c!.y).toBeGreaterThanOrEqual(minY);
      expect(c!.x + c!.w).toBeLessThanOrEqual(maxX);
      expect(c!.y + c!.h).toBeLessThanOrEqual(maxY);
    }
  });
});