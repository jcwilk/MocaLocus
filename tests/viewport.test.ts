import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/sim.ts';
import { computeHudLayout } from '../src/ui.ts';
import { computeArenaViewport } from '../src/viewport.ts';
import { ARENA } from '../src/types.ts';

describe('arena viewport aspect (DR-144)', () => {
  for (const vp of [
    { w: 1280, h: 800 },
    { w: 412, h: 915 },
    { w: 780, h: 360 },
  ]) {
    it(`keeps uniform world scale on ${vp.w}×${vp.h}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false);
      const state = createInitialState();
      const view = computeArenaViewport(layout, state);
      const worldAspect = ARENA.w / ARENA.h;
      const drawAspect = view.drawW / view.drawH;
      expect(drawAspect).toBeCloseTo(worldAspect, 4);
      expect(view.scale).toBeCloseTo(view.drawW / ARENA.w, 4);
      expect(view.scale).toBeCloseTo(view.drawH / ARENA.h, 4);
    });
  }
});