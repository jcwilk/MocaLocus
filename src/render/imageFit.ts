/**
 * Aspect-preserving image layout (DR: never stretch art to viewport aspect).
 * Cover uses one uniform scale: Math.max(viewW/imgW, viewH/imgH).
 */

export type CoverRect = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Uniform scale applied to both image axes. */
  scale: number;
  scaleX: number;
  scaleY: number;
};

export function coverScale(viewW: number, viewH: number, imgW: number, imgH: number): number {
  if (imgW <= 0 || imgH <= 0) return 1;
  return Math.max(viewW / imgW, viewH / imgH);
}

/** Destination rect for centered "cover" draw; scaleX and scaleY are always identical. */
export function coverDestRect(
  viewW: number,
  viewH: number,
  imgW: number,
  imgH: number,
): CoverRect {
  const scale = coverScale(viewW, viewH, imgW, imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return {
    x: (viewW - w) / 2,
    y: (viewH - h) / 2,
    w,
    h,
    scale,
    scaleX: scale,
    scaleY: scale,
  };
}

export function coverDestRectInBox(
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  imgW: number,
  imgH: number,
): CoverRect {
  const inner = coverDestRect(boxW, boxH, imgW, imgH);
  return {
    x: boxX + inner.x,
    y: boxY + inner.y,
    w: inner.w,
    h: inner.h,
    scale: inner.scale,
    scaleX: inner.scaleX,
    scaleY: inner.scaleY,
  };
}

function sourceSize(img: CanvasImageSource): { w: number; h: number } {
  if (img instanceof HTMLImageElement) {
    return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
  }
  if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
    return { w: img.width, h: img.height };
  }
  if (img instanceof HTMLCanvasElement) {
    return { w: img.width, h: img.height };
  }
  if (img instanceof HTMLVideoElement) {
    return { w: img.videoWidth || img.width, h: img.videoHeight || img.height };
  }
  const sized = img as { width: number; height: number };
  return { w: sized.width, h: sized.height };
}

export function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  viewW: number,
  viewH: number,
): CoverRect {
  const { w: imgW, h: imgH } = sourceSize(img);
  const dest = coverDestRect(viewW, viewH, imgW, imgH);
  ctx.drawImage(img, dest.x, dest.y, dest.w, dest.h);
  return dest;
}

export function drawImageCoverInBox(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
): CoverRect {
  const { w: imgW, h: imgH } = sourceSize(img);
  const dest = coverDestRectInBox(boxX, boxY, boxW, boxH, imgW, imgH);
  ctx.drawImage(img, dest.x, dest.y, dest.w, dest.h);
  return dest;
}