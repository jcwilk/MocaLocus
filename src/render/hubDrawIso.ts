import { worldToPainted, type PaintedLayout } from './sceneSpace.ts';

/** Shared storybook isometric-ish drawing helpers for Inn & Mall hubs (DR-171). */

export function hubContactShadowScreen(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  rxWorld: number,
  ryWorld: number,
  alpha = 0.32,
): void {
  const c = worldToPainted({ x: wx, y: wy + 0.04 }, layout);
  const ppu = layout.pixelsPerUnit;
  ctx.save();
  ctx.fillStyle = `rgba(40, 28, 20, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rxWorld * ppu, ryWorld * ppu, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Extruded prop in screen space (works with inn hub depth skew). */
export function drawScreenIsoBox(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  colors: { top: string; left: string; right: string },
): void {
  const wp = (wx: number, wy: number) => worldToPainted({ x: wx, y: wy }, layout);
  const right = [wp(x + w / 2, y), wp(x + w / 2, y + d), wp(x + w / 2, y + d - h), wp(x + w / 2, y - h)];
  const left = [wp(x - w / 2, y), wp(x - w / 2, y - h), wp(x - w / 2, y - h + d), wp(x - w / 2, y + d)];
  const top = [wp(x - w / 2, y - h), wp(x + w / 2, y - h), wp(x + w / 2, y - h + d), wp(x - w / 2, y - h + d)];

  const poly = (pts: { x: number; y: number }[], fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
    ctx.closePath();
    ctx.fill();
  };

  ctx.save();
  poly(right, colors.right);
  poly(left, colors.left);
  poly(top, colors.top);
  ctx.restore();
}

export function drawWarmPlankFloorScreen(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
): void {
  const corners = [
    { x: wx, y: wy },
    { x: wx + ww, y: wy },
    { x: wx + ww, y: wy + wh },
    { x: wx, y: wy + wh },
  ].map((p) => worldToPainted(p, layout));
  const tl = corners[0]!;
  const br = corners[2]!;
  const base = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
  base.addColorStop(0, '#d4a86a');
  base.addColorStop(0.45, '#c9975b');
  base.addColorStop(1, '#b88346');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(corners[0]!.x, corners[0]!.y);
  for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i]!.x, corners[i]!.y);
  ctx.closePath();
  ctx.fill();

  const ppu = layout.pixelsPerUnit;
  const plankH = 0.52;
  for (let row = 0; row < Math.ceil(wh / plankH); row++) {
    const gy = wy + row * plankH;
    const tone = row % 2 === 0 ? '#c9975b' : '#b88346';
    fillWorldPlankBand(ctx, layout, wx, gy, ww, plankH, tone);
    const seamA = worldToPainted({ x: wx, y: gy }, layout);
    const seamB = worldToPainted({ x: wx + ww, y: gy }, layout);
    ctx.strokeStyle = '#7a4f25';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(seamA.x, seamA.y);
    ctx.lineTo(seamB.x, seamB.y);
    ctx.stroke();
    const offset = row % 2 === 0 ? 0 : 0.9;
    ctx.strokeStyle = 'rgba(122, 79, 37, 0.55)';
    ctx.lineWidth = 0.9;
    for (let gx = wx + offset; gx < wx + ww; gx += 1.65) {
      const c = worldToPainted({ x: gx, y: gy }, layout);
      const d = worldToPainted({ x: gx, y: gy + plankH }, layout);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
  }

  const rugs = [
    { x: wx + ww * 0.38, y: wy + wh * 0.42, rx: 1.35, ry: 0.75 },
    { x: wx + ww * 0.62, y: wy + wh * 0.55, rx: 1.1, ry: 0.62 },
  ];
  for (const rug of rugs) {
    const rc = worldToPainted({ x: rug.x, y: rug.y }, layout);
    const grad = ctx.createRadialGradient(rc.x, rc.y, 4, rc.x, rc.y, rug.rx * ppu);
    grad.addColorStop(0, 'rgba(176, 84, 62, 0.48)');
    grad.addColorStop(1, 'rgba(130, 56, 44, 0.12)');
    drawFloorInlayEllipse(ctx, layout, rug.x, rug.y, rug.rx, rug.ry, grad, 'rgba(90, 48, 36, 0.35)');
  }

  ctx.fillStyle = 'rgba(255, 232, 190, 0.22)';
  for (let i = 0; i < 18; i++) {
    const fx = wx + ((i * 3.9) % ww);
    const fy = wy + ((i * 2.3) % wh);
    const p = worldToPainted({ x: fx, y: fy }, layout);
    ctx.fillRect(p.x, p.y, 0.9 * ppu, 0.55 * ppu);
  }
}

function fillWorldPlankBand(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  gy: number,
  ww: number,
  gh: number,
  color: string,
): void {
  const corners = [
    { x: wx, y: gy },
    { x: wx + ww, y: gy },
    { x: wx + ww, y: gy + gh },
    { x: wx, y: gy + gh },
  ].map((p) => worldToPainted(p, layout));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(corners[0]!.x, corners[0]!.y);
  for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i]!.x, corners[i]!.y);
  ctx.closePath();
  ctx.fill();
}

export function drawSoftLightShaftScreen(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  alpha: number,
): void {
  const p0 = worldToPainted({ x: x0, y: y0 }, layout);
  const p1 = worldToPainted({ x: x1, y: y1 }, layout);
  const p0r = worldToPainted({ x: x0 + 0.8, y: y0 }, layout);
  const p0l = worldToPainted({ x: x0 - 0.8, y: y0 }, layout);
  const p1r = worldToPainted({ x: x1 + 2.2, y: y1 }, layout);
  const p1l = worldToPainted({ x: x1 - 2.2, y: y1 }, layout);
  const g = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
  g.addColorStop(0, `rgba(255, 235, 190, ${alpha})`);
  g.addColorStop(0.6, `rgba(255, 220, 160, ${alpha * 0.4})`);
  g.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(p0l.x, p0l.y);
  ctx.lineTo(p0r.x, p0r.y);
  ctx.lineTo(p1r.x, p1r.y);
  ctx.lineTo(p1l.x, p1l.y);
  ctx.closePath();
  ctx.fill();
}

export function hubContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.32,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(40, 28, 20, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 0.04, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Simple extruded box: top at (x,y), extends down-screen in +y (depth) and up in -y (height). */
export function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  colors: { top: string; left: string; right: string },
): void {
  const skew = d * 0.45;
  ctx.save();
  // right face
  ctx.fillStyle = colors.right;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2 + skew, y + d);
  ctx.lineTo(x + w / 2 + skew, y + d - h);
  ctx.lineTo(x + w / 2, y - h);
  ctx.closePath();
  ctx.fill();
  // left face
  ctx.fillStyle = colors.left;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w / 2 - skew, y + d);
  ctx.lineTo(x - w / 2 - skew, y + d - h);
  ctx.lineTo(x - w / 2, y - h);
  ctx.closePath();
  ctx.fill();
  // top
  ctx.fillStyle = colors.top;
  ctx.beginPath();
  ctx.moveTo(x, y - h - 0.02);
  ctx.lineTo(x + w / 2 + skew * 0.5, y - h + d * 0.22);
  ctx.lineTo(x, y - h + d * 0.44);
  ctx.lineTo(x - w / 2 - skew * 0.5, y - h + d * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawWarmPlankFloor(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
): void {
  const base = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
  base.addColorStop(0, '#efe6d4');
  base.addColorStop(0.5, '#e8dcc8');
  base.addColorStop(1, '#e2d4bc');
  ctx.fillStyle = base;
  ctx.fillRect(wx, wy, ww, wh);

  ctx.strokeStyle = 'rgba(180, 150, 110, 0.12)';
  ctx.lineWidth = 0.03;
  for (let row = 0; row < Math.ceil(wh / 0.55); row++) {
    const gy = wy + row * 0.55;
    ctx.beginPath();
    ctx.moveTo(wx, gy);
    ctx.lineTo(wx + ww, gy);
    ctx.stroke();
    const offset = row % 2 === 0 ? 0 : 0.85;
    for (let gx = wx + offset; gx < wx + ww; gx += 1.7) {
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + 0.55);
      ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(255, 248, 230, 0.35)';
  for (let i = 0; i < 18; i++) {
    const fx = wx + ((i * 3.7) % ww);
    const fy = wy + ((i * 2.1) % wh);
    ctx.fillRect(fx, fy, 1.15, 0.75);
  }
}

export function drawCreamFlagstoneFloorScreen(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
): void {
  const corners = [
    { x: wx, y: wy },
    { x: wx + ww, y: wy },
    { x: wx + ww, y: wy + wh },
    { x: wx, y: wy + wh },
  ].map((p) => worldToPainted(p, layout));
  const tl = corners[0]!;
  const bl = corners[3]!;
  const g = ctx.createLinearGradient(tl.x, tl.y, bl.x, bl.y);
  g.addColorStop(0, '#f5f0e8');
  g.addColorStop(1, '#e9e0d2');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(corners[0]!.x, corners[0]!.y);
  for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i]!.x, corners[i]!.y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(160, 140, 115, 0.14)';
  ctx.lineWidth = 1;
  let row = 0;
  for (let gy = wy; gy < wy + wh; gy += 0.95) {
    const offset = row % 2 === 0 ? 0 : 0.6;
    for (let gx = wx + offset; gx < wx + ww; gx += 1.2) {
      const a = worldToPainted({ x: gx, y: gy }, layout);
      const b = worldToPainted({ x: gx + 1.05, y: gy }, layout);
      const c = worldToPainted({ x: gx + 1.05, y: gy + 0.85 }, layout);
      const d = worldToPainted({ x: gx, y: gy + 0.85 }, layout);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.stroke();
    }
    row++;
  }
}

/** Flush floor inlay (dance mosaic, rugs) — no vertical billboard. */
export function drawFloorInlayEllipse(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  rxWorld: number,
  ryWorld: number,
  fill: string | CanvasGradient,
  stroke?: string,
): void {
  const c = worldToPainted({ x: wx, y: wy }, layout);
  const ppu = layout.pixelsPerUnit;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rxWorld * ppu, ryWorld * ppu, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function fillWorldQuad(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string | CanvasGradient,
): void {
  const pts = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ].map((p) => worldToPainted(p, layout));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
  ctx.closePath();
  ctx.fill();
}

export function drawCreamFlagstoneFloor(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
): void {
  const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
  g.addColorStop(0, '#f5f0e8');
  g.addColorStop(1, '#e9e0d2');
  ctx.fillStyle = g;
  ctx.fillRect(wx, wy, ww, wh);

  ctx.strokeStyle = 'rgba(160, 140, 115, 0.14)';
  ctx.lineWidth = 0.025;
  let row = 0;
  for (let gy = wy; gy < wy + wh; gy += 0.95) {
    const offset = row % 2 === 0 ? 0 : 0.6;
    for (let gx = wx + offset; gx < wx + ww; gx += 1.2) {
      ctx.strokeRect(gx, gy, 1.05, 0.85);
    }
    row++;
  }
}

export function drawSoftLightShaft(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  alpha: number,
): void {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, `rgba(255, 235, 190, ${alpha})`);
  g.addColorStop(0.6, `rgba(255, 220, 160, ${alpha * 0.4})`);
  g.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x0 - 0.8, y0);
  ctx.lineTo(x0 + 0.8, y0);
  ctx.lineTo(x1 + 2.2, y1);
  ctx.lineTo(x1 - 2.2, y1);
  ctx.closePath();
  ctx.fill();
}