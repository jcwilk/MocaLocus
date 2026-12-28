import { describe, expect, it } from 'vitest';
import {
  computeHudLayout,
  estimateVersionLabelWidth,
  hudBarsHaveOverlaps,
  layoutHasOverlaps,
  playingInteractiveRegions,
  TACTICAL_PAUSE_TEXT,
  resolveTacticalBannerRect,
  resolveVersionLabelRect,
} from '../src/ui.ts';
import { VERSION } from '../src/types.ts';

const VIEWPORTS = [
  { w: 412, h: 915, name: 'mobile portrait' },
  { w: 915, h: 412, name: 'mobile landscape 915' },
  { w: 780, h: 360, name: 'mobile landscape' },
  { w: 1280, h: 720, name: 'desktop' },
] as const;

describe('HUD layout', () => {
  for (const vp of VIEWPORTS) {
    it(`has no overlapping top HUD bars on ${vp.name} (${vp.w}×${vp.h})`, () => {
      const layout = computeHudLayout(vp.w, vp.h, true);
      const bars = hudBarsHaveOverlaps(layout);
      expect(bars.pairs).toEqual([]);
      expect(bars.ok).toBe(true);
    });

    it(`has no overlapping combat controls when paused on ${vp.name} (${vp.w}×${vp.h})`, () => {
      const layout = computeHudLayout(vp.w, vp.h, true);
      const result = layoutHasOverlaps(layout);
      expect(result.pairs).toEqual([]);
      expect(result.ok).toBe(true);
    });

    it(`keeps full version label inside viewport on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false);
      const vl = layout.versionLabel;
      expect(vl.x).toBeGreaterThanOrEqual(0);
      expect(vl.x + vl.w).toBeLessThanOrEqual(vp.w + 1);
      expect(vl.w).toBeGreaterThanOrEqual(estimateVersionLabelWidth(VERSION));
      const resolved = resolveVersionLabelRect(vp.w, 10, vl.y);
      expect(resolved.x).toBeGreaterThanOrEqual(0);
      expect(resolved.x + resolved.w).toBeLessThanOrEqual(vp.w + 1);
    });

    it(`keeps controls on-screen for ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, true);
      for (const rect of playingInteractiveRegions(layout)) {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(vp.w + 1);
        expect(rect.y + rect.h).toBeLessThanOrEqual(vp.h + 1);
      }
      for (const rect of layout.pausedActions) {
        expect(rect.w).toBeGreaterThanOrEqual(44);
        expect(rect.h).toBeGreaterThanOrEqual(44);
      }
      for (const rect of layout.pausedStances) {
        expect(rect.w).toBeGreaterThanOrEqual(44);
        expect(rect.h).toBeGreaterThanOrEqual(40);
      }
      expect(layout.pauseBtn.h).toBeGreaterThanOrEqual(40);
      expect(layout.muteBtn.w).toBeGreaterThanOrEqual(40);
      expect(layout.muteBtn.h).toBeGreaterThanOrEqual(40);
    });

    if (vp.w === 780) {
      it('fits tactical pause copy inside the banner pill on landscape 780', () => {
        const layout = computeHudLayout(780, 360, true);
        const tb = layout.tacticalBanner;
        const minW = TACTICAL_PAUSE_TEXT.length * 6.8;
        expect(tb.w).toBeGreaterThanOrEqual(Math.min(780 - 20, minW + 20));
        expect(tb.x).toBeGreaterThanOrEqual(0);
        expect(tb.x + tb.w).toBeLessThanOrEqual(780 + 1);
        const resolved = resolveTacticalBannerRect(tb, 780, minW);
        expect(resolved.w).toBeGreaterThanOrEqual(tb.w);
      });
    }
  }
});