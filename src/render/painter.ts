import type { Entity, SpeciesId } from '../game/types.ts';
import { worldToScreen } from './iso.ts';

const PALETTES: string[][] = [
  ['#7bffb3', '#ff7be5', '#7bc8ff', '#ffd67b'],
  ['#ff9a6c', '#c4ff6c', '#6cc4ff', '#ff6cc4'],
  ['#b388ff', '#69f0ae', '#ff8a80', '#ffd740'],
];

export function speciesPalette(paletteIdx: number): string[] {
  return PALETTES[paletteIdx % PALETTES.length]!;
}

export function drawPainterlyCharacter(
  ctx: CanvasRenderingContext2D,
  e: Entity,
  cam: { x: number; y: number },
  zoom: number,
  paletteIdx: number,
  mutations: string[],
): void {
  const p = worldToScreen(e.pos, cam, zoom);
  const colors = speciesPalette(paletteIdx);
  const scale = zoom * 1.1;

  ctx.save();
  ctx.translate(p.x, p.y - 18 * zoom);
  ctx.rotate(e.facing * 0.15);

  // Warm ink outline shadow
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 6 * zoom;

  drawBody(ctx, e.species, colors, scale, mutations);
  if (e.invuln > 0) {
    ctx.globalAlpha = 0.5 + Math.sin(Date.now() * 0.02) * 0.3;
  }
  ctx.restore();

  // Nameplate
  ctx.fillStyle = 'rgba(20,12,30,0.75)';
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 1;
  const nw = ctx.measureText(e.name).width + 10;
  ctx.fillRect(p.x - nw / 2, p.y - 42 * zoom, nw, 14);
  ctx.strokeRect(p.x - nw / 2, p.y - 42 * zoom, nw, 14);
  ctx.fillStyle = '#f4e4bc';
  ctx.font = `${10 * zoom}px "Source Serif 4", serif`;
  ctx.textAlign = 'center';
  ctx.fillText(e.name, p.x, p.y - 32 * zoom);

  if (e.windup) {
    const r = e.windup.radius * TILE_RADIUS(zoom);
    ctx.strokeStyle = 'rgba(255,60,60,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,40,40,0.25)';
    ctx.fill();
    ctx.fillStyle = '#ff4444';
    ctx.font = `bold ${14 * zoom}px Cinzel, serif`;
    ctx.fillText('WIND-UP!', p.x, p.y - r - 8);
  }
}

function TILE_RADIUS(zoom: number): number {
  return 28 * zoom;
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  species: SpeciesId | undefined,
  colors: string[],
  scale: number,
  mutations: string[],
): void {
  const c0 = colors[0]!;
  const c1 = colors[1]!;
  const ink = '#3d2914';

  ctx.lineWidth = 2.2 * scale;
  ctx.strokeStyle = ink;

  switch (species) {
    case 'goli':
      ctx.fillStyle = '#8a7b6c';
      roundRect(ctx, -14 * scale, -8 * scale, 28 * scale, 32 * scale, 6 * scale);
      ctx.fill();
      ctx.stroke();
      break;
    case 'elemental_elf':
      ctx.fillStyle = '#ff6b2b';
      ctx.beginPath();
      ctx.moveTo(0, -22 * scale);
      ctx.lineTo(12 * scale, 20 * scale);
      ctx.lineTo(-12 * scale, 20 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'material_gnome':
      ctx.fillStyle = '#6b8a4e';
      roundRect(ctx, -10 * scale, -4 * scale, 20 * scale, 22 * scale, 8 * scale);
      ctx.fill();
      ctx.stroke();
      break;
    case 'hibi':
      ctx.fillStyle = c0;
      ctx.beginPath();
      ctx.ellipse(0, 6 * scale, 12 * scale, 16 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    default:
      ctx.fillStyle = c0;
      roundRect(ctx, -11 * scale, -6 * scale, 22 * scale, 26 * scale, 10 * scale);
      ctx.fill();
      ctx.stroke();
  }

  if (mutations.includes('crystal_arm')) {
    ctx.fillStyle = '#b366ff';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(14 * scale, 0);
    ctx.lineTo(22 * scale, -10 * scale);
    ctx.lineTo(18 * scale, 12 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (mutations.includes('fire_touched')) {
    ctx.fillStyle = c1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc((i - 1.5) * 6 * scale, -18 * scale, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawGlowingPortal(
  ctx: CanvasRenderingContext2D,
  pos: { x: number; y: number },
  cam: Vec2,
  zoom: number,
  t: number,
): void {
  const p = worldToScreen(pos, cam, zoom);
  const pulse = 1 + Math.sin(t * 3) * 0.08;
  const grad = ctx.createRadialGradient(p.x, p.y - 20 * zoom, 0, p.x, p.y, 35 * zoom * pulse);
  grad.addColorStop(0, 'rgba(180,120,255,0.95)');
  grad.addColorStop(0.5, 'rgba(80,200,255,0.6)');
  grad.addColorStop(1, 'rgba(255,80,200,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 10 * zoom, 22 * zoom * pulse, 40 * zoom * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8c4ff';
  ctx.lineWidth = 2;
  ctx.stroke();
}

type Vec2 = { x: number; y: number };