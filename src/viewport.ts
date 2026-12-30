import { cameraWorldRect } from './playField.ts';
import { ARENA, type Boss, type Hero } from './types.ts';
import { PHONE_LANDSCAPE_MAX_H, type HudLayout } from './ui.ts';

/** Desktop: visible world window is ARENA / zoom (uniform DR-144 scaling). */
export const CAMERA_ZOOM_DESKTOP = 1.85;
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
}

export function createArenaCamera(cx: number, cy: number): ArenaCamera {
  return { cx, cy };
}

/** Phones show a fixed slice of the world: this many units across when upright... */
export const PHONE_PORTRAIT_VIEW_W = 180;
/** ...and this many units top to bottom when held sideways. */
export const PHONE_LANDSCAPE_VIEW_H = 250;
/** Sideways phones keep the hero this far below center, so raised weapons above stay in view. */
export const PHONE_LANDSCAPE_LOOK_UP = 35;

export type ArenaScreenKind = 'desktop' | 'phone-portrait' | 'phone-landscape';

export function arenaScreenKind(layout: HudLayout): ArenaScreenKind {
  const { w, h } = layout.canvas;
  if (h > w) return w <= 480 ? 'phone-portrait' : 'desktop';
  return h <= PHONE_LANDSCAPE_MAX_H ? 'phone-landscape' : 'desktop';
}

/** Desktop letterboxes a fixed-aspect view; phones fill the whole arena rect. */
export function arenaViewportFitMode(layout: HudLayout): 'contain' | 'cover' {
  return arenaScreenKind(layout) === 'desktop' ? 'contain' : 'cover';
}

/** Uniform px per world unit (DR-144). */
export function arenaScaleForLayout(layout: HudLayout): number {
  const a = layout.arena;
  const kind = arenaScreenKind(layout);
  if (kind === 'desktop') {
    return Math.min(
      a.w / (ARENA.w / CAMERA_ZOOM_DESKTOP),
      a.h / (ARENA.h / CAMERA_ZOOM_DESKTOP),
    );
  }
  const bounds = cameraWorldRect();
  const target =
    kind === 'phone-portrait' ? a.w / PHONE_PORTRAIT_VIEW_W : a.h / PHONE_LANDSCAPE_VIEW_H;
  // Never zoom out past the edges of the field.
  return Math.max(target, a.w / bounds.w, a.h / bounds.h);
}

export function cameraViewDimensions(zoom: number): { viewW: number; viewH: number } {
  return { viewW: ARENA.w / zoom, viewH: ARENA.h / zoom };
}

/** World units visible inside the arena rect. */
export function visibleWorldView(layout: HudLayout): { viewW: number; viewH: number } {
  if (arenaViewportFitMode(layout) === 'contain') {
    return cameraViewDimensions(CAMERA_ZOOM_DESKTOP);
  }
  const scale = arenaScaleForLayout(layout);
  return { viewW: layout.arena.w / scale, viewH: layout.arena.h / scale };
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
  const lookUp = arenaScreenKind(layout) === 'phone-landscape' ? PHONE_LANDSCAPE_LOOK_UP : 0;
  let cy = cam.cy + (targetY - lookUp - cam.cy) * alpha;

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
  const { viewW, viewH } = visibleWorldView(layout);
  const scale = arenaScaleForLayout(layout);
  const drawW = viewW * scale;
  const drawH = viewH * scale;
  const { viewLeft, viewTop } = clampViewOrigin(
    camera.cx - viewW / 2,
    camera.cy - viewH / 2,
    viewW,
    viewH,
  );
  return {
    drawX: a.x + (a.w - drawW) / 2,
    drawY: a.y + (a.h - drawH) / 2,
    drawW,
    drawH,
    scale,
    viewLeft,
    viewTop,
    viewW,
    viewH,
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