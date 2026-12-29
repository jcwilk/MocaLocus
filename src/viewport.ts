import { cameraWorldRect } from './playField.ts';
import type { Boss, Hero } from './types.ts';
import type { HudLayout } from './ui.ts';

/** Visible world window is play-field camera bounds / zoom (uniform DR-144 scaling). */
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
  const world = cameraWorldRect();
  return { viewW: world.w / zoom, viewH: world.h / zoom };
}

/** World units actually visible inside the arena rect (cover mode crops the logical view). */
export function visibleWorldView(layout: HudLayout): {
  viewW: number;
  viewH: number;
  viewWFull: number;
  viewHFull: number;
} {
  const zoom = arenaZoomForLayout(layout);
  const world = cameraWorldRect();
  const viewWFull = world.w / zoom;
  const viewHFull = world.h / zoom;
  const a = layout.arena;
  const fit = arenaViewportFitMode(layout);
  const scale =
    fit === 'cover'
      ? Math.max(a.w / viewWFull, a.h / viewHFull)
      : Math.min(a.w / viewWFull, a.h / viewHFull);
  const drawW = viewWFull * scale;
  const drawH = viewHFull * scale;
  const viewW = Math.min(a.w, drawW) / scale;
  const viewH = Math.min(a.h, drawH) / scale;
  return { viewW, viewH, viewWFull, viewHFull };
}

export function clampViewOrigin(
  viewLeft: number,
  viewTop: number,
  viewW: number,
  viewH: number,
): { viewLeft: number; viewTop: number } {
  const bounds = cameraWorldRect();
  const maxLeft = Math.max(bounds.minX, bounds.maxX - viewW);
  const maxTop = Math.max(bounds.minY, bounds.maxY - viewH);
  return {
    viewLeft: Math.min(maxLeft, Math.max(bounds.minX, viewLeft)),
    viewTop: Math.min(maxTop, Math.max(bounds.minY, viewTop)),
  };
}

export function stepArenaCamera(
  cam: ArenaCamera,
  targetX: number,
  targetY: number,
  layout: HudLayout,
  dt: number,
): ArenaCamera {
  const { viewW, viewH } = visibleWorldView(layout);
  const alpha = 1 - Math.exp(-CAMERA_FOLLOW_LAMBDA * dt);
  let cx = cam.cx + (targetX - cam.cx) * alpha;
  let cy = cam.cy + (targetY - cam.cy) * alpha;

  let viewLeft = cx - viewW / 2;
  let viewTop = cy - viewH / 2;
  ({ viewLeft, viewTop } = clampViewOrigin(viewLeft, viewTop, viewW, viewH));
  ({ viewLeft, viewTop } = viewOriginKeepingHeroInView(
    targetX,
    targetY,
    viewLeft,
    viewTop,
    viewW,
    viewH,
  ));
  cx = viewLeft + viewW / 2;
  cy = viewTop + viewH / 2;

  return { cx, cy };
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
  const world = cameraWorldRect();
  const viewWFull = world.w / zoom;
  const viewHFull = world.h / zoom;
  const { viewW, viewH } = visibleWorldView(layout);
  const fit = arenaViewportFitMode(layout);
  const scaleFull =
    fit === 'cover'
      ? Math.max(a.w / viewWFull, a.h / viewHFull)
      : Math.min(a.w / viewWFull, a.h / viewHFull);
  const drawWFull = viewWFull * scaleFull;
  const drawHFull = viewHFull * scaleFull;

  let viewLeft = camera.cx - viewW / 2;
  let viewTop = camera.cy - viewH / 2;
  ({ viewLeft, viewTop } = clampViewOrigin(viewLeft, viewTop, viewW, viewH));

  if (fit === 'cover') {
    const scale = a.w / viewW;
    return {
      drawX: a.x,
      drawY: a.y,
      drawW: a.w,
      drawH: a.h,
      scale,
      viewLeft,
      viewTop,
      viewW,
      viewH,
      zoom,
    };
  }

  const drawX = a.x + (a.w - drawWFull) / 2;
  const drawY = a.y + (a.h - drawHFull) / 2;
  return {
    drawX,
    drawY,
    drawW: drawWFull,
    drawH: drawHFull,
    scale: scaleFull,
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

export interface ArenaScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function heroVisibleInViewport(
  hero: Pick<Hero, 'x' | 'y' | 'bodyR'>,
  vp: ArenaViewport,
  arenaOnScreen?: ArenaScreenRect,
  layout?: HudLayout,
): boolean {
  const bodyPad = hero.bodyR ?? 12;
  const padWorld = Math.max(bodyPad, Math.min(HERO_VIEW_MARGIN, bodyPad + 8));
  if (layout) {
    return (
      hero.x - padWorld >= vp.viewLeft &&
      hero.x + padWorld <= vp.viewLeft + vp.viewW &&
      hero.y - padWorld >= vp.viewTop &&
      hero.y + padWorld <= vp.viewTop + vp.viewH
    );
  }
  const screenPad = padWorld * vp.scale;
  const s = worldToScreen(hero.x, hero.y, vp);
  const ax = arenaOnScreen?.x ?? vp.drawX;
  const ay = arenaOnScreen?.y ?? vp.drawY;
  const aw = arenaOnScreen?.w ?? vp.drawW;
  const ah = arenaOnScreen?.h ?? vp.drawH;
  const clipLeft = Math.max(ax, vp.drawX);
  const clipTop = Math.max(ay, vp.drawY);
  const clipRight = Math.min(ax + aw, vp.drawX + vp.drawW);
  const clipBottom = Math.min(ay + ah, vp.drawY + vp.drawH);
  return (
    s.x - screenPad >= clipLeft &&
    s.x + screenPad <= clipRight &&
    s.y - screenPad >= clipTop &&
    s.y + screenPad <= clipBottom
  );
}