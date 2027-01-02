import { circleRectOverlap, WALK_SPEED, type MoveBounds } from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyHeroLightHurt } from './heroHurt.ts';
import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import { applyImpContactMove } from './tickContactMove.ts';
import { impWalkSpec, planArenaPath } from './arenaPath.ts';
import type { Facing4, Imp, Rect, SimState } from './types.ts';

/**
 * v0.2.51 / DR-288..290: the Charger, a charging melee enemy in each Corridors leader pack.
 * Defaults (tunable here):
 */
/** Very short body cue (crouch/lean) before each charge. */
export const CHARGER_CUE = 0.3;
export const CHARGER_CHARGE_TIME = 0.9;
/** Charge speed in px/s (hero walk is 120 px/s). */
export const CHARGER_SPEED = 250;
/** Slight tracking: max turn while charging, rad/s. */
export const CHARGER_TURN = 0.7;
/** Recovery after a charge, then a short cooldown before the next cue. */
export const CHARGER_RECOVER = 0.9;
export const CHARGER_COOLDOWN = 0.8;
export const CHARGER_TRIGGER_RANGE = 230;
export const CHARGER_MIN_RANGE = 40;
export const CHARGER_HP = 70;
export const CHARGER_SLASH_DAMAGE = 6;
export const CHARGER_SLASH_REACH = 46;
/** Half-width of one slash, radians. */
export const CHARGER_SLASH_HALF = 0.42;
/** Slash offsets from the charge heading (fan), and times into the charge. */
export const CHARGER_SLASH_OFFSETS = [-0.55, 0, 0.55];
export const CHARGER_SLASH_TIMES = [0.12, 0.4, 0.68];
export const CHARGER_SLASH_VISIBLE = 0.14;

export type ChargerPhase = 'idle' | 'cue' | 'charge' | 'recover';

export interface ChargerSlash {
  x: number;
  y: number;
  angle: number;
  t: number;
}

export interface ChargerEvent {
  kind: 'cue' | 'charge' | 'slash' | 'hit' | 'wall' | 'end';
  chargerId: string;
  t: number;
  x: number;
  y: number;
  angle?: number;
  target?: string;
  phase?: string;
}
export const chargerLog: ChargerEvent[] = [];
function log(state: SimState, e: Omit<ChargerEvent, 't'>): void {
  chargerLog.push({ ...e, t: state.elapsed });
  if (chargerLog.length > 4000) chargerLog.splice(0, 2000);
}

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

