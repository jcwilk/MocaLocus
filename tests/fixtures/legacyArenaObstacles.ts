import type { Rect } from '../../src/types.ts';

/** v0.2.21 and earlier layout — for tests that target specific old wall positions. */
export const LEGACY_ARENA_OBSTACLES: Rect[] = [
  { x: 180, y: 300, w: 52, h: 44 },
  { x: 720, y: 280, w: 48, h: 50 },
  { x: 560, y: 320, w: 44, h: 40 },
  { x: 108, y: 340, w: 36, h: 36 },
  { x: 808, y: 330, w: 36, h: 40 },
];