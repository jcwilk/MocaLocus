import type { SpeciesId } from '../game/types.ts';
import { SPECIES } from '../game/species.ts';
import type { GameAssets } from './assets.ts';

export type HubNpcRole =
  | 'innkeeper'
  | 'merchant'
  | 'patron'
  | 'dancer'
  | 'spectator'
  | 'wanderer'
  | 'mascot'
  | 'guard'
  | 'tourist';

const PALETTES: Record<number, { body: string; trim: string; accent: string }> = {
  0: { body: '#6b4a9a', trim: '#c89b3c', accent: '#ffd87a' },
  1: { body: '#3d7a5c', trim: '#8b6914', accent: '#a8e6cf' },
  2: { body: '#8b4513', trim: '#d4a84b', accent: '#ffb347' },
  3: { body: '#4a6fa5', trim: '#e8dcc8', accent: '#87ceeb' },
  4: { body: '#9a3a5a', trim: '#f4e8ce', accent: '#ff9ebb' },
  5: { body: '#5a5a6a', trim: '#c89b3c', accent: '#b8b8d0' },
};

function paletteFor(id: string, species: SpeciesId): (typeof PALETTES)[number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const sp = SPECIES[species];
  const idx = Math.abs(h + sp.label.length) % 6;
  return PALETTES[idx]!;
}

