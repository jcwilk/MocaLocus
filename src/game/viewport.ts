export const GAME_VERSION = 'v0.10.0';

export interface ViewportMetrics {
  width: number;
  height: number;
  dpr: number;
}

/** Read layout size from visualViewport when available (Android Chrome URL bar). */
export function readViewport(): ViewportMetrics {
  const vv = window.visualViewport;
  const width = Math.max(1, Math.floor(vv?.width ?? window.innerWidth));
  const height = Math.max(1, Math.floor(vv?.height ?? window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  return { width, height, dpr };
}

export function applyCanvasViewport(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
): ViewportMetrics {
  const m = readViewport();
  canvas.style.width = `${m.width}px`;
  canvas.style.height = `${m.height}px`;
  canvas.width = Math.round(m.width * m.dpr);
  canvas.height = Math.round(m.height * m.dpr);
  ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
  return m;
}