import type { Rect } from '../types.ts';
import { CORRIDOR_GEN_PARAMS, type CorridorGenParams } from './params.ts';

export interface GenRoom {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface GenEdge {
  a: number;
  b: number;
  width: number;
  chokepoint: boolean;
  loop: boolean;
}

export interface GeneratedCorridor {
  seed: number;
  cols: number;
  rows: number;
  /** '#' wall, '.' floor. */
  map: string[];
  rooms: GenRoom[];
  edges: GenEdge[];
  startRoom: number;
  bossRoom: number;
  /** Room path steps from the start room. */
  roomSteps: number[];
  bossDepthPercentile: number;
  treasureRooms: number[];
  treasureSpots: { x: number; y: number }[];
  enemyRooms: number[];
  enemySpots: { x: number; y: number }[];
  /** Roaming leader groups: patrol route as room indices (a loop). */
  groups: { route: number[] }[];
  loops: number;
  chokepoints: number;
  attempts: number;
}

/** mulberry32: small deterministic PRNG. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function shuffle<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function placeRooms(rng: () => number, p: CorridorGenParams): GenRoom[] {
  const target = randInt(rng, p.roomCount[0], p.roomCount[1]);
  const rooms: GenRoom[] = [];
  for (let tries = 0; tries < 400 && rooms.length < target; tries++) {
    const w = randInt(rng, p.roomSize[0], p.roomSize[1]);
    const h = randInt(rng, p.roomSize[0], Math.max(p.roomSize[0], p.roomSize[1] - 2));
    const x = randInt(rng, 2, p.mapCols - w - 2);
    const y = randInt(rng, 2, p.mapRows - h - 2);
    const g = p.roomGap;
    const overlaps = rooms.some(
      (r) => x < r.x + r.w + g && x + w + g > r.x && y < r.y + r.h + g && y + h + g > r.y,
    );
    if (overlaps) continue;
    rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
  }
  return rooms;
}

type Grid = string[][];

function carveRoom(g: Grid, r: GenRoom): void {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g[y]![x] = '.';
}

function carveH(g: Grid, x0: number, x1: number, y: number, width: number, rows: number): void {
  const top = Math.max(1, Math.min(rows - 1 - width, y - Math.floor(width / 2)));
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    for (let k = 0; k < width; k++) if (g[top + k]![x] === '#') g[top + k]![x] = '.';
  }
}

function carveV(g: Grid, y0: number, y1: number, x: number, width: number, cols: number): void {
  const left = Math.max(1, Math.min(cols - 1 - width, x - Math.floor(width / 2)));
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
    for (let k = 0; k < width; k++) if (g[y]![left + k] === '#') g[y]![left + k] = '.';
  }
}

function carveCorridor(g: Grid, a: GenRoom, b: GenRoom, width: number, horizontalFirst: boolean, p: CorridorGenParams): void {
  if (horizontalFirst) {
    carveH(g, a.cx, b.cx, a.cy, width, p.mapRows);
    carveV(g, a.cy, b.cy, b.cx, width, p.mapCols);
  } else {
    carveV(g, a.cy, b.cy, a.cx, width, p.mapCols);
    carveH(g, a.cx, b.cx, b.cy, width, p.mapRows);
  }
}

/** Room graph distances (in connections) from a room. */
function roomGraphSteps(n: number, edges: GenEdge[], from: number): number[] {
  const dist = new Array<number>(n).fill(-1);
  dist[from] = 0;
  const q = [from];
  while (q.length) {
    const u = q.shift()!;
    for (const e of edges) {
      const v = e.a === u ? e.b : e.b === u ? e.a : -1;
      if (v >= 0 && dist[v] === -1) {
        dist[v] = dist[u]! + 1;
        q.push(v);
      }
    }
  }
  return dist;
}

/** Walking distance in cells from a point over floor cells. */
function floorDistances(map: string[], sx: number, sy: number): number[][] {
  const rows = map.length;
  const cols = map[0]!.length;
  const d = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
  d[sy]![sx] = 0;
  const q: [number, number][] = [[sx, sy]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i]!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (map[ny]![nx] === '#' || d[ny]![nx] !== -1) continue;
      d[ny]![nx] = d[y]![x]! + 1;
      q.push([nx, ny]);
    }
  }
  return d;
}

export function floorConnected(map: string[]): boolean {
  let total = 0;
  let start: [number, number] | null = null;
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y]!.length; x++) {
      if (map[y]![x] !== '#') {
        total++;
        start ??= [x, y];
      }
    }
  }
  if (!start) return false;
  const d = floorDistances(map, start[0], start[1]);
  let seen = 0;
  for (const row of d) for (const v of row) if (v >= 0) seen++;
  return seen === total;
}