export function drawHubAvatarWorld(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ppu: number,
  time: number,
  opts: {
    id: string;
    species: SpeciesId;
    role: HubNpcRole;
    facing?: number;
    dancing?: boolean;
  },
): void {
  const pal = paletteFor(opts.id, opts.species);
  const bob = Math.sin(time * 5 + x) * (3 / ppu);
  const danceSpin = opts.dancing ? time * 6 : 0;
  const flip = (opts.facing ?? 1) < 0 ? -1 : 1;
  const h = (opts.role === 'mascot' ? 0.55 : 0.78) / 1;
  const w = h * 0.55;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(danceSpin * (opts.dancing ? 0.15 : 0));
  ctx.scale(flip, 1);

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0.05, w * 0.65, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opts.role === 'innkeeper') {
    ctx.fillStyle = '#f8ece0';
    ctx.fillRect(-w * 0.38, -h * 1.12, w * 0.76, h * 0.2);
    ctx.fillStyle = '#c89b6c';
    ctx.fillRect(-w * 0.32, -h * 0.95, w * 0.64, h * 0.1);
    ctx.fillStyle = '#e87858';
    ctx.fillRect(-w * 0.3, -h * 0.82, w * 0.6, h * 0.68);
    ctx.fillStyle = '#fff8f0';
    ctx.beginPath();
    ctx.moveTo(0, -h * 1.18);
    ctx.lineTo(w * 0.32, -h * 1.02);
    ctx.lineTo(0, -h * 0.92);
    ctx.lineTo(-w * 0.32, -h * 1.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(-w * 0.34, -h * 0.55, w * 0.68, h * 0.42);
  } else if (opts.role === 'merchant') {
    ctx.fillStyle = pal.trim;
    ctx.fillRect(-w * 0.5, -h * 0.55, w, h * 0.12);
    ctx.fillStyle = pal.body;
    ctx.fillRect(-w * 0.3, -h * 0.88, w * 0.6, h * 0.7);
  } else if (opts.role === 'mascot') {
    ctx.fillStyle = '#b8e0ff';
    ctx.beginPath();
    ctx.arc(0, -h * 0.55, w * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6ec6ff';
    ctx.beginPath();
    ctx.arc(-w * 0.35, -h * 0.75, w * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w * 0.35, -h * 0.75, w * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (opts.role === 'guard') {
    ctx.fillStyle = '#4a5568';
    ctx.fillRect(-w * 0.35, -h * 0.95, w * 0.7, h * 0.85);
    ctx.fillStyle = '#c89b3c';
    ctx.fillRect(-w * 0.15, -h * 0.7, w * 0.3, h * 0.5);
  } else {
    ctx.fillStyle = pal.body;
    ctx.fillRect(-w * 0.28, -h * 0.88, w * 0.56, h * 0.72);
    if (opts.role === 'dancer') {
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.arc(0, -h * 0.95, w * 0.22, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (opts.role === 'patron' || opts.role === 'wanderer') {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(w * 0.15, -h * 0.65, w * 0.12, h * 0.35);
    }
  }

  ctx.fillStyle = '#f3dcc0';
  ctx.beginPath();
  ctx.arc(0, -h * 0.98, w * 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Full-scale painted sprite for hub NPCs (matches hero height — DR-170). */
export function drawHubCharacterWorld(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ppu: number,
  time: number,
  assets: GameAssets | null,
  opts: {
    id: string;
    species: SpeciesId;
    role: HubNpcRole;
    facing?: number;
    dancing?: boolean;
  },
): void {
  if (!assets) {
    drawHubAvatarWorld(ctx, x, y, ppu, time, opts);
    return;
  }
  const useHero = opts.role === 'innkeeper' || opts.species === 'rainbow_goblin';
  const img = useHero ? assets.spriteHero : assets.spriteCompanion;
  const baseHpx = opts.role === 'mascot' ? 72 : 88;
  const h = baseHpx / ppu;
  const w = (img.width / img.height) * h;
  const bob = Math.sin(time * 5 + x) * (3 / ppu);
  const danceSpin = opts.dancing ? time * 6 : 0;
  const flip = (opts.facing ?? 1) < 0 ? -1 : 1;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y + 0.05, w * 0.52, h * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y + bob);
  ctx.rotate(danceSpin * (opts.dancing ? 0.12 : 0));
  ctx.scale(flip, 1);
  if (!useHero) {
    let hOff = 0;
    for (let i = 0; i < opts.id.length; i++) hOff = (hOff * 31 + opts.id.charCodeAt(i)) | 0;
    const hue = Math.abs(hOff) % 360;
    ctx.filter = `hue-rotate(${hue - 30}deg) saturate(1.08) brightness(1.02)`;
  }
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.filter = 'none';
  ctx.restore();
}

/** Screen-space speech bubble above a painted anchor (DR-168). */
export function drawHubSpeechBubbleScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  text: string,
  maxWidth: number,
  viewW: number,
  _viewH: number,
  safeBottomY: number,
): void {
  ctx.font = '11px "Source Serif 4", Georgia, serif';
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  const lineH = 14;
  const padX = 10;
  const padY = 8;
  const w = Math.min(maxWidth, Math.max(...lines.map((l) => ctx.measureText(l).width), 40) + padX * 2);
  const h = lines.length * lineH + padY * 2;
  const edge = 8;
  let x = sx - w / 2;
  let y = sy - h - 12;
  x = Math.max(edge, Math.min(x, viewW - w - edge));
  y = Math.max(edge, Math.min(y, safeBottomY - h - edge));
  const tailX = Math.max(x + 10, Math.min(sx, x + w - 10));
  ctx.fillStyle = 'rgba(248, 237, 212, 0.96)';
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tailX - 6, y + h);
  ctx.lineTo(tailX, y + h + 8);
  ctx.lineTo(tailX + 6, y + h);
  ctx.fill();
  ctx.fillStyle = '#2c1d14';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const textCx = x + w / 2;
  lines.forEach((l, i) => ctx.fillText(l, textCx, y + padY + i * lineH));
}

export function drawMascotSparkleBurstScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  t: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 8; i++) {
    const a = t * 5 + i * 0.78;
    const r = 14 + Math.sin(a * 1.4) * 6;
    ctx.fillStyle = i % 2 === 0 ? '#ffd87a' : '#ff9ebb';
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * r, sy + Math.sin(a) * r * 0.65 - 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}