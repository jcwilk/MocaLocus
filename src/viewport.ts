import { ARENA, type Boss, type Hero } from './types.ts';
import type { HudLayout } from './ui.ts';

export interface ArenaViewport {
  /** Screen pixels of the letterboxed 16:9 world draw area. */
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  /** Uniform world → screen scale (px per logical unit). */
  scale: number;
  viewLeft: number;
  viewTop: number;
  viewW: number;
  viewH: number;
}

export function computeArenaViewport(
  layout: HudLayout,
  state: { hero: Pick<Hero, 'x' | 'y'>; boss: Pick<Boss, 'x' | 'y'> },
): ArenaViewport {
  const a = layout.arena;
  const viewW = ARENA.w;
  const viewH = ARENA.h;
  const scale = Math.min(a.w / viewW, a.h / viewH);
  const drawW = viewW * scale;
  const drawH = viewH * scale;
  const drawX = a.x + (a.w - drawW) / 2;
  const drawY = a.y + (a.h - drawH) / 2;

  const focalX = state.hero.x * 0.52 + state.boss.x * 0.48;
  const focalY = state.hero.y * 0.55 + state.boss.y * 0.45;
  const maxPanX = Math.max(0, viewW - viewW);
  const maxPanY = Math.max(0, viewH - viewH);
  let viewLeft = focalX - viewW / 2;
  let viewTop = focalY - viewH / 2;
  viewLeft = Math.min(maxPanX, Math.max(0, viewLeft));
  viewTop = Math.min(maxPanY, Math.max(0, viewTop));

  return {
    drawX,
    drawY,
    drawW,
    drawH,
    scale,
    viewLeft,
    viewTop,
    viewW,
    viewH,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  vp: ArenaViewport,
): { x: number; y: number } {
  const nx = (wx - vp.viewLeft) / vp.viewW;
  const ny = (wy - vp.viewTop) / vp.viewH;
  return {
    x: vp.drawX + nx * vp.drawW,
    y: vp.drawY + ny * vp.drawH,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  vp: ArenaViewport,
): { x: number; y: number } | null {
  const { drawX, drawY, drawW, drawH, viewLeft, viewTop, viewW, viewH } = vp;
  if (sx < drawX || sy < drawY || sx > drawX + drawW || sy > drawY + drawH) {
    return null;
  }
  const nx = (sx - drawX) / drawW;
  const ny = (sy - drawY) / drawH;
  return {
    x: viewLeft + nx * viewW,
    y: viewTop + ny * viewH,
  };
}