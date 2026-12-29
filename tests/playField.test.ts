import { describe, expect, it } from 'vitest';
import {
  cameraWorldRect,
  PLAY_FIELD_GREEN_RECT,
  PLAY_FIELD_WALK_BOUNDS,
} from '../src/playField.ts';
import { ARENA } from '../src/types.ts';
import { computeHudLayout } from '../src/ui.ts';
import {
  computeArenaViewport,
  createArenaCamera,
  heroVisibleInViewport,
  stepArenaCamera,
} from '../src/viewport.ts';

describe('v0.2.21 play field', () => {
  it('walk and green rects match moveBounds (40–920 × 100–400 walk)', () => {
    expect(PLAY_FIELD_WALK_BOUNDS.minX).toBe(ARENA.pad);
    expect(PLAY_FIELD_WALK_BOUNDS.maxX).toBe(ARENA.w - ARENA.pad);
    expect(PLAY_FIELD_WALK_BOUNDS.minY).toBe(ARENA.pad + 60);
    expect(PLAY_FIELD_WALK_BOUNDS.maxY).toBe(ARENA.groundY);
    expect(PLAY_FIELD_GREEN_RECT.minX).toBe(PLAY_FIELD_WALK_BOUNDS.minX);
    expect(PLAY_FIELD_GREEN_RECT.maxX).toBe(PLAY_FIELD_WALK_BOUNDS.maxX);
    expect(PLAY_FIELD_GREEN_RECT.minY).toBe(PLAY_FIELD_WALK_BOUNDS.minY);
    expect(PLAY_FIELD_GREEN_RECT.maxY).toBeGreaterThan(PLAY_FIELD_WALK_BOUNDS.maxY);
  });

  it('camera limits keep hero in view at all four walk corners', () => {
    const layout = computeHudLayout(1280, 800, false);
    const corners = [
      { x: PLAY_FIELD_WALK_BOUNDS.minX, y: PLAY_FIELD_WALK_BOUNDS.minY },
      { x: PLAY_FIELD_WALK_BOUNDS.maxX, y: PLAY_FIELD_WALK_BOUNDS.minY },
      { x: PLAY_FIELD_WALK_BOUNDS.minX, y: PLAY_FIELD_WALK_BOUNDS.maxY },
      { x: PLAY_FIELD_WALK_BOUNDS.maxX, y: PLAY_FIELD_WALK_BOUNDS.maxY },
    ];
    const bounds = cameraWorldRect();
    for (const hero of corners) {
      let cam = createArenaCamera(bounds.minX + bounds.w / 2, bounds.minY + bounds.h / 2);
      for (let t = 0; t < 240; t++) {
        cam = stepArenaCamera(cam, hero.x, hero.y, layout, 1 / 60);
      }
      const vp = computeArenaViewport(layout, cam);
      expect(
        heroVisibleInViewport(
          { x: hero.x, y: hero.y, bodyR: 12 },
          vp,
          layout.arena,
          layout,
        ),
      ).toBe(true);
    }
  });
});