import type { Rect } from '../types.ts';
import { CORRIDOR_GEN_PARAMS, type CorridorGenParams } from './params.ts';

export interface GenRoom {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** Large irregular cavern: floor cells relative to this room's bounding box. */
  cavern?: string[];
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

function randRange(rng: () => number, lo: number, hi: number): number {
  return lo + rng() * (hi - lo);
}

/** Grow an irregular, connected, open cave from its center. */
function cavernShape(rng: () => number, target: number): { w: number; h: number; rows: string[] } {
  const aspect = randRange(rng, 1.05, 1.55);
  const horizontal = rng() < 0.75;
  const phase = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;
  // Build a generous candidate and select the cells closest in deformed ellipse distance.
  const rx = Math.ceil(Math.sqrt(target * aspect / Math.PI) * 1.45) + 2;
  const ry = Math.ceil(Math.sqrt(target / aspect / Math.PI) * 1.45) + 2;
  const W = horizontal ? rx : ry;
  const H = horizontal ? ry : rx;
  const cells: { x: number; y: number; d: number }[] = [];
  for (let y = -H; y <= H; y++) {
    for (let x = -W; x <= W; x++) {
      const nx = x / W;
      const ny = y / H;
      const angle = Math.atan2(ny, nx);
      const wobble = 1 + 0.13 * Math.sin(3 * angle + phase) + 0.09 * Math.cos(2 * angle + phase2);
      let d = Math.hypot(nx, ny) / wobble;
      // Keep the middle clear for the boss and leader packs.
      if (Math.abs(x) <= 3 && Math.abs(y) <= 3) d = 0;
      cells.push({ x, y, d });
    }
  }
  cells.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  // Grow outward from the center so the cavern is always one connected area.
  const key = (x: number, y: number) => (y + H) * (W * 2 + 1) + (x + W);
  const score = new Map<number, number>();
  for (const c of cells) score.set(key(c.x, c.y), c.d);
  const chosen = new Set<number>([key(0, 0)]);
  const frontier = new Map<number, { x: number; y: number; d: number }>();
  const add = (x: number, y: number) => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (Math.abs(nx) > W || Math.abs(ny) > H) continue;
      const k = key(nx, ny);
      if (!chosen.has(k) && !frontier.has(k)) frontier.set(k, { x: nx, y: ny, d: score.get(k)! });
    }
  };
  add(0, 0);
  while (chosen.size < target && frontier.size > 0) {
    let bestK = -1;
    let best = Infinity;
    for (const [k, c] of frontier) {
      if (c.d < best) {
        best = c.d;
        bestK = k;
      }
    }
    const c = frontier.get(bestK)!;
    frontier.delete(bestK);
    chosen.add(bestK);
    add(c.x, c.y);
  }
  let minX = 0, maxX = 0, minY = 0, maxY = 0;
  for (const c of cells) {
    if (!chosen.has(key(c.x, c.y))) continue;
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    minY = Math.min(minY, c.y);
    maxY = Math.max(maxY, c.y);
  }
  const rows: string[] = [];
  for (let y = minY; y <= maxY; y++) {
    let row = '';
    for (let x = minX; x <= maxX; x++) row += chosen.has(key(x, y)) ? '.' : '#';
    rows.push(row);
  }
  cavernCenters.set(rows, { x: -minX, y: -minY });
  return { w: maxX - minX + 1, h: maxY - minY + 1, rows };
}

const cavernCenters = new WeakMap<string[], { x: number; y: number }>();

function placeRooms(rng: () => number, p: CorridorGenParams): GenRoom[] {

  const target = randInt(rng, p.roomCount[0], p.roomCount[1]);
  const rooms: GenRoom[] = [];
  const cavernN = Math.min(target - 1, randInt(rng, p.cavernCount[0], p.cavernCount[1]));
  const normalSizes: { w: number; h: number }[] = [];
  for (let i = 0; i < target - cavernN; i++) {
    const w = randInt(rng, p.roomSize[0], p.roomSize[1]);
    const h = randInt(rng, p.roomSize[0], Math.max(p.roomSize[0], p.roomSize[1] - 2));
    normalSizes.push({ w, h });
  }
  const average = normalSizes.reduce((sum, r) => sum + r.w * r.h, 0) / normalSizes.length;
  const largest = Math.max(...normalSizes.map((r) => r.w * r.h));
  for (let i = 0; i < cavernN; i++) {
    const ratio = randRange(rng, p.cavernAreaRatio[0], p.cavernAreaRatio[1]);
    const area = Math.max(Math.round(average * ratio), largest * 2 + 1);
    const shape = cavernShape(rng, area);
    const center = cavernCenters.get(shape.rows)!;
    for (let tries = 0; tries < 120; tries++) {
      const x = randInt(rng, 2, p.mapCols - shape.w - 2);
      const y = randInt(rng, 2, p.mapRows - shape.h - 2);
      const g = p.roomGap + p.cavernExtraGap;
      const overlaps = rooms.some((r) =>
        x < r.x + r.w + g && x + shape.w + g > r.x &&
        y < r.y + r.h + g && y + shape.h + g > r.y,
      );
      if (overlaps) continue;
      rooms.push({
        x, y, w: shape.w, h: shape.h,
        cx: x + center.x, cy: y + center.y,
        cavern: shape.rows,
      });
      break;
    }
  }
  for (let tries = 0; tries < 400 && rooms.length < target; tries++) {
    const placedCaverns = rooms.filter((r) => r.cavern).length;
    const normalIndex = rooms.length - placedCaverns;
    const size = normalSizes[Math.min(normalIndex, normalSizes.length - 1)]!;
    const w = size.w;
    const h = size.h;
    const x = randInt(rng, 2, p.mapCols - w - 2);
    const y = randInt(rng, 2, p.mapRows - h - 2);
    const overlaps = rooms.some((r) => {
      const g = p.roomGap + (r.cavern ? p.cavernExtraGap : 0);
      return x < r.x + r.w + g && x + w + g > r.x &&
        y < r.y + r.h + g && y + h + g > r.y;
    });
    if (!overlaps) rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
  }
  return rooms;
}

type Grid = string[][];

function carveRoom(g: Grid, r: GenRoom): void {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    if (!r.cavern || r.cavern[y - r.y]?.[x - r.x] === '.') g[y]![x] = '.';
  }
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
  const cavernTotal = rooms.filter((r) => r.cavern).length;
  if (cavernTotal < p.cavernCount[0] || cavernTotal > p.cavernCount[1]) return null;

  // Start room: the one nearest the bottom-left corner.
  let startRoom = 0;
  let bestScore = Infinity;
  rooms.forEach((r, i) => {
    const score = r.cx + (p.mapRows - r.cy);
    if (!r.cavern && score < bestScore) {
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
  const directions = edges.map(() => rng() < 0.5);
  edges.forEach((e, i) => carveCorridor(g, rooms[e.a]!, rooms[e.b]!, e.width, directions[i]!, p));
  const initialMap = g.map((row) => row.join(''));
  if (!floorConnected(initialMap)) return null;

  const steps = roomGraphSteps(n, edges, startRoom);
  const dist = floorDistances(initialMap, rooms[startRoom]!.cx, rooms[startRoom]!.cy);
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

  // Give the boss one route that fits its body, using 60-unit corridors where needed.
  // Other corridors keep their DR-268 widths. Apply only if the boss depth rules still hold.
  const bossRoute: number[] = [];
  {
    const prev = new Array<number>(n).fill(-1);
    const cost = new Array<number>(n).fill(Infinity);
    cost[startRoom] = 0;
    const done = new Set<number>();
    while (!done.has(bossRoom)) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done.has(i) && (u < 0 || cost[i]! < cost[u]!)) u = i;
      if (u < 0 || !Number.isFinite(cost[u]!)) break;
      done.add(u);
      if (u === bossRoom) break;
      edges.forEach((e, i) => {
        const v = e.a === u ? e.b : e.b === u ? e.a : -1;
        if (v < 0) return;
        const stepCost = 1 + (e.chokepoint ? 100 : e.width < p.bossRouteMinWidth ? 3 : 0);
        if (cost[u]! + stepCost < cost[v]!) {
          cost[v] = cost[u]! + stepCost;
          prev[v] = i;
        }
      });
    }
    let cur = bossRoom;
    while (cur !== startRoom && prev[cur]! >= 0 && bossRoute.length <= n) {
      const i = prev[cur]!;
      bossRoute.push(i);
      const e = edges[i]!;
      cur = e.a === cur ? e.b : e.a;
    }
  }
  let map = g.map((row) => row.join(''));
  let finalBossPercentile = pct(bossRoom);
  {
    const trialEdges = edges.map((e) => ({ ...e }));
    const changed = bossRoute.filter((i) => edges[i]!.width < p.bossRouteMinWidth);
    for (const i of changed) {
      trialEdges[i]!.width = p.bossRouteMinWidth;
      trialEdges[i]!.chokepoint = false;
    }
    // Move any lost chokepoints to corridors outside the boss route.
    const replacements = trialEdges.map((_, i) => i)
      .filter((i) => !bossRoute.includes(i) && !trialEdges[i]!.chokepoint)
      .sort((i, j) => trialEdges[i]!.width - trialEdges[j]!.width || i - j);
    let relocated = false;
    while (trialEdges.filter((e) => e.chokepoint).length < Math.min(p.chokepointCount, edges.filter((e) => e.chokepoint).length)) {
      const i = replacements.shift();
      if (i === undefined) return null;
      trialEdges[i]!.width = p.chokepointWidth;
      trialEdges[i]!.chokepoint = true;
      relocated = true;
    }
    if (changed.length) {
      let trial: Grid;
      if (relocated) {
        trial = Array.from({ length: p.mapRows }, () => new Array<string>(p.mapCols).fill('#'));
        for (const r of rooms) carveRoom(trial, r);
        trialEdges.forEach((e, i) => carveCorridor(trial!, rooms[e.a]!, rooms[e.b]!, e.width, directions[i]!, p));
      } else {
        trial = g.map((row) => row.slice());
        for (const i of changed) {
          const e = trialEdges[i]!;
          carveCorridor(trial, rooms[e.a]!, rooms[e.b]!, e.width, directions[i]!, p);
        }
      }
      const trialMap = trial.map((row) => row.join(''));
      const st = rooms[startRoom]!;
      const td = floorDistances(trialMap, st.cx, st.cy);
      const tw = rooms.map((r) => td[r.cy]![r.cx]!);
      const ts = [...others].sort((a, b) => tw[a]! - tw[b]! || a - b);
      const ti = ts.indexOf(bossRoom);
      const tp = ts.length <= 1 ? 1 : ti / (ts.length - 1);
      const deepestTrial = Math.max(...others.map((i) => tw[i]!));
      if (tp < p.bossDepthBand[0] - 1e-9 || tp > p.bossDepthBand[1] + 1e-9 || tw[bossRoom]! >= deepestTrial) return null;
      trialEdges.forEach((e, i) => Object.assign(edges[i]!, e));
      map = trialMap;
      finalBossPercentile = tp;
    }
  }

  // Treasures: random rooms other than the start.
  const tCount = randInt(rng, p.treasureCount[0], p.treasureCount[1]);
  const treasureRooms = shuffle(rng, [...others]).slice(0, Math.min(tCount, others.length));
  const treasureSpots = treasureRooms.map((i) => {
    const r = rooms[i]!;
    const ox = randInt(rng, -Math.floor(r.w / 3), Math.floor(r.w / 3));
    const oy = randInt(rng, -Math.floor(r.h / 3), Math.floor(r.h / 3));
    const x = r.cx + ox;
    const y = r.cy + oy;
    // Keep treasures off the wall cells inside an irregular cavern's bounding box.
    if (r.cavern && r.cavern[y - r.y]?.[x - r.x] !== '.') return { x: r.cx, y: r.cy + Math.sign(oy) * 2 };
    return { x, y };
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
    bossDepthPercentile: finalBossPercentile,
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
