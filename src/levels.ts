import {
  ARENA,
  ARENA_OBSTACLES,
  ARENA_OBSTACLE_PILLARS,
  type Rect,
} from './types.ts';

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

/** Corridor dungeon, one character per 20-unit cell. '#' = wall, '.' = floor. */
export const CORRIDOR_CELL = 20;
export const CORRIDOR_MAP: string[] = [
  '############################################################',
  '############################################################',
  '############################################################',
  '##............################################............##',
  '##............################################............##',
  '##........................................................##',
  '##........................................................##',
  '##........................................................##',
  '##........................................................##',
  '##........................................................##',
  '##............##############...###############............##',
  '##............##############...###############............##',
  '##............##############...###############............##',
  '##............##############...###############............##',
  '##............##############...###############............##',
  '######..####################...#####################..######',
  '######..####################...#####################..######',
  '######..################............################..######',
  '######..################............################..######',
  '######..################............################..######',
  '######..............................################..######',
  '######........................................######..######',
  '######........................................######..######',
  '######..###########...##......................######..######',
  '######..###########...##............######....######..######',
  '######..###########...##............######....######..######',
  '######..###########...##............######....######..######',
  '######..###########...##............######....######..######',
  '######..###########...##............######....######..######',
  '######..##########.....######..###########....######..######',
  '######..##########.....######..###########....######..######',
  '######..##########.....######..###########....######..######',
  '##............####.....######..###########................##',
  '##............####.....######..###########................##',
  '##............####.....######..###########................##',
  '##............####.....######..###########................##',
  '##............####.....######..###########................##',
  '##.............................###########................##',
  '##.............................###########................##',
  '##.....................###################................##',
  '##.....................###################................##',
  '##.....................###################................##',
  '############################################################',
  '############################################################'
];

function cellCenter(col: number, row: number): LevelPoint {
  return { x: (col + 0.5) * CORRIDOR_CELL, y: (row + 0.5) * CORRIDOR_CELL };
}

/** Merge wall cells into as few rectangles as possible (rows, then equal runs vertically). */
function wallRects(map: string[]): Rect[] {
  const runs: { x: number; y: number; w: number; h: number }[] = [];
  const open = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (let row = 0; row < map.length; row++) {
    const line = map[row]!;
    const next = new Map<string, { x: number; y: number; w: number; h: number }>();
    let col = 0;
    while (col < line.length) {
      if (line[col] !== '#') {
        col++;
        continue;
      }
      const start = col;
      while (col < line.length && line[col] === '#') col++;
      const key = start + ':' + col;
      const prev = open.get(key);
      if (prev && prev.y + prev.h === row * CORRIDOR_CELL) {
        prev.h += CORRIDOR_CELL;
        next.set(key, prev);
      } else {
        const rect = { x: start * CORRIDOR_CELL, y: row * CORRIDOR_CELL, w: (col - start) * CORRIDOR_CELL, h: CORRIDOR_CELL };
        runs.push(rect);
        next.set(key, rect);
      }
    }
    open.clear();
    for (const [k, v] of next) open.set(k, v);
  }
  return runs;
}

function buildCorridors(): LevelDef {
  const cols = CORRIDOR_MAP[0]!.length;
  const rows = CORRIDOR_MAP.length;
  const w = cols * CORRIDOR_CELL;
  const h = rows * CORRIDOR_CELL;
  const walk: LevelBounds = { minX: 0, maxX: w, minY: 0, maxY: h };
  return {
    id: 'corridors',
    walkBounds: walk,
    floorRect: walk,
    cameraRect: { minX: -20, maxX: w + 20, minY: -20, maxY: h + 20 },
    companionInset: { x: 0, y: 0, maxX: w, maxY: h },
    obstacles: wallRects(CORRIDOR_MAP),
    pillars: [],
    floorColor: '#b9a58a',
    wallColor: '#4a4458',
    // Start room (bottom-left).
    heroSpawn: cellCenter(7, 36),
    companionSpawns: [cellCenter(7, 38), cellCenter(5, 36), cellCenter(9, 38)],
    // Clusters: one small enemy in the center room, one in the top-right room, one in the bottom-right room.
    impSpawns: [
      cellCenter(28, 21),
      cellCenter(50, 7),
      cellCenter(50, 35),
    ],
    bossPresent: false,
  };
}

export const CORRIDORS_LEVEL: LevelDef = buildCorridors();

export const LEVELS: Record<LevelId, LevelDef> = {
  arena: ARENA_LEVEL,
  corridors: CORRIDORS_LEVEL,
};

export function levelById(id: LevelId): LevelDef {
  return LEVELS[id] ?? ARENA_LEVEL;
}

export function parseLevelId(raw: string | null | undefined): LevelId | null {
  if (raw === 'corridors' || raw === 'arena') return raw;
  return null;
}

let active: LevelDef = ARENA_LEVEL;

/** Movement, companion clamps and camera read the active level; the sim/renderer set it from state.levelId. */
export function setActiveLevel(id: LevelId): void {
  active = levelById(id);
}

export function activeLevel(): LevelDef {
  return active;
}

/** Floor cells as merged rectangles, for drawing the corridor floor. */
export function floorRects(map: string[] = CORRIDOR_MAP): Rect[] {
  const out: Rect[] = [];
  const open = new Map<string, Rect>();
  for (let row = 0; row < map.length; row++) {
    const line = map[row]!;
    const next = new Map<string, Rect>();
    let col = 0;
    while (col < line.length) {
      if (line[col] === '#') {
        col++;
        continue;
      }
      const start = col;
      while (col < line.length && line[col] !== '#') col++;
      const key = start + ':' + col;
      const prev = open.get(key);
      if (prev && prev.y + prev.h === row * CORRIDOR_CELL) {
        prev.h += CORRIDOR_CELL;
        next.set(key, prev);
      } else {
        const rect = { x: start * CORRIDOR_CELL, y: row * CORRIDOR_CELL, w: (col - start) * CORRIDOR_CELL, h: CORRIDOR_CELL };
        out.push(rect);
        next.set(key, rect);
      }
    }
    open.clear();
    for (const [k, v] of next) open.set(k, v);
  }
  return out;
}
