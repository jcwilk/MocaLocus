import type { Vec2 } from '../game/types.ts';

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

export const WILDS_PAINTED_LAYOUT: PaintedLayout = {
  anchorWorld: { x: 9, y: 9.5 },
  anchorScreen: { x: 640, y: 420 },
  pixelsPerUnit: 40,
  depthSkew: 0.42,
};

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