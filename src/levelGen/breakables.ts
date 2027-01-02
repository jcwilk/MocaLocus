import type { Rect } from '../types.ts';
import { makeRng, type GeneratedCorridor } from './generate.ts';
import { CORRIDOR_GEN_PARAMS } from './params.ts';

const P = CORRIDOR_GEN_PARAMS;
const C = P.cellSize;

function distancePointRect(x: number, y: number, r: Rect): number {
  const dx = Math.max(r.x - x, 0, x - r.x - r.w);
  const dy = Math.max(r.y - y, 0, y - r.y - r.h);
  return Math.hypot(dx, dy);
}

/** Floor-cell distances over the original corridor layout. */
function distances(g: GeneratedCorridor, sx: number, sy: number): number[] {
  const d = new Array<number>(g.cols * g.rows).fill(-1);
  const open = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= g.cols || y >= g.rows || g.map[y]![x] !== '.') return false;
    return true;
  };
  if (!open(sx, sy)) return d;
  const start = sy * g.cols + sx;
  d[start] = 0;
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const k = q[i]!;
    const x = k % g.cols;
    const y = Math.floor(k / g.cols);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const n = ny * g.cols + nx;
      if (!open(nx, ny) || d[n] !== -1) continue;
      d[n] = d[k]! + 1;
      q.push(n);
    }
  }
  return d;
}

interface DividerCandidate {
  rect: Rect;
  a: { x: number; y: number };
  b: { x: number; y: number };
  nearBoss: boolean;
  nearStart: boolean;
  score: number;
}

/**
 * DR-273: deterministic breakable room objects and shortcuts.
 * Corner objects only occupy dead corners; existing cavern walls outside the marked dividers stay solid.
 */
export function generateCorridorBreakables(gen: GeneratedCorridor): Rect[] {
  const rng = makeRng((gen.seed ^ 0x27347) >>> 0);
  const out: Rect[] = [];
  const floor = (x: number, y: number) => gen.map[y]?.[x] === '.';
  const wall = (x: number, y: number) => gen.map[y]?.[x] === '#';
  const roomAt = (x: number, y: number) =>
    gen.rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h &&
      (!r.cavern || r.cavern[y - r.y]?.[x - r.x] === '.'));

  // Thin interior walls with open floor on both sides become breakable shortcut dividers.
  const candidates: DividerCandidate[] = [];
  const collect = (opening: number, maxThickness: number, flexible: boolean): void => {
    for (const horizontal of [true, false]) {
      const alongMax = horizontal ? gen.cols : gen.rows;
      const crossMax = horizontal ? gen.rows : gen.cols;
      const cell = (u: number, v: number): [number, number] => horizontal ? [u, v] : [v, u];
      for (let v = 2; v + opening <= crossMax - 2; v++) {
        for (let u = 2; u < alongMax - 2; u++) {
          const at = (du: number, dv: number): [number, number] => cell(u + du, v + dv);
          if (!wall(...at(0, 0)) || !floor(...at(-1, 0))) continue;
          let thickness = 0;
          while (thickness <= maxThickness && wall(...at(thickness, 0))) thickness++;
          if (thickness < 1 || thickness > maxThickness) continue;
          let ok = true;
          let lanes = 0;
          let lane = -1;
          for (let k = 0; k < opening && ok; k++) {
            for (let t = 0; t < thickness; t++) if (!wall(...at(t, k))) ok = false;
            if (floor(...at(-1, k)) && floor(...at(thickness, k))) {
              lanes++;
              if (lane < 0 || k === Math.floor(opening / 2)) lane = k;
            }
          }
          if (!ok || lanes < (flexible ? 2 : opening)) continue;
          const [ax, ay] = at(-1, lane);
          const [bx, by] = at(thickness, lane);
          const ra = roomAt(ax, ay);
          const rb = roomAt(bx, by);
          if (!flexible && ra < 0 && rb < 0) continue;
          const nearStart = ra === gen.startRoom || rb === gen.startRoom;
          const [x, y] = at(0, 0);
          const rect: Rect = {
            x: x * C,
            y: y * C,
            w: (horizontal ? thickness : opening) * C,
            h: (horizontal ? opening : thickness) * C,
            breakable: 'divider',
          };
          candidates.push({
            rect,
            a: { x: ax, y: ay },
            b: { x: bx, y: by },
            nearBoss: (ra === gen.bossRoom || rb === gen.bossRoom) && !nearStart,
            nearStart,
            score: rng(),
          });
        }
      }
    }
  };
  collect(P.breakableDividerWidth, P.breakableDividerMaxThickness, false);
  const rank = (a: DividerCandidate, b: DividerCandidate) => Number(b.nearBoss) - Number(a.nearBoss) || a.score - b.score;
  candidates.sort(rank);
  for (const fallback of [false, true]) for (const c of candidates) {
    if (out.length >= P.breakableDividerCount) break;
    if (!fallback && c.nearStart) continue;
    const r = c.rect;
    const tooNear = out.some((o) =>
      Math.hypot(o.x + o.w / 2 - (r.x + r.w / 2), o.y + o.h / 2 - (r.y + r.h / 2)) < 160,
    );
    if (tooNear) continue;
    const d = distances(gen, c.a.x, c.a.y)[c.b.y * gen.cols + c.b.x]!;
    const direct = Math.abs(c.a.x - c.b.x) + Math.abs(c.a.y - c.b.y);
    if (d >= direct + (fallback ? 2 : P.breakableDividerMinSaving)) out.push(r);
  }

  // Maps with few aligned thin walls: use interior walls with slightly uneven sides or greater thickness.
  for (const opening of [P.breakableDividerWidth, 2]) {
    if (out.length >= P.breakableDividerCount) break;
    candidates.length = 0;
    collect(opening, P.breakableDividerFallbackMaxThickness, true);
    candidates.sort(rank);
    for (const c of candidates) {
      if (out.length >= P.breakableDividerCount) break;
      const r = c.rect;
      if (out.some((o) => Math.hypot(o.x + o.w / 2 - (r.x + r.w / 2), o.y + o.h / 2 - (r.y + r.h / 2)) < 160)) continue;
      const d = distances(gen, c.a.x, c.a.y)[c.b.y * gen.cols + c.b.x]!;
      const direct = Math.abs(c.a.x - c.b.x) + Math.abs(c.a.y - c.b.y);
      if (d >= direct + 2) out.push(r);
    }
  }

  // Room objects sit in closed corners, leaving corridor entrances and room centers clear.
  const roomOrder = gen.rooms.map((_, i) => i).filter((i) => i !== gen.startRoom);
  for (let i = roomOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [roomOrder[i], roomOrder[j]] = [roomOrder[j]!, roomOrder[i]!];
  }
  const order = [gen.bossRoom, ...roomOrder.filter((i) => i !== gen.bossRoom)];
  const protectedPoints = [
    ...gen.rooms.map((r) => ({ x: r.cx, y: r.cy })),
    ...gen.treasureSpots,
    ...gen.enemySpots,
  ];
  let roomObjects = 0;
  for (const ri of order) {
    if (roomObjects >= P.breakableRoomObjectCount) break;
    const room = gen.rooms[ri]!;
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]] as const;
    const first = Math.floor(rng() * corners.length);
    const barrier = roomObjects % 2 === 1;
    for (let n = 0; n < corners.length; n++) {
      const [right, bottom] = corners[(first + n) % corners.length]!;
      const w = barrier ? 40 : 28;
      const h = barrier ? 20 : 28;
      const r: Rect = {
        x: right ? (room.x + room.w) * C - w : room.x * C,
        y: bottom ? (room.y + room.h) * C - h : room.y * C,
        w,
        h,
        breakable: barrier ? 'barrier' : 'crate',
      };
      const cellsW = Math.ceil(w / C);
      const cellsH = Math.ceil(h / C);
      let ok = true;
      // Irregular cavern bounding boxes include wall cells; only place objects on actual cavern floor.
      if (room.cavern) {
        for (let y = Math.floor(r.y / C); y < Math.ceil((r.y + r.h) / C); y++) {
          for (let x = Math.floor(r.x / C); x < Math.ceil((r.x + r.w) / C); x++) {
            if (room.cavern[y - room.y]?.[x - room.x] !== '.') ok = false;
          }
        }
      }
      // Both outer sides must be solid cavern wall, including one extra cell beyond the object.
      for (let k = 0; k <= cellsW; k++) {
        const x = right ? room.x + room.w - 1 - k : room.x + k;
        const y = bottom ? room.y + room.h : room.y - 1;
        if (!wall(x, y)) ok = false;
      }
      for (let k = 0; k <= cellsH; k++) {
        const y = bottom ? room.y + room.h - 1 - k : room.y + k;
        const x = right ? room.x + room.w : room.x - 1;
        if (!wall(x, y)) ok = false;
      }
      if (protectedPoints.some((p) => distancePointRect((p.x + 0.5) * C, (p.y + 0.5) * C, r) < 45)) ok = false;
      if (out.some((o) => {
        const gapX = Math.max(o.x - (r.x + r.w), r.x - (o.x + o.w), 0);
        const gapY = Math.max(o.y - (r.y + r.h), r.y - (o.y + o.h), 0);
        return Math.hypot(gapX, gapY) < 60;
      })) ok = false;
      if (!ok) continue;
      out.push(r);
      roomObjects++;
      break;
    }
  }
  return out;
}
