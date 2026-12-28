import type { AxisInput } from './combat.ts';
import { quantizePointerDirection } from './combat.ts';
import type { Rect } from './ui.ts';

export interface TouchControlsLayout {
  visible: boolean;
  stickCenterX: number;
  stickCenterY: number;
  stickOuterRadius: number;
  stickKnobRadius: number;
  /** Expanded hit target for grabbing the stick. */
  stickHit: Rect;
  attackBtn: Rect;
}

/** DR-182: thumbstick + Attack on touch-first / narrow layouts. */
export function shouldShowTouchControls(canvasW: number, canvasH: number): boolean {
  return canvasH > canvasW || canvasW <= 900;
}

export function computeTouchControlsLayout(
  arena: Rect,
  canvasW: number,
  canvasH: number,
): TouchControlsLayout {
  const hidden: TouchControlsLayout = {
    visible: false,
    stickCenterX: 0,
    stickCenterY: 0,
    stickOuterRadius: 0,
    stickKnobRadius: 0,
    stickHit: { id: 'stick-hit', x: 0, y: 0, w: 0, h: 0 },
    attackBtn: { id: 'touch-attack', x: 0, y: 0, w: 0, h: 0 },
  };
  if (!shouldShowTouchControls(canvasW, canvasH)) return hidden;

  const margin = Math.max(14, Math.min(arena.w, arena.h) * 0.04);
  const stickOuterRadius = Math.max(52, Math.min(70, arena.w * 0.15));
  const stickKnobRadius = Math.max(20, stickOuterRadius * 0.38);
  const attackSize = Math.max(48, Math.min(68, arena.w * 0.14));

  const stickCenterX = arena.x + margin + stickOuterRadius;
  const stickCenterY = arena.y + arena.h - margin - stickOuterRadius;
  const hitPad = 12;
  const stickHit: Rect = {
    id: 'stick-hit',
    x: stickCenterX - stickOuterRadius - hitPad,
    y: stickCenterY - stickOuterRadius - hitPad,
    w: (stickOuterRadius + hitPad) * 2,
    h: (stickOuterRadius + hitPad) * 2,
  };

  const attackBtn: Rect = {
    id: 'touch-attack',
    x: arena.x + arena.w - margin - attackSize,
    y: arena.y + arena.h - margin - attackSize,
    w: attackSize,
    h: attackSize,
  };

  return {
    visible: true,
    stickCenterX,
    stickCenterY,
    stickOuterRadius,
    stickKnobRadius,
    stickHit,
    attackBtn,
  };
}

export function pointInRect(px: number, py: number, rect: Rect): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

export interface ThumbstickVector {
  dx: number;
  dy: number;
  active: boolean;
}

export function thumbstickDeflection(
  pointerX: number,
  pointerY: number,
  centerX: number,
  centerY: number,
  outerRadius: number,
  deadzoneRatio = 0.16,
): ThumbstickVector {
  let dx = pointerX - centerX;
  let dy = pointerY - centerY;
  const len = Math.hypot(dx, dy);
  if (len > outerRadius && len > 0) {
    dx = (dx / len) * outerRadius;
    dy = (dy / len) * outerRadius;
  }
  const mag = Math.hypot(dx, dy) / outerRadius;
  if (mag < deadzoneRatio) return { dx: 0, dy: 0, active: false };
  return { dx, dy, active: true };
}

export function thumbstickToMoveAxis(dx: number, dy: number): AxisInput {
  if (dx === 0 && dy === 0) return { x: 0, y: 0 };
  return quantizePointerDirection(dx, dy);
}

export function splashControlHint(canvasW: number, canvasH: number): string {
  if (shouldShowTouchControls(canvasW, canvasH)) {
    return 'Play — Enter / Space · Move: thumbstick · Attack: button · Pause: P / Esc';
  }
  return 'Play — Enter / Space · Move: WASD / Arrows · Attack: Space / J / Z · Pause: P / Esc';
}