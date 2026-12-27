import { MALL_HALL } from '../scenes/mallScene.ts';
import type { InnWorldPaint, PaintedLayout } from './sceneSpace.ts';
import { worldToPainted } from './sceneSpace.ts';
import {
  drawScreenIsoBox,
  drawSoftLightShaftScreen,
  fillWorldQuad,
  hubContactShadowScreen,
} from './hubDrawIso.ts';

/** Upscale Portal Mall arcade — DR-171 storybook marble hall. */
export function drawProceduralMallHub(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  hall: Pick<InnWorldPaint, 'minX' | 'minY' | 'width' | 'height'>,
  t: number,
): void {
  const pad = 5;
  const outer = [
    { x: hall.minX - pad, y: hall.minY - pad },
    { x: hall.minX + hall.width + pad, y: hall.minY - pad },
    { x: hall.minX + hall.width + pad, y: hall.minY + hall.height + pad },
    { x: hall.minX - pad, y: hall.minY + hall.height + pad },
  ].map((p) => worldToPainted(p, layout));
  ctx.fillStyle = '#c4a882';
  ctx.beginPath();
  ctx.moveTo(outer[0]!.x, outer[0]!.y);
  for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i]!.x, outer[i]!.y);
  ctx.closePath();
  ctx.fill();

  const wx = hall.minX + 0.4;
  const wy = hall.minY + 0.4;
  const ww = hall.width - 0.8;
  const wh = hall.height - 0.8;

  fillWorldQuad(ctx, layout, wx, wy - 0.2, ww, 1.1, '#c8a878');
  fillWorldQuad(ctx, layout, wx, wy + 0.75, ww, 0.28, '#a88058');

  for (const col of [wx + 3, wx + ww - 3.2]) {
    fillWorldQuad(ctx, layout, col, wy, 0.45, wh, '#d8e8f0');
    fillWorldQuad(ctx, layout, col + 0.05, wy + 0.5, 0.35, wh - 1, 'rgba(200, 220, 240, 0.5)');
  }

  drawMallSandstonePavers(ctx, layout, wx + 0.35, wy + 1.02, ww - 0.7, wh - 1.05);
  const sx = MALL_HALL.center.x;
  const sy = MALL_HALL.center.y + 1.5;
  fillWorldQuad(ctx, layout, sx - 1.1, sy - 0.55, 2.2, 1.1, '#b89868');
  hubContactShadowScreen(ctx, layout, sx, sy + 0.08, 0.95, 0.32, 0.22);
  const warmWash = ctx.createLinearGradient(0, 0, ww, wh);
  warmWash.addColorStop(0, 'rgba(255, 210, 160, 0.12)');
  warmWash.addColorStop(0.55, 'rgba(120, 70, 45, 0.06)');
  warmWash.addColorStop(1, 'rgba(80, 50, 40, 0.1)');
  fillWorldQuad(ctx, layout, wx + 0.5, wy + 1.0, ww - 1, wh - 1.1, warmWash);
  drawSoftLightShaftScreen(ctx, layout, wx + ww / 2, wy + 0.5, wx + ww / 2, wy + wh, 0.22);
  drawSoftLightShaftScreen(ctx, layout, wx + 6, wy + 0.8, wx + 12, wy + wh - 0.5, 0.12);
  drawSoftLightShaftScreen(ctx, layout, wx + ww - 6, wy + 0.8, wx + ww - 12, wy + wh - 0.5, 0.12);

  drawMallLanternRow(ctx, layout, t, wx + 1.2, wy + 1.1, ww - 2.4);
  drawReturnArch(ctx, layout, t);
  drawBoutiqueWing(ctx, layout, t);
  drawMarketArcade(ctx, layout, t);
  drawExpeditionGate(ctx, layout, t);
  drawCentralFountain(ctx, layout, t);
  drawTradeSealObelisk(ctx, layout, t);
  drawGuardPosts(ctx, layout, t);
  drawArcadeLounge(ctx, layout, t);
  drawHangingPastelBanners(ctx, layout, t);
}

