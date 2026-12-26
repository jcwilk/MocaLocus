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
  return innLayoutForView(cam, 1280, 720);
}

/** Hub art pixels (env-inn-hub.jpg). */
export const INN_HUB_ART_PX = { width: 1280, height: 720 };

/**
 * Uniform pixels-per-unit for the inn hub on this viewport.
 * Uses max(width, height) scale so the painted JPEG always covers the view in world units (no edge voids).
 */
export function innHubPixelsPerUnit(viewW: number, viewH: number): number {
  const refW = INN_HUB_ART_PX.width;
  const refH = INN_HUB_ART_PX.height;
  const scale = Math.max(viewW / refW, viewH / refH);
  return INN_PAINTED_LAYOUT.pixelsPerUnit * scale;
}

export interface InnHubBackgroundWorld {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/** Painted inn JPEG footprint in world coordinates (centered on INN_HALL.danceCenter). */
export function innHubBackgroundWorldBounds(pixelsPerUnit: number): InnHubBackgroundWorld {
  const worldW = INN_HUB_ART_PX.width / pixelsPerUnit;
  const worldH = INN_HUB_ART_PX.height / pixelsPerUnit;
  const ox = INN_HALL.danceCenter.x - worldW / 2;
  const oy = INN_HALL.danceCenter.y - worldH / 2;
  return {
    minX: ox,
    minY: oy,
    maxX: ox + worldW,
    maxY: oy + worldH,
    width: worldW,
    height: worldH,
  };
}

/** Clamp smoothed hall camera so no viewport edge shows outside the painted inn image. */
export function clampInnCamera(cam: Vec2, viewW: number, viewH: number, ppu = innHubPixelsPerUnit(viewW, viewH)): Vec2 {
  const bg = innHubBackgroundWorldBounds(ppu);
  const halfViewW = viewW / (2 * ppu);
  const halfViewH = viewH / (2 * ppu);
  const cx =
    bg.maxX - bg.minX <= halfViewW * 2
      ? (bg.minX + bg.maxX) / 2
      : Math.max(bg.minX + halfViewW, Math.min(bg.maxX - halfViewW, cam.x));
  const cy =
    bg.maxY - bg.minY <= halfViewH * 2
      ? (bg.minY + bg.maxY) / 2
      : Math.max(bg.minY + halfViewH, Math.min(bg.maxY - halfViewH, cam.y));
  return { x: cx, y: cy };
}

/**
 * Inn hub layout for the current viewport — one shared mapping for background art and entities.
 * screen = anchorScreen + (world - cam) scaled by pixelsPerUnit (with depth skew on Y).
 */
export function innLayoutForView(cam: Vec2, viewW: number, viewH: number): PaintedLayout {
  const refH = INN_HUB_ART_PX.height;
  const ppu = innHubPixelsPerUnit(viewW, viewH);
  return {
    anchorWorld: { x: cam.x, y: cam.y },
    anchorScreen: {
      x: viewW / 2,
      y: INN_PAINTED_LAYOUT.anchorScreen.y * (viewH / refH),
    },
    pixelsPerUnit: ppu,
    depthSkew: INN_PAINTED_LAYOUT.depthSkew,
  };
}

/** Apply the inn hub world→screen transform; draw subsequent primitives in world units. */
export function applyInnCameraTransform(
  ctx: CanvasRenderingContext2D,
  cam: Vec2,
  viewW: number,
  viewH: number,
): PaintedLayout {
  const layout = innLayoutForView(cam, viewW, viewH);
  const ppu = layout.pixelsPerUnit;
  const shear = layout.depthSkew * ppu;
  const { x: cx, y: cy } = layout.anchorScreen;
  ctx.setTransform(
    ppu,
    shear,
    0,
    ppu,
    cx - ppu * cam.x,
    cy - ppu * cam.y - shear * cam.x,
  );
  return layout;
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

/** World-space bounds for inn backdrop fill (not separate from entity space). */
export function innWorldHallBounds(): Pick<InnWorldPaint, 'minX' | 'minY' | 'width' | 'height'> {
  const pad = 8;
  const minX = INN_HALL.minX - pad;
  const minY = INN_HALL.minY - pad;
  const maxX = INN_HALL.maxX + pad;
  const maxY = INN_HALL.maxY + pad;
  return { minX, minY, width: maxX - minX, height: maxY - minY };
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

/** @deprecated Inn hub uses applyInnCameraTransform / innLayoutForView instead. */
export function innCameraPixelOffset(cam: Vec2, viewW: number, viewH: number): Vec2 {
  const focus = worldToPainted(cam, innLayoutForView(cam, viewW, viewH));
  return { x: focus.x - viewW / 2, y: focus.y - viewH / 2 };
}

/** Expected screen-space drift between two camera positions for a fixed world point (0 px = locked). */
export function innHubScreenDeltaForWorldPoint(
  world: Vec2,
  camA: Vec2,
  camB: Vec2,
  viewW: number,
  viewH: number,
): Vec2 {
  const a = worldToPainted(world, innLayoutForView(camA, viewW, viewH));
  const b = worldToPainted(world, innLayoutForView(camB, viewW, viewH));
  return { x: b.x - a.x, y: b.y - a.y };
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