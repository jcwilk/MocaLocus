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
  /** v0.2.40: companion Hold / Follow order buttons (shown on desktop too). */
  holdBtn: Rect;
  followBtn: Rect;
  /** True when the thumbstick/Attack are shown (touch layout). */
  touchVisible: boolean;
}

export interface TouchUiSignals {
  maxTouchPoints: number;
  coarsePointer: boolean;
  touchEventsAvailable: boolean;
  touchInputObserved: boolean;
}

export const TOUCH_SIGNALS_DESKTOP: TouchUiSignals = {
  maxTouchPoints: 0,
  coarsePointer: false,
  touchEventsAvailable: false,
  touchInputObserved: false,
};

export const TOUCH_SIGNALS_ANDROID: TouchUiSignals = {
  maxTouchPoints: 5,
  coarsePointer: true,
  touchEventsAvailable: true,
  touchInputObserved: false,
};

let touchInputObserved = false;

export function markTouchInputObserved(): void {
  touchInputObserved = true;
}

export function resetTouchInputObservedForTests(): void {
  touchInputObserved = false;
}

export function readTouchUiSignals(): TouchUiSignals {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { ...TOUCH_SIGNALS_DESKTOP, touchInputObserved };
  }
  let coarsePointer = false;
  try {
    coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  } catch {
    coarsePointer = false;
  }
  return {
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    coarsePointer,
    touchEventsAvailable: 'ontouchstart' in window,
    touchInputObserved,
  };
}

export function isDesktopNonTouchViewport(
  canvasW: number,
  canvasH: number,
  signals: TouchUiSignals,
): boolean {
  return (
    canvasW >= 1000 &&
    canvasH <= canvasW &&
    signals.maxTouchPoints === 0 &&
    !signals.coarsePointer &&
    !signals.touchInputObserved
  );
}

/** DR-182: thumbstick + Attack on touch / narrow / portrait viewports. */
export function shouldShowTouchControls(
  canvasW: number,
  canvasH: number,
  signals: TouchUiSignals = readTouchUiSignals(),
): boolean {
  if (isDesktopNonTouchViewport(canvasW, canvasH, signals)) return false;
  return (
    canvasH > canvasW ||
    canvasW <= 900 ||
    signals.maxTouchPoints > 0 ||
    signals.coarsePointer ||
    signals.touchEventsAvailable ||
    signals.touchInputObserved
  );
}

export function computeTouchControlsLayout(
  arena: Rect,
  canvasW: number,
  canvasH: number,
  signals: TouchUiSignals = readTouchUiSignals(),
): TouchControlsLayout {
  const hidden: TouchControlsLayout = {
    visible: false,
    stickCenterX: 0,
    stickCenterY: 0,
    stickOuterRadius: 0,
    stickKnobRadius: 0,
    stickHit: { id: 'stick-hit', x: 0, y: 0, w: 0, h: 0 },
    attackBtn: { id: 'touch-attack', x: 0, y: 0, w: 0, h: 0 },
    holdBtn: { id: 'order-hold', x: 0, y: 0, w: 0, h: 0 },
    followBtn: { id: 'order-follow', x: 0, y: 0, w: 0, h: 0 },
    touchVisible: false,
  };
  if (!shouldShowTouchControls(canvasW, canvasH, signals)) return hidden;

  const isLandscape = canvasW > canvasH;
  const margin = Math.max(10, Math.min(arena.w, arena.h) * (isLandscape ? 0.035 : 0.04));
  let stickOuterRadius = Math.max(
    42,
    Math.min(70, arena.w * (isLandscape ? 0.1 : 0.15)),
  );
  stickOuterRadius = Math.min(stickOuterRadius, arena.h * 0.34, arena.w * 0.13);
  const stickKnobRadius = Math.max(18, stickOuterRadius * 0.38);
  const attackSize = Math.max(48, Math.min(64, arena.w * (isLandscape ? 0.11 : 0.14)));

  const stickCenterX = arena.x + margin + stickOuterRadius;
  const stickCenterY = arena.y + arena.h - margin - stickOuterRadius;
  const hitPad = 10;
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

  const order = orderButtonRects(arena, canvasW, canvasH, attackBtn, margin, true);
  return {
    visible: true,
    holdBtn: order.holdBtn,
    followBtn: order.followBtn,
    touchVisible: true,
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

const SPLASH_SUBTITLE_CHAR_PX = 8.2;

export function maxSplashSubtitleLineWidth(canvasW: number): number {
  return canvasW - 32;
}

export function estimateSplashLineWidthPx(text: string): number {
  return text.length * SPLASH_SUBTITLE_CHAR_PX;
}

export function splashControlHintLines(
  canvasW: number,
  canvasH: number,
  signals: TouchUiSignals = readTouchUiSignals(),
): string[] {
  const touch = shouldShowTouchControls(canvasW, canvasH, signals);
  const lines = touch
    ? ['Enter or Space to play', 'Thumbstick · Attack · Pause P']
    : ['Enter or Space to play', 'WASD · Space/J/Z attack · Pause P'];
  const maxW = maxSplashSubtitleLineWidth(canvasW);
  return lines.map((line) => shrinkLineToWidth(line, maxW));
}

function shrinkLineToWidth(line: string, maxWidthPx: number): string {
  if (estimateSplashLineWidthPx(line) <= maxWidthPx) return line;
  let trimmed = line;
  while (trimmed.length > 8 && estimateSplashLineWidthPx(`${trimmed}…`) > maxWidthPx) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/** @deprecated use splashControlHintLines */
export function splashControlHint(
  canvasW: number,
  canvasH: number,
  signals?: TouchUiSignals,
): string {
  return splashControlHintLines(canvasW, canvasH, signals).join(' ');
}
/**
 * v0.2.40: small Hold / Follow buttons near, but not next to, Attack.
 * Touch: stacked above Attack with a gap. Desktop: bottom-right corner, side by side.
 */
export function orderButtonRects(
  arena: Rect,
  canvasW: number,
  canvasH: number,
  attackBtn: Rect,
  margin: number,
  touch: boolean,
): { holdBtn: Rect; followBtn: Rect } {
  const size = Math.max(40, Math.min(48, Math.min(canvasW, canvasH) * 0.11));
  if (touch) {
    const gap = 22;
    const x = attackBtn.x + attackBtn.w - size;
    const followY = attackBtn.y - gap - size;
    const holdY = followY - 10 - size;
    return {
      holdBtn: { id: 'order-hold', x, y: holdY, w: size, h: size },
      followBtn: { id: 'order-follow', x, y: followY, w: size, h: size },
    };
  }
  const right = arena.x + arena.w - margin;
  const bottom = arena.y + arena.h - margin;
  return {
    followBtn: { id: 'order-follow', x: right - size, y: bottom - size, w: size, h: size },
    holdBtn: { id: 'order-hold', x: right - size * 2 - 10, y: bottom - size, w: size, h: size },
  };
}
