import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/sim.ts';
import { computeHudLayout } from '../src/ui.ts';
import {
  arenaCameraFromHero,
  arenaViewportFitMode,
  arenaZoomForLayout,
  cameraViewDimensions,
  clampViewOrigin,
  computeArenaViewport,
  createArenaCamera,
  heroVisibleInViewport,
  screenToWorld,
  stepArenaCamera,
  worldToScreen,
} from '../src/viewport.ts';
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
      const camera = arenaCameraFromHero(state.hero);
      const view = computeArenaViewport(layout, camera);
      const worldAspect = ARENA.w / ARENA.h;
      const drawAspect = view.drawW / view.drawH;
      const fit = arenaViewportFitMode(layout);
      if (fit === 'contain') {
        expect(drawAspect).toBeCloseTo(worldAspect, 4);
      } else {
        expect(view.drawH).toBeGreaterThanOrEqual(layout.arena.h * 0.98);
      }
      expect(view.scale).toBeCloseTo(view.drawW / view.viewW, 4);
      expect(view.scale).toBeCloseTo(view.drawH / view.viewH, 4);
      expect(view.viewW).toBeLessThan(ARENA.w);
      expect(view.viewH).toBeLessThan(ARENA.h);
    });
  }
});

describe('zoomed camera follow', () => {
  it('uses stronger zoom on portrait mobile widths', () => {
    const portrait = computeHudLayout(412, 915, false);
    const desktop = computeHudLayout(1280, 800, false);
    expect(arenaZoomForLayout(portrait)).toBeGreaterThan(arenaZoomForLayout(desktop));
  });

  it('tracks the protagonist toward the target and clamps at arena edges', () => {
    const layout = computeHudLayout(412, 915, false);
    const zoom = arenaZoomForLayout(layout);
    const { viewW, viewH } = cameraViewDimensions(zoom);
    let cam = createArenaCamera(ARENA.w / 2, ARENA.h / 2);
    for (let i = 0; i < 120; i++) {
      cam = stepArenaCamera(cam, ARENA.pad + 8, ARENA.pad + 8, layout, 1 / 60);
    }
    const vp = computeArenaViewport(layout, cam);
    expect(vp.viewLeft).toBe(0);
    expect(vp.viewTop).toBe(0);
    expect(heroVisibleInViewport({ x: ARENA.pad + 8, y: ARENA.pad + 8, bodyR: 12 }, vp)).toBe(
      true,
    );

    cam = createArenaCamera(ARENA.w / 2, ARENA.h / 2);
    const farX = ARENA.w - ARENA.pad - 8;
    const farY = ARENA.groundY - 12;
    for (let i = 0; i < 300; i++) {
      cam = stepArenaCamera(cam, farX, farY, layout, 1 / 60);
    }
    const vpFar = computeArenaViewport(layout, cam);
    expect(vpFar.viewLeft + viewW).toBeCloseTo(ARENA.w, 4);
    expect(vpFar.viewTop).toBeGreaterThan(0);
    expect(vpFar.viewTop + viewH).toBeLessThanOrEqual(ARENA.h + 0.01);
    expect(heroVisibleInViewport({ x: farX, y: farY, bodyR: 12 }, vpFar)).toBe(true);
  });

  it('never assigns a view origin that would show void outside the arena', () => {
    const layout = computeHudLayout(1280, 800, false);
    const zoom = arenaZoomForLayout(layout);
    const { viewW, viewH } = cameraViewDimensions(zoom);
    const { viewLeft, viewTop } = clampViewOrigin(-200, -100, viewW, viewH);
    expect(viewLeft).toBe(0);
    expect(viewTop).toBe(0);
    const max = clampViewOrigin(ARENA.w, ARENA.h, viewW, viewH);
    expect(max.viewLeft).toBe(ARENA.w - viewW);
    expect(max.viewTop).toBe(ARENA.h - viewH);
  });
});

describe('screen/world transform with zoom + pan', () => {
  const layout = computeHudLayout(412, 915, false);
  const hero = createInitialState().hero;
  const camera = arenaCameraFromHero(hero);
  const vp = computeArenaViewport(layout, camera);

  it('round-trips arena coordinates through worldToScreen and screenToWorld', () => {
    const samples = [
      { x: hero.x, y: hero.y },
      { x: hero.x + 80, y: hero.y - 40 },
      { x: vp.viewLeft + vp.viewW * 0.2, y: vp.viewTop + vp.viewH * 0.7 },
    ];
    for (const w of samples) {
      const s = worldToScreen(w.x, w.y, vp);
      const back = screenToWorld(s.x, s.y, vp);
      expect(back).not.toBeNull();
      expect(back!.x).toBeCloseTo(w.x, 4);
      expect(back!.y).toBeCloseTo(w.y, 4);
    }
  });

  it('maps the arena draw rect corners to the visible world window', () => {
    const tl = screenToWorld(vp.drawX, vp.drawY, vp)!;
    const br = screenToWorld(vp.drawX + vp.drawW, vp.drawY + vp.drawH, vp)!;
    expect(tl.x).toBeCloseTo(vp.viewLeft, 4);
    expect(tl.y).toBeCloseTo(vp.viewTop, 4);
    expect(br.x).toBeCloseTo(vp.viewLeft + vp.viewW, 4);
    expect(br.y).toBeCloseTo(vp.viewTop + vp.viewH, 4);
  });
});