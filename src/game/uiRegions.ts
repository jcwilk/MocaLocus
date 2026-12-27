export interface UiRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_TOUCH_TARGET = 44;

export function pointInRegion(mx: number, my: number, r: UiRegion): boolean {
  return mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
}

/** Expand hit box so tappable controls meet ~44px without shifting visuals. */
export function touchHitRegion(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
): UiRegion {
  const tw = Math.max(w, MIN_TOUCH_TARGET);
  const th = Math.max(h, MIN_TOUCH_TARGET);
  return {
    id,
    x: x + (w - tw) / 2,
    y: y + (h - th) / 2,
    w: tw,
    h: th,
  };
}

export function drawClickableButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  id: string,
  style: 'gold' | 'dark' | 'bright' | 'danger' = 'gold',
  regions: UiRegion[],
  opts?: { exactTouch?: boolean },
): void {
  if (style === 'bright') {
    ctx.fillStyle = '#f4e8ce';
    ctx.strokeStyle = '#c89b3c';
    ctx.shadowColor = 'rgba(200, 155, 60, 0.55)';
    ctx.shadowBlur = 8;
  } else if (style === 'danger') {
    ctx.fillStyle = 'rgba(192, 57, 43, 0.18)';
    ctx.strokeStyle = '#a93226';
    ctx.shadowBlur = 0;
  } else if (style === 'dark') {
    ctx.fillStyle = '#16120e';
    ctx.strokeStyle = '#c89b3c';
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = 'rgba(243, 230, 203, 0.95)';
    ctx.strokeStyle = '#c89b3c';
    ctx.shadowBlur = 0;
  }
  ctx.lineWidth = style === 'danger' ? 2 : 1.5;
  roundBtn(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = style === 'dark' ? '#f4e8ce' : '#2c1d14';
  ctx.font =
    style === 'danger'
      ? 'bold 13px "Source Serif 4", Georgia, serif'
      : '13px "Source Serif 4", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  if (opts?.exactTouch) {
    regions.push({ id, x, y, w, h });
  } else {
    regions.push(touchHitRegion(id, x, y, w, h));
  }
}

/** Non-interactive pill (e.g. roster full). No hit region registered. */
export function drawDisabledButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
): void {
  ctx.fillStyle = 'rgba(44, 29, 20, 0.12)';
  ctx.strokeStyle = 'rgba(90, 61, 40, 0.45)';
  ctx.lineWidth = 1.5;
  roundBtn(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK_MUTED;
  ctx.font = '600 12px "Source Serif 4", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
}

const INK_MUTED = '#5a3d28';

function roundBtn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}