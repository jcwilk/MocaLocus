import {
  COMPANION_STRIKE,
  companionOverlapsBossBody,
  enemyById,
  isInBossDanger,
  SPREAD_MIN_HERO_DIST,
  SPREAD_MIN_PEER_DIST,
  type EnemyRef,
} from './companions.ts';
import { facingFromAxes } from './combat.ts';
import { bladeHitsDrawnBody } from './poseGeometry.ts';
import {
  ARENA,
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
export const ARENA_INSET = {
  x: ARENA.pad + 8,
  y: ARENA.pad + 60,
  maxX: ARENA.w - ARENA.pad - 8,
  maxY: ARENA.groundY,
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

function spreadMayEngageBoss(state: SimState, comp: Companion): boolean {
  const waiters = state.companions
    .filter((c) => !c.ko && c.alive && c.stance === 'spread')
    .sort((a, b) => b.reachWaitTime - a.reachWaitTime);
  const slot = waiters.findIndex((c) => c.id === comp.id);
  return slot >= 0 && slot <= 1;
}

export function spreadSpacingHolds(state: SimState, comp: Companion, x: number, y: number): boolean {
  const hero = state.hero;
  if (dist(x, y, hero.x, hero.y) < SPREAD_MIN_HERO_DIST) return false;
  for (const other of state.companions) {
    if (other.id === comp.id || other.ko || !other.alive) continue;
    if (dist(x, y, other.x, other.y) < SPREAD_MIN_PEER_DIST) return false;
  }
  return true;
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

function pointBlockedByObstacle(obstacles: Rect[], x: number, y: number, bodyR: number): boolean {
  const pad = bodyR + 2;
  for (const o of obstacles) {
    if (x + pad > o.x && x - pad < o.x + o.w && y + pad > o.y && y - pad < o.y + o.h) {
      return true;
    }
  }
  return false;
}

function inArena(x: number, y: number): boolean {
  return x >= ARENA_INSET.x && x <= ARENA_INSET.maxX && y >= ARENA_INSET.y && y <= ARENA_INSET.maxY;
}

function spreadRoleSlot(comp: Companion): number {
  if (comp.role === 'front') return 1;
  if (comp.role === 'flank') return 3;
  if (comp.role === 'back') return 5;
  return 0;
}

function spreadWaitPoint(state: SimState, comp: Companion): { x: number; y: number } {
  const hero = state.hero;
  const baseSlot = spreadRoleSlot(comp) + comp.approachSide;
  for (let t = 0; t < 8; t++) {
    const angle = ((baseSlot + t) % 8) * (Math.PI / 4);
    const x = hero.x + Math.cos(angle) * (SPREAD_MIN_HERO_DIST + 12);
    const y = hero.y + Math.sin(angle) * (SPREAD_MIN_HERO_DIST + 12);
    if (!inArena(x, y)) continue;
    if (pointBlockedByObstacle(state.obstacles, x, y, comp.bodyR)) continue;
    if (!spreadSpacingHolds(state, comp, x, y)) continue;
    let peerOk = true;
    for (const other of state.companions) {
      if (other.id === comp.id || other.ko || !other.alive) continue;
      const oAngle = spreadRoleSlot(other) * (Math.PI / 4);
      const ogx = hero.x + Math.cos(oAngle) * (SPREAD_MIN_HERO_DIST + 12);
      const ogy = hero.y + Math.sin(oAngle) * (SPREAD_MIN_HERO_DIST + 12);
      if (dist(x, y, ogx, ogy) < SPREAD_MIN_PEER_DIST) {
        peerOk = false;
        break;
      }
    }
    if (peerOk) return clampCompanionPoint(x, y);
  }
  const angle = spreadRoleSlot(comp) * (Math.PI / 4);
  const x = hero.x + Math.cos(angle) * SPREAD_MIN_HERO_DIST;
  const y = hero.y + Math.sin(angle) * SPREAD_MIN_HERO_DIST;
  return clampCompanionPoint(x, y);
}

function clampCompanionPoint(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(ARENA_INSET.maxX, Math.max(ARENA_INSET.x, x)),
    y: Math.min(ARENA_INSET.maxY, Math.max(ARENA_INSET.y, y)),
  };
}

export function findCompanionStandPoint(
  state: SimState,
  comp: Companion,
  target: EnemyRef,
  stance: CompanionStance,
): { x: number; y: number } | null {
  const kind = targetKind(state, target);
  const minRing = kind === 'boss' ? 14 : 10;
  const maxRing = kind === 'boss' ? 50 : 36;
  let best: { x: number; y: number; d: number } | null = null;
  for (let k = 0; k < 8; k++) {
    const angle = comp.approachSide * (Math.PI / 4) + k * (Math.PI / 4);
    for (let ring = minRing; ring <= maxRing; ring += 3) {
      const px = target.x + Math.cos(angle) * ring;
      const py = target.y + Math.sin(angle) * ring;
      if (!inArena(px, py)) continue;
      if (pointBlockedByObstacle(state.obstacles, px, py, comp.bodyR)) continue;
      if (stance === 'spread' && !spreadSpacingHolds(state, comp, px, py)) continue;
      const face = facingFromAxes(target.x - px, target.y - py, comp.facing);
      if (!companionDrawnBladeHitsTarget(px, py, face, target, state)) continue;
      if (
        kind === 'boss' &&
        companionOverlapsBossBody({ ...comp, x: px, y: py }, state.boss)
      ) {
        continue;
      }
      const d = dist(px, py, comp.x, comp.y);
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
    if (!target || dist(comp.x, comp.y, target.x, target.y) > 52) {
      const g = moveToward(comp, comp.holdAnchorX, comp.holdAnchorY, SEEK_SPEED * 0.85);
      return { ...g, facing: g.dx || g.dy ? facingFromAxes(g.dx, g.dy, comp.facing) : null, startSwing: false };
    }
    const face = facingFromAxes(target.x - comp.x, target.y - comp.y, comp.facing);
    if (companionDrawnBladeHitsTarget(comp.x, comp.y, face, target, state) && comp.attackCooldown <= 0) {
      return { dx: 0, dy: 0, facing: face, startSwing: true };
    }
    return { dx: 0, dy: 0, facing: face, startSwing: false };
  }

  if (!target) {
    comp.meleePhase = 'wait';
    comp.reachWaitTime += dt;
    if (stance === 'spread') {
      const wait = spreadWaitPoint(state, comp);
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
      const f =
        move.dx !== 0 || move.dy !== 0
          ? facingFromAxes(move.dx, move.dy, comp.facing)
          : comp.facing;
      return { dx: move.dx, dy: move.dy, facing: f, startSwing: false };
    }
    return noop;
  }

  if (stance !== 'aggressive' && stance !== 'spread') return noop;

  const partyDistToTarget = dist(state.hero.x, state.hero.y, target.x, target.y);
  if (stance === 'spread' && partyDistToTarget > SPREAD_MIN_HERO_DIST * 2.5) {
    comp.meleePhase = 'wait';
    const wait = spreadWaitPoint(state, comp);
    comp.standX = wait.x;
    comp.standY = wait.y;
    const move = moveToward(comp, wait.x, wait.y, SEEK_SPEED * 0.85);
    const f =
      move.dx !== 0 || move.dy !== 0
        ? facingFromAxes(move.dx, move.dy, comp.facing)
        : comp.facing;
    return { dx: move.dx, dy: move.dy, facing: f, startSwing: false };
  }

  if (comp.recoverTime > 0) {
    comp.recoverTime -= dt;
    comp.meleePhase = 'recover';
    if (comp.recoverTime <= 0 && stance === 'spread') {
      comp.meleePhase = 'wait';
      comp.reachWaitTime = 0;
    }
    const backGoal =
      stance === 'spread'
        ? spreadWaitPoint(state, comp)
        : (() => {
            const awayLen = dist(comp.x, comp.y, target.x, target.y) || 1;
            return {
              x: comp.x + ((comp.x - target.x) / awayLen) * 14,
              y: comp.y + ((comp.y - target.y) / awayLen) * 14,
            };
          })();
    const back = moveToward(comp, backGoal.x, backGoal.y, RECOVER_SPEED);
    return { ...back, facing: null, startSwing: false };
  }

  if (comp.meleePhase === 'wait') {
    comp.reachWaitTime += dt;
    for (const ally of state.companions) {
      if (ally.id !== comp.id && ally.stance === 'spread' && !ally.ko && ally.alive && ally.meleePhase === 'seek') {
        comp.reachWaitTime += dt * 0.35;
      }
    }
    const wait = stance === 'spread' ? spreadWaitPoint(state, comp) : { x: comp.x, y: comp.y };
    comp.standX = wait.x;
    comp.standY = wait.y;
    if (comp.reachWaitTime > 4) {
      comp.approachSide = (comp.approachSide + 1) % 8;
      comp.meleePhase = 'seek';
      comp.reachWaitTime = 0;
      comp.stuckTime = 0;
    }
  }

  if (comp.meleePhase !== 'wait') {
    const closeQuarters =
      stance === 'spread' && partyDistToTarget <= SPREAD_MIN_HERO_DIST * 1.85;
    let stand = closeQuarters
      ? findCompanionStandPoint(state, comp, target, 'aggressive')
      : findCompanionStandPoint(state, comp, target, stance);
    const spacedStand = stand;
    if (!stand && stance === 'spread' && spreadMayEngageBoss(state, comp)) {
      stand = findCompanionStandPoint(state, comp, target, 'aggressive');
    }
    if (!stand && stance === 'spread') {
      comp.meleePhase = 'wait';
      stand = spreadWaitPoint(state, comp);
    }
    if (stand) {
      comp.standX = stand.x;
      comp.standY = stand.y;
      if (stance === 'spread' && !closeQuarters && !spacedStand) {
        comp.meleePhase = spreadMayEngageBoss(state, comp) ? 'seek' : 'wait';
      } else if (
        stance === 'spread' &&
        !closeQuarters &&
        spacedStand &&
        !spreadSpacingHolds(state, comp, stand.x, stand.y)
      ) {
        comp.meleePhase = 'wait';
      } else {
        comp.meleePhase = 'seek';
      }
    } else if (stance === 'aggressive') {
      comp.standX = target.x;
      comp.standY = target.y;
      comp.meleePhase = 'seek';
    } else {
      comp.meleePhase = 'wait';
    }
  }

  const atStand = dist(comp.x, comp.y, comp.standX, comp.standY) <= STAND_EPS;
  const face = facingFromAxes(target.x - comp.x, target.y - comp.y, comp.facing);

  if (atStand && comp.attackCooldown <= 0) {
    if (
      !isInBossDanger(state.boss, comp.x, comp.y) &&
      companionDrawnBladeHitsTarget(comp.x, comp.y, face, target, state) &&
      !(state.boss.alive && target.id === state.boss.id && companionOverlapsBossBody(comp, state.boss))
    ) {
      comp.meleePhase = 'seek';
      comp.stuckTime = 0;
      comp.reachWaitTime = 0;
      comp.reachWaitTime = 0;
      return { dx: 0, dy: 0, facing: face, startSwing: true };
    }
  }

  const prevDist = dist(comp.x, comp.y, comp.standX, comp.standY);
  const move = moveToward(comp, comp.standX, comp.standY, SEEK_SPEED);
  const nextDist = dist(comp.x + move.dx, comp.y + move.dy, comp.standX, comp.standY);
  if (nextDist >= prevDist - 0.05) comp.stuckTime += dt;
  else comp.stuckTime = 0;
  if (comp.stuckTime >= 1) {
    comp.approachSide = (comp.approachSide + 1) % 8;
    comp.stuckTime = 0;
    comp.meleePhase = 'wait';
    comp.reachWaitTime = Math.min(comp.reachWaitTime, 3.5);
  }

  const f = move.dx !== 0 || move.dy !== 0 ? facingFromAxes(move.dx, move.dy, comp.facing) : face;
  return { dx: move.dx, dy: move.dy, facing: f, startSwing: false };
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

export function onCompanionSwingEnded(comp: Companion, stance: CompanionStance = comp.stance): void {
  comp.recoverTime = stance === 'spread' ? 0.14 : 0.28;
  comp.meleePhase = 'recover';
}