function faceAngle(imp: Imp, a: number): void {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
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

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function endCharge(state: SimState, c: Imp, why: 'wall' | 'end'): void {
  c.chargerPhase = 'recover';
  c.chargerTimer = CHARGER_RECOVER + CHARGER_COOLDOWN;
  log(state, { kind: why, chargerId: c.id, x: c.x, y: c.y });
}

function slash(state: SimState, c: Imp, index: number): void {
  const heading = c.chargerAngle ?? 0;
  const angle = heading + (CHARGER_SLASH_OFFSETS[index] ?? 0);
  (state.chargerSlashes ??= []).push({ x: c.x, y: c.y - 10, angle, t: CHARGER_SLASH_VISIBLE });
  log(state, { kind: 'slash', chargerId: c.id, x: c.x, y: c.y, angle });
  const hit = (c.chargerSlashHits ??= []);
  for (const v of partyMembers(state)) {
    const dx = v.x - c.x;
    const dy = v.y - 6 - (c.y - 10);
    const d = Math.hypot(dx, dy);
    if (d > CHARGER_SLASH_REACH + v.bodyR * 0.5) continue;
    if (d > 6 && Math.abs(angleDiff(Math.atan2(dy, dx), angle)) > CHARGER_SLASH_HALF + Math.atan2(v.bodyR * 0.5, Math.max(d, 1))) continue;
    if (attackLineBlockedByObstacles(c.x, c.y - 10, v.x, v.y - 6, state.obstacles)) continue;
    const key = index + ':' + v.id;
    if (hit.includes(key)) continue;
    hit.push(key);
    if (v.id === state.hero.id) {
      const hero = state.hero;
      if (hero.shieldActive > 0 || hero.iFrames > 0) continue;
      applyHeroLightHurt(state, hero, CHARGER_SLASH_DAMAGE, c.facing);
    } else {
      const comp = state.companions.find((m) => m.id === v.id);
      if (!comp || comp.ko || !comp.alive) continue;
      applyEntityDamage(comp, CHARGER_SLASH_DAMAGE, false);
      comp.hurtTintFrames = 3;
      comp.hitFlash = 0.2;
      if (comp.hp <= 0) {
        comp.hp = 0;
        comp.ko = true;
      }
    }
    log(state, { kind: 'hit', chargerId: c.id, x: v.x, y: v.y, target: v.id, angle });
  }
}

export function stepChargers(state: SimState, dt: number, bounds: MoveBounds): void {
  const chargers = state.imps.filter((m) => m.groupRole === 'charger');
  if (!chargers.length) return;
  const party = partyMembers(state);
  for (const c of chargers) {
    if (!c.alive) continue;
    c.chargerPhase ??= 'idle';
    c.chargerTimer ??= 0.5;
    c.chargerAngle ??= 0;
    // DR-290: never stunned. Hit reactions do not interrupt the cue or the charge.
    const group = state.leaderGroups?.find((g) => g.id === c.groupId);
    const hero = state.hero.alive ? state.hero : null;
    const target = hero ?? party[0] ?? null;

    if (c.chargerPhase === 'cue') {
      c.chargerTimer -= dt;
      c.lastMoveDist = 0;
      if (target) {
        c.chargerAngle = Math.atan2(target.y - 6 - (c.y - 10), target.x - c.x);
        faceAngle(c, c.chargerAngle);
      }
      if (c.chargerTimer <= 0) {
        c.chargerPhase = 'charge';
        c.chargerTimer = CHARGER_CHARGE_TIME;
        c.chargerSlashDone = 0;
        c.chargerSlashHits = [];
        log(state, { kind: 'charge', chargerId: c.id, x: c.x, y: c.y, angle: c.chargerAngle });
      }
      continue;
    }

    if (c.chargerPhase === 'charge') {
      const elapsed = CHARGER_CHARGE_TIME - c.chargerTimer;
      c.chargerTimer -= dt;
      // Slight tracking of the hero.
      if (target) {
        const want = Math.atan2(target.y - 6 - (c.y - 10), target.x - c.x);
        const diff = angleDiff(want, c.chargerAngle);
        const maxTurn = CHARGER_TURN * dt;
        c.chargerAngle += Math.max(-maxTurn, Math.min(maxTurn, diff));
      }
      faceAngle(c, c.chargerAngle);
      const step = CHARGER_SPEED * dt;
      const px = c.x;
      const py = c.y;
      applyImpContactMove(state, c, Math.cos(c.chargerAngle) * step, Math.sin(c.chargerAngle) * step, bounds);
      const moved = Math.hypot(c.x - px, c.y - py);
      // Only walls end a charge early; bumping into the hero, allies or other enemies does not.
      const ax = c.x + Math.cos(c.chargerAngle) * (c.bodyR + 1.5);
      const ay = c.y + Math.sin(c.chargerAngle) * (c.bodyR + 1.5);
      const inWall = moved < step * 0.35 && state.obstacles.some((o) =>
        circleRectOverlap(c.x, c.y, c.bodyR + 0.5, o) || circleRectOverlap(ax, ay, 1.5, o));
      // Slashes in a fan while charging.
      const now = CHARGER_CHARGE_TIME - c.chargerTimer;
      while ((c.chargerSlashDone ?? 0) < CHARGER_SLASH_TIMES.length && now >= CHARGER_SLASH_TIMES[c.chargerSlashDone ?? 0]!) {
        slash(state, c, c.chargerSlashDone ?? 0);
        c.chargerSlashDone = (c.chargerSlashDone ?? 0) + 1;
      }
      void elapsed;
      if (inWall) {
        endCharge(state, c, 'wall');
        continue;
      }
      if (c.chargerTimer <= 0) endCharge(state, c, 'end');
      continue;
    }

    if (c.chargerPhase === 'recover') {
      c.chargerTimer -= dt;
      c.lastMoveDist = 0;
      if (c.chargerTimer <= 0) c.chargerPhase = 'idle';
      continue;
    }

    // idle
    const awake = !!group && (group.awake || !group.leaderAlive);
    if (!awake) {
      const pack = state.imps.filter((m) => m !== c && m.alive && m.groupRole && m.groupId === c.groupId);
      const leader = pack.find((m) => m.groupRole === 'leader');
      if (leader) {
        // Roam beside the pack, on the leader's flank opposite the wand.
        const tx = leader.x + 40;
        const ty = leader.y + 6;
        if (Math.hypot(tx - c.x, ty - c.y) > 8) moveToward(state, c, tx, ty, WALK_SPEED * 1.2, bounds);
        else c.lastMoveDist = 0;
        c.facing = leader.facing;
      }
      continue;
    }
    if (!target) continue;
    const d = Math.hypot(target.x - c.x, target.y - c.y);
    const los = !attackLineBlockedByObstacles(c.x, c.y - 10, target.x, target.y - 6, state.obstacles);
    if (d <= CHARGER_TRIGGER_RANGE && d >= CHARGER_MIN_RANGE && los) {
      c.chargerPhase = 'cue';
      c.chargerTimer = CHARGER_CUE;
      c.chargerAngle = Math.atan2(target.y - 6 - (c.y - 10), target.x - c.x);
      faceAngle(c, c.chargerAngle);
      log(state, { kind: 'cue', chargerId: c.id, x: c.x, y: c.y, target: target.id });
      continue;
    }
    if (d > CHARGER_MIN_RANGE) moveToward(state, c, target.x, target.y, WALK_SPEED * 1.15, bounds);
    else c.lastMoveDist = 0;
  }
}

export function stepChargerSlashes(state: SimState, dt: number): void {
  const list = state.chargerSlashes;
  if (!list || !list.length) return;
  for (const s of list) s.t -= dt;
  state.chargerSlashes = list.filter((s) => s.t > 0);
}