function drawMallSandstonePavers(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  ox: number,
  oy: number,
  w: number,
  h: number,
): void {
  const corners = [
    { x: ox, y: oy },
    { x: ox + w, y: oy },
    { x: ox + w, y: oy + h },
    { x: ox, y: oy + h },
  ].map((p) => worldToPainted(p, layout));
  ctx.fillStyle = '#8a6248';
  ctx.beginPath();
  ctx.moveTo(corners[0]!.x, corners[0]!.y);
  for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i]!.x, corners[i]!.y);
  ctx.closePath();
  ctx.fill();

  const tileH = 0.38;
  const tileW = 0.52;
  for (let row = 0; row < Math.ceil(h / tileH); row++) {
    const gy = oy + row * tileH;
    const toneRow = row % 2 === 0 ? '#c4a070' : '#b89060';
    fillPaverBand(ctx, layout, ox, gy, w, tileH, toneRow);
    const seamA = worldToPainted({ x: ox, y: gy }, layout);
    const seamB = worldToPainted({ x: ox + w, y: gy }, layout);
    ctx.strokeStyle = 'rgba(58, 40, 28, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(seamA.x, seamA.y);
    ctx.lineTo(seamB.x, seamB.y);
    ctx.stroke();
    const offset = row % 2 === 0 ? 0 : tileW * 0.5;
    for (let gx = ox + offset; gx < ox + w; gx += tileW) {
      const c = worldToPainted({ x: gx, y: gy }, layout);
      const d = worldToPainted({ x: gx, y: gy + tileH }, layout);
      ctx.strokeStyle = 'rgba(48, 32, 22, 0.38)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
      const tileTone = ((row + Math.floor(gx / tileW)) % 3) + 1;
      const fill =
        tileTone === 1 ? '#ccb080' : tileTone === 2 ? '#c0a068' : '#b89858';
      const tw = Math.min(tileW * 0.92, ox + w - gx - 0.04);
      if (tw > 0.08) {
        fillPaverBand(ctx, layout, gx + 0.04, gy + 0.03, tw, tileH * 0.88, fill);
      }
    }
  }
}

function fillPaverBand(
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

function drawMallLanternRow(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  t: number,
  ox: number,
  oy: number,
  span: number,
): void {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const lx = ox + (span * (i + 0.5)) / n;
    const sway = Math.sin(t * 2 + i * 0.7) * 0.04;
    hubContactShadowScreen(ctx, layout, lx, oy + 0.15, 0.2, 0.08, 0.18);
    drawScreenIsoBox(ctx, layout, lx + sway - 0.05, oy - 0.42, 0.1, 0.08, 0.12, {
      top: '#5c4030',
      left: '#3c2818',
      right: '#2a1808',
    });
    drawScreenIsoBox(ctx, layout, lx + sway - 0.03, oy - 0.35, 0.06, 0.06, 0.55, {
      top: '#4a3828',
      left: '#2c1d14',
      right: '#1a1008',
    });
    fillWorldQuad(
      ctx,
      layout,
      lx + sway - 0.04,
      oy - 0.28,
      0.08,
      0.14,
      `rgba(255, 220, 160, ${0.35 + Math.sin(t * 3 + i) * 0.08})`,
    );
    const warm = 0.55 + Math.sin(t * 4 + i) * 0.2;
    const lc = worldToPainted({ x: lx, y: oy - 0.15 }, layout);
    const ppu = layout.pixelsPerUnit;
    const g = ctx.createRadialGradient(lc.x, lc.y, 2, lc.x, lc.y, 0.72 * ppu);
    g.addColorStop(0, `rgba(255, 220, 150, ${warm})`);
    g.addColorStop(0.35, `rgba(255, 170, 80, ${warm * 0.55})`);
    g.addColorStop(0.7, `rgba(200, 90, 40, ${warm * 0.2})`);
    g.addColorStop(1, 'rgba(80, 40, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lc.x, lc.y, 0.32 * layout.pixelsPerUnit, 0, Math.PI * 2);
    ctx.fill();
    fillWorldQuad(
      ctx,
      layout,
      lx + sway - 0.08,
      oy - 0.22,
      0.16,
      0.2,
      `rgba(255, 230, 180, ${0.75 + warm * 0.2})`,
    );
  }
}

function drawMarketArcade(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  drawMarketBooth(ctx, layout, t, 28.2, 10.25, 20);
  drawMarketBooth(ctx, layout, t, 30.0, 10.45, 48);
  drawMarketBooth(ctx, layout, t, 15.8, 10.15, 265);
}

function drawReturnArch(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const px = 22;
  const py = 6.5;
  hubContactShadowScreen(ctx, layout, px, py + 1.1, 1.4, 0.32, 0.22);

  drawScreenIsoBox(ctx, layout, px - 1.0, py + 0.9, 0.3, 0.45, 1.0, {
    top: '#e8f4fc',
    left: '#b8d0e0',
    right: '#98b8c8',
  });
  drawScreenIsoBox(ctx, layout, px + 1.0, py + 0.9, 0.3, 0.45, 1.0, {
    top: '#e8f4fc',
    left: '#b8d0e0',
    right: '#98b8c8',
  });

  const ac = worldToPainted({ x: px, y: py + 0.25 }, layout);
  ctx.strokeStyle = '#9ad4c8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ac.x, ac.y, 1.45 * layout.pixelsPerUnit, Math.PI, 0);
  ctx.stroke();
  const pulse = 0.5 + Math.sin(t * 3) * 0.15;
  const portalC = worldToPainted({ x: px, y: py + 0.75 }, layout);
  const g = ctx.createRadialGradient(portalC.x, portalC.y, 6, portalC.x, portalC.y, layout.pixelsPerUnit);
  g.addColorStop(0, `rgba(200, 255, 240, ${pulse})`);
  g.addColorStop(1, 'rgba(160, 220, 255, 0)');
  fillWorldQuad(ctx, layout, px - 0.85, py + 0.35, 1.7, 1.5, g);
}

function drawMarketBooth(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  t: number,
  ox: number,
  oy: number,
  awningHue: number,
): void {
  hubContactShadowScreen(ctx, layout, ox + 0.9, oy + 0.55, 1.35, 0.32, 0.28);
  fillWorldQuad(ctx, layout, ox - 0.06, oy + 0.08, 1.82, 1.08, 'rgba(60, 40, 28, 0.12)');
  drawScreenIsoBox(ctx, layout, ox - 0.08, oy + 0.05, 1.86, 1.05, 0.08, {
    top: '#6b4a32',
    left: '#4a3020',
    right: '#3a2418',
  });
  for (const corner of [
    { x: ox, y: oy - 0.15 },
    { x: ox + 1.65, y: oy - 0.15 },
    { x: ox, y: oy + 1.0 },
    { x: ox + 1.65, y: oy + 1.0 },
  ]) {
    drawScreenIsoBox(ctx, layout, corner.x, corner.y, 0.14, 0.14, 0.92, {
      top: '#e8dcc8',
      left: '#8b5a3c',
      right: '#5c3d28',
    });
  }
  const fold = 0.04 * Math.sin(t * 2 + ox);
  for (let s = 0; s < 6; s++) {
    fillWorldQuad(
      ctx,
      layout,
      ox - 0.05 + s * 0.28,
      oy - 0.98 + fold * s,
      0.3,
      0.52,
      s % 2 === 0 ? `hsl(${awningHue}, 58%, 70%)` : `hsl(${awningHue + 22}, 52%, 56%)`,
    );
    fillWorldQuad(
      ctx,
      layout,
      ox - 0.02 + s * 0.28,
      oy - 0.44,
      0.26,
      0.04,
      `hsla(${awningHue + 8}, 40%, 35%, 0.35)`,
    );
  }
  fillWorldQuad(ctx, layout, ox, oy - 0.98, 1.7, 0.08, '#f8f0ff');
  drawScreenIsoBox(ctx, layout, ox + 0.1, oy + 0.15, 1.55, 0.95, 0.72, {
    top: '#d4aa78',
    left: '#7a5238',
    right: '#5c3d28',
  });
  fillWorldQuad(ctx, layout, ox + 0.22, oy + 0.28, 1.2, 0.06, '#5c3d28');
  fillWorldQuad(ctx, layout, ox + 0.08, oy + 0.12, 1.58, 0.08, '#2c1d14');
  const shimmer = 0.5 + Math.sin(t * 5 + ox) * 0.18;
  for (let j = 0; j < 3; j++) {
    fillWorldQuad(
      ctx,
      layout,
      ox + 0.25 + j * 0.42,
      oy - 0.22,
      0.2,
      0.28,
      `hsla(${200 + j * 35}, 80%, 62%, ${shimmer})`,
    );
    const pc = worldToPainted({ x: ox + 0.35 + j * 0.42, y: oy - 0.08 }, layout);
    ctx.fillStyle = `rgba(255, 255, 220, ${shimmer * 0.85})`;
    ctx.beginPath();
    ctx.arc(pc.x, pc.y, 0.07 * layout.pixelsPerUnit, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoutiqueWing(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  drawMarketBooth(ctx, layout, t, 9.2, 10.35, 300);
  drawMarketBooth(ctx, layout, t, 11.05, 10.55, 330);
}

function drawExpeditionGate(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const px = 34;
  const py = 10.8;
  hubContactShadowScreen(ctx, layout, px, py + 0.5, 1.3, 0.38, 0.28);

  drawScreenIsoBox(ctx, layout, px, py, 2.4, 1.4, 1.05, {
    top: '#5a3878',
    left: '#402060',
    right: '#301848',
  });

  const warn = Math.sin(t * 10) > 0.7 ? 0.85 : 0.4 + Math.sin(t * 4) * 0.15;
  const pg = ctx.createRadialGradient(
    worldToPainted({ x: px, y: py - 0.1 }, layout).x,
    worldToPainted({ x: px, y: py - 0.1 }, layout).y,
    4,
    worldToPainted({ x: px, y: py + 0.2 }, layout).x,
    worldToPainted({ x: px, y: py + 0.2 }, layout).y,
    0.95 * layout.pixelsPerUnit,
  );
  pg.addColorStop(0, `rgba(255, 180, 220, ${warn})`);
  pg.addColorStop(0.6, `rgba(180, 100, 200, ${warn * 0.6})`);
  pg.addColorStop(1, 'rgba(60, 20, 80, 0)');
  fillWorldQuad(ctx, layout, px - 0.9, py - 0.55, 1.8, 1.6, pg);
}

function drawGuardPosts(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  for (const gx of [18.5, 25.5]) {
    hubContactShadowScreen(ctx, layout, gx, 8.2, 0.35, 0.12, 0.22);
    drawScreenIsoBox(ctx, layout, gx, 8.0, 0.55, 0.45, 1.35, {
      top: '#e0e8f0',
      left: '#b0c0d0',
      right: '#90a8b8',
    });
    fillWorldQuad(
      ctx,
      layout,
      gx - 0.35,
      7.55,
      0.7,
      0.12,
      `rgba(220, 240, 255, ${0.4 + Math.sin(t * 2 + gx) * 0.1})`,
    );
  }
}

function drawArcadeLounge(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const cx = MALL_HALL.center.x;
  const cy = 14.8;
  hubContactShadowScreen(ctx, layout, cx, cy + 0.35, 4.5, 0.35, 0.2);
  drawScreenIsoBox(ctx, layout, cx, cy, 9.5, 1.2, 0.35, {
    top: '#f8e8f0',
    left: '#e0c8d8',
    right: '#c8b0c0',
  });
  for (let i = 0; i < 10; i++) {
    const hue = (i * 36 + t * 50) % 360;
    fillWorldQuad(ctx, layout, cx - 4.2 + i * 0.85, cy - 0.55, 0.55, 0.75, `hsla(${hue}, 65%, 72%, 0.8)`);
  }
}

function drawHangingPastelBanners(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const hues = [330, 280, 200, 160];
  for (let i = 0; i < 4; i++) {
    const x = 12 + i * 6.5;
    const sway = Math.sin(t * 1.8 + i) * 0.05;
    const p1 = worldToPainted({ x: x - 0.25, y: 6.1 }, layout);
    const p2 = worldToPainted({ x: x + 0.25, y: 6.1 }, layout);
    const p3 = worldToPainted({ x: x + 0.18 + sway, y: 7.0 }, layout);
    const p4 = worldToPainted({ x: x - 0.18 + sway, y: 7.05 }, layout);
    ctx.fillStyle = `hsla(${hues[i]}, 55%, 82%, 0.9)`;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCentralFountain(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const cx = MALL_HALL.center.x - 3.2;
  const cy = 10.4;
  hubContactShadowScreen(ctx, layout, cx, cy + 0.25, 1.2, 0.28, 0.22);
  drawScreenIsoBox(ctx, layout, cx, cy, 1.85, 1.2, 0.32, {
    top: '#c0a070',
    left: '#a08050',
    right: '#886840',
  });
  const ripple = 0.45 + Math.sin(t * 3) * 0.12;
  const pc = worldToPainted({ x: cx, y: cy - 0.05 }, layout);
  const g = ctx.createRadialGradient(pc.x, pc.y, 2, pc.x, pc.y, 0.55 * layout.pixelsPerUnit);
  g.addColorStop(0, `rgba(160, 230, 255, ${ripple})`);
  g.addColorStop(1, 'rgba(80, 160, 220, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(pc.x, pc.y, 0.5 * layout.pixelsPerUnit, 0, Math.PI * 2);
  ctx.fill();
}

function drawTradeSealObelisk(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const x = MALL_HALL.center.x + 3.4;
  const y = 10.6;
  hubContactShadowScreen(ctx, layout, x, y + 0.35, 0.85, 0.24, 0.32);
  for (const step of [
    { w: 1.18, d: 0.82, h: 0.24, y: 0.42, top: '#b8b0a8', left: '#989088', right: '#787068' },
    { w: 0.88, d: 0.62, h: 0.2, y: 0.3, top: '#c8c0b8', left: '#a8a098', right: '#888078' },
    { w: 0.62, d: 0.48, h: 0.18, y: 0.16, top: '#d8d0c8', left: '#b8b0a8', right: '#989088' },
  ]) {
    drawScreenIsoBox(ctx, layout, x - step.w / 2, y + step.y, step.w, step.d, step.h, {
      top: step.top,
      left: step.left,
      right: step.right,
    });
  }
  drawScreenIsoBox(ctx, layout, x - 0.22, y + 0.02, 0.44, 0.38, 0.88, {
    top: '#c8b078',
    left: '#a89058',
    right: '#887040',
  });
  drawScreenIsoBox(ctx, layout, x - 0.16, y - 0.52, 0.32, 0.28, 0.58, {
    top: '#d4c088',
    left: '#b0a068',
    right: '#908050',
  });
  const ppu = layout.pixelsPerUnit;
  const gleam = 0.55 + Math.sin(t * 5) * 0.25;
  const runeY = y - 0.12;
  ctx.strokeStyle = `rgba(90, 220, 255, ${0.55 + gleam * 0.35})`;
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    const rc = worldToPainted({ x: x + i * 0.11, y: runeY }, layout);
    ctx.beginPath();
    ctx.moveTo(rc.x - 4, rc.y);
    ctx.lineTo(rc.x, rc.y - 0.08 * ppu);
    ctx.lineTo(rc.x + 4, rc.y);
    ctx.lineTo(rc.x, rc.y + 0.08 * ppu);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 220, 120, ${gleam * 0.45})`;
    ctx.beginPath();
    ctx.arc(rc.x, rc.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const obTop = worldToPainted({ x, y: y - 0.52 }, layout);
  const cyanGlow = ctx.createRadialGradient(obTop.x, obTop.y, 2, obTop.x, obTop.y, 0.4 * ppu);
  cyanGlow.addColorStop(0, `rgba(120, 240, 255, ${gleam * 0.5})`);
  cyanGlow.addColorStop(1, 'rgba(40, 80, 120, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.beginPath();
  ctx.arc(obTop.x, obTop.y, 0.38 * ppu, 0, Math.PI * 2);
  ctx.fill();
  const sealC = worldToPainted({ x, y: y - 0.55 }, layout);
  const g = ctx.createRadialGradient(sealC.x, sealC.y, 2, sealC.x, sealC.y, 0.35 * ppu);
  g.addColorStop(0, `rgba(255, 230, 140, ${gleam})`);
  g.addColorStop(0.6, `rgba(200, 160, 80, ${gleam * 0.6})`);
  g.addColorStop(1, 'rgba(80, 60, 40, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sealC.x, sealC.y, 0.32 * ppu, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c1d14';
  ctx.font = `${Math.max(9, ppu * 0.11)}px Cinzel, Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('⚖', sealC.x, sealC.y + 4);
}

export function mallWorldHallBounds() {
  const pad = 1.2;
  return {
    minX: MALL_HALL.minX - pad,
    minY: MALL_HALL.minY - pad,
    maxX: MALL_HALL.maxX + pad,
    maxY: MALL_HALL.maxY + pad,
    width: MALL_HALL.maxX - MALL_HALL.minX + pad * 2,
    height: MALL_HALL.maxY - MALL_HALL.minY + pad * 2,
  };
}