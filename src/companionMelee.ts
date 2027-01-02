import { bossDrawnBodyRects } from './poseGeometry.ts';
import {
  COMPANION_STRIKE,
  companionOverlapsBossBody,
  enemyById,
  isInBossDanger,
  pickCompanionTarget,
  type EnemyRef,
} from './companions.ts';
import { facingFromAxes } from './combat.ts';
import { activeLevel } from './levels.ts';
import { impWalkSpec, pathLookahead, planArenaPath } from './arenaPath.ts';
import { armPostChopSlow, companionPostChopSlowEnabled } from './heroPostChopSlow.ts';
import { bladeHitsDrawnBody } from './poseGeometry.ts';
import {
  type Companion,
  type CompanionStance,
  type Facing4,
  type Rect,
  type SimState,
} from './types.ts';

export const COMPANION_STRIKE_FRAME = COMPANION_STRIKE.windupEnd;
const SEEK_SPEED = 2.4;
const RECOVER_SPEED = 2.8;
const STAND_EPS = 5;
const SPREAD_SLOT_DEG = [0, 100, -100] as const;
const SPREAD_PREF_HERO_DIST = 40;
export const PARTY_SOFT_MIN_DIST = 20;

/** Companion clamp rectangle of the active level (arena values for scenario 1). */
export const ARENA_INSET = {
  get x() {
    return activeLevel().companionInset.x;
  },
  get y() {
    return activeLevel().companionInset.y;
  },
  get maxX() {
    return activeLevel().companionInset.maxX;
  },
  get maxY() {
    return activeLevel().companionInset.maxY;
  },
};

export interface CompanionMeleeStep {
  dx: number;
  dy: number;
  facing: Facing4 | null;
  startSwing: boolean;
}


function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function clampCompanionFeet(comp: Companion): void {
  comp.x = Math.min(ARENA_INSET.maxX, Math.max(ARENA_INSET.x, comp.x));
  comp.y = Math.min(ARENA_INSET.maxY, Math.max(ARENA_INSET.y, comp.y));
}

function targetKind(state: SimState, target: EnemyRef): 'boss' | 'imp' {
  return state.boss.id === target.id ? 'boss' : 'imp';
}

export function companionDrawnBladeHitsTarget(
  feetX: number,
  feetY: number,
  facing: Facing4,
  target: EnemyRef,
  state: SimState,
): boolean {
  const kind = targetKind(state, target);
  return bladeHitsDrawnBody(
    feetX,
    feetY,
    facing,
    COMPANION_STRIKE_FRAME,
    target.x,
    target.y,
    kind,
  );
}

export function pointBlockedByObstacle(obstacles: Rect[], x: number, y: number, bodyR: number): boolean {
  const pad = bodyR + 2;
  for (const o of obstacles) {
    if (x + pad > o.x && x - pad < o.x + o.w && y + pad > o.y && y - pad < o.y + o.h) {
      return true;
    }
  }
  return false;
}

function segmentBlockedByObstacles(
  obstacles: Rect[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bodyR: number,
): boolean {
  const steps = Math.max(6, Math.ceil(dist(ax, ay, bx, by) / 8));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    if (pointBlockedByObstacle(obstacles, px, py, bodyR)) return true;
  }
  return false;
}

function obstacleWaypointsAround(rect: Rect, bodyR: number): { x: number; y: number }[] {
  const pad = bodyR + 6;
  return [
    { x: rect.x - pad, y: rect.y - pad },
    { x: rect.x + rect.w + pad, y: rect.y - pad },
    { x: rect.x - pad, y: rect.y + rect.h + pad },
    { x: rect.x + rect.w + pad, y: rect.y + rect.h + pad },
    { x: rect.x + rect.w / 2, y: rect.y - pad },
    { x: rect.x + rect.w / 2, y: rect.y + rect.h + pad },
    { x: rect.x - pad, y: rect.y + rect.h / 2 },
    { x: rect.x + rect.w + pad, y: rect.y + rect.h / 2 },
  ];
}