function generateOnce(seed: number, p: CorridorGenParams): GeneratedCorridor | null {
  const rng = makeRng(seed);
  const rooms = placeRooms(rng, p);
  if (rooms.length < p.roomCount[0]) return null;
  const n = rooms.length;

  // Start room: the one nearest the bottom-left corner.
  let startRoom = 0;
  let bestScore = Infinity;
  rooms.forEach((r, i) => {
    const score = r.cx + (p.mapRows - r.cy);
    if (score < bestScore) {
      bestScore = score;
      startRoom = i;
    }
  });

  // Spanning tree: Prim on center distance.
  const inTree = new Set<number>([startRoom]);
  const edges: GenEdge[] = [];
  while (inTree.size < n) {
    let best: { a: number; b: number; d: number } | null = null;
    for (const a of inTree) {
      for (let b = 0; b < n; b++) {
        if (inTree.has(b)) continue;
        const d = Math.hypot(rooms[a]!.cx - rooms[b]!.cx, rooms[a]!.cy - rooms[b]!.cy);
        if (!best || d < best.d) best = { a, b, d };
      }
    }
    if (!best) return null;
    inTree.add(best.b);
    edges.push({ a: best.a, b: best.b, width: 0, chokepoint: false, loop: false });
  }

  // Extra connections for loops: shortest unused pairs.
  const candidates: { a: number; b: number; d: number }[] = [];
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      if (edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) continue;
      candidates.push({ a, b, d: Math.hypot(rooms[a]!.cx - rooms[b]!.cx, rooms[a]!.cy - rooms[b]!.cy) });
    }
  }
  candidates.sort((u, v) => u.d - v.d || u.a - v.a || u.b - v.b);
  const extra = Math.min(candidates.length, p.loopCount + randInt(rng, 0, 1));
  for (let i = 0; i < extra; i++) {
    const c = candidates[i]!;
    edges.push({ a: c.a, b: c.b, width: 0, chokepoint: false, loop: true });
  }

  // Widths: choose chokepoints among edges, prefer edges away from the start room.
  const order = shuffle(rng, edges.map((_, i) => i)).sort((i, j) => {
    const ei = edges[i]!;
    const ej = edges[j]!;
    const si = ei.a === startRoom || ei.b === startRoom ? 1 : 0;
    const sj = ej.a === startRoom || ej.b === startRoom ? 1 : 0;
    return si - sj;
  });
  const chokeTarget = Math.min(edges.length - 1, p.chokepointCount + randInt(rng, 0, 1));
  order.slice(0, chokeTarget).forEach((i) => {
    edges[i]!.chokepoint = true;
  });
  for (const e of edges) {
    if (e.chokepoint) e.width = p.chokepointWidth;
    else if (rng() < p.wideCorridorChance) e.width = randInt(rng, p.wideCorridorWidth[0], p.wideCorridorWidth[1]);
    else e.width = randInt(rng, p.corridorWidth[0], p.corridorWidth[1]);
  }

  const g: Grid = Array.from({ length: p.mapRows }, () => new Array<string>(p.mapCols).fill('#'));
  for (const r of rooms) carveRoom(g, r);
  for (const e of edges) carveCorridor(g, rooms[e.a]!, rooms[e.b]!, e.width, rng() < 0.5, p);
  const map = g.map((row) => row.join(''));
  if (!floorConnected(map)) return null;

  const steps = roomGraphSteps(n, edges, startRoom);
  const dist = floorDistances(map, rooms[startRoom]!.cx, rooms[startRoom]!.cy);
  const walk = rooms.map((r) => dist[r.cy]![r.cx]!);
  const others = rooms.map((_, i) => i).filter((i) => i !== startRoom && walk[i]! >= 0);
  const sorted = [...others].sort((a, b) => walk[a]! - walk[b]! || a - b);
  const pct = (i: number) => (sorted.length <= 1 ? 1 : sorted.indexOf(i) / (sorted.length - 1));
  const deepest = Math.max(...others.map((i) => walk[i]!));
  let band = sorted.filter((i) => {
    const q = pct(i);
    return q >= p.bossDepthBand[0] - 1e-9 && q <= p.bossDepthBand[1] + 1e-9 && walk[i]! < deepest;
  });
  if (band.length === 0) band = sorted.filter((i) => walk[i]! < deepest);
  if (band.length === 0) band = sorted;
  const bossRoom = band[Math.floor(rng() * band.length)]!;

  // Treasures: random rooms other than the start.
  const tCount = randInt(rng, p.treasureCount[0], p.treasureCount[1]);
  const treasureRooms = shuffle(rng, [...others]).slice(0, Math.min(tCount, others.length));
  const treasureSpots = treasureRooms.map((i) => {
    const r = rooms[i]!;
    const ox = randInt(rng, -Math.floor(r.w / 3), Math.floor(r.w / 3));
    const oy = randInt(rng, -Math.floor(r.h / 3), Math.floor(r.h / 3));
    return { x: r.cx + ox, y: r.cy + oy };
  });

  // Enemy clusters: rooms at least enemyMinRoomSteps connections from the start.
  let pool = others.filter((i) => steps[i]! >= p.enemyMinRoomSteps);
  if (pool.length < p.enemyClusters) pool = others;
  const enemyRooms = shuffle(rng, [...pool]).slice(0, Math.min(p.enemyClusters, pool.length));
  const enemySpots: { x: number; y: number }[] = [];
  for (const i of enemyRooms) {
    const r = rooms[i]!;
    for (let k = 0; k < p.enemiesPerCluster; k++) {
      const ox = p.enemiesPerCluster === 1 ? 0 : (k - (p.enemiesPerCluster - 1) / 2) * 2;
      enemySpots.push({ x: r.cx + Math.round(ox), y: r.cy + (k % 2) });
    }
  }

  // Roaming leader groups: each patrols a short loop of rooms away from the start.
  const groupN = randInt(rng, p.groupCount[0], p.groupCount[1]);
  const adj: number[][] = rooms.map(() => []);
  for (const e of edges) {
    adj[e.a]!.push(e.b);
    adj[e.b]!.push(e.a);
  }
  const groupStarts = shuffle(rng, others.filter((i) => steps[i]! >= 1));
  const groups: { route: number[] }[] = [];
  for (let gi = 0; gi < groupN && gi < groupStarts.length; gi++) {
    const start = groupStarts[gi]!;
    const route = [start];
    let cur = start;
    while (route.length < p.groupRouteRooms) {
      const next = adj[cur]!.filter((n) => !route.includes(n) && n !== startRoom);
      const fallback = adj[cur]!.filter((n) => !route.includes(n));
      const choices = next.length ? next : fallback;
      if (!choices.length) break;
      cur = choices[Math.floor(rng() * choices.length)]!;
      route.push(cur);
    }
    groups.push({ route });
  }

  return {
    seed,
    cols: p.mapCols,
    rows: p.mapRows,
    map,
    rooms,
    edges,
    startRoom,
    bossRoom,
    roomSteps: steps,
    bossDepthPercentile: pct(bossRoom),
    treasureRooms,
    treasureSpots,
    enemyRooms,
    enemySpots,
    groups,
    loops: edges.length - n + 1,
    chokepoints: edges.filter((e) => e.chokepoint).length,
    attempts: 0,
  };
}

export function generateCorridor(seed: number, params: CorridorGenParams = CORRIDOR_GEN_PARAMS): GeneratedCorridor {
  let best: GeneratedCorridor | null = null;
  for (let attempt = 0; attempt < params.maxAttempts; attempt++) {
    const sub = (seed + Math.imul(attempt, 0x9e3779b1)) >>> 0;
    const gen = generateOnce(sub, params);
    if (!gen) continue;
    gen.seed = seed >>> 0;
    gen.attempts = attempt + 1;
    if (gen.loops >= params.loopCount && gen.chokepoints >= params.chokepointCount) return gen;
    best ??= gen;
  }
  if (best) return best;
  throw new Error('corridor generation failed for seed ' + seed);
}

/** Merge cells matching a predicate into rectangles (rows, then equal runs vertically). */
export function mergeCells(map: string[], cell: number, want: (ch: string) => boolean): Rect[] {
  const out: Rect[] = [];
  let open = new Map<string, Rect>();
  for (let row = 0; row < map.length; row++) {
    const line = map[row]!;
    const next = new Map<string, Rect>();
    let col = 0;
    while (col < line.length) {
      if (!want(line[col]!)) {
        col++;
        continue;
      }
      const start = col;
      while (col < line.length && want(line[col]!)) col++;
      const key = start + ':' + col;
      const prev = open.get(key);
      if (prev && prev.y + prev.h === row * cell) {
        prev.h += cell;
        next.set(key, prev);
      } else {
        const rect = { x: start * cell, y: row * cell, w: (col - start) * cell, h: cell };
        out.push(rect);
        next.set(key, rect);
      }
    }
    open = next;
  }
  return out;
}
