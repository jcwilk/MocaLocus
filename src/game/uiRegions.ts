export interface UiRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function pointInRegion(mx: number, my: number, r: UiRegion): boolean {
  return mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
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
  regions.push({ id, x, y, w, h });
}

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