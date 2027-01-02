import { circleRectOverlap, type MoveBounds } from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { beginDeathAnim } from './victimHitVisual.ts';
import { damageWithArmorBreak } from './combat.ts';
import { pushScenarioEvent } from './scenarioEvents.ts';
import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import { applyCompanionContactMove } from './tickContactMove.ts';
import { corridorFollowSlot, routeCompanionToStand } from './companionMelee.ts';
import { activeLevel } from './levels.ts';
import { isHolding } from './companionOrders.ts';
import type { Companion, Facing4, Rect, SimState } from './types.ts';

/**
 * v0.2.50 / DR-279, DR-284..287: the three allies are ranged attackers.
 * Defaults (tunable here):
 */
export const ALLY_BOLT_DAMAGE = 6;
export const ALLY_BOLT_RANGE = 250;
export const ALLY_BOLT_SPEED = 300;
/** Gentle homing: maximum turn rate in radians per second. */
export const ALLY_BOLT_TURN = 2.2;
export const ALLY_CAST_ANTICIPATION = 0.22;
export const ALLY_CAST_FOLLOW = 0.16;
export const ALLY_SHOT_GAP = 0.9;
/** DR-286: step back when an enemy is closer than this; stop once it is beyond the release distance. */
export const ALLY_BACKOFF_DIST = 75;
export const ALLY_BACKOFF_RELEASE = 115;
/** DR-286: an ally at or below this fraction of max HP is hurt and retreats behind the hero. */
export const ALLY_HURT_FRACTION = 0.5;
/** Backing off only applies while the ally is within this distance of the hero; otherwise it catches up. */
export const ALLY_LEASH = 150;

export interface AllyBolt {
  id: number;
  ownerId: string;
  targetId: string | null;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  /** Heading at launch, for the curve check. */
  launchAngle: number;
  maxTurnSeen: number;
}

export interface AllyEvent {
  kind: 'cast' | 'shot' | 'hit' | 'blocked' | 'expire';
  allyId: string;
  t: number;
  target?: string | null;
  x: number;
  y: number;
  curved?: number;
}
export const allyLog: AllyEvent[] = [];
function log(state: SimState, e: Omit<AllyEvent, 't'>): void {
  allyLog.push({ ...e, t: state.elapsed });
  if (allyLog.length > 4000) allyLog.splice(0, 2000);
}

let nextBoltId = 1;

interface Foe { id: string; x: number; y: number; bodyR: number }

function foeDormant(state: SimState, id: string): boolean {
  if (state.boss.id === id) return (state.levelId ?? 'arena') === 'corridors' && state.boss.state === 'idle';
  const imp = state.imps.find((i) => i.id === id);
  if (!imp) return false;
  if (imp.dormant === true) return true;
  if (imp.groupRole) {
    const g = state.leaderGroups?.find((x) => x.id === imp.groupId);
    return !!g && !g.awake && g.leaderAlive;
  }
  return false;
}

function foes(state: SimState, includeDormant = false): Foe[] {
  const out: Foe[] = [];
  for (const i of state.imps) if (i.alive && (includeDormant || !foeDormant(state, i.id))) out.push(i);
  if (state.boss.alive && (includeDormant || !foeDormant(state, state.boss.id))) out.push(state.boss);
  return out;
}

function nearestFoe(list: Foe[], x: number, y: number): Foe | null {
  let best: Foe | null = null;
  let bd = Infinity;
  for (const f of list) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

function face(c: Companion, dx: number, dy: number): void {
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  const f: Facing4 = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  c.facing = f;
}

function blocked(obstacles: readonly Rect[], x: number, y: number, r: number): boolean {
  return obstacles.some((o) => circleRectOverlap(x, y, r, o));
}



const allyPaths = new WeakMap<Companion, { path: { x: number; y: number }[]; at: number; tx: number; ty: number }>();

function moveAlly(state: SimState, c: Companion, tx: number, ty: number, speed: number, bounds: MoveBounds): void {
  void allyPaths;
  const route = routeCompanionToStand(state, c, tx, ty);
  const gx = route.x;
  const gy = route.y;
  const dx = gx - c.x;
  const dy = gy - c.y;
  const d = Math.hypot(dx, dy);
  if (d < 1.5) {
    c.lastMoveDist = 0;
    return;
  }
  const step = Math.min(speed, d);
  c.standGoalX = gx;
  c.standGoalY = gy;
  c.standX = gx;
  c.standY = gy;
  applyCompanionContactMove(state, c, (dx / d) * step, (dy / d) * step, bounds);
}

function behindHero(state: SimState, c: Companion): { x: number; y: number } {
  if (activeLevel().id !== 'arena') return corridorFollowSlot(state, c);
  const back: Record<string, [number, number]> = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] };
  const [bx, by] = back[state.hero.facing] ?? [0, 1];
  const i = Math.max(0, state.companions.indexOf(c));
  const side = (i - 1) * 26;
  return { x: state.hero.x + bx * (44 + i * 8) - by * side, y: state.hero.y + by * (44 + i * 8) + bx * side };
}