export function routeCompanionToStand(state: SimState, comp: Companion, gx: number, gy: number): {
  x: number;
  y: number;
} {
  const corridor = activeLevel().id !== 'arena';
  const routeObstacles =
    corridor && state.boss.alive ? [...state.obstacles, ...bossDrawnBodyRects(state.boss)] : state.obstacles;
  if (!segmentBlockedByObstacles(routeObstacles, comp.x, comp.y, gx, gy, comp.bodyR)) {
    return { x: gx, y: gy };
  }
  if (corridor) {
    // Corridor levels: long walls defeat the one-corner detour, so follow the shared A* grid path.
    // The boss body is solid for allies, so route around it.
    const path = planArenaPath(
      comp.x,
      comp.y,
      gx,
      gy,
      routeObstacles,
      impWalkSpec(comp.bodyR + 2, activeLevel().walkBounds),
    );
    if (path.length > 0) {
      const i = pathLookahead(comp.x, comp.y, path, 0, comp.bodyR, state.obstacles);
      const wp = path[Math.max(0, i)]!;
      if (dist(comp.x, comp.y, wp.x, wp.y) > 1 || path.length === 1) return { x: wp.x, y: wp.y };
      const nx = path[Math.min(path.length - 1, i + 1)]!;
      return { x: nx.x, y: nx.y };
    }
  }
  let best: { x: number; y: number; score: number } | null = null;
  for (const o of state.obstacles) {
    for (const wp of obstacleWaypointsAround(o, comp.bodyR)) {
      if (!inArena(wp.x, wp.y)) continue;
      if (pointBlockedByObstacle(state.obstacles, wp.x, wp.y, comp.bodyR)) continue;
      if (segmentBlockedByObstacles(state.obstacles, comp.x, comp.y, wp.x, wp.y, comp.bodyR)) {
        continue;
      }
      if (segmentBlockedByObstacles(state.obstacles, wp.x, wp.y, gx, gy, comp.bodyR)) {
        continue;
      }
      const score = dist(comp.x, comp.y, wp.x, wp.y) + dist(wp.x, wp.y, gx, gy) * 0.9;
      if (!best || score < best.score) best = { x: wp.x, y: wp.y, score };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: gx, y: gy };
}

function inArena(x: number, y: number): boolean {
  return x >= ARENA_INSET.x && x <= ARENA_INSET.maxX && y >= ARENA_INSET.y && y <= ARENA_INSET.maxY;
}

export function clampCompanionPoint(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(ARENA_INSET.maxX, Math.max(ARENA_INSET.x, x)),
    y: Math.min(ARENA_INSET.maxY, Math.max(ARENA_INSET.y, y)),
  };
}

function feetOverlapImpCircle(
  cx: number,
  cy: number,
  bodyR: number,
  ix: number,
  iy: number,
  impR: number,
): boolean {
  return dist(cx, cy, ix, iy) < bodyR + impR + 2;
}

/** Live imp whose body lies near the segment toward the stand goal. */
export function impBlockingStandPath(
  state: SimState,
  comp: Companion,
  goalX: number,
  goalY: number,
): string | null {
  const samples = 6;
  for (const imp of state.imps) {
    if (!imp.alive) continue;
    for (let i = 1; i <= samples; i++) {
      const t = i / (samples + 1);
      const px = comp.x + (goalX - comp.x) * t;
      const py = comp.y + (goalY - comp.y) * t;
      if (feetOverlapImpCircle(px, py, comp.bodyR, imp.x, imp.y, imp.bodyR)) {
        return imp.id;
      }
    }
    if (feetOverlapImpCircle(goalX, goalY, comp.bodyR, imp.x, imp.y, imp.bodyR)) {
      return imp.id;
    }
  }
  return null;
}

function spreadRoleSlot(comp: Companion): number {
  if (comp.role === 'front') return 1;
  if (comp.role === 'flank') return 3;
  if (comp.role === 'back') return 5;
  return 0;
}

/** Idle spread — no living target: spaced points around the hero only. */
function spreadIdleWaitPoint(state: SimState, comp: Companion): { x: number; y: number } {
  const hero = state.hero;
  const baseSlot = spreadRoleSlot(comp) + comp.approachSide;
  for (let t = 0; t < 8; t++) {
    const angle = ((baseSlot + t) % 8) * (Math.PI / 4);
    const x = hero.x + Math.cos(angle) * (SPREAD_PREF_HERO_DIST + 8);
    const y = hero.y + Math.sin(angle) * (SPREAD_PREF_HERO_DIST + 8);
    if (!inArena(x, y)) continue;
    if (pointBlockedByObstacle(state.obstacles, x, y, comp.bodyR)) continue;
    return clampCompanionPoint(x, y);
  }
  const angle = spreadRoleSlot(comp) * (Math.PI / 4);
  return clampCompanionPoint(
    hero.x + Math.cos(angle) * SPREAD_PREF_HERO_DIST,
    hero.y + Math.sin(angle) * SPREAD_PREF_HERO_DIST,
  );
}

function awayFromHeroAngle(state: SimState, target: EnemyRef): number {
  const hero = state.hero;
  return Math.atan2(target.y - hero.y, target.x - hero.x);
}

function slotAngleRad(base: number, slotIndex: number): number {
  const deg = SPREAD_SLOT_DEG[slotIndex] ?? 0;
  return base + (deg * Math.PI) / 180;
}

