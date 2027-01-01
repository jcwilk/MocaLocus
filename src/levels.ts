import {
  ARENA,
  ARENA_OBSTACLES,
  ARENA_OBSTACLE_PILLARS,
  type Rect,
} from './types.ts';
import { generateCorridor, mergeCells, type GeneratedCorridor } from './levelGen/generate.ts';
import { CORRIDOR_GEN_PARAMS } from './levelGen/params.ts';
import { generateCorridorBreakables } from './levelGen/breakables.ts';

export type LevelId = 'arena' | 'corridors';

export interface LevelBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface LevelPoint {
  x: number;
  y: number;
}

export interface LevelDef {
  id: LevelId;
  /** Feet clamp rectangle (same as the arena walk bounds for scenario 1). */
  walkBounds: LevelBounds;
  /** Floor fill rectangle. */
  floorRect: LevelBounds;
  /** Camera clamp rectangle. */
  cameraRect: LevelBounds;
  /** Companion clamp rectangle. */
  companionInset: { x: number; y: number; maxX: number; maxY: number };
  obstacles: Rect[];
  /** Obstacle rects drawn as round pillars (arena only). */
  pillars: Rect[];
  floorColor: string;
  wallColor: string;
  heroSpawn: LevelPoint;
  companionSpawns: LevelPoint[];
  impSpawns: LevelPoint[];
  bossPresent: boolean;
  /** Corridor levels: the seed and generated layout (boss room and treasures are data only for now). */
  seed?: number;
  generated?: GeneratedCorridor;
  floorRects?: Rect[];
}

const ARENA_WALK: LevelBounds = {
  minX: ARENA.pad,
  maxX: ARENA.w - ARENA.pad,
  minY: ARENA.pad + 60,
  maxY: ARENA.groundY,
};

export const ARENA_LEVEL: LevelDef = {
  id: 'arena',
  walkBounds: ARENA_WALK,
  floorRect: { ...ARENA_WALK },
  cameraRect: {
    minX: ARENA_WALK.minX - 40,
    maxX: ARENA_WALK.maxX + 40,
    minY: ARENA_WALK.minY - 60,
    maxY: ARENA_WALK.maxY + 40,
  },
  companionInset: {
    x: ARENA.pad + 8,
    y: ARENA.pad + 60,
    maxX: ARENA.w - ARENA.pad - 8,
    maxY: ARENA.groundY,
  },
  obstacles: ARENA_OBSTACLES,
  pillars: ARENA_OBSTACLE_PILLARS,
  floorColor: '#8fbf7f',
  wallColor: '#6e6e78',
  heroSpawn: { x: ARENA.w * 0.5, y: ARENA.groundY - 36 },
  companionSpawns: [
    { x: ARENA.w * 0.5, y: ARENA.groundY - 36 + 32 },
    { x: ARENA.w * 0.5 - 48, y: ARENA.groundY - 36 + 6 },
    { x: ARENA.w * 0.5, y: ARENA.groundY - 36 + 64 },
  ],
  impSpawns: [0, 1, 2, 3].map((i) => ({
    x: ARENA.w * 0.28 + (i % 2) * ARENA.w * 0.44,
    y: ARENA.groundY - 70 - Math.floor(i / 2) * 36,
  })),
  bossPresent: true,
};

/** Corridor dungeon cell size (world units). */
export const CORRIDOR_CELL = CORRIDOR_GEN_PARAMS.cellSize;

function cellCenter(col: number, row: number): LevelPoint {
  return { x: (col + 0.5) * CORRIDOR_CELL, y: (row + 0.5) * CORRIDOR_CELL };
}

const corridorCache = new Map<number, LevelDef>();

export function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

export function buildCorridorLevel(seed: number): LevelDef {
  const key = seed >>> 0;
  const cached = corridorCache.get(key);
  if (cached) return cached;
  const gen = generateCorridor(key);
  const w = gen.cols * CORRIDOR_CELL;
  const h = gen.rows * CORRIDOR_CELL;
  const walk: LevelBounds = { minX: 0, maxX: w, minY: 0, maxY: h };
  const start = gen.rooms[gen.startRoom]!;
  const breakables = generateCorridorBreakables(gen);
  const dividers = breakables.filter((o) => o.breakable === 'divider');
  const cavernMap = gen.map.map((row, y) =>
    [...row].map((ch, x) => {
      const px = (x + 0.5) * CORRIDOR_CELL;
      const py = (y + 0.5) * CORRIDOR_CELL;
      return dividers.some((d) => px > d.x && px < d.x + d.w && py > d.y && py < d.y + d.h) ? '.' : ch;
    }).join(''),
  );
  const level: LevelDef = {
    id: 'corridors',
    walkBounds: walk,
    floorRect: walk,
    cameraRect: { minX: -20, maxX: w + 20, minY: -20, maxY: h + 20 },
    companionInset: { x: 0, y: 0, maxX: w, maxY: h },
    obstacles: [...mergeCells(cavernMap, CORRIDOR_CELL, (ch) => ch === '#'), ...breakables],
    pillars: [],
    floorColor: '#b9a58a',
    wallColor: '#4a4458',
    heroSpawn: cellCenter(start.cx, start.cy),
    companionSpawns: [
      cellCenter(start.cx, start.cy + 2),
      cellCenter(start.cx - 2, start.cy),
      cellCenter(start.cx + 2, start.cy + 2),
    ],
    impSpawns: gen.enemySpots.map((s) => cellCenter(s.x, s.y)),
    bossPresent: true,
    seed: key,
    generated: gen,
    floorRects: mergeCells(cavernMap, CORRIDOR_CELL, (ch) => ch !== '#'),
  };
  corridorCache.set(key, level);
  return level;
}

/** Default corridor level (fixed seed) used before a play chooses its own seed. */
export const CORRIDORS_LEVEL: LevelDef = buildCorridorLevel(1);

export function levelById(id: LevelId): LevelDef {
  return id === 'corridors' ? CORRIDORS_LEVEL : ARENA_LEVEL;
}

export function parseLevelId(raw: string | null | undefined): LevelId | null {
  if (raw === 'corridors' || raw === 'arena') return raw;
  return null;
}

let active: LevelDef = ARENA_LEVEL;

/** Movement, companion clamps and camera read the active level; the sim/renderer set it from state. */
export function setActiveLevel(id: LevelId, seed?: number): void {
  active = id === 'corridors' ? buildCorridorLevel(seed ?? CORRIDORS_LEVEL.seed ?? 1) : ARENA_LEVEL;
}

export function setActiveLevelForState(state: { levelId?: LevelId; levelSeed?: number }): void {
  setActiveLevel(state.levelId ?? 'arena', state.levelSeed);
}

export function activeLevel(): LevelDef {
  return active;
}

/** Floor rectangles of the active corridor level. */
export function floorRects(): Rect[] {
  return active.floorRects ?? [];
}