function fireBolt(state: SimState, c: Companion, target: Foe): void {
  const ox = c.x;
  const oy = c.y - 18;
  const dx = target.x - ox;
  const dy = target.y - 10 - oy;
  const d = Math.hypot(dx, dy) || 1;
  const list = (state.allyBolts ??= []);
  list.push({
    id: nextBoltId++,
    ownerId: c.id,
    targetId: target.id,
    x: ox, y: oy, px: ox, py: oy,
    vx: (dx / d) * ALLY_BOLT_SPEED,
    vy: (dy / d) * ALLY_BOLT_SPEED,
    life: 2.2,
    launchAngle: Math.atan2(dy, dx),
    maxTurnSeen: 0,
  });
  log(state, { kind: 'shot', allyId: c.id, target: target.id, x: ox, y: oy });
}

export function stepRangedAllies(state: SimState, dt: number, bounds: MoveBounds): void {
  const awake = foes(state);
  const all = foes(state, true);
  for (const c of state.companions) {
    if (!c.alive || c.ko) continue;
    c.allyCast ??= 'idle';
    c.allyTimer ??= 0.3 + state.companions.indexOf(c) * 0.15;
    c.allyFollow ??= 0;
    c.swingActive = false;
    if (c.allyFollow > 0) c.allyFollow = Math.max(0, c.allyFollow - dt);

    const holding = isHolding(c);
    const hurt = c.hp <= c.maxHp * ALLY_HURT_FRACTION;
    const threat = nearestFoe(all, c.x, c.y);
    const threatD = threat ? Math.hypot(threat.x - c.x, threat.y - c.y) : Infinity;
    if (c.allyBacking && threatD > ALLY_BACKOFF_RELEASE) c.allyBacking = false;
    if (!c.allyBacking && threat && threatD < ALLY_BACKOFF_DIST && !foeDormant(state, threat.id)) c.allyBacking = true;

    if (holding) {
      // DR-287: stay exactly where the Hold order was given.
      c.lastMoveDist = 0;
    } else if (hurt) {
      const slot = behindHero(state, c);
      // Go behind the hero, a little further back than the normal follow slot.
      const bx = slot.x + (slot.x - state.hero.x) * 0.4;
      const by = slot.y + (slot.y - state.hero.y) * 0.4;
      if (Math.hypot(bx - c.x, by - c.y) > 8) moveAlly(state, c, bx, by, 2.8, bounds);
    } else if (c.allyBacking && threat && Math.hypot(state.hero.x - c.x, state.hero.y - c.y) < ALLY_LEASH) {
      const dx = c.x - threat.x;
      const dy = c.y - threat.y;
      const d = Math.hypot(dx, dy) || 1;
      // Step back, biased toward the hero so the ally stays with the party.
      let rx = dx / d + (state.hero.x - c.x) / (Math.hypot(state.hero.x - c.x, state.hero.y - c.y) || 1) * 0.6;
      let ry = dy / d + (state.hero.y - c.y) / (Math.hypot(state.hero.x - c.x, state.hero.y - c.y) || 1) * 0.6;
      const rm = Math.hypot(rx, ry) || 1;
      rx /= rm; ry /= rm;
      moveAlly(state, c, c.x + rx * 40, c.y + ry * 40, 2.6, bounds);
    } else {
      const slot = behindHero(state, c);
      const near = nearestFoe(awake, c.x, c.y);
      const heroD = Math.hypot(state.hero.x - c.x, state.hero.y - c.y);
      const noLos = !!near && Math.hypot(near.x - c.x, near.y - c.y) <= ALLY_BOLT_RANGE
        && (c.allySeekLos === true
          || attackLineBlockedByObstacles(c.x, c.y - 18, near.x, near.y - 10, state.obstacles));
      if (c.allySeekLos && near && !attackLineBlockedByObstacles(c.x, c.y - 18, near.x, near.y - 10, state.obstacles)
        && Math.hypot(near.x - c.x, near.y - c.y) <= ALLY_BOLT_RANGE) {
        // Reached a spot with a clear shot; stop seeking once a bolt actually lands (see stepAllyBolts).
      }
      if (!near) c.allySeekLos = false;
      if (noLos && near && heroD < ALLY_LEASH + 60) {
        // Target is close but behind a wall: step toward it (routing around the wall) to get a shot.
        moveAlly(state, c, near.x, near.y, 2.4, bounds);
      } else if (Math.hypot(slot.x - c.x, slot.y - c.y) > 10) moveAlly(state, c, slot.x, slot.y, 2.6, bounds);
      else c.lastMoveDist = 0;
    }

    // DR-285: target the enemy nearest to this ally.
    const target = nearestFoe(awake, c.x, c.y);
    if (target) face(c, target.x - c.x, target.y - c.y);
    c.targetId = target?.id ?? null;

    if (c.allyCast === 'cast') {
      c.allyTimer -= dt;
      if (c.allyTimer <= 0) {
        const aim = awake.find((f) => f.id === c.allyTargetId) ?? target;
        if (aim) fireBolt(state, c, aim);
        c.allyCast = 'idle';
        c.allyTimer = ALLY_SHOT_GAP;
        c.allyFollow = ALLY_CAST_FOLLOW;
      }
      continue;
    }
    c.allyTimer -= dt;
    if (c.allyTimer <= 0 && target) {
      const d = Math.hypot(target.x - c.x, target.y - c.y);
      const los = !attackLineBlockedByObstacles(c.x, c.y - 18, target.x, target.y - 10, state.obstacles);
      if (d <= ALLY_BOLT_RANGE && los) {
        c.allyCast = 'cast';
        c.allyTimer = ALLY_CAST_ANTICIPATION;
        c.allyTargetId = target.id;
        log(state, { kind: 'cast', allyId: c.id, target: target.id, x: c.x, y: c.y });
      }
    }
  }
}

function sweptWall(b: AllyBolt, obstacles: readonly Rect[]): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - b.px, b.y - b.py) / 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (blocked(obstacles, b.px + (b.x - b.px) * t, b.py + (b.y - b.py) * t, 3)) return true;
  }
  return false;
}

function damageFoe(state: SimState, b: AllyBolt, f: Foe): void {
  const ent = state.boss.id === f.id ? state.boss : state.imps.find((i) => i.id === f.id);
  if (!ent || !ent.alive) return;
  const dmg = damageWithArmorBreak(ALLY_BOLT_DAMAGE, ent.armorBreakTimer ?? 0);
  applyEntityDamage(ent, dmg, false);
  pushScenarioEvent(state, { kind: 'hit_landed', attacker: b.ownerId, target: ent.id, damage: dmg, fullGauge: true });
  ent.hurtTintFrames = 3;
  ent.hitFlash = 0.2;
  log(state, { kind: 'hit', allyId: b.ownerId, target: f.id, x: b.x, y: b.y, curved: b.maxTurnSeen });
  const owner = state.companions.find((c) => c.id === b.ownerId);
  if (owner) owner.allySeekLos = false;
  if (ent.hp <= 0) {
    ent.hp = 0;
    ent.alive = false;
    beginDeathAnim(ent);
    if (ent === state.boss) state.boss.state = 'dead';
    pushScenarioEvent(state, { kind: 'death', target: ent.id });
  }
}

export function stepAllyBolts(state: SimState, dt: number): void {
  const list = state.allyBolts;
  if (!list || !list.length) return;
  const keep: AllyBolt[] = [];
  for (const b of list) {
    b.px = b.x;
    b.py = b.y;
    b.life -= dt;
    const live = foes(state, true);
    let target = live.find((f) => f.id === b.targetId) ?? null;
    if (!target) {
      target = nearestFoe(live, b.x, b.y);
      b.targetId = target?.id ?? null;
    }
    if (target) {
      const speed = Math.hypot(b.vx, b.vy) || ALLY_BOLT_SPEED;
      const want = Math.atan2(target.y - 10 - b.y, target.x - b.x);
      const cur = Math.atan2(b.vy, b.vx);
      let diff = want - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = ALLY_BOLT_TURN * dt;
      const next = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
      b.vx = Math.cos(next) * speed;
      b.vy = Math.sin(next) * speed;
      let turned = Math.abs(next - b.launchAngle) % (Math.PI * 2);
      if (turned > Math.PI) turned = Math.PI * 2 - turned;
      b.maxTurnSeen = Math.max(b.maxTurnSeen, turned);
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    let done = false;
    if (sweptWall(b, state.obstacles)) {
      done = true;
      log(state, { kind: 'blocked', allyId: b.ownerId, x: b.x, y: b.y });
      const owner = state.companions.find((c) => c.id === b.ownerId);
      if (owner) owner.allySeekLos = true;
    } else {
      for (const f of live) {
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - b.px, b.y - b.py) / 3));
        let hit = false;
        for (let i = 0; i <= steps && !hit; i++) {
          const t = i / steps;
          const x = b.px + (b.x - b.px) * t;
          const y = b.py + (b.y - b.py) * t;
          hit = Math.hypot(f.x - x, f.y - 8 - y) <= f.bodyR + 5;
        }
        if (hit) {
          damageFoe(state, b, f);
          done = true;
          break;
        }
      }
    }
    if (!done && b.life > 0) keep.push(b);
    else if (!done) log(state, { kind: 'expire', allyId: b.ownerId, x: b.x, y: b.y });
  }
  state.allyBolts = keep;
}
