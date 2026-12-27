import type { Entity, Gem, ItemPart, MagicItem, Vec2 } from '../game/types.ts';
import type { GameAssets } from './assets.ts';
import { drawProceduralInnHub } from './innProcedural.ts';
import { drawProceduralMallHub } from './mallProcedural.ts';
import { drawImageCover } from './imageFit.ts';
import {
  type InnWorldPaint,
  type PaintedLayout,
  worldToPainted,
} from './sceneSpace.ts';

export interface PickupOrb {
  pos: Vec2;
  kind: 'mana' | 'stamina' | 'loot' | 'part' | 'gem' | 'weapon';
  t: number;
  amount: number;
  label?: string;
  payloadPart?: ItemPart;
  payloadGem?: Gem;
  payloadWeapon?: MagicItem;
}

export interface FxProjectile {
  pos: Vec2;
  vel: Vec2;
  color: string;
  life: number;
  radius: number;
}

export interface FxSlash {
  pos: Vec2;
  angle: number;
  life: number;
  color: string;
}

export function drawFullBleedEnv(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  lanternFlicker = 0,
): void {
  ctx.save();
  if (lanternFlicker > 0) {
    ctx.globalAlpha = 0.97 + Math.sin(lanternFlicker * 7) * 0.02;
    ctx.filter = `brightness(${1 + Math.sin(lanternFlicker * 5.3) * 0.04})`;
  }
  drawImageCover(ctx, img, w, h);
  ctx.restore();
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(20,8,12,0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

export function drawWildsAmbience(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  opts?: { hue?: number; strength?: number },
): void {
  const hue = opts?.hue ?? 145;
  const strength = opts?.strength ?? 0.22;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 18; i++) {
    const px = ((i * 97 + t * 12) % (w + 40)) - 20;
    const py = 80 + (i * 41) % (h - 160);
    const pulse = strength * (0.85 + Math.sin(t * 2 + i) * 0.15);
    const g = ctx.createRadialGradient(px, py, 0, px, py, 22);
    g.addColorStop(0, `hsla(${hue}, 75%, 68%, ${pulse})`);
    g.addColorStop(1, `hsla(${hue + 40}, 60%, 40%, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(px - 24, py - 24, 48, 48);
  }
  const wash = ctx.createLinearGradient(0, 0, w, h);
  wash.addColorStop(0, `hsla(${hue}, 45%, 48%, ${strength * 0.35})`);
  wash.addColorStop(1, `hsla(${hue + 25}, 40%, 30%, ${strength * 0.2})`);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function drawLoreMonolith(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  layout: import('./sceneSpace.ts').PaintedLayout,
  t: number,
): void {
  const p = worldToPainted(pos, layout);
  const ppu = layout.pixelsPerUnit;
  ctx.save();
  const sh = 0.35 + Math.sin(t * 2.5) * 0.08;
  ctx.fillStyle = `rgba(40, 32, 48, ${0.85})`;
  ctx.fillRect(p.x - 0.22 * ppu, p.y - 0.95 * ppu, 0.44 * ppu, 1.1 * ppu);
  ctx.fillStyle = `rgba(120, 90, 160, ${sh})`;
  ctx.font = '9px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('☽', p.x, p.y - 0.35 * ppu);
  ctx.strokeStyle = 'rgba(200, 170, 255, 0.55)';
  ctx.strokeRect(p.x - 0.22 * ppu, p.y - 0.95 * ppu, 0.44 * ppu, 1.1 * ppu);
  ctx.restore();
}

export function drawChaosShrineProp(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  layout: import('./sceneSpace.ts').PaintedLayout,
  t: number,
): void {
  const p = worldToPainted(pos, layout);
  const ppu = layout.pixelsPerUnit;
  const flick = 0.55 + Math.sin(t * 8) * 0.25;
  const g = ctx.createRadialGradient(p.x, p.y - 0.2 * ppu, 2, p.x, p.y - 0.35 * ppu, 0.5 * ppu);
  g.addColorStop(0, `rgba(255, 120, 220, ${flick})`);
  g.addColorStop(1, 'rgba(80, 20, 120, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 0.35 * ppu, 0.45 * ppu, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3060';
  ctx.fillRect(p.x - 0.28 * ppu, p.y - 0.55 * ppu, 0.56 * ppu, 0.35 * ppu);
  ctx.fillStyle = '#6a4080';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 0.75 * ppu);
  ctx.lineTo(p.x + 0.32 * ppu, p.y - 0.15 * ppu);
  ctx.lineTo(p.x - 0.32 * ppu, p.y - 0.15 * ppu);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawPortalParticles(
  ctx: CanvasRenderingContext2D,
  screenPos: Vec2,
  t: number,
  scale = 1,
): void {
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const a = t * 2.2 + i * 0.45;
    const r = 28 * scale + Math.sin(t * 3 + i) * 8;
    const px = screenPos.x + Math.cos(a) * r;
    const py = screenPos.y - 40 * scale + Math.sin(a * 1.3) * r * 0.6;
    ctx.fillStyle = i % 2 ? 'rgba(160,120,255,0.85)' : 'rgba(80,220,255,0.75)';
    ctx.beginPath();
    ctx.arc(px, py, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  const grad = ctx.createRadialGradient(
    screenPos.x,
    screenPos.y - 35 * scale,
    0,
    screenPos.x,
    screenPos.y - 10 * scale,
    55 * scale,
  );
  grad.addColorStop(0, 'rgba(200,140,255,0.5)');
  grad.addColorStop(0.6, 'rgba(60,180,255,0.25)');
  grad.addColorStop(1, 'rgba(255,80,200,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(screenPos.x, screenPos.y - 8 * scale, 38 * scale, 22 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Station ring in inn world space (with applyInnCameraTransform). */
export function drawInnFloorRingWorld(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  pixelsPerUnit: number,
  t: number,
): void {
  const pulse = 1 + Math.sin(t * 4 + pos.x) * 0.06;
  const rx = (34 * pulse) / pixelsPerUnit;
  const ry = (14 * pulse) / pixelsPerUnit;
  const line = 2.5 / pixelsPerUnit;
  ctx.save();
  ctx.strokeStyle = `rgba(228, 192, 104, ${0.55 + Math.sin(t * 3) * 0.15})`;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawInnStationLabelScreen(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  layout: PaintedLayout,
  label: string,
  viewW = 1280,
): void {
  const p = worldToPainted(pos, layout);
  const mobile = viewW < 520;
  const fontPx = mobile ? 13 : 11;
  const boxH = mobile ? 22 : 18;
  ctx.save();
  ctx.font = `${mobile ? 'bold ' : ''}${fontPx}px Cinzel, Georgia, serif`;
  ctx.fillStyle = 'rgba(44, 29, 20, 0.88)';
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = mobile ? 1.5 : 1;
  const tw = ctx.measureText(label).width + (mobile ? 16 : 12);
  const top = p.y - 42;
  ctx.fillRect(p.x - tw / 2, top, tw, boxH);
  ctx.strokeRect(p.x - tw / 2, top, tw, boxH);
  ctx.fillStyle = '#f3e6cb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, p.x, top + boxH / 2);
  ctx.restore();
}

/** Sprite in inn world space (applyInnCameraTransform must be active). */
export function drawSpriteEntityWorld(
  ctx: CanvasRenderingContext2D,
  e: Entity,
  assets: GameAssets,
  pixelsPerUnit: number,
  mutations: string[],
  time: number,
  attackLunge = 0,
): void {
  const img = spriteForEntity(assets, e);
  const isBoss = e.isEnemy && e.maxHp > 100;
  const showMutFx = e.isPlayer || e.id === 'player';
  let baseHpx = isBoss ? 120 : 88;
  if (showMutFx) baseHpx *= mutationSizeScale(mutations);
  const h = baseHpx / pixelsPerUnit;
  const w = (img.width / img.height) * h;
  const bob = e.isEnemy ? (Math.sin(time * 4 + e.pos.x) * 2) / pixelsPerUnit : (Math.sin(time * 5 + e.pos.y) * 3) / pixelsPerUnit;
  const flip = Math.cos(e.facing) < 0 ? -1 : 1;
  const lunge = (attackLunge * 12 * flip) / pixelsPerUnit;

  drawContactShadowWorld(ctx, e.pos.x + lunge * 0.3, e.pos.y, w * 0.55, (isBoss ? 16 : 11) / pixelsPerUnit);

  ctx.save();
  ctx.translate(e.pos.x + lunge, e.pos.y + bob);
  if (isBoss) drawBossAura(ctx, time);
  if (e.invuln > 0) ctx.globalAlpha = 0.55 + Math.sin(time * 24) * 0.25;
  const strongest = showMutFx ? pickStrongestMutation(mutations) : null;
  if (strongest) drawStrongestMutationGlow(ctx, strongest, time, w * pixelsPerUnit, h * pixelsPerUnit);
  ctx.scale(flip, 1);
  if (strongest) ctx.filter = mutationColorFilter(strongest, time);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.filter = 'none';
  ctx.restore();
}

function drawContactShadowWorld(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, w, h / 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawReturnPortalRing(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  layout: PaintedLayout,
  t: number,
): void {
  const p = worldToPainted(pos, layout);
  ctx.save();
  const pulse = 1 + Math.sin(t * 5) * 0.1;
  ctx.strokeStyle = 'rgba(120, 255, 220, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -t * 40;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 48 * pulse, 20 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawPortalParticles(ctx, p, t, 1.1);
  ctx.fillStyle = 'rgba(180, 255, 230, 0.92)';
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Return Portal', p.x, p.y - 28);
  ctx.restore();
}

const BEACON_LABEL = '#f4e4bc';

export function drawChaosBeacon(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  layout: PaintedLayout,
  t: number,
  active: boolean,
): void {
  const p = worldToPainted(pos, layout);
  const pulse = 1 + Math.sin(t * 4) * 0.15;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y - 40, 4, p.x, p.y - 40, 52 * pulse);
  g.addColorStop(0, active ? 'rgba(200, 120, 255, 0.95)' : 'rgba(120, 180, 255, 0.85)');
  g.addColorStop(0.45, 'rgba(80, 40, 140, 0.55)');
  g.addColorStop(1, 'rgba(20, 10, 40, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 40, 50 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 70);
  ctx.lineTo(p.x, p.y - 18);
  ctx.stroke();
  ctx.fillStyle = BEACON_LABEL;
  ctx.font = 'bold 10px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Chaos Beacon', p.x, p.y - 76);
  ctx.restore();
}

export function drawRelicPedestal(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  layout: PaintedLayout,
  t: number,
  collected: boolean,
): void {
  const p = worldToPainted(pos, layout);
  ctx.save();
  ctx.fillStyle = '#3e281b';
  ctx.fillRect(p.x - 22, p.y - 8, 44, 14);
  if (!collected) {
    const bob = Math.sin(t * 3) * 4;
    const g = ctx.createRadialGradient(p.x, p.y - 32 + bob, 2, p.x, p.y - 32 + bob, 28);
    g.addColorStop(0, 'rgba(255, 230, 140, 0.95)');
    g.addColorStop(1, 'rgba(180, 120, 40, 0.2)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 32 + bob, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 192, 104, 0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(244, 228, 188, 0.92)';
  ctx.font = '10px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(collected ? 'Relic recovered' : 'Lost Relic', p.x, p.y - 48);
  ctx.restore();
}

function spriteForEntity(assets: GameAssets, e: Entity): HTMLImageElement {
  if (e.isEnemy) {
    return e.maxHp > 100 ? assets.spriteMiniboss : assets.spriteEnemyPack;
  }
  if (e.species === 'elemental_elf' || e.id === 'npc_ember') {
    return assets.spriteCompanion;
  }
  if (e.isPlayer || e.id === 'player') return assets.spriteHero;
  return assets.spriteCompanion;
}

export function drawSpriteEntity(
  ctx: CanvasRenderingContext2D,
  e: Entity,
  assets: GameAssets,
  layout: PaintedLayout,
  mutations: string[],
  time: number,
  attackLunge = 0,
): void {
  const p = worldToPainted(e.pos, layout);
  const img = spriteForEntity(assets, e);
  const isBoss = e.isEnemy && e.maxHp > 100;
  const showMutFx = e.isPlayer || e.id === 'player';
  let baseH = isBoss ? 120 : 88;
  if (showMutFx) baseH *= mutationSizeScale(mutations);
  const scale = baseH / img.height;
  const w = img.width * scale;
  const h = img.height * scale;
  const bob = e.isEnemy ? Math.sin(time * 4 + e.pos.x) * 2 : Math.sin(time * 5 + e.pos.y) * 3;
  const flip = Math.cos(e.facing) < 0 ? -1 : 1;
  const lunge = attackLunge * 12 * flip;

  drawContactShadow(ctx, p.x + lunge * 0.3, p.y, w * 0.55, isBoss ? 16 : 11);

  ctx.save();
  ctx.translate(p.x + lunge, p.y + bob);
  if (isBoss) drawBossAura(ctx, time);

  if (e.invuln > 0) {
    ctx.globalAlpha = 0.55 + Math.sin(time * 24) * 0.25;
  }

  const strongest = showMutFx ? pickStrongestMutation(mutations) : null;
  if (strongest) drawStrongestMutationGlow(ctx, strongest, time, w, h);

  ctx.scale(flip, 1);
  if (strongest) ctx.filter = mutationColorFilter(strongest, time);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.filter = 'none';

  ctx.restore();

}

/** DR-97: strongest visible mutation only on zoomed-out sprite. */
const MUTATION_STRENGTH: string[] = [
  'crystal_arm',
  'fire_touched',
  'extra_arm',
  'partially_chocolate',
  'rabbit_legs',
];

function pickStrongestMutation(mutations: string[]): string | null {
  for (const id of MUTATION_STRENGTH) {
    if (mutations.includes(id)) return id;
  }
  return mutations[0] ?? null;
}

function mutationSizeScale(mutations: string[]): number {
  const s = pickStrongestMutation(mutations);
  if (s === 'rabbit_legs') return 1.08;
  if (s === 'crystal_arm') return 1.06;
  if (s === 'fire_touched') return 1.05;
  if (s === 'partially_chocolate') return 1.03;
  if (s === 'extra_arm') return 1.04;
  return 1;
}

function mutationColorFilter(strongest: string, t: number): string {
  const pulse = 1 + Math.sin(t * 4) * 0.06;
  switch (strongest) {
    case 'partially_chocolate':
      return `sepia(0.25) saturate(${1.15 * pulse}) brightness(1.04)`;
    case 'fire_touched':
      return `saturate(${1.35 * pulse}) hue-rotate(-12deg) brightness(${1.06 * pulse})`;
    case 'crystal_arm':
      return `saturate(${1.25 * pulse}) hue-rotate(38deg) brightness(1.05)`;
    case 'extra_arm':
      return `saturate(${1.2 * pulse}) hue-rotate(80deg) brightness(1.03)`;
    case 'rabbit_legs':
      return `saturate(${1.18 * pulse}) hue-rotate(-25deg) brightness(1.03)`;
    default:
      return 'none';
  }
}

function drawStrongestMutationGlow(
  ctx: CanvasRenderingContext2D,
  strongest: string,
  t: number,
  w: number,
  h: number,
): void {
  const cy = -h * 0.48;
  const palette: Record<string, [number, number, number]> = {
    crystal_arm: [150, 90, 255],
    fire_touched: [255, 110, 45],
    extra_arm: [90, 200, 120],
    partially_chocolate: [120, 70, 40],
    rabbit_legs: [180, 130, 255],
  };
  const [r, g, b] = palette[strongest] ?? [180, 140, 255];
  const pulse = 0.22 + Math.sin(t * 3.5) * 0.08;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rad = w * 0.72;
  const grad = ctx.createRadialGradient(0, cy, 0, 0, cy, rad);
  grad.addColorStop(0, `rgba(${r},${g},${b},${pulse + 0.15})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${pulse * 0.5})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, cy, rad, rad * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    const a = t * 1.8 + i * 1.05;
    const mx = Math.cos(a) * w * 0.38;
    const my = cy + Math.sin(a * 1.4) * h * 0.2;
    const mote = 1.5 + Math.sin(t * 6 + i) * 0.8;
    ctx.globalAlpha = 0.35 + Math.sin(t * 5 + i) * 0.2;
    ctx.fillStyle = `rgba(${Math.min(255, r + 40)},${g},${b},0.85)`;
    ctx.beginPath();
    ctx.arc(mx, my, mote, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBossAura(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const pulse = 1 + Math.sin(t * 3) * 0.12;
  const g = ctx.createRadialGradient(0, -50, 0, 0, -50, 70 * pulse);
  g.addColorStop(0, 'rgba(180, 60, 255, 0.35)');
  g.addColorStop(1, 'rgba(80, 20, 120, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -50, 70 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawWindupTelegraph(
  ctx: CanvasRenderingContext2D,
  e: Entity,
  layout: PaintedLayout,
  _time: number,
  paused = false,
): void {
  if (!e.windup) return;
  const p = worldToPainted(e.pos, layout);
  const t = 1 - e.windup.timer / e.windup.max;
  const r = (28 + e.windup.radius * 22) * (0.85 + t * 0.25);
  ctx.save();
  const alpha = paused ? 0.95 : 0.75 + Math.sin(Date.now() * 0.012) * 0.15;
  ctx.strokeStyle = `rgba(220, 50, 50, ${alpha})`;
  ctx.lineWidth = paused ? 4 : 3;
  ctx.fillStyle = `rgba(140, 30, 30, ${paused ? 0.45 : 0.28})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 4, r, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!paused) {
    const cast = 0.35 + t * 0.65;
    ctx.strokeStyle = `rgba(255, 200, 80, ${cast})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 28, 14 + t * 6, -Math.PI / 2, -Math.PI / 2 + cast * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPickups(
  ctx: CanvasRenderingContext2D,
  orbs: PickupOrb[],
  layout: PaintedLayout,
  t: number,
): void {
  for (const o of orbs) {
    const p = worldToPainted(o.pos, layout);
    const bob = Math.sin(t * 6 + o.t) * 4;
    const sparkle = 0.65 + Math.sin(t * 8 + o.t * 3) * 0.35;
    const col =
      o.kind === 'mana'
        ? '#48b8ff'
        : o.kind === 'stamina'
          ? '#5ce0b0'
          : o.kind === 'gem'
            ? '#b366ff'
            : o.kind === 'weapon'
              ? '#e4c068'
              : o.kind === 'part'
                ? '#7fd4ff'
                : '#e4c068';
    const g = ctx.createRadialGradient(p.x, p.y + bob - 6, 0, p.x, p.y + bob, 18);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.35, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 12, 0, Math.PI * 2);
    ctx.fill();
    for (let s = 0; s < 4; s++) {
      const a = t * 5 + o.t + s * 1.57;
      ctx.fillStyle = `rgba(255, 248, 220, ${sparkle * 0.9})`;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 16, p.y + bob + Math.sin(a) * 10, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  projectiles: FxProjectile[],
  layout: PaintedLayout,
): void {
  for (const pr of projectiles) {
    const p = worldToPainted(pr.pos, layout);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, pr.radius * 3);
    g.addColorStop(0, pr.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 8, pr.radius * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSlashArcs(
  ctx: CanvasRenderingContext2D,
  slashes: FxSlash[],
  layout: PaintedLayout,
): void {
  for (const s of slashes) {
    const p = worldToPainted(s.pos, layout);
    ctx.save();
    ctx.translate(p.x, p.y - 40);
    ctx.rotate(s.angle);
    ctx.globalAlpha = Math.min(1, s.life * 4);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 36, -0.8, 0.5);
    ctx.stroke();
    ctx.restore();
  }
}

/** DR-90: no viewport dim — aim cursor + optional queued strike ring only. */
export function drawPauseCanvasFx(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  mouseX: number,
  mouseY: number,
  aimWorld: Vec2 | null,
  layout: PaintedLayout,
  hasQueued: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(mouseX, mouseY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(228, 192, 104, 0.95)';
  ctx.strokeStyle = '#2c1d14';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(mouseX, mouseY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (hasQueued && aimWorld) {
    const ap = worldToPainted(aimWorld, layout);
    ctx.strokeStyle = 'rgba(120, 255, 200, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(ap.x, ap.y, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Small pause glyph — DR-90 */
export function drawSmallPauseMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  drawWoodPauseBadge(ctx, x, y);
  ctx.restore();
}

function drawWoodPauseBadge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(44, 29, 20, 0.92)';
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e4c068';
  ctx.fillRect(x - 5, y - 5, 3, 10);
  ctx.fillRect(x + 2, y - 5, 3, 10);
}

/** @deprecated kept for character creation preview until assets ready */
export function drawPainterlyCharacter(): void {}

export function drawGlowingPortal(): void {}

/**
 * Painted inn hub background in world space (ctx must have applyInnCameraTransform active).
 * Image is pinned so INN_HALL.danceCenter sits at the artwork center — same frame as station rings.
 */
export function drawInnHubBackgroundWorld(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  hall: Pick<InnWorldPaint, 'minX' | 'minY' | 'width' | 'height'>,
  t: number,
): void {
  drawProceduralInnHub(ctx, layout, hall, t);
}

export function drawMallHubBackgroundWorld(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  hall: Pick<InnWorldPaint, 'minX' | 'minY' | 'width' | 'height'>,
  t: number,
): void {
  drawProceduralMallHub(ctx, layout, hall, t);
}

/** Screen-space vignette after the world pass. */
export function drawInnViewportVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.15, w / 2, h / 2, h * 0.9);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(20,8,12,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

export function drawWildsSafeArrivalPad(
  ctx: CanvasRenderingContext2D,
  arrival: Vec2,
  layout: PaintedLayout,
  t: number,
  radius: number,
): void {
  const p = worldToPainted(arrival, layout);
  const r = radius * layout.pixelsPerUnit * 0.42;
  ctx.save();
  const pulse = 0.55 + Math.sin(t * 3) * 0.2;
  ctx.strokeStyle = `rgba(120, 255, 200, ${pulse})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = `rgba(80, 220, 180, ${pulse * 0.2})`;
  ctx.fill();
  ctx.restore();
}

export function drawPatrolAggroRing(
  ctx: CanvasRenderingContext2D,
  center: Vec2,
  layout: PaintedLayout,
  radius: number,
  t: number,
): void {
  const p = worldToPainted(center, layout);
  const r = radius * layout.pixelsPerUnit * 0.42;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 120, 80, ${0.25 + Math.sin(t * 2 + center.x) * 0.08})`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawDamageFloats(
  ctx: CanvasRenderingContext2D,
  floats: { x: number; y: number; text: string; life: number }[],
  layout: PaintedLayout,
): void {
  for (const d of floats) {
    const p = worldToPainted({ x: d.x, y: d.y - (1 - d.life) * 0.6 }, layout);
    ctx.save();
    ctx.globalAlpha = Math.min(1, d.life * 1.2);
    ctx.fillStyle = d.text.startsWith('+') ? '#5fd48a' : '#ff6655';
    ctx.font = 'bold 16px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.text, p.x, p.y - 40);
    ctx.restore();
  }
}

export function drawInnFocusHighlight(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  _ppu: number,
  t: number,
): void {
  const pulse = 0.45 + Math.sin(t * 6) * 0.15;
  ctx.save();
  ctx.strokeStyle = `rgba(228, 192, 104, ${pulse})`;
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y - 0.05, 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawInnDanceFloorLabel(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
): void {
  const p = worldToPainted({ x: 22, y: 12 }, layout);
  ctx.fillStyle = 'rgba(44, 29, 20, 0.78)';
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Dance Floor', p.x, p.y - 58);
}

export interface TapRippleFx {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

/** Warm ground tap ripple + destination marker (mobile tap-to-walk). */
export function drawTapRipples(ctx: CanvasRenderingContext2D, ripples: TapRippleFx[]): void {
  for (const r of ripples) {
    const t = 1 - r.life / r.maxLife;
    const alpha = Math.max(0, 0.65 * (1 - t));
    const radius = 8 + t * 28;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 180, 90, ${alpha})`;
    ctx.fillStyle = `rgba(255, 140, 60, ${alpha * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
    if (t < 0.85) {
      ctx.fillStyle = `rgba(228, 192, 104, ${0.9 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawWalkDestinationMarkerWorld(
  ctx: CanvasRenderingContext2D,
  world: Vec2,
  pixelsPerUnit: number,
  t: number,
): void {
  const pulse = 0.85 + Math.sin(t * 6) * 0.15;
  const r = (14 * pulse) / pixelsPerUnit;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 200, 120, ${0.75 * pulse})`;
  ctx.fillStyle = 'rgba(255, 160, 80, 0.22)';
  ctx.lineWidth = 2 / pixelsPerUnit;
  ctx.beginPath();
  ctx.arc(world.x, world.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawWalkDestinationMarker(
  ctx: CanvasRenderingContext2D,
  world: Vec2,
  layout: PaintedLayout,
  t: number,
): void {
  const p = worldToPainted(world, layout);
  const pulse = 0.85 + Math.sin(t * 6) * 0.15;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 200, 120, ${0.75 * pulse})`;
  ctx.fillStyle = 'rgba(255, 160, 80, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 14 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}