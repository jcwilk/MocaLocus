import { describe, expect, it } from 'vitest';
import { computeHudLayout, layoutHasOverlaps, playingInteractiveRegions, rectsOverlap } from '../src/ui.ts';
import {
  computeTouchControlsLayout,
  shouldShowTouchControls,
  splashControlHint,
  thumbstickDeflection,
  thumbstickToMoveAxis,
} from '../src/touchControls.ts';

const MOBILE_VIEWPORTS = [
  { w: 412, h: 915, name: 'portrait' },
  { w: 780, h: 360, name: 'landscape' },
] as const;

describe('DR-182 touch controls layout', () => {
  it('shows thumbstick + Attack on mobile, hides on desktop', () => {
    expect(shouldShowTouchControls(412, 915)).toBe(true);
    expect(shouldShowTouchControls(780, 360)).toBe(true);
    expect(shouldShowTouchControls(1280, 720)).toBe(false);
  });

  for (const vp of MOBILE_VIEWPORTS) {
    it(`keeps Attack at least 48×48 and inside arena on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false);
      const tc = layout.touchControls;
      expect(tc.visible).toBe(true);
      expect(tc.attackBtn.w).toBeGreaterThanOrEqual(48);
      expect(tc.attackBtn.h).toBeGreaterThanOrEqual(48);
      expect(tc.attackBtn.x).toBeGreaterThanOrEqual(layout.arena.x);
      expect(tc.attackBtn.y).toBeGreaterThanOrEqual(layout.arena.y);
      expect(tc.attackBtn.x + tc.attackBtn.w).toBeLessThanOrEqual(layout.arena.x + layout.arena.w + 1);
      expect(tc.attackBtn.y + tc.attackBtn.h).toBeLessThanOrEqual(layout.arena.y + layout.arena.h + 1);
    });

    it(`keeps stick and Attack separated on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false);
      const tc = layout.touchControls;
      expect(rectsOverlap(tc.stickHit, tc.attackBtn)).toBe(false);
    });

    it(`does not overlap Pause/Mute/Break controls on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, true);
      const tc = layout.touchControls;
      for (const hud of playingInteractiveRegions(layout)) {
        expect(rectsOverlap(tc.stickHit, hud)).toBe(false);
        expect(rectsOverlap(tc.attackBtn, hud)).toBe(false);
      }
      expect(layoutHasOverlaps(layout).ok).toBe(true);
    });
  }

  it('uses distinct splash hints for phone vs desktop', () => {
    expect(splashControlHint(412, 915)).toMatch(/thumbstick/i);
    expect(splashControlHint(1280, 720)).toMatch(/WASD/i);
  });

  it('places splash Play below the subtitle zone on portrait', () => {
    const layout = computeHudLayout(412, 915, false);
    expect(layout.splashPlay!.y).toBeGreaterThan(412 * 0.39);
  });
});

describe('virtual thumbstick vectors', () => {
  const layout = computeTouchControlsLayout(
    { id: 'arena', x: 0, y: 80, w: 400, h: 700 },
    412,
    915,
  );

  it('returns zero inside deadzone', () => {
    const v = thumbstickDeflection(
      layout.stickCenterX,
      layout.stickCenterY,
      layout.stickCenterX,
      layout.stickCenterY,
      layout.stickOuterRadius,
    );
    expect(v.active).toBe(false);
    expect(thumbstickToMoveAxis(v.dx, v.dy)).toEqual({ x: 0, y: 0 });
  });

  it('maps deflection to 8-way move axes', () => {
    const right = thumbstickDeflection(
      layout.stickCenterX + layout.stickOuterRadius * 0.8,
      layout.stickCenterY,
      layout.stickCenterX,
      layout.stickCenterY,
      layout.stickOuterRadius,
    );
    expect(right.active).toBe(true);
    expect(thumbstickToMoveAxis(right.dx, right.dy)).toEqual({ x: 1, y: 0 });

    const up = thumbstickDeflection(
      layout.stickCenterX,
      layout.stickCenterY - layout.stickOuterRadius * 0.75,
      layout.stickCenterX,
      layout.stickCenterY,
      layout.stickOuterRadius,
    );
    expect(thumbstickToMoveAxis(up.dx, up.dy)).toEqual({ x: 0, y: -1 });
  });

  it('clamps knob travel to the outer ring', () => {
    const v = thumbstickDeflection(
      layout.stickCenterX + layout.stickOuterRadius * 3,
      layout.stickCenterY,
      layout.stickCenterX,
      layout.stickCenterY,
      layout.stickOuterRadius,
    );
    expect(Math.hypot(v.dx, v.dy)).toBeCloseTo(layout.stickOuterRadius, 4);
  });
});