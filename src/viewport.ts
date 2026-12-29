import { ARENA, type Boss, type Hero } from './types.ts';
import type { HudLayout } from './ui.ts';

/** Visible world window is ARENA / zoom (uniform DR-144 scaling). */
export const CAMERA_ZOOM_DESKTOP = 1.85;
export const CAMERA_ZOOM_PORTRAIT_NARROW = 2.75;
export const CAMERA_FOLLOW_LAMBDA = 14;
/** World units kept visible around hero feet when panning. */
export const HERO_VIEW_MARGIN = 30;

export interface ArenaCamera {
  cx: number;
  cy: number;
}

export interface ArenaViewport {
  /** Screen pixels of the letterboxed world draw area. */
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  /** Uniform world → screen scale (px per logical unit). */
  scale: number;
  viewLeft: number;
  viewTop: number;
  viewW: number;
  viewH: number;
  zoom: number;
}

export function createArenaCamera(cx: number, cy: number): ArenaCamera {
  return { cx, cy };
}

export function arenaZoomForLayout(layout: HudLayout): number {
  const { w, h } = layout.canvas;
  const isPortrait = h > w;
  if (isPortrait && w <= 480) return CAMERA_ZOOM_PORTRAIT_NARROW;
  return CAMERA_ZOOM_DESKTOP;
}

/** Portrait phone: zoom/crop (cover) so the arena fill uses vertical HUD space. */
export function arenaViewportFitMode(layout: HudLayout): 'contain' | 'cover' {
  const { w, h } = layout.canvas;
  return h > w && w <= 480 ? 'cover' : 'contain';
}

export function cameraViewDimensions(zoom: number): { viewW: number; viewH: number } {
  return { viewW: ARENA.w / zoom, viewH: ARENA.h / zoom };
}

export function clampViewOrigin(
  viewLeft: number,
  viewTop: number,
  viewW: number,
  viewH: number,
): { viewLeft: number; viewTop: number } {
  const maxLeft = Math.max(0, ARENA.w - viewW);
  const maxTop = Math.max(0, ARENA.h - viewH);
  return {
    viewLeft: Math.min(maxLeft, Math.max(0, viewLeft)),
    viewTop: Math.min(maxTop, Math.max(0, viewTop)),
  };
}

export function stepArenaCamera(
  cam: ArenaCamera,
  targetX: number,
  targetY: number,
  layout: HudLayout,
  dt: number,
): ArenaCamera {
  const zoom = arenaZoomForLayout(layout);
  const { viewW, viewH } = cameraViewDimensions(zoom);
  const alpha = 1 - Math.exp(-CAMERA_FOLLOW_LAMBDA * dt);
  const desiredCx = cam.cx + (targetX - cam.cx) * alpha;
  const desiredCy = cam.cy + (targetY - cam.cy) * alpha;
  let viewLeft = desiredCx - viewW / 2;
  let viewTop = desiredCy - viewH / 2;
  ({ viewLeft, viewTop } = clampViewOrigin(viewLeft, viewTop, viewW, viewH));
  ({ viewLeft, viewTop } = viewOriginKeepingHeroInView(
    targetX,
    targetY,
    viewLeft,
    viewTop,
    viewW,
    viewH,
  ));
  return {
    cx: viewLeft + viewW / 2,
    cy: viewTop + viewH / 2,
  };
}

export function viewOriginKeepingHeroInView(
  heroX: number,
  heroY: number,
  viewLeft: number,
  viewTop: number,
  viewW: number,
  viewH: number,
): { viewLeft: number; viewTop: number } {
  const m = HERO_VIEW_MARGIN;
  let vl = viewLeft;
  let vt = viewTop;
  if (heroX - m < vl) vl = heroX - m;
  if (heroX + m > vl + viewW) vl = heroX + m - viewW;
  if (heroY - m < vt) vt = heroY - m;
  if (heroY + m > vt + viewH) vt = heroY + m - viewH;
  return clampViewOrigin(vl, vt, viewW, viewH);
}

/** Legacy helper for tests/bootstrap — instant snap to protagonist. */
export function arenaCameraFromHero(
  hero: Pick<Hero, 'x' | 'y'>,
  _boss?: Pick<Boss, 'x' | 'y'>,
): ArenaCamera {
  return createArenaCamera(hero.x, hero.y);
}

export function computeArenaViewport(
  layout: HudLayout,
  camera: ArenaCamera,
): ArenaViewport {
  const a = layout.arena;
  const zoom = arenaZoomForLayout(layout);
  const viewW = ARENA.w / zoom;
  const viewH = ARENA.h / zoom;
  const fit = arenaViewportFitMode(layout);
  const scale =
    fit === 'cover'
      ? Math.max(a.w / viewW, a.h / viewH)
      : Math.min(a.w / viewW, a.h / viewH);
  const drawW = viewW * scale;
  const drawH = viewH * scale;
  const drawX = a.x + (a.w - drawW) / 2;
  const drawY = a.y + (a.h - drawH) / 2;

  let viewLeft = camera.cx - viewW / 2;
  let viewTop = camera.cy - viewH / 2;
  ({ viewLeft, viewTop } = clampViewOrigin(viewLeft, viewTop, viewW, viewH));

  return {
    drawX,
    drawY,
    drawW,
    drawH,
    scale,
    viewLeft,
    viewTop,
    viewW,
    viewH,
    zoom,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  vp: ArenaViewport,
): { x: number; y: number } {
  const nx = (wx - vp.viewLeft) / vp.viewW;
  const ny = (wy - vp.viewTop) / vp.viewH;
  return {
    x: vp.drawX + nx * vp.drawW,
    y: vp.drawY + ny * vp.drawH,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  vp: ArenaViewport,
): { x: number; y: number } | null {
  const { drawX, drawY, drawW, drawH, viewLeft, viewTop, viewW, viewH } = vp;
  if (sx < drawX || sy < drawY || sx > drawX + drawW || sy > drawY + drawH) {
    return null;
  }
  const nx = (sx - drawX) / drawW;
  const ny = (sy - drawY) / drawH;
  return {
    x: viewLeft + nx * viewW,
    y: viewTop + ny * viewH,
  };
}

export function heroVisibleInViewport(
  hero: Pick<Hero, 'x' | 'y' | 'bodyR'>,
  vp: ArenaViewport,
): boolean {
  const pad = Math.max(hero.bodyR ?? 0, HERO_VIEW_MARGIN);
  return (
    hero.x >= vp.viewLeft + pad &&
    hero.x <= vp.viewLeft + vp.viewW - pad &&
    hero.y >= vp.viewTop + pad &&
    hero.y <= vp.viewTop + vp.viewH - pad
  );
}