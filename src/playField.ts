import { ARENA } from './types.ts';

/** Walkable world rectangle (matches `moveBounds` in sim). */
export const PLAY_FIELD_WALK_BOUNDS = {
  minX: ARENA.pad,
  maxX: ARENA.w - ARENA.pad,
  minY: ARENA.pad + 60,
  maxY: ARENA.groundY,
} as const;

/** Below walkable `maxY`: room for feet ellipses / shadows on the lowest tiles. */
export const PLAY_FIELD_GREEN_PAD_BELOW = 22;

/** Flat green fill in world coordinates. */
export const PLAY_FIELD_GREEN_RECT = {
  minX: PLAY_FIELD_WALK_BOUNDS.minX,
  maxX: PLAY_FIELD_WALK_BOUNDS.maxX,
  minY: PLAY_FIELD_WALK_BOUNDS.minY,
  maxY: PLAY_FIELD_WALK_BOUNDS.maxY + PLAY_FIELD_GREEN_PAD_BELOW,
} as const;

export const PLAY_FIELD_FILL_COLOR = '#8fbf7f';

/** Camera framing: play field plus margin (heads / border), not full 960×540. */
export const CAMERA_PLAY_MARGIN = {
  top: 60,
  side: 40,
  bottom: 40,
} as const;

export function cameraWorldRect(): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  w: number;
  h: number;
} {
  const minX = PLAY_FIELD_WALK_BOUNDS.minX - CAMERA_PLAY_MARGIN.side;
  const maxX = PLAY_FIELD_WALK_BOUNDS.maxX + CAMERA_PLAY_MARGIN.side;
  const minY = PLAY_FIELD_WALK_BOUNDS.minY - CAMERA_PLAY_MARGIN.top;
  const maxY = PLAY_FIELD_WALK_BOUNDS.maxY + CAMERA_PLAY_MARGIN.bottom;
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}