import {
  type ActorBody,
  type MoveBounds,
} from './combat.ts';
import type { Rect } from './types.ts';

export const MOVE_HEADING_TICKS_DEFAULT = 10;

export interface HeadingState {
  moveHeadingX: number;
  moveHeadingY: number;
  moveHeadingTicks: number;
}

export function clearMoveHeading(h: HeadingState): void {
  h.moveHeadingX = 0;
  h.moveHeadingY = 0;
  h.moveHeadingTicks = 0;
}

/** Reuse a heading for a few ticks unless blocked, arrived, or the goal moved. */
export function resolveMoveHeading(
  h: HeadingState,
  dx: number,
  dy: number,
  opts: {
    blocked: boolean;
    arrived: boolean;
    goalChanged: boolean;
    intentLen: number;
  },
): { dx: number; dy: number } {
  const mag = Math.hypot(dx, dy);
  if (opts.goalChanged) clearMoveHeading(h);
  if (opts.arrived || opts.blocked || mag < 0.01) {
    clearMoveHeading(h);
    return { dx: 0, dy: 0 };
  }
  if (h.moveHeadingTicks > 0 && Math.hypot(h.moveHeadingX, h.moveHeadingY) > 0.01) {
    const hx = h.moveHeadingX;
    const hy = h.moveHeadingY;
    const hlen = Math.hypot(hx, hy);
    h.moveHeadingTicks -= 1;
    const step = Math.min(opts.intentLen > 0 ? opts.intentLen : mag, mag);
    return { dx: (hx / hlen) * step, dy: (hy / hlen) * step };
  }
  h.moveHeadingX = dx / mag;
  h.moveHeadingY = dy / mag;
  h.moveHeadingTicks = MOVE_HEADING_TICKS_DEFAULT;
  return { dx, dy };
}

function clipAgainstCircle(
  mx: number,
  my: number,
  bodyR: number,
  ox: number,
  oy: number,
  or: number,
  dx: number,
  dy: number,
): { dx: number; dy: number } {
  const nx = mx - ox;
  const ny = my - oy;
  const d = Math.hypot(nx, ny);
  if (d < 1e-5) return { dx, dy };
  const ux = nx / d;
  const uy = ny / d;
  const toward = dx * ux + dy * uy;
  if (toward >= 0) return { dx, dy };
  // Only touching bodies block: movement up to the point of contact is free.
  const gap = Math.max(0, d - bodyR - or);
  if (-toward <= gap) return { dx, dy };
  const cut = toward + gap;
  return { dx: dx - ux * cut, dy: dy - uy * cut };
}

function clipAgainstRect(
  mx: number,
  my: number,
  bodyR: number,
  rect: Rect,
  dx: number,
  dy: number,
): { dx: number; dy: number } {
  const cx = Math.max(rect.x, Math.min(mx, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(my, rect.y + rect.h));
  const nx = mx - cx;
  const ny = my - cy;
  const d = Math.hypot(nx, ny);
  if (d < 1e-5) return { dx, dy };
  const ux = nx / d;
  const uy = ny / d;
  const toward = dx * ux + dy * uy;
  if (toward >= 0) return { dx, dy };
  // Only touching bodies block: movement up to the point of contact is free.
  const gap = Math.max(0, d - bodyR);
  if (-toward <= gap) return { dx, dy };
  const cut = toward + gap;
  return { dx: dx - ux * cut, dy: dy - uy * cut };
}

/**
 * Secret-of-Mana style: only the movement component into a solid is removed; no push-back.
 */
export function tryContactMove(
  x: number,
  y: number,
  dx: number,
  dy: number,
  bodyR: number,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
  selfId: string,
  passThrough: Set<string> = new Set(),
): { x: number; y: number; moved: number; blocked: boolean } {
  const intent = Math.hypot(dx, dy);
  if (intent < 1e-6) {
    return { x, y, moved: 0, blocked: false };
  }

  let remX = dx;
  let remY = dy;
  for (let pass = 0; pass < 3; pass++) {
    for (const o of obstacles) {
      const clipped = clipAgainstRect(x, y, bodyR, o, remX, remY);
      remX = clipped.dx;
      remY = clipped.dy;
    }
    for (const a of actors) {
      if (a.id === selfId || passThrough.has(a.id)) continue;
      const clipped = clipAgainstCircle(x, y, bodyR, a.x, a.y, a.r, remX, remY);
      remX = clipped.dx;
      remY = clipped.dy;
    }
  }

  let tx = x + remX;
  let ty = y + remY;
  tx = Math.min(bounds.maxX - bodyR, Math.max(bounds.minX + bodyR, tx));
  ty = Math.min(bounds.maxY - bodyR, Math.max(bounds.minY + bodyR, ty));

  const moved = Math.hypot(tx - x, ty - y);
  const blocked = moved < intent - 0.08 && intent > 0.05;
  return { x: tx, y: ty, moved, blocked };
}