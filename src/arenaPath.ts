import { trySlideMove, type ActorBody, type MoveBounds } from './combat.ts';
import { PLAY_SURFACE_BOTTOM, PLAY_SURFACE_TOP } from './bossVisual.ts';
import { ARENA, type Rect } from './types.ts';
import { activeLevel } from './levels.ts';

export const PATH_CELL = 11;

export interface WalkSpec {
  bodyR: number;
  bounds: MoveBounds;
}

export function bossWalkSpec(bodyR: number): WalkSpec {
  const level = activeLevel();
  if (level.id !== 'arena') return { bodyR, bounds: { ...level.walkBounds } };
  const padX = ARENA.pad + 10 + bodyR;
  return {
    bodyR,
    bounds: {
      minX: padX,
      maxX: ARENA.w - padX,
      minY: PLAY_SURFACE_TOP + bodyR + 6,
      maxY: PLAY_SURFACE_BOTTOM - 4,
    },
  };
}

export function impWalkSpec(bodyR: number, bounds: MoveBounds): WalkSpec {
  return { bodyR, bounds };
}

type Grid = {
  cols: number;
  rows: number;
  minX: number;
  minY: number;
  walkable: Uint8Array;
};

const gridCache = new Map<string, Grid>();

function gridKey(spec: WalkSpec, obstacles: Rect[]): string {
  const b = spec.bounds;
  let obs = '';
  for (const o of obstacles) {
    obs += `${o.x},${o.y},${o.w},${o.h};`;
  }
  return `${spec.bodyR}:${b.minX},${b.minY},${b.maxX},${b.maxY}|${obs}`;
}

function buildGrid(obstacles: Rect[], spec: WalkSpec): Grid {
  const b = spec.bounds;
  const cols = Math.max(1, Math.ceil((b.maxX - b.minX) / PATH_CELL));
  const rows = Math.max(1, Math.ceil((b.maxY - b.minY) / PATH_CELL));
  const walkable = new Uint8Array(cols * rows);
  const r = spec.bodyR;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = b.minX + (col + 0.5) * PATH_CELL;
      const y = b.minY + (row + 0.5) * PATH_CELL;
      let ok = x - r >= b.minX && x + r <= b.maxX && y - r >= b.minY && y + r <= b.maxY;
      if (ok) {
        for (const o of obstacles) {
          if (circleRectOverlap(x, y, r, o)) {
            ok = false;
            break;
          }
        }
      }
      walkable[row * cols + col] = ok ? 1 : 0;
    }
  }
  return { cols, rows, minX: b.minX, minY: b.minY, walkable };
}

function getGrid(obstacles: Rect[], spec: WalkSpec): Grid {
  const key = gridKey(spec, obstacles);
  let g = gridCache.get(key);
  if (!g) {
    g = buildGrid(obstacles, spec);
    gridCache.set(key, g);
  }
  return g;
}

function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

function worldToCell(x: number, y: number, g: Grid): { col: number; row: number } {
  const col = Math.max(0, Math.min(g.cols - 1, Math.floor((x - g.minX) / PATH_CELL)));
  const row = Math.max(0, Math.min(g.rows - 1, Math.floor((y - g.minY) / PATH_CELL)));
  return { col, row };
}

function cellToWorld(col: number, row: number, g: Grid): { x: number; y: number } {
  return {
    x: g.minX + (col + 0.5) * PATH_CELL,
    y: g.minY + (row + 0.5) * PATH_CELL,
  };
}

function idx(col: number, row: number, g: Grid): number {
  return row * g.cols + col;
}

function nearestWalkable(col: number, row: number, g: Grid): { col: number; row: number } | null {
  if (g.walkable[idx(col, row, g)]) return { col, row };
  for (let r = 1; r < 18; r++) {
    for (let dr = -r; dr <= r; dr++) {
      for (let dc = -r; dc <= r; dc++) {
        if (Math.abs(dc) !== r && Math.abs(dr) !== r) continue;
        const c = col + dc;
        const rw = row + dr;
        if (c < 0 || rw < 0 || c >= g.cols || rw >= g.rows) continue;
        if (g.walkable[idx(c, rw, g)]) return { col: c, row: rw };
      }
    }
  }
  return null;
}

export interface SlamWaitHint {
  heroX: number;
  heroY: number;
  slamAnchorY: number;
  slamRadius: number;
}

function aStar(
  g: Grid,
  start: { col: number; row: number },
  goal: { col: number; row: number },
): { col: number; row: number }[] | null {
  const startI = idx(start.col, start.row, g);
  const goalI = idx(goal.col, goal.row, g);
  if (!g.walkable[startI] || !g.walkable[goalI]) return null;
  const n = g.cols * g.rows;
  const cameFrom = new Int32Array(n);
  cameFrom.fill(-1);
  const gScore = new Float32Array(n);
  gScore.fill(Infinity);
  const fScore = new Float32Array(n);
  fScore.fill(Infinity);
  const open = new MinHeap(n);
  const closed = new Uint8Array(n);
  const h0 = heuristic(start, goal);
  gScore[startI] = 0;
  fScore[startI] = h0;
  open.push(startI, fScore[startI]);
  const neighbors = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  while (open.size > 0) {
    const current = open.pop()!;
    if (current === goalI) {
      const path: { col: number; row: number }[] = [];
      let c = current;
      while (c !== -1) {
        path.push({ col: c % g.cols, row: Math.floor(c / g.cols) });
        c = cameFrom[c]!;
      }
      path.reverse();
      return path;
    }
    if (closed[current]) continue;
    closed[current] = 1;
    const col = current % g.cols;
    const row = Math.floor(current / g.cols);
    for (const [dc, dr] of neighbors) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const ni = idx(nc, nr, g);
      if (!g.walkable[ni] || closed[ni]) continue;
      const step = dc !== 0 && dr !== 0 ? 1.4142135 : 1;
      const tent = gScore[current]! + step;
      if (tent < gScore[ni]!) {
        cameFrom[ni] = current;
        gScore[ni] = tent;
        fScore[ni] = tent + heuristic({ col: nc, row: nr }, goal);
        open.push(ni, fScore[ni]!);
      }
    }
  }
  return null;
}

function heuristic(a: { col: number; row: number }, b: { col: number; row: number }): number {
  const dx = Math.abs(a.col - b.col);
  const dy = Math.abs(a.row - b.row);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  constructor(_cap: number) {}
  get size(): number {
    return this.ids.length;
  }
  push(id: number, key: number): void {
    this.ids.push(id);
    this.keys.push(key);
    this.bubbleUp(this.ids.length - 1);
  }
  pop(): number {
    const id = this.ids[0]!;
    const last = this.ids.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = last;
      this.keys[0] = lastKey;
      this.sinkDown(0);
    }
    return id;
  }
  private bubbleUp(i: number): void {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p]! <= this.keys[i]!) break;
      this.swap(p, i);
      i = p;
    }
  }
  private sinkDown(i: number): void {
    const n = this.ids.length;
    while (true) {
      let s = i;
      const l = i * 2 + 1;
      const r = l + 1;
      if (l < n && this.keys[l]! < this.keys[s]!) s = l;
      if (r < n && this.keys[r]! < this.keys[s]!) s = r;
      if (s === i) break;
      this.swap(i, s);
      i = s;
    }
  }
  private swap(a: number, b: number): void {
    const ti = this.ids[a]!;
    this.ids[a] = this.ids[b]!;
    this.ids[b] = ti;
    const tk = this.keys[a]!;
    this.keys[a] = this.keys[b]!;
    this.keys[b] = tk;
  }
}

function pickGoalCell(
  g: Grid,
  goalX: number,
  goalY: number,
  slam?: SlamWaitHint,
): { col: number; row: number } | null {
  const ideal = worldToCell(goalX, goalY, g);
  if (g.walkable[idx(ideal.col, ideal.row, g)]) return ideal;
  let best: { col: number; row: number } | null = null;
  let bestScore = Infinity;
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      if (!g.walkable[idx(col, row, g)]) continue;
      const w = cellToWorld(col, row, g);
      let score = Math.hypot(w.x - goalX, w.y - goalY);
      if (slam) {
        const sd = Math.hypot(
          w.x - slam.heroX,
          w.y + slam.slamAnchorY - slam.heroY,
        );
        if (sd <= slam.slamRadius) score -= 28;
      }
      if (score < bestScore) {
        bestScore = score;
        best = { col, row };
      }
    }
  }
  return best;
}

export function planArenaPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  obstacles: Rect[],
  spec: WalkSpec,
  slam?: SlamWaitHint,
): { x: number; y: number }[] {
  const g = getGrid(obstacles, spec);
  const startCell = worldToCell(startX, startY, g);
  const startOk = nearestWalkable(startCell.col, startCell.row, g);
  if (!startOk) return [{ x: startX, y: startY }];
  const goalCell = pickGoalCell(g, goalX, goalY, slam);
  if (!goalCell) return [{ x: goalX, y: goalY }];
  const cells = aStar(g, startOk, goalCell);
  if (!cells || cells.length < 2) return [{ x: goalX, y: goalY }];
  const points: { x: number; y: number }[] = [];
  for (let i = 1; i < cells.length; i++) {
    points.push(cellToWorld(cells[i]!.col, cells[i]!.row, g));
  }
  return points;
}

function segmentBlocked(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bodyR: number,
  obstacles: Rect[],
): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / (bodyR * 0.5)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    for (const o of obstacles) {
      if (circleRectOverlap(px, py, bodyR - 0.5, o)) return true;
    }
  }
  return false;
}

export function pathLookahead(
  x: number,
  y: number,
  path: { x: number; y: number }[],
  fromIndex: number,
  bodyR: number,
  obstacles: Rect[],
): number {
  let best = Math.min(fromIndex, path.length - 1);
  for (let i = path.length - 1; i >= fromIndex; i--) {
    const p = path[i]!;
    if (!segmentBlocked(x, y, p.x, p.y, bodyR, obstacles)) {
      best = i;
      break;
    }
  }
  return best;
}

export function pathRemainingLength(
  x: number,
  y: number,
  path: { x: number; y: number }[],
  fromIndex: number,
): number {
  if (path.length === 0) return 0;
  let sum = Math.hypot(path[fromIndex]!.x - x, path[fromIndex]!.y - y);
  for (let i = fromIndex; i < path.length - 1; i++) {
    sum += Math.hypot(
      path[i + 1]!.x - path[i]!.x,
      path[i + 1]!.y - path[i]!.y,
    );
  }
  return sum;
}

export function slideToward(
  x: number,
  y: number,
  tx: number,
  ty: number,
  speed: number,
  bodyR: number,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
  selfId: string,
): { x: number; y: number; moved: number } {
  const dx = tx - x;
  const dy = ty - y;
  const mag = Math.hypot(dx, dy);
  if (mag < 0.01) return { x, y, moved: 0 };
  const step = Math.min(speed, mag);
  const landed = trySlideMove(
    x,
    y,
    (dx / mag) * step,
    (dy / mag) * step,
    bodyR,
    obstacles,
    actors,
    bounds,
    selfId,
  );
  return {
    x: landed.x,
    y: landed.y,
    moved: Math.hypot(landed.x - x, landed.y - y),
  };
}