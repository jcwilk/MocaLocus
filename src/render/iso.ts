import type { Vec2 } from '../game/types.ts';

export const TILE_W = 48;
export const TILE_H = 24;

export function worldToScreen(pos: Vec2, cam: Vec2, zoom: number): Vec2 {
  const sx = (pos.x - pos.y) * (TILE_W / 2) * zoom + cam.x;
  const sy = (pos.x + pos.y) * (TILE_H / 2) * zoom + cam.y;
  return { x: sx, y: sy };
}

export function screenToWorld(sx: number, sy: number, cam: Vec2, zoom: number): Vec2 {
  const rx = (sx - cam.x) / zoom;
  const ry = (sy - cam.y) / zoom;
  const x = (rx / (TILE_W / 2) + ry / (TILE_H / 2)) / 2;
  const y = (ry / (TILE_H / 2) - rx / (TILE_W / 2)) / 2;
  return { x, y };
}

export function drawIsoTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  cam: Vec2,
  zoom: number,
  fill: string,
  stroke?: string,
): void {
  const p = worldToScreen({ x: gx, y: gy }, cam, zoom);
  const hw = (TILE_W / 2) * zoom;
  const hh = (TILE_H / 2) * zoom;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + hw, p.y + hh);
  ctx.lineTo(p.x, p.y + hh * 2);
  ctx.lineTo(p.x - hw, p.y + hh);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5 * zoom;
    ctx.stroke();
  }
}

export function depthSortKey(pos: Vec2): number {
  return pos.x + pos.y;
}