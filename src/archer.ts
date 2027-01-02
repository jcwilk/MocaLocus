import { WALK_SPEED, circleRectOverlap, type MoveBounds } from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyHeroLightHurt } from './heroHurt.ts';
import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import { applyImpContactMove } from './tickContactMove.ts';
import { impWalkSpec, planArenaPath } from './arenaPath.ts';
import type { Facing4, Imp, Rect, SimState } from './types.ts';

/**
 * v0.2.52 / DR-291: the bow archer, a ranged humanoid in some Corridors leader packs.
 * Tunables:
 */
/** Visible draw (string pulled back) before each shot. */
export const ARCHER_DRAW = 0.4;
/** Follow-through after release. */
export const ARCHER_FOLLOW_THROUGH = 0.25;
/** Time from release until the next draw can start. */
export const ARCHER_SHOT_GAP = 1.4;
export const ARCHER_RANGE = 300;
/** Closer than this, the archer backs off and hides behind its pack. */
export const ARCHER_CLOSE = 130;
/** Preferred medium distance band. */
export const ARCHER_KEEP_MIN = 160;
export const ARCHER_KEEP_MAX = 250;
export const ARCHER_ARROW_SPEED = 420;
export const ARCHER_DAMAGE = 5;
export const ARCHER_HP = 55;

export interface ArcherArrow {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
}

export interface ArcherEvent {
  kind: 'draw' | 'shot' | 'hit' | 'blocked';
  archerId: string;
  t: number;
  x: number;
  y: number;
  target?: string;
}
export const archerLog: ArcherEvent[] = [];
function log(state: SimState, e: Omit<ArcherEvent, 't'>): void {
  archerLog.push({ ...e, t: state.elapsed });
  if (archerLog.length > 4000) archerLog.splice(0, 2000);
}

let nextArrowId = 1;
const paths = new WeakMap<Imp, { path: { x: number; y: number }[]; at: number; tx: number; ty: number }>();

function clearLine(ax: number, ay: number, bx: number, by: number, r: number, obstacles: readonly Rect[]): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    for (const o of obstacles) if (circleRectOverlap(x, y, r, o)) return false;
  }
  return true;
}

function face(imp: Imp, dx: number, dy: number): void {
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  const f: Facing4 = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  imp.facing = f;
}

function moveToward(state: SimState, imp: Imp, tx: number, ty: number, speed: number, bounds: MoveBounds): void {
  if (clearLine(imp.x, imp.y, tx, ty, imp.bodyR - 0.5, state.obstacles)) {
    const dx = tx - imp.x;
    const dy = ty - imp.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      imp.lastMoveDist = 0;
      return;
    }
    const step = Math.min(speed, d);
    applyImpContactMove(state, imp, (dx / d) * step, (dy / d) * step, bounds);
    return;
  }
  let cached = paths.get(imp);
  if (!cached || state.elapsed < cached.at || state.elapsed - cached.at >= 0.35 || Math.hypot(tx - cached.tx, ty - cached.ty) > 50) {
    cached = {
      path: planArenaPath(imp.x, imp.y, tx, ty, state.obstacles, impWalkSpec(imp.bodyR + 1, bounds)),
      at: state.elapsed,
      tx,
      ty,
    };
    paths.set(imp, cached);
  }
  while (cached.path.length > 1 && Math.hypot(cached.path[0]!.x - imp.x, cached.path[0]!.y - imp.y) < 10) cached.path.shift();
  const wp = cached.path[0] ?? { x: tx, y: ty };
  const dx = wp.x - imp.x;
  const dy = wp.y - imp.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) {
    imp.lastMoveDist = 0;
    return;
  }
  const step = Math.min(speed, d);
  applyImpContactMove(state, imp, (dx / d) * step, (dy / d) * step, bounds);
}

type Party = { id: string; x: number; y: number; bodyR: number };
function partyMembers(state: SimState): Party[] {
  return [
    ...(state.hero.alive ? [state.hero] : []),
    ...state.companions.filter((c) => c.alive && !c.ko),
  ];
}
function nearest(list: Party[], x: number, y: number): Party | null {
  let best: Party | null = null;
  let bd = Infinity;
  for (const p of list) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}
function packMembers(state: SimState, a: Imp): Imp[] {
  return state.imps.filter((m) => m !== a && m.alive && m.groupRole && m.groupId === a.groupId);
}

function fire(state: SimState, a: Imp, target: Party): void {
  const ox = a.x;
  const oy = a.y - 16;
  const dx = target.x - ox;
  const dy = target.y - 6 - oy;
  const d = Math.hypot(dx, dy) || 1;
  (state.archerArrows ??= []).push({
    id: nextArrowId++,
    ownerId: a.id,
    x: ox,
    y: oy,
    px: ox,
    py: oy,
    vx: (dx / d) * ARCHER_ARROW_SPEED,
    vy: (dy / d) * ARCHER_ARROW_SPEED,
    life: 1.4,
  });
  log(state, { kind: 'shot', archerId: a.id, x: ox, y: oy, target: target.id });
}

export function stepArchers(state: SimState, dt: number, bounds: MoveBounds): void {
  const archers = state.imps.filter((m) => m.groupRole === 'archer');
  if (!archers.length) return;
  const party = partyMembers(state);
  for (const a of archers) {
    if (!a.alive) continue;
    a.archerPhase ??= 'idle';
    a.archerTimer ??= 0.7;
    a.archerFollow ??= 0;
    if (a.archerFollow > 0) a.archerFollow = Math.max(0, a.archerFollow - dt);
    const group = state.leaderGroups?.find((g) => g.id === a.groupId);
    const pack = packMembers(state, a);
    const threat = nearest(party, a.x, a.y);
    const threatD = threat ? Math.hypot(threat.x - a.x, threat.y - a.y) : Infinity;

    if (!group?.awake) {
      // Roam with the pack, behind the leader.
      const leader = pack.find((m) => m.groupRole === 'leader');
      a.archerPhase = 'idle';
      a.archerTimer = Math.max(a.archerTimer, 0.4);
      if (leader) {
        const tx = leader.x - 30;
        const ty = leader.y - 34;
        if (Math.hypot(tx - a.x, ty - a.y) > 8) moveToward(state, a, tx, ty, WALK_SPEED * 1.3, bounds);
        else a.lastMoveDist = 0;
        a.facing = leader.facing;
      }
      continue;
    }
    if (!threat) continue;

    if (threatD < ARCHER_CLOSE) {
      // Back off and hide behind the group (same idea as the wand, DR-282).
      let gx = a.x;
      let gy = a.y;
      if (pack.length) {
        gx = pack.reduce((s, m) => s + m.x, 0) / pack.length;
        gy = pack.reduce((s, m) => s + m.y, 0) / pack.length;
      }
      let ax = gx - threat.x;
      let ay = gy - threat.y;
      if (Math.hypot(ax, ay) < 1) {
        ax = a.x - threat.x;
        ay = a.y - threat.y;
      }
      const am = Math.hypot(ax, ay) || 1;
      const tx = pack.length ? gx + (ax / am) * 64 : a.x + ((a.x - threat.x) / (threatD || 1)) * 80;
      const ty = pack.length ? gy + (ay / am) * 64 : a.y + ((a.y - threat.y) / (threatD || 1)) * 80;
      if (Math.hypot(tx - a.x, ty - a.y) > 8) moveToward(state, a, tx, ty, WALK_SPEED * 1.25, bounds);
      else a.lastMoveDist = 0;
    } else if (threatD > ARCHER_KEEP_MAX && pack.length) {
      // Too far: close in toward the pack side facing the party, to medium distance.
      const gx = pack.reduce((s, m) => s + m.x, 0) / pack.length;
      const gy = pack.reduce((s, m) => s + m.y, 0) / pack.length;
      if (Math.hypot(gx - a.x, gy - a.y) > 90) moveToward(state, a, gx, gy, WALK_SPEED * 1.1, bounds);
      else a.lastMoveDist = 0;
    } else {
      a.lastMoveDist = 0;
    }
    face(a, threat.x - a.x, threat.y - a.y);

    const los = !attackLineBlockedByObstacles(a.x, a.y - 16, threat.x, threat.y - 6, state.obstacles);
    if (a.archerPhase === 'draw') {
      a.archerTimer -= dt;
      if (a.archerTimer <= 0) {
        const aim = party.find((p) => p.id === a.archerTargetId) ?? threat;
        fire(state, a, aim);
        a.archerPhase = 'recover';
        a.archerTimer = ARCHER_SHOT_GAP;
        a.archerFollow = ARCHER_FOLLOW_THROUGH;
      }
      continue;
    }
    a.archerTimer -= dt;
    if (a.archerPhase === 'recover' && a.archerTimer <= ARCHER_SHOT_GAP - ARCHER_FOLLOW_THROUGH) a.archerPhase = 'idle';
    if (a.archerTimer <= 0 && threatD <= ARCHER_RANGE && los) {
      a.archerTargetId = threat.id;
      a.archerPhase = 'draw';
      a.archerTimer = ARCHER_DRAW;
      log(state, { kind: 'draw', archerId: a.id, x: a.x, y: a.y, target: threat.id });
    }
  }
}

function hitsWall(p: ArcherArrow, obstacles: readonly Rect[], r: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = p.px + (p.x - p.px) * t;
    const y = p.py + (p.y - p.py) * t;
    for (const o of obstacles) if (circleRectOverlap(x, y, r, o)) return true;
  }
  return false;
}

export function stepArcherArrows(state: SimState, dt: number): void {
  const list = state.archerArrows;
  if (!list || !list.length) return;
  const party = partyMembers(state);
  const keep: ArcherArrow[] = [];
  for (const p of list) {
    p.life -= dt;
    p.px = p.x;
    p.py = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    let done = false;
    if (hitsWall(p, state.obstacles, 2)) {
      done = true;
      log(state, { kind: 'blocked', archerId: p.ownerId, x: p.x, y: p.y });
    } else {
      for (const v of party) {
        const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 3));
        let hit = false;
        for (let i = 0; i <= steps && !hit; i++) {
          const t = i / steps;
          const x = p.px + (p.x - p.px) * t;
          const y = p.py + (p.y - p.py) * t;
          hit = Math.hypot(v.x - x, v.y - 8 - y) <= v.bodyR + 3;
        }
        if (!hit) continue;
        if (v.id === state.hero.id) {
          const hero = state.hero;
          if (hero.shieldActive > 0 || hero.iFrames > 0) {
            done = true;
            break;
          }
          const before = hero.hp;
          applyHeroLightHurt(state, hero, ARCHER_DAMAGE, Math.abs(p.vx) >= Math.abs(p.vy) ? (p.vx > 0 ? 'left' : 'right') : p.vy > 0 ? 'up' : 'down');
          if (hero.hp < before) log(state, { kind: 'hit', archerId: p.ownerId, x: p.x, y: p.y, target: v.id });
        } else {
          const comp = state.companions.find((m) => m.id === v.id);
          if (comp && comp.alive && !comp.ko) {
            applyEntityDamage(comp, ARCHER_DAMAGE, false);
            comp.hurtTintFrames = 3;
            comp.hitFlash = 0.2;
            if (comp.hp <= 0) {
              comp.hp = 0;
              comp.ko = true;
            }
            log(state, { kind: 'hit', archerId: p.ownerId, x: p.x, y: p.y, target: v.id });
          }
        }
        done = true;
        break;
      }
    }
    if (!done && p.life > 0) keep.push(p);
  }
  state.archerArrows = keep;
}
