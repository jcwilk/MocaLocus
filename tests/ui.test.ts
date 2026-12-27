import { describe, expect, it } from 'vitest';
import {
  computeHudLayout,
  hudBarsHaveOverlaps,
  layoutHasOverlaps,
  playingInteractiveRegions,
  TACTICAL_PAUSE_TEXT,
  resolveTacticalBannerRect,
} from '../src/ui.ts';

const VIEWPORTS = [
  { w: 412, h: 915, name: 'mobile portrait' },
  { w: 780, h: 360, name: 'mobile landscape' },
  { w: 1280, h: 720, name: 'desktop' },
] as const;

describe('HUD layout', () => {
  for (const vp of VIEWPORTS) {
    it(`has no overlapping top HUD bars on ${vp.name} (${vp.w}×${vp.h})`, () => {
      const layout = computeHudLayout(vp.w, vp.h);
      const bars = hudBarsHaveOverlaps(layout);
      expect(bars.pairs).toEqual([]);
      expect(bars.ok).toBe(true);
    });

    it(`has no overlapping combat controls on ${vp.name} (${vp.w}×${vp.h})`, () => {
      const layout = computeHudLayout(vp.w, vp.h);
      const result = layoutHasOverlaps(layout);
      expect(result.pairs).toEqual([]);
      expect(result.ok).toBe(true);
    });

    it(`keeps controls on-screen for ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h);
      for (const rect of playingInteractiveRegions(layout)) {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(vp.w + 1);
        expect(rect.y + rect.h).toBeLessThanOrEqual(vp.h + 1);
      }
      for (const rect of layout.actions) {
        expect(rect.w).toBeGreaterThanOrEqual(48);
        expect(rect.h).toBeGreaterThanOrEqual(48);
      }
      expect(layout.pauseBtn.h).toBeGreaterThanOrEqual(44);
      expect(layout.muteBtn.w).toBeGreaterThanOrEqual(44);
      expect(layout.muteBtn.h).toBeGreaterThanOrEqual(44);
    });

    if (vp.w === 780) {
      it('fits tactical pause copy inside the banner pill on landscape 780', () => {
        const layout = computeHudLayout(780, 360);
        const tb = layout.tacticalBanner;
        const minW = TACTICAL_PAUSE_TEXT.length * 7;
        expect(tb.w).toBeGreaterThanOrEqual(Math.min(780 - 24, minW + 24));
        expect(tb.x).toBeGreaterThanOrEqual(0);
        expect(tb.x + tb.w).toBeLessThanOrEqual(780 + 1);
        const resolved = resolveTacticalBannerRect(tb, 780, minW);
        expect(resolved.w).toBeGreaterThanOrEqual(tb.w);
      });
    }
  }
});