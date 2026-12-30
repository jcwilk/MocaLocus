import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/sim.ts';
import { computeHudLayout } from '../src/ui.ts';
import {
  arenaCameraFromHero,
  arenaViewportFitMode,
  CAMERA_ZOOM_DESKTOP,
  PHONE_LANDSCAPE_VIEW_H,
  PHONE_PORTRAIT_VIEW_W,
  cameraViewDimensions,
  clampViewOrigin,
  computeArenaViewport,
  createArenaCamera,
  heroVisibleInViewport,
  HERO_VIEW_MARGIN,
  screenToWorld,
  stepArenaCamera,
  viewOriginKeepingHeroInView,
  visibleWorldView,
  worldToScreen,
} from '../src/viewport.ts';
import { cameraWorldRect, PLAY_FIELD_WALK_BOUNDS } from '../src/playField.ts';
import { ARENA } from '../src/types.ts';

describe('world shown per screen', () => {
  const shown = (w: number, h: number) => visibleWorldView(computeHudLayout(w, h, false));

  it('desktop view is unchanged (about 519 x 292 units)', () => {
    for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]] as const) {
      const v = shown(w, h);
      expect(v.viewW).toBeCloseTo(ARENA.w / CAMERA_ZOOM_DESKTOP, 4);
      expect(v.viewH).toBeCloseTo(ARENA.h / CAMERA_ZOOM_DESKTOP, 4);
    }
  });

  it('upright phones show 180 units across, sideways phones 250 units tall', () => {
    for (const [w, h] of [[412, 915], [412, 785], [360, 640]] as const) {
      expect(shown(w, h).viewW).toBeCloseTo(PHONE_PORTRAIT_VIEW_W, 4);
    }
    for (const [w, h] of [[915, 412], [850, 360], [740, 360]] as const) {
      expect(shown(w, h).viewH).toBeCloseTo(PHONE_LANDSCAPE_VIEW_H, 4);
    }
  });

  it('sideways phones keep about 160 units visible above the hero', () => {
    const layout = computeHudLayout(915, 412, false);
    let cam = createArenaCamera(480, 300);
    for (let i = 0; i < 240; i++) cam = stepArenaCamera(cam, 480, 270, layout, 1 / 60);
    expect(270 - computeArenaViewport(layout, cam).viewTop).toBeCloseTo(160, 0);
  });

  it('never shows more than the field and its margin', () => {
    const b = cameraWorldRect();
    for (const [w, h] of [[360, 900], [412, 915], [915, 412], [1000, 360]] as const) {
      const v = shown(w, h);
      expect(v.viewW).toBeLessThanOrEqual(b.w + 0.01);
      expect(v.viewH).toBeLessThanOrEqual(b.h + 0.01);
    }
  });
});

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
  it('tracks the protagonist toward the target and clamps at arena edges', () => {
    const layout = computeHudLayout(412, 915, false);
    const { viewW, viewH } = visibleWorldView(layout);
    const nearX = PLAY_FIELD_WALK_BOUNDS.minX + 4;
    const nearY = PLAY_FIELD_WALK_BOUNDS.minY + 4;
    let cam = createArenaCamera(ARENA.w / 2, ARENA.h / 2);
    for (let i = 0; i < 120; i++) {
      cam = stepArenaCamera(cam, nearX, nearY, layout, 1 / 60);
    }
    const bounds = cameraWorldRect();
    const vp = computeArenaViewport(layout, cam);
    expect(vp.viewTop).toBeCloseTo(bounds.minY, 0);
    expect(vp.viewLeft).toBeGreaterThanOrEqual(bounds.minX);
    expect(vp.viewLeft).toBeLessThan(bounds.minX + 8);
    expect(
      heroVisibleInViewport(
        { x: nearX, y: nearY, bodyR: 12 },
        vp,
        layout.arena,
        layout,
      ),
    ).toBe(true);

    cam = createArenaCamera(ARENA.w / 2, ARENA.h / 2);
    const farX = ARENA.w - ARENA.pad - 8;
    const farY = ARENA.groundY - 12;
    for (let i = 0; i < 300; i++) {
      cam = stepArenaCamera(cam, farX, farY, layout, 1 / 60);
    }
    const vpFar = computeArenaViewport(layout, cam);
    expect(vpFar.viewLeft + vpFar.viewW).toBeLessThanOrEqual(bounds.maxX + 0.01);
    expect(vpFar.viewLeft + vpFar.viewW).toBeGreaterThan(bounds.maxX - 8);
    expect(vpFar.viewTop).toBeGreaterThan(bounds.minY - 0.5);
    expect(vpFar.viewTop + vpFar.viewH).toBeLessThanOrEqual(bounds.maxY + 0.01);
    expect(
      heroVisibleInViewport({ x: farX, y: farY, bodyR: 12 }, vpFar, layout.arena, layout),
    ).toBe(true);
  });

  it('never assigns a view origin outside the play-field camera limits', () => {
    const layout = computeHudLayout(1280, 800, false);
    const bounds = cameraWorldRect();
    const { viewW, viewH } = cameraViewDimensions(CAMERA_ZOOM_DESKTOP);
    const { viewLeft, viewTop } = clampViewOrigin(-200, -100, viewW, viewH);
    expect(viewLeft).toBe(bounds.minX);
    expect(viewTop).toBe(bounds.minY);
    const max = clampViewOrigin(bounds.maxX, bounds.maxY, viewW, viewH);
    expect(max.viewLeft).toBe(bounds.maxX - viewW);
    expect(max.viewTop).toBe(bounds.maxY - viewH);
  });
});

