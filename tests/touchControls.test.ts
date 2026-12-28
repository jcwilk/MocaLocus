import { describe, expect, it, beforeEach } from 'vitest';
import { computeHudLayout, layoutHasOverlaps, playingInteractiveRegions, rectsOverlap } from '../src/ui.ts';
import {
  TOUCH_SIGNALS_ANDROID,
  TOUCH_SIGNALS_DESKTOP,
  computeTouchControlsLayout,
  estimateSplashLineWidthPx,
  maxSplashSubtitleLineWidth,
  resetTouchInputObservedForTests,
  shouldShowTouchControls,
  splashControlHintLines,
  thumbstickDeflection,
  thumbstickToMoveAxis,
} from '../src/touchControls.ts';

const MOBILE_VIEWPORTS = [
  { w: 412, h: 915, name: 'portrait' },
  { w: 780, h: 360, name: 'landscape narrow' },
  { w: 915, h: 412, name: 'android landscape' },
] as const;

describe('DR-182 touch controls visibility', () => {
  beforeEach(() => resetTouchInputObservedForTests());

  it('shows on portrait and narrow widths', () => {
    expect(shouldShowTouchControls(412, 915, TOUCH_SIGNALS_DESKTOP)).toBe(true);
    expect(shouldShowTouchControls(780, 360, TOUCH_SIGNALS_DESKTOP)).toBe(true);
  });

  it('shows on Android landscape when touch-capable', () => {
    expect(shouldShowTouchControls(915, 412, TOUCH_SIGNALS_ANDROID)).toBe(true);
    expect(shouldShowTouchControls(932, 430, TOUCH_SIGNALS_ANDROID)).toBe(true);
  });

  it('hides on non-touch desktop 1280×720', () => {
    expect(shouldShowTouchControls(1280, 720, TOUCH_SIGNALS_DESKTOP)).toBe(false);
    const layout = computeHudLayout(1280, 720, false, TOUCH_SIGNALS_DESKTOP);
    expect(layout.touchControls.visible).toBe(false);
  });

  it('hides on wide landscape without touch even above 900px', () => {
    expect(shouldShowTouchControls(915, 412, TOUCH_SIGNALS_DESKTOP)).toBe(false);
  });
});

describe('DR-182 touch controls layout', () => {
  beforeEach(() => resetTouchInputObservedForTests());

  for (const vp of MOBILE_VIEWPORTS) {
    const signals = vp.w >= 900 ? TOUCH_SIGNALS_ANDROID : TOUCH_SIGNALS_DESKTOP;

    it(`keeps Attack at least 48×48 and inside arena on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false, signals);
      const tc = layout.touchControls;
      expect(tc.visible).toBe(true);
      expect(tc.attackBtn.w).toBeGreaterThanOrEqual(48);
      expect(tc.attackBtn.h).toBeGreaterThanOrEqual(48);
      expect(tc.attackBtn.x).toBeGreaterThanOrEqual(layout.arena.x);
      expect(tc.attackBtn.y).toBeGreaterThanOrEqual(layout.arena.y);
      expect(tc.attackBtn.x + tc.attackBtn.w).toBeLessThanOrEqual(layout.arena.x + layout.arena.w + 1);
      expect(tc.attackBtn.y + tc.attackBtn.h).toBeLessThanOrEqual(layout.arena.y + layout.arena.h + 1);
    });

    it(`anchors stick bottom-left and Attack bottom-right on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false, signals);
      const tc = layout.touchControls;
      const a = layout.arena;
      expect(tc.stickCenterX).toBeLessThan(a.x + a.w * 0.35);
      expect(tc.stickCenterY).toBeGreaterThan(a.y + a.h * 0.55);
      expect(tc.attackBtn.x + tc.attackBtn.w).toBeGreaterThan(a.x + a.w * 0.7);
      expect(tc.attackBtn.y + tc.attackBtn.h).toBeGreaterThan(a.y + a.h * 0.65);
    });

    it(`keeps stick and Attack separated on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, false, signals);
      const tc = layout.touchControls;
      expect(rectsOverlap(tc.stickHit, tc.attackBtn)).toBe(false);
    });

    it(`does not overlap Pause/Mute/Break controls on ${vp.name}`, () => {
      const layout = computeHudLayout(vp.w, vp.h, true, signals);
      const tc = layout.touchControls;
      for (const hud of playingInteractiveRegions(layout)) {
        expect(rectsOverlap(tc.stickHit, hud)).toBe(false);
        expect(rectsOverlap(tc.attackBtn, hud)).toBe(false);
      }
      expect(layoutHasOverlaps(layout).ok).toBe(true);
    });
  }

  it('uses thumbstick hints on touch Android landscape splash copy', () => {
    const lines = splashControlHintLines(915, 412, TOUCH_SIGNALS_ANDROID);
    expect(lines.join(' ')).toMatch(/Thumbstick/i);
    expect(lines.join(' ')).not.toMatch(/WASD/i);
  });

  it('uses WASD hints on non-touch desktop', () => {
    const lines = splashControlHintLines(1280, 720, TOUCH_SIGNALS_DESKTOP);
    expect(lines.join(' ')).toMatch(/WASD/i);
  });

  it('keeps splash subtitle lines within horizontal margins on 412px portrait', () => {
    const maxW = maxSplashSubtitleLineWidth(412);
    for (const line of splashControlHintLines(412, 915, TOUCH_SIGNALS_ANDROID)) {
      expect(estimateSplashLineWidthPx(line)).toBeLessThanOrEqual(maxW + 1);
    }
  });

  it('places splash Play below the subtitle zone on portrait', () => {
    const layout = computeHudLayout(412, 915, false, TOUCH_SIGNALS_ANDROID);
    expect(layout.splashPlay!.y).toBeGreaterThan(412 * 0.39);
  });
});

describe('virtual thumbstick vectors', () => {
  const layout = computeTouchControlsLayout(
    { id: 'arena', x: 0, y: 80, w: 400, h: 700 },
    412,
    915,
    TOUCH_SIGNALS_DESKTOP,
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