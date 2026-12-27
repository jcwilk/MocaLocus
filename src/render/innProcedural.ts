import { INN_HALL, INN_INTERACTABLES } from '../scenes/innScene.ts';
import type { InnWorldPaint } from './sceneSpace.ts';

const WALL = '#4a3528';
const WAINSCOT = '#6b4a32';
const FLOOR_A = '#8b6914';
const FLOOR_B = '#7a5c12';
const RUG = '#9a3a2a';

/** Procedural isometric-flavored tavern interior (DR-157) — no flat hub JPEG. */
export function drawProceduralInnHub(
  ctx: CanvasRenderingContext2D,
  hall: Pick<InnWorldPaint, 'minX' | 'minY' | 'width' | 'height'>,
  ppu: number,
  t: number,
): void {
  const pad = 6;
  ctx.fillStyle = '#2c1d14';
  ctx.fillRect(hall.minX - pad, hall.minY - pad, hall.width + pad * 2, hall.height + pad * 2);
  ctx.fillStyle = WALL;
  ctx.fillRect(hall.minX - pad, hall.minY - pad, hall.width + pad * 2, hall.height + pad * 2);

  const wx = hall.minX + 0.5;
  const wy = hall.minY + 0.5;
  const ww = hall.width - 1;
  const wh = hall.height - 1;

  // Outer walls
  ctx.fillStyle = WALL;
  ctx.fillRect(wx - 0.8, wy - 1.1, ww + 1.6, wh + 1.4);
  ctx.fillStyle = WAINSCOT;
  ctx.fillRect(wx - 0.55, wy - 0.85, ww + 1.1, wh + 1.0);

  // Checkered wood floor
  const tile = 1.1;
  for (let gy = wy; gy < wy + wh; gy += tile * 0.55) {
    for (let gx = wx; gx < wx + ww; gx += tile) {
      const cx = Math.floor((gx - wx) / tile);
      const cy = Math.floor((gy - wy) / (tile * 0.55));
      ctx.fillStyle = (cx + cy) % 2 === 0 ? FLOOR_A : FLOOR_B;
      ctx.fillRect(gx, gy, tile, tile * 0.55);
    }
  }

  // Dance floor lit tiles
  const dc = INN_HALL.danceCenter;
  ctx.save();
  ctx.globalAlpha = 0.85 + Math.sin(t * 3) * 0.08;
  for (let i = -2; i <= 2; i++) {
    for (let j = -1; j <= 1; j++) {
      const parity = (i + j + 100) % 2;
      ctx.fillStyle = parity ? '#c89b3c' : '#a67c28';
      ctx.fillRect(dc.x + i * 0.9 - 0.45, dc.y + j * 0.5 - 0.25, 0.9, 0.5);
    }
  }
  ctx.restore();

  // Warm rugs
  ctx.fillStyle = RUG;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(20, 11.5, 2.4, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(26, 13.5, 2, 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  drawBarCounter(ctx, ppu, t);
  drawPortalArch(ctx, t);
  drawSpeciesBooth(ctx, t);
  drawHearth(ctx, t);
  drawArenaRing(ctx, t);
  drawTables(ctx);
  drawLanterns(ctx, t);

  drawMerchantStalls(ctx, t);
  drawRestAlcove(ctx, t);
  drawSpeciesMachine(ctx, t);

  for (const z of INN_INTERACTABLES) {
    drawStationFootprint(ctx, z.pos, z.zone);
  }
}

function drawBarCounter(ctx: CanvasRenderingContext2D, _ppu: number, t: number): void {
  ctx.fillStyle = '#5c3d28';
  ctx.fillRect(16.5, 5.9, 11, 1.35);
  ctx.fillStyle = '#8b5a3c';
  ctx.fillRect(16.6, 5.75, 10.8, 0.35);
  const glow = 0.35 + Math.sin(t * 5) * 0.12;
  const g = ctx.createLinearGradient(16.5, 6, 27.5, 7.5);
  g.addColorStop(0, `rgba(255, 180, 90, ${glow})`);
  g.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(16.5, 6.2, 11, 1.2);
}

function drawPortalArch(ctx: CanvasRenderingContext2D, t: number): void {
  const px = 9.2;
  const py = 8.5;
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  ctx.arc(px + 0.6, py, 1.4, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#2a1848';
  ctx.fillRect(px, py - 0.2, 1.2, 2.6);
  const pulse = 0.5 + Math.sin(t * 4) * 0.2;
  ctx.fillStyle = `rgba(160, 100, 255, ${pulse})`;
  ctx.fillRect(px + 0.15, py + 0.2, 0.9, 2.1);
  ctx.fillStyle = `rgba(255, 210, 80, ${pulse * 0.6})`;
  ctx.fillRect(px + 0.35, py + 0.5, 0.5, 1.5);
}

function drawSpeciesBooth(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#3d2858';
  ctx.fillRect(31.2, 13.2, 2.4, 2.2);
  ctx.strokeStyle = '#b088ff';
  ctx.lineWidth = 0.08;
  ctx.strokeRect(31.3, 13.3, 2.2, 2);
  ctx.fillStyle = `rgba(140, 80, 255, ${0.4 + Math.sin(t * 6) * 0.15})`;
  ctx.beginPath();
  ctx.arc(32.4, 14.2, 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function drawHearth(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#3a2820';
  ctx.fillRect(30.5, 5.5, 3.2, 2.4);
  const fire = 0.65 + Math.sin(t * 8) * 0.2;
  ctx.fillStyle = `rgba(255, 120, 40, ${fire})`;
  ctx.beginPath();
  ctx.arc(32.1, 6.8, 0.7, 0, Math.PI * 2);
  ctx.fill();
}

function drawArenaRing(ctx: CanvasRenderingContext2D, _t: number): void {
  ctx.strokeStyle = 'rgba(200, 155, 60, 0.75)';
  ctx.lineWidth = 0.1;
  ctx.setLineDash([0.25, 0.18]);
  ctx.beginPath();
  ctx.ellipse(12.8, 15.2, 1.6, 1.0, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTables(ctx: CanvasRenderingContext2D): void {
  const spots: { x: number; y: number }[] = [
    { x: 19.5, y: 14.8 },
    { x: 24.5, y: 15.5 },
    { x: 28, y: 11.5 },
  ];
  for (const s of spots) {
    ctx.fillStyle = '#5a3f28';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 0.55, 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(s.x - 0.08, s.y + 0.1, 0.16, 0.35);
  }
}

function drawLanterns(ctx: CanvasRenderingContext2D, t: number): void {
  const lamps = [
    { x: 12, y: 6.5 },
    { x: 22, y: 6.2 },
    { x: 32, y: 6.5 },
    { x: 18, y: 16.8 },
    { x: 28, y: 16.8 },
  ];
  for (const l of lamps) {
    const flick = 0.5 + Math.sin(t * 7 + l.x) * 0.25;
    ctx.fillStyle = `rgba(255, 200, 100, ${flick})`;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 0.35, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 3.5);
    g.addColorStop(0, `rgba(255, 180, 80, ${flick * 0.35})`);
    g.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(l.x - 3.5, l.y - 3.5, 7, 7);
  }
}

function drawMerchantStalls(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#6b4a32';
  ctx.fillRect(18.6, 14.9, 3.2, 1.1);
  ctx.fillRect(21.8, 14.9, 3.2, 1.1);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#c89b3c' : '#8b5a3c';
    ctx.fillRect(19 + i * 1.05, 14.75, 0.55, 1.35);
  }
  ctx.fillStyle = `rgba(255, 200, 120, ${0.25 + Math.sin(t * 5) * 0.08})`;
  ctx.fillRect(19.2, 14.5, 2.8, 0.25);
}

function drawRestAlcove(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#4a3028';
  ctx.fillRect(30.8, 5.35, 2.6, 2.55);
  ctx.fillStyle = '#8b6914';
  ctx.fillRect(31.1, 6.1, 2.0, 1.0);
  const warm = 0.45 + Math.sin(t * 4) * 0.12;
  ctx.fillStyle = `rgba(255, 170, 90, ${warm})`;
  ctx.beginPath();
  ctx.arc(32.0, 6.35, 0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawSpeciesMachine(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#2e2248';
  ctx.fillRect(31.0, 13.0, 2.8, 2.5);
  for (let i = 0; i < 3; i++) {
    const pulse = 0.35 + Math.sin(t * 6 + i) * 0.15;
    ctx.fillStyle = `rgba(120, 200, 255, ${pulse})`;
    ctx.fillRect(31.25 + i * 0.75, 13.35, 0.45, 1.8);
  }
}

function drawStationFootprint(
  ctx: CanvasRenderingContext2D,
  pos: { x: number; y: number },
  zone: string,
): void {
  if (zone === 'portal' || zone === 'dance') return;
  ctx.fillStyle = 'rgba(200, 155, 60, 0.22)';
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 0.22, 0, Math.PI * 2);
  ctx.fill();
}