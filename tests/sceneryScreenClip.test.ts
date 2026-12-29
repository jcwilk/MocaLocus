import { describe, expect, it } from 'vitest';
import { ARENA, ARENA_OBSTACLES } from '../src/types.ts';
import { playSurfaceScreenRect } from '../src/humanoidRenderGeometry.ts';
import { computeArenaViewport, createArenaCamera } from '../src/viewport.ts';
import { computeHudLayout } from '../src/ui.ts';

const VIEWPORTS: Array<{ tag: string; w: number; h: number }> = [
  { tag: 'desktop', w: 1280, h: 720 },
  { tag: 'portrait', w: 412, h: 915 },
  { tag: 'landscape', w: 915, h: 412 },
];

describe('scenery clip and anchors', () => {
  it('no sky-floating decorative blocks in obstacle list', () => {
    for (const ob of ARENA_OBSTACLES) {
      expect(ob.y + ob.h).toBeLessThanOrEqual(ARENA.groundY + 2);
      expect(ob.y).toBeGreaterThanOrEqual(ARENA.pad + 60);
    }
  });

  for (const vp of VIEWPORTS) {
    it(`${vp.tag}: play clip nests inside letterboxed draw rect`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false);
      const m = computeArenaViewport(layout, createArenaCamera(480, 360));
      const play = playSurfaceScreenRect(m);
      expect(play.x).toBeGreaterThanOrEqual(m.drawX);
      expect(play.y).toBeGreaterThanOrEqual(m.drawY);
      expect(play.x + play.w).toBeLessThanOrEqual(m.drawX + m.drawW + 0.5);
      expect(play.y + play.h).toBeLessThanOrEqual(m.drawY + m.drawH + 0.5);
    });
  }

});