function standAtSlotAngle(
  state: SimState,
  comp: Companion,
  target: EnemyRef,
  angle: number,
): { x: number; y: number } | null {
  const kind = targetKind(state, target);
  const minRing = kind === 'boss' ? 14 : 10;
  const maxRing = kind === 'boss' ? 50 : 36;
  let best: { x: number; y: number; score: number } | null = null;
  const peers = state.companions.filter(
    (c) => c.id !== comp.id && !c.ko && c.alive && c.stance === 'spread' && c.targetId === target.id,
  );

  for (let ring = minRing; ring <= maxRing; ring += 3) {
    const px = target.x + Math.cos(angle) * ring;
    const py = target.y + Math.sin(angle) * ring;
    if (!inArena(px, py)) continue;
    if (pointBlockedByObstacle(state.obstacles, px, py, comp.bodyR)) continue;
    const face = facingFromAxes(target.x - px, target.y - py, comp.facing);
    if (!companionDrawnBladeHitsTarget(px, py, face, target, state)) continue;
    if (
      kind === 'boss' &&
      companionOverlapsBossBody({ ...comp, x: px, y: py }, state.boss)
    ) {
      continue;
    }
    let minPeer = Infinity;
    for (const p of peers) {
      minPeer = Math.min(minPeer, dist(px, py, p.x, p.y));
    }
    const walk = dist(px, py, comp.x, comp.y);
    const score = walk - minPeer * 0.15;
    if (!best || score < best.score) best = { x: px, y: py, score };
  }
  return best ? { x: best.x, y: best.y } : null;
}

function findStandAtSpreadSlot(
  state: SimState,
  comp: Companion,
  target: EnemyRef,
  slotIndex: number,
): { x: number; y: number } | null {
  const base = awayFromHeroAngle(state, target);
  const primary = slotAngleRad(base, slotIndex);
  const angles = [primary];
  for (let da = 15; da <= 75; da += 15) {
    angles.push(primary + (da * Math.PI) / 180, primary - (da * Math.PI) / 180);
  }
  let best: { x: number; y: number; score: number } | null = null;
  for (const angle of angles) {
    const stand = standAtSlotAngle(state, comp, target, angle);
    if (!stand) continue;
    const angCost = Math.abs(angle - primary);
    const score = dist(stand.x, stand.y, comp.x, comp.y) + angCost * 8;
    if (!best || score < best.score) best = { x: stand.x, y: stand.y, score };
  }
  return best ? { x: best.x, y: best.y } : null;
}

function assignSpreadSlotsOnTarget(state: SimState, targetId: string): void {
  const targetRef = enemyById(state, targetId);
  if (!targetRef) return;
  const target = targetRef;
  const spreaders = state.companions.filter(
    (c) => !c.ko && c.alive && c.stance === 'spread' && c.targetId === targetId,
  );
  if (spreaders.length === 0) return;

  const slotCount = SPREAD_SLOT_DEG.length;
  const used = new Set<number>();

  for (const c of spreaders) {
    if (
      c.spreadSlot >= 0 &&
      c.spreadSlot < slotCount &&
      !used.has(c.spreadSlot) &&
      findStandAtSpreadSlot(state, c, target, c.spreadSlot)
    ) {
      used.add(c.spreadSlot);
    } else {
      c.spreadSlot = -1;
    }
  }

  const unassigned = spreaders.filter((c) => c.spreadSlot < 0);
  if (unassigned.length === 0) return;

  const freeSlots: number[] = [];
  for (let s = 0; s < slotCount; s++) if (!used.has(s)) freeSlots.push(s);

  function assignCost(assign: Map<string, number>, tgt: EnemyRef): number {
    let cost = 0;
    for (const c of spreaders) {
      const si = assign.get(c.id)!;
      const base = awayFromHeroAngle(state, tgt);
      const angle = slotAngleRad(base, si);
      const estX = tgt.x + Math.cos(angle) * 36;
      const estY = tgt.y + Math.sin(angle) * 36;
      cost += dist(c.x, c.y, estX, estY);
    }
    return cost;
  }

  const pick: { slots?: Map<string, number>; cost: number } = { cost: Infinity };

  function permute(idx: number, assign: Map<string, number>, avail: number[]) {
    if (idx >= unassigned.length) {
      const full = new Map(assign);
      for (const c of spreaders) {
        if (c.spreadSlot >= 0) full.set(c.id, c.spreadSlot);
      }
      const cost = assignCost(full, target);
      if (cost < pick.cost) {
        pick.cost = cost;
        pick.slots = full;
      }
      return;
    }
    const comp = unassigned[idx]!;
    for (let i = 0; i < avail.length; i++) {
      const slot = avail[i]!;
      assign.set(comp.id, slot);
      permute(idx + 1, assign, avail.filter((_, j) => j !== i));
      assign.delete(comp.id);
    }
  }
  permute(0, new Map(), freeSlots);

  if (pick.slots) {
    for (const c of spreaders) {
      const si = pick.slots.get(c.id);
      if (si !== undefined) c.spreadSlot = si;
    }
  }
}

function findSpreadSlotStand(
  state: SimState,
  comp: Companion,
  target: EnemyRef,
): { x: number; y: number } | null {
  assignSpreadSlotsOnTarget(state, target.id);
  if (comp.spreadSlot >= 0) {
    const stand = findStandAtSpreadSlot(state, comp, target, comp.spreadSlot);
    if (stand) return stand;
  }
  for (let s = 0; s < SPREAD_SLOT_DEG.length; s++) {
    const stand = findStandAtSpreadSlot(state, comp, target, s);
    if (stand) {
      comp.spreadSlot = s;
      return stand;
    }
  }
  return null;
}

export function findCompanionStandPoint(
  state: SimState,
  comp: Companion,
  target: EnemyRef,
  _stance: CompanionStance,
): { x: number; y: number } | null {
  const kind = targetKind(state, target);
  const minRing = kind === 'boss' ? 14 : 10;
  const maxRing = kind === 'boss' ? 50 : 36;
  let best: { x: number; y: number; d: number } | null = null;
  for (let k = 0; k < 8; k++) {
    const angle = comp.approachSide * (Math.PI / 4) + k * (Math.PI / 4);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let ring = minRing; ring <= maxRing; ring += 3) {
      const px = target.x + cos * ring;
      const py = target.y + sin * ring;
      if (!inArena(px, py)) continue;
      const d = dist(px, py, comp.x, comp.y);
      // An equal or farther point cannot replace the current best (earlier ties win).
      if (best && d >= best.d) continue;
      if (pointBlockedByObstacle(state.obstacles, px, py, comp.bodyR)) continue;
      const face = facingFromAxes(target.x - px, target.y - py, comp.facing);
      if (!companionDrawnBladeHitsTarget(px, py, face, target, state)) continue;
      if (
        kind === 'boss' &&
        companionOverlapsBossBody({ ...comp, x: px, y: py }, state.boss)
      ) {
        continue;
      }
      if (!best || d < best.d) best = { x: px, y: py, d };
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

function moveToward(
  comp: Companion,
  tx: number,
  ty: number,
  speed: number,
): { dx: number; dy: number } {
  const dx = tx - comp.x;
  const dy = ty - comp.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.2) return { dx: 0, dy: 0 };
  const step = Math.min(speed, len);
  return { dx: (dx / len) * step, dy: (dy / len) * step };
}

/** Allies pass through each other and the hero (Secret of Mana style). */
export function softenCompanionMovement(
  _state: SimState,
  _comp: Companion,
  step: CompanionMeleeStep,
): CompanionMeleeStep {
  return step;
}

/** Ally–ally and ally–hero separation removed (pass-through). */
export function enforcePartySoftSeparation(_state: SimState): void {}

function isCorridorFollowing(state: SimState, comp: Companion): boolean {
  return (
    comp.stance !== 'hold' &&
    comp.alive &&
    !comp.ko &&
    (comp.meleePhase === 'seek' || comp.meleePhase === 'wait') &&
    (!comp.targetId || targetIsDormant(state, comp.targetId))
  );
}

/** Corridors: allies that are following keep their bodies off the hero (they otherwise pass through). */
export function separateCorridorFollowersFromHero(state: SimState): void {
  if (activeLevel().id === 'arena') return;
  const hero = state.hero;
  for (const comp of state.companions) {
    if (!comp.alive || comp.ko) continue;
    const following =
      comp.stance !== 'hold' &&
      (comp.meleePhase === 'seek' || comp.meleePhase === 'wait') &&
      (!comp.targetId || targetIsDormant(state, comp.targetId));
    if (!following) continue;
    const minD = hero.bodyR + comp.bodyR + 2;
    let dx = comp.x - hero.x;
    let dy = comp.y - hero.y;
    let d = Math.hypot(dx, dy);
    if (d >= minD) continue;
    if (d < 0.01) {
      const back: Record<string, [number, number]> = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] };
      [dx, dy] = back[hero.facing] ?? [0, 1];
      d = 1;
    }
    const nx = dx / d;
    const ny = dy / d;
    const tries: [number, number][] = [[nx, ny], [-ny, nx], [ny, -nx], [-nx, -ny]];
    for (let k = 0; k < 12; k++) {
      const a = Math.atan2(ny, nx) + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      tries.push([Math.cos(a), Math.sin(a)]);
    }
    for (const [ux, uy] of tries) {
      const x = hero.x + ux * minD;
      const y = hero.y + uy * minD;
      if (!pointBlockedByObstacle(state.obstacles, x, y, comp.bodyR)) {
        comp.x = x;
        comp.y = y;
        break;
      }
    }
  }
}

type StandFinder = () => { x: number; y: number } | null;

const heroTrails = new WeakMap<SimState, { x: number; y: number }[]>();
const heroStillFrames = new WeakMap<SimState, number>();
const heroLastPos = new WeakMap<SimState, { x: number; y: number }>();

/** Record the hero's route once per frame (called from the sim) so follow slots trail behind it. */
export function recordHeroTrail(state: SimState): void {
  if (activeLevel().id === 'arena') return;
  let trail = heroTrails.get(state);
  if (!trail) {
    trail = [{ x: state.hero.x, y: state.hero.y }];
    heroTrails.set(state, trail);
    return;
  }
  const head = trail[0]!;
  const last = heroLastPos.get(state) ?? { x: state.hero.x, y: state.hero.y };
  const movedNow = Math.hypot(state.hero.x - last.x, state.hero.y - last.y);
  heroLastPos.set(state, { x: state.hero.x, y: state.hero.y });
  heroStillFrames.set(state, movedNow >= 0.5 ? 0 : (heroStillFrames.get(state) ?? 0) + 1);
  const moved = Math.hypot(state.hero.x - head.x, state.hero.y - head.y);
  if (moved > 60) {
    trail.length = 0;
    trail.push({ x: state.hero.x, y: state.hero.y });
  } else if (moved >= 3) {
    // Backtracking: if the hero returns onto an older trail point, drop the newer points.
    let back = -1;
    for (let k = 2; k < trail.length; k++) {
      if (Math.hypot(state.hero.x - trail[k]!.x, state.hero.y - trail[k]!.y) <= 4) {
        back = k;
        break;
      }
    }
    if (back > 0) trail.splice(0, back);
    trail.unshift({ x: state.hero.x, y: state.hero.y });
    if (trail.length > 120) trail.length = 120;
  }
}

/** Corridor follow slots: points spaced back along the hero's recent path, one per ally. */
export function corridorFollowSlot(state: SimState, comp: Companion): { x: number; y: number } {
  const i = Math.max(0, state.companions.indexOf(comp));
  let trail = heroTrails.get(state);
  if ((heroStillFrames.get(state) ?? 0) >= 30) {
    // Hero standing still: gather into a compact ring so allies join the hero (e.g. inside a room).
    const ring: [number, number][] = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ring.push([Math.cos(a), Math.sin(a)]);
    }
    const backA: Record<string, number> = { left: 0, right: Math.PI, up: Math.PI / 2, down: -Math.PI / 2 };
    const pref = backA[state.hero.facing] ?? Math.PI / 2;
    ring.sort((u, v) => {
      const du = Math.abs(Math.atan2(Math.sin(Math.atan2(u[1], u[0]) - pref), Math.cos(Math.atan2(u[1], u[0]) - pref)));
      const dv = Math.abs(Math.atan2(Math.sin(Math.atan2(v[1], v[0]) - pref), Math.cos(Math.atan2(v[1], v[0]) - pref)));
      return du - dv;
    });
    const open = ring
      .map(([ux, uy]) => ({ x: state.hero.x + ux * 34, y: state.hero.y + uy * 34 }))
      .filter((c) => !pointBlockedByObstacle(state.obstacles, c.x, c.y, comp.bodyR));
    if (open.length > 0) return open[Math.min(i, open.length - 1)]!;
  }
  if (!trail) {
    trail = [{ x: state.hero.x, y: state.hero.y }];
    heroTrails.set(state, trail);
  }
  const want = 34 + i * 24;
  {
    // Hero turned to face back along its trail: line allies up behind the new facing.
    const fwd: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const [fx, fy] = fwd[state.hero.facing] ?? [0, 1];
    let tx = 0;
    let ty = 0;
    for (const q of trail) {
      tx = q.x - state.hero.x;
      ty = q.y - state.hero.y;
      if (Math.hypot(tx, ty) >= 12) break;
    }
    const tl = Math.hypot(tx, ty);
    if (tl >= 12 && (fx * tx + fy * ty) / tl > 0.5) {
      const c = { x: state.hero.x - fx * want, y: state.hero.y - fy * want };
      if (!pointBlockedByObstacle(state.obstacles, c.x, c.y, comp.bodyR)) return (c);
    }
  }
  let acc = Math.hypot(trail[0]!.x - state.hero.x, trail[0]!.y - state.hero.y);
  let pt: { x: number; y: number } | null = null;
  let prev = { x: state.hero.x, y: state.hero.y };
  for (let k = 0; k < trail.length; k++) {
    const b = trail[k]!;
    const seg = Math.hypot(b.x - prev.x, b.y - prev.y);
    const before = k === 0 ? 0 : acc - seg;
    if (acc >= want && seg > 0) {
      const t = (want - before) / seg;
      pt = { x: prev.x + (b.x - prev.x) * t, y: prev.y + (b.y - prev.y) * t };
      break;
    }
    prev = b;
    if (k + 1 < trail.length) acc += Math.hypot(trail[k + 1]!.x - b.x, trail[k + 1]!.y - b.y);
  }
  if (!pt) {
    const back: Record<string, [number, number]> = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] };
    const tail = trail[trail.length - 1]!;
    let dx = tail.x - state.hero.x;
    let dy = tail.y - state.hero.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    } else {
      [dx, dy] = back[state.hero.facing] ?? [0, 1];
    }
    const extra = Math.max(0, want - acc);
    pt = { x: tail.x + dx * extra, y: tail.y + dy * extra };
    if (pointBlockedByObstacle(state.obstacles, pt.x, pt.y, comp.bodyR)) {
      for (const [ox, oy] of [[-dy, dx], [dy, -dx]] as [number, number][]) {
        const side = { x: state.hero.x + ox * 32 + dx * 12, y: state.hero.y + oy * 32 + dy * 12 };
        if (!pointBlockedByObstacle(state.obstacles, side.x, side.y, comp.bodyR)) {
          pt = side;
          break;
        }
      }
    }
  }
  if (pointBlockedByObstacle(state.obstacles, pt.x, pt.y, comp.bodyR)) return ({ x: comp.x, y: comp.y });
  return (pt);
}

/** Corridor dwellers that have not noticed the party yet. */
function targetIsDormant(state: SimState, id: string): boolean {
  if (state.boss.id === id) return state.boss.state === 'idle';
  const imp = state.imps.find((i) => i.id === id);
  if (!imp) return false;
  if (imp.dormant === true) return true;
  if (imp.groupRole) {
    const g = state.leaderGroups?.find((x) => x.id === imp.groupId);
    return !!g && !g.awake;
  }
  return false;
}

function planAggressiveMeleeLoop(
  state: SimState,
  comp: Companion,
  dt: number,
  findStand: StandFinder,
  target: EnemyRef,
): CompanionMeleeStep {
  if (comp.recoverTime > 0) {
    comp.recoverTime -= dt;
    comp.meleePhase = 'recover';
    const awayLen = dist(comp.x, comp.y, target.x, target.y) || 1;
    const backGoal = {
      x: comp.x + ((comp.x - target.x) / awayLen) * 14,
      y: comp.y + ((comp.y - target.y) / awayLen) * 14,
    };
    const back = moveToward(comp, backGoal.x, backGoal.y, RECOVER_SPEED);
    return { ...back, facing: null, startSwing: false };
  }

  const stand = findStand();
  if (stand) {
    const clamped = clampCompanionPoint(stand.x, stand.y);
    comp.standX = clamped.x;
    comp.standY = clamped.y;
    comp.meleePhase = 'seek';
  } else {
    const clamped = clampCompanionPoint(target.x, target.y);
    comp.standX = clamped.x;
    comp.standY = clamped.y;
    comp.meleePhase = 'seek';
  }
  comp.standGoalX = comp.standX;
  comp.standGoalY = comp.standY;

  const atStand = dist(comp.x, comp.y, comp.standX, comp.standY) <= STAND_EPS;
  const face = facingFromAxes(target.x - comp.x, target.y - comp.y, comp.facing);

  if (atStand && comp.attackCooldown <= 0) {
    if (
      !isInBossDanger(state.boss, comp.x, comp.y) &&
      companionDrawnBladeHitsTarget(comp.x, comp.y, face, target, state) &&
      !(
        state.boss.alive &&
        target.id === state.boss.id &&
        companionOverlapsBossBody(comp, state.boss)
      )
    ) {
      comp.meleePhase = 'seek';
      comp.stuckTime = 0;
      return { dx: 0, dy: 0, facing: face, startSwing: true };
    }
  }

  const routeGoal = routeCompanionToStand(state, comp, comp.standX, comp.standY);
  const prevDist = dist(comp.x, comp.y, routeGoal.x, routeGoal.y);
  let move = moveToward(comp, routeGoal.x, routeGoal.y, SEEK_SPEED);
  move = softenCompanionMovement(state, comp, { ...move, facing: null, startSwing: false });
  const nextDist = dist(comp.x + move.dx, comp.y + move.dy, comp.standX, comp.standY);
  if (nextDist >= prevDist - 0.05) comp.stuckTime += dt;
  else comp.stuckTime = 0;
  if (comp.stuckTime >= 1) {
    comp.approachSide = (comp.approachSide + 1) % 8;
    comp.stuckTime = 0;
  }

  const f = move.dx !== 0 || move.dy !== 0 ? facingFromAxes(move.dx, move.dy, comp.facing) : face;
  return { dx: move.dx, dy: move.dy, facing: f, startSwing: false };
}

const IMP_FOCUS_REACH = 56;

function impStillBlocksCompanion(
  state: SimState,
  comp: Companion,
  impId: string,
): boolean {
  const imp = state.imps.find((i) => i.id === impId && i.alive);
  if (!imp) return false;
  const gx = comp.standGoalX || comp.standX;
  const gy = comp.standGoalY || comp.standY;
  if (dist(comp.x, comp.y, imp.x, imp.y) > IMP_FOCUS_REACH) return false;
  return impBlockingStandPath(state, comp, gx, gy) === impId;
}

export function pickCompanionTargetResolved(
  state: SimState,
  comp: Companion,
  stance: CompanionStance,
): string | null {
  if (comp.blockerFocusId) {
    const ref = enemyById(state, comp.blockerFocusId);
    if (ref?.alive && ref.id !== state.boss.id) {
      if (impStillBlocksCompanion(state, comp, ref.id)) return ref.id;
    }
    comp.blockerFocusId = null;
  }
  const picked = pickCompanionTarget(state, comp, stance);
  if (stance === 'hold' || !picked) return picked;
  const gx = comp.standGoalX || comp.standX;
  const gy = comp.standGoalY || comp.standY;
  const blocker = impBlockingStandPath(state, comp, gx, gy);
  if (blocker) {
    comp.blockerFocusId = blocker;
    return blocker;
  }
  return picked;
}

export function planCompanionMelee(
  state: SimState,
  comp: Companion,
  stance: CompanionStance,
  dt: number,
): CompanionMeleeStep {
  const noop: CompanionMeleeStep = { dx: 0, dy: 0, facing: null, startSwing: false };
  if (comp.ko || !comp.alive || comp.swingActive) return noop;

  const target = enemyById(state, comp.targetId);
  if (stance === 'hold') {
    if (comp.recoverTime > 0) {
      comp.recoverTime -= dt;
      comp.meleePhase = 'recover';
    }
  }
  if (stance === 'hold') {
    const anchor = clampCompanionPoint(comp.holdAnchorX, comp.holdAnchorY);
    comp.holdAnchorX = anchor.x;
    comp.holdAnchorY = anchor.y;
    if (!target || dist(comp.x, comp.y, target.x, target.y) > 52) {
      const goal =
        activeLevel().id !== 'arena' && dist(comp.x, comp.y, comp.holdAnchorX, comp.holdAnchorY) > 6
          ? routeCompanionToStand(state, comp, comp.holdAnchorX, comp.holdAnchorY)
          : { x: comp.holdAnchorX, y: comp.holdAnchorY };
      const g = moveToward(comp, goal.x, goal.y, SEEK_SPEED * 0.85);
      let face = g.dx || g.dy ? facingFromAxes(g.dx, g.dy, comp.facing) : null;
      if (!face && dist(comp.x, comp.y, comp.holdAnchorX, comp.holdAnchorY) <= 6) {
        // Standing at the spot: turn to face the nearest threat, or look ahead.
        let best: { x: number; y: number } | null = null;
        let bd = 140;
        const foes: { x: number; y: number; alive: boolean }[] = [...state.imps, state.boss];
        for (const e of foes) {
          if (!e.alive) continue;
          const d = dist(comp.x, comp.y, e.x, e.y);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) face = facingFromAxes(best.x - comp.x, best.y - comp.y, comp.facing);
        else if (comp.holdFacing) face = comp.holdFacing;
      }
      return { ...g, facing: face, startSwing: false };
    }
    const face = facingFromAxes(target.x - comp.x, target.y - comp.y, comp.facing);
    // The companion strike lands on the wind-up pose (frame windupEnd), whose blade sits on the
    // side opposite the facing for a straight-ahead imp. Existing companions still connect because
    // they keep a diagonal facing. A holder squared up to an enemy in front would never connect,
    // so if facing the enemy does not put the blade on it, swing with a facing whose blade does.
    let strikeFace: Facing4 | null = companionDrawnBladeHitsTarget(comp.x, comp.y, face, target, state) ? face : null;
    if (!strikeFace) {
      for (const cand of [comp.facing, 'up', 'down', 'left', 'right'] as Facing4[]) {
        if (companionDrawnBladeHitsTarget(comp.x, comp.y, cand, target, state)) {
          strikeFace = cand;
          break;
        }
      }
    }
    if (strikeFace && comp.attackCooldown <= 0) {
      return { dx: 0, dy: 0, facing: strikeFace, startSwing: true };
    }
    return { dx: 0, dy: 0, facing: face, startSwing: false };
  }

  if (!target) {
    comp.meleePhase = 'wait';
    if (activeLevel().id !== 'arena') {
      // No enemies left to chase: stay with the hero.
      const slot0 = corridorFollowSlot(state, comp);
      if (dist(comp.x, comp.y, slot0.x, slot0.y) > 10) {
        const g = routeCompanionToStand(state, comp, slot0.x, slot0.y);
        const m = moveToward(comp, g.x, g.y, SEEK_SPEED * 0.9);
        return { ...m, facing: m.dx || m.dy ? facingFromAxes(m.dx, m.dy, comp.facing) : null, startSwing: false };
      }
      return noop;
    }
    if (stance === 'spread') {
      comp.spreadSlot = -1;
      const wait = spreadIdleWaitPoint(state, comp);
      comp.standX = wait.x;
      comp.standY = wait.y;
      const move = moveToward(comp, wait.x, wait.y, SEEK_SPEED * 0.85);
      const prevD = dist(comp.x, comp.y, wait.x, wait.y);
      const nextD = dist(comp.x + move.dx, comp.y + move.dy, wait.x, wait.y);
      if (nextD >= prevD - 0.05) comp.stuckTime += dt;
      else comp.stuckTime = 0;
      if (comp.stuckTime >= 0.8) {
        comp.approachSide = (comp.approachSide + 1) % 8;
        comp.stuckTime = 0;
      }
      const softened = softenCompanionMovement(state, comp, {
        ...move,
        facing: null,
        startSwing: false,
      });
      const f =
        softened.dx !== 0 || softened.dy !== 0
          ? facingFromAxes(softened.dx, softened.dy, comp.facing)
          : comp.facing;
      return { dx: softened.dx, dy: softened.dy, facing: f, startSwing: false };
    }
    return noop;
  }

  if (
    activeLevel().id !== 'arena' &&
    ((dist(comp.x, comp.y, state.hero.x, state.hero.y) > 64 &&
      dist(target.x, target.y, state.hero.x, state.hero.y) > 120) ||
      targetIsDormant(state, target.id))
  ) {
    // Corridor levels: regroup with the hero instead of chasing a distant enemy alone.
    comp.meleePhase = 'seek';
    const slot = corridorFollowSlot(state, comp);
    if (dist(comp.x, comp.y, slot.x, slot.y) <= 10) return noop;
    const g = routeCompanionToStand(state, comp, slot.x, slot.y);
    const m = moveToward(comp, g.x, g.y, SEEK_SPEED);
    return { ...m, facing: m.dx || m.dy ? facingFromAxes(m.dx, m.dy, comp.facing) : null, startSwing: false };
  }

  if (stance === 'aggressive') {
    return planAggressiveMeleeLoop(state, comp, dt, () => findCompanionStandPoint(state, comp, target, stance), target);
  }

  if (stance === 'spread') {
    return planAggressiveMeleeLoop(state, comp, dt, () => findSpreadSlotStand(state, comp, target), target);
  }

  return noop;
}

export function companionStrikeHitsTarget(
  comp: Companion,
  state: SimState,
  target: { x: number; y: number; id: string },
): boolean {
  const ref = enemyById(state, target.id);
  if (!ref) return false;
  return companionDrawnBladeHitsTarget(comp.x, comp.y, comp.facing, ref, state);
}

export function onCompanionSwingEnded(comp: Companion, _stance: CompanionStance = comp.stance): void {
  comp.recoverTime = 0.28;
  comp.meleePhase = 'recover';
  if (companionPostChopSlowEnabled()) armPostChopSlow(comp);
}

/** Corridors: following allies also keep apart from each other. */
export function separateCorridorFollowersFromEachOther(state: SimState): void {
  if (activeLevel().id === 'arena') return;
  const cs = state.companions;
  for (let a = 0; a < cs.length; a++) {
    for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a]!;
      const B = cs[b]!;
      if (!isCorridorFollowing(state, A) || !isCorridorFollowing(state, B)) continue;
      const minD = A.bodyR + B.bodyR + 1;
      let dx = B.x - A.x;
      let dy = B.y - A.y;
      let d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 0.01) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const nx = dx / d;
      const ny = dy / d;
      const need = minD - d;
      const bx = B.x + nx * need;
      const by = B.y + ny * need;
      const ax = A.x - nx * need;
      const ay = A.y - ny * need;
      const bOk = !pointBlockedByObstacle(state.obstacles, bx, by, B.bodyR);
      const aOk = !pointBlockedByObstacle(state.obstacles, ax, ay, A.bodyR);
      if (bOk && aOk) {
        B.x = B.x + nx * need * 0.5;
        B.y = B.y + ny * need * 0.5;
        A.x = A.x - nx * need * 0.5;
        A.y = A.y - ny * need * 0.5;
        if (pointBlockedByObstacle(state.obstacles, B.x, B.y, B.bodyR)) {
          B.x = bx;
          B.y = by;
        }
      } else if (bOk) {
        B.x = bx;
        B.y = by;
      } else if (aOk) {
        A.x = ax;
        A.y = ay;
      }
    }
  }
}