describe('hero visibility at arena edges (8 positions × 3 viewports)', () => {
  const viewports = [
    { w: 1280, h: 800, name: 'desktop' },
    { w: 412, h: 915, name: 'portrait' },
    { w: 915, h: 412, name: 'landscape' },
  ] as const;
  const inset = { x: ARENA.pad + 8, y: ARENA.pad + 60 };
  const corners = [
    { x: inset.x, y: inset.y },
    { x: ARENA.w - ARENA.pad - 8, y: inset.y },
    { x: inset.x, y: ARENA.groundY - 8 },
    { x: ARENA.w - ARENA.pad - 8, y: ARENA.groundY - 8 },
    { x: ARENA.w / 2, y: inset.y },
    { x: ARENA.w / 2, y: ARENA.groundY - 8 },
    { x: inset.x, y: (inset.y + ARENA.groundY) / 2 },
    { x: ARENA.w - ARENA.pad - 8, y: (inset.y + ARENA.groundY) / 2 },
  ] as const;

  for (const vp of viewports) {
    for (let i = 0; i < corners.length; i++) {
      it(`${vp.name} keeps hero visible at edge/corner #${i + 1}`, () => {
        const layout = computeHudLayout(vp.w, vp.h, false);
        const { viewW, viewH } = visibleWorldView(layout);
        let cam = createArenaCamera(ARENA.w / 2, ARENA.h / 2);
        const hero = corners[i]!;
        for (let t = 0; t < 240; t++) {
          cam = stepArenaCamera(cam, hero.x, hero.y, layout, 1 / 60);
        }
        const view = computeArenaViewport(layout, cam);
        expect(
          heroVisibleInViewport(
            { x: hero.x, y: hero.y, bodyR: 12 },
            view,
            layout.arena,
            layout,
          ),
        ).toBe(true);
        let vl = cam.cx - viewW / 2;
        let vt = cam.cy - viewH / 2;
        ({ viewLeft: vl, viewTop: vt } = viewOriginKeepingHeroInView(
          hero.x,
          hero.y,
          vl,
          vt,
          viewW,
          viewH,
        ));
        expect(hero.x).toBeGreaterThanOrEqual(vl + HERO_VIEW_MARGIN - 0.5);
        expect(hero.x).toBeLessThanOrEqual(vl + viewW - HERO_VIEW_MARGIN + 0.5);
      });
    }
  }
});

describe('screen/world transform with zoom + pan', () => {
  const layout = computeHudLayout(412, 915, false);
  const hero = createInitialState().hero;
  const camera = arenaCameraFromHero(hero);
  const vp = computeArenaViewport(layout, camera);

  it('round-trips arena coordinates through worldToScreen and screenToWorld', () => {
    const samples = [
      { x: hero.x, y: hero.y },
      { x: hero.x + 40, y: hero.y - 20 },
      { x: vp.viewLeft + vp.viewW * 0.5, y: vp.viewTop + vp.viewH * 0.5 },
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