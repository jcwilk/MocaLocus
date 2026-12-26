import type { Vec2 } from '../game/types.ts';
import { INN_HALL } from '../scenes/innScene.ts';

/** Maps logical world coords onto the 1280×720 painted environments. */
export interface PaintedLayout {
  anchorWorld: Vec2;
  anchorScreen: Vec2;
  pixelsPerUnit: number;
  depthSkew: number;
}

export const INN_PAINTED_LAYOUT: PaintedLayout = {
  anchorWorld: { x: 22, y: 12 },
  anchorScreen: { x: 640, y: 380 },
  pixelsPerUnit: 44,
  depthSkew: 0.38,
};

/** Camera-follow layout: anchor tracks smoothed hall camera (DR-112). */
export function innLayoutForCamera(cam: Vec2): PaintedLayout {
  return {
    ...INN_PAINTED_LAYOUT,
    anchorWorld: { x: cam.x, y: cam.y },
  };
}

/** Scrollable hall bounds in fixed painted pixel space (DR-111 / DR-112). */
export interface InnWorldPaint {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function innWorldPaintExtents(): InnWorldPaint {
  const samples = [
    { x: INN_HALL.minX, y: INN_HALL.minY },
    { x: INN_HALL.maxX, y: INN_HALL.minY },
    { x: INN_HALL.minX, y: INN_HALL.maxY },
    { x: INN_HALL.maxX, y: INN_HALL.maxY },
    INN_HALL.danceCenter,
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    const p = worldToPainted(s, INN_PAINTED_LAYOUT);
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const padX = 240;
  const padY = 200;
  minX -= padX;
  minY -= padY;
  maxX += padX;
  maxY += padY;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/** Top-left of the viewport in painted pixel space; clamped to hall extents. */
export function innCameraPixelOffset(cam: Vec2, viewW: number, viewH: number): Vec2 {
  const focus = worldToPainted(cam, INN_PAINTED_LAYOUT);
  const hall = innWorldPaintExtents();
  let x = focus.x - viewW / 2;
  let y = focus.y - viewH / 2;
  x = Math.max(hall.minX, Math.min(hall.maxX - viewW, x));
  y = Math.max(hall.minY, Math.min(hall.maxY - viewH, y));
  return { x, y };
}

export const WILDS_PAINTED_LAYOUT: PaintedLayout = {
  anchorWorld: { x: 9, y: 9.5 },
  anchorScreen: { x: 640, y: 420 },
  pixelsPerUnit: 40,
  depthSkew: 0.42,
};

/** Scale world-to-screen mapping so sprites stay legible on phone viewports. */
export function viewportLayoutScale(viewW: number, viewH: number): number {
  const ref = Math.min(viewW / 1280, viewH / 720);
  const narrow = viewW < 520;
  const boost = narrow ? 1 + (520 - viewW) / 520 * 0.22 : 1;
  return ref * boost;
}

export function wildsLayoutForViewport(viewW: number, viewH: number): PaintedLayout {
  const scale = viewportLayoutScale(viewW, viewH);
  const narrow = viewW < 520;
  return {
    anchorWorld: { ...WILDS_PAINTED_LAYOUT.anchorWorld },
    anchorScreen: { x: viewW / 2, y: viewH * (narrow ? 0.5 : 0.58) },
    pixelsPerUnit: WILDS_PAINTED_LAYOUT.pixelsPerUnit * scale,
    depthSkew: WILDS_PAINTED_LAYOUT.depthSkew,
  };
}

export function worldToPainted(pos: Vec2, layout: PaintedLayout): Vec2 {
  const dx = pos.x - layout.anchorWorld.x;
  const dy = pos.y - layout.anchorWorld.y;
  return {
    x: layout.anchorScreen.x + dx * layout.pixelsPerUnit,
    y: layout.anchorScreen.y + dy * layout.pixelsPerUnit + dx * layout.depthSkew * layout.pixelsPerUnit,
  };
}

export function paintedToWorld(sx: number, sy: number, layout: PaintedLayout): Vec2 {
  const rx = sx - layout.anchorScreen.x;
  const ry = sy - layout.anchorScreen.y;
  const skew = layout.depthSkew * layout.pixelsPerUnit;
  const scale = layout.pixelsPerUnit;
  const dx = (rx * scale - ry * skew) / (scale * scale + skew * skew);
  const dy = (ry - dx * skew) / scale;
  return {
    x: layout.anchorWorld.x + dx,
    y: layout.anchorWorld.y + dy,
  };
}

export function paintedDepthKey(pos: Vec2): number {
  return pos.x + pos.y * 1.1;
}