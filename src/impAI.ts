import { IMP_LUNGE } from './animation.ts';
import {
  armPostChopSlow,
  impWalkSpeedMultiplier,
  tickPostChopSlow,
} from './heroPostChopSlow.ts';
import {
  bodiesOverlap,
  facingFromAxes,
  trySlideMove,
  WALK_SPEED,
  type ActorBody,
} from './combat.ts';
import { applyImpHitFeel } from './hitFeel.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { BODY_HURTBOXES, COMBAT, type Companion, type Hero, type Imp, type Rect, type SimState } from './types.ts';

export type ImpAiPhase = 'approach' | 'charge' | 'lunge' | 'retreat' | 'recharge';

export const IMP_LUNGE_RANGE = { min: 18, max: 38, stand: 30 } as const;
export const IMP_RETREAT_DIST = { min: 60, max: 90 } as const;
/** Short windup (Nathan v0.2.16): ~0.35 s with small per-imp variation. */
export const IMP_CHARGE_SECONDS = { min: 0.32, max: 0.38 } as const;
export const IMP_RECHARGE_SECONDS = { min: 0.95, max: 1.55 } as const;
/** During recharge, back away from party members closer than this (recharge timer unchanged). */
export const IMP_RECHARGE_FLEE_DIST = 65;
export const APPROACH_UNSTICK_DIST = 20;
/** Switch approach target if still outside lunge band after this many seconds. */
export const IMP_APPROACH_TARGET_SWITCH_SEC = 2;
const WAYPOINT_PAD = 4;
export const IMP_LUNGE_DIR_LOCK_SEC = 0.1;
/** Total time an imp may stay in retreat before recharge (never extended). */
export const IMP_RETREAT_BUDGET_SEC = 2.5;
export const IMP_SOFT_SEP_DIST = 14;

export interface MoveBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface ImpAiDeps {
  obstacles: Rect[];
  bodiesFor(impId: string): ActorBody[];
  bounds: MoveBounds;
}

export interface ImpMeleeTargets {
  hero: Hero;
  companions: Companion[];
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/** Push imp feet out of scenery so slide-move can make progress. */
export function nudgeImpOutOfObstacles(imp: Imp, obstacles: Rect[], bounds: MoveBounds): void {
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const o of obstacles) {
      if (!circleRectOverlap(imp.x, imp.y, imp.bodyR, o)) continue;
      const nx = Math.max(o.x, Math.min(imp.x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(imp.y, o.y + o.h));
      let dx = imp.x - nx;
      let dy = imp.y - ny;
      let d = Math.hypot(dx, dy);
      if (d < 1e-4) {
        const left = imp.x - (o.x - imp.bodyR);
        const right = o.x + o.w + imp.bodyR - imp.x;
        const top = imp.y - (o.y - imp.bodyR);
        const bottom = o.y + o.h + imp.bodyR - imp.y;
        const minEdge = Math.min(left, right, top, bottom);
        if (minEdge === left) {
          imp.x = o.x - imp.bodyR - 0.5;
          moved = true;
          continue;
        }
        if (minEdge === right) {
          imp.x = o.x + o.w + imp.bodyR + 0.5;
          moved = true;
          continue;
        }
        if (minEdge === top) {
          imp.y = o.y - imp.bodyR - 0.5;
          moved = true;
          continue;
        }
        imp.y = o.y + o.h + imp.bodyR + 0.5;
        moved = true;
        continue;
      }
      const pen = imp.bodyR - d + 0.6;
      imp.x += (dx / d) * pen;
      imp.y += (dy / d) * pen;
      moved = true;
    }
    imp.x = Math.min(bounds.maxX - imp.bodyR, Math.max(bounds.minX + imp.bodyR, imp.x));
    imp.y = Math.min(bounds.maxY - imp.bodyR, Math.max(bounds.minY + imp.bodyR, imp.y));
    if (!moved) break;
  }
}

function norm(dx: number, dy: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

export interface ImpTarget {
  id: string;
  x: number;
  y: number;
  isHero: boolean;
}

function pickAlternateImpTarget(
  state: SimState,
  imp: Imp,
  excludeIds: string[] = [],
): ImpTarget | null {
  const current = resolveImpTarget(state, imp);
  const exclude = new Set(excludeIds);
  if (current) exclude.add(current.id);
  const hero = state.hero;
  const options: ImpTarget[] = [];
  if (hero.alive) options.push({ id: hero.id, x: hero.x, y: hero.y, isHero: true });
  for (const c of state.companions) {
    if (!c.ko && c.alive) options.push({ id: c.id, x: c.x, y: c.y, isHero: false });
  }
  let best: ImpTarget | null = null;
  let bestScore = 1e9;
  for (const o of options) {
    if (exclude.has(o.id)) continue;
    const score = dist(imp.x, imp.y, o.x, o.y);
    if (score < bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

function impInLungeBand(dTarget: number): boolean {
  return dTarget >= IMP_LUNGE_RANGE.min && dTarget <= IMP_LUNGE_RANGE.max + 5;
}

function probeImpTowardGoal(
  imp: Imp,
  dirX: number,
  dirY: number,
  speed: number,
  deps: ImpAiDeps,
  goalX: number,
  goalY: number,
): { move: number; score: number } {
  const mult = impWalkSpeedMultiplier(imp);
  const step = speed * mult;
  const n = norm(dirX, dirY);
  const landed = trySlideMove(
    imp.x,
    imp.y,
    n.x * step,
    n.y * step,
    imp.bodyR,
    deps.obstacles,
    deps.bodiesFor(imp.id),
    deps.bounds,
    imp.id,
  );
  const move = dist(imp.x, imp.y, landed.x, landed.y);
  const dBefore = dist(imp.x, imp.y, goalX, goalY);
  const dAfter = dist(landed.x, landed.y, goalX, goalY);
  const score = move + Math.max(0, dBefore - dAfter) * 2.25;
  return { move, score };
}

/** Perpendicular or toward open arena — prefer steps that close on the approach goal, not just the longest probe. */
function pickValidApproachDetour(
  imp: Imp,
  toTargetUnit: { x: number; y: number },
  deps: ImpAiDeps,
  goalX: number,
  goalY: number,
): { x: number; y: number } {
  const speed = WALK_SPEED * 0.88;
  const perp = { x: -toTargetUnit.y, y: toTargetUnit.x };
  const signA = imp.retreatHeadingSlot % 2 === 0 ? 1 : -1;
  const cx = (deps.bounds.minX + deps.bounds.maxX) * 0.5;
  const cy = (deps.bounds.minY + deps.bounds.maxY) * 0.5;
  const toCenter = norm(cx - imp.x, cy - imp.y);
  const candidates = [
    { x: perp.x * signA, y: perp.y * signA },
    { x: perp.x * -signA, y: perp.y * -signA },
    toCenter,
    toTargetUnit,
    { x: toCenter.x * 0.65 + perp.x * signA * 0.35, y: toCenter.y * 0.65 + perp.y * signA * 0.35 },
  ];
  let nearObs: { x: number; y: number } | null = null;
  let nearObsD = Infinity;
  for (const o of deps.obstacles) {
    const ox = o.x + o.w * 0.5;
    const oy = o.y + o.h * 0.5;
    const d = dist(imp.x, imp.y, ox, oy);
    if (d < nearObsD) {
      nearObsD = d;
      nearObs = { x: ox, y: oy };
    }
  }
  if (nearObs && nearObsD < 95) {
    const awayObs = norm(imp.x - nearObs.x, imp.y - nearObs.y);
    candidates.push(awayObs);
    candidates.push({
      x: awayObs.x * 0.55 + toTargetUnit.x * 0.45,
      y: awayObs.y * 0.55 + toTargetUnit.y * 0.45,
    });
  }
  let best = candidates[0]!;
  let bestScore = -1;
  let bestMove = 0;
  for (const c of candidates) {
    const { move, score } = probeImpTowardGoal(imp, c.x, c.y, speed, deps, goalX, goalY);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
      best = c;
    }
  }
  if (bestMove < 0.06) imp.retreatHeadingSlot += 1;
  return norm(best.x, best.y);
}

function beginApproachDetour(
  state: SimState,
  imp: Imp,
  toTargetUnit: { x: number; y: number },
  deps: ImpAiDeps,
  durationSec: number,
  goalX: number,
  goalY: number,
): void {
  const dir = pickValidApproachDetour(imp, toTargetUnit, deps, goalX, goalY);
  imp.approachDetourDirX = dir.x;
  imp.approachDetourDirY = dir.y;
  imp.approachDetourUntil = state.elapsed + durationSec;
}

function preserveApproachSwitchClockBeforeDetour(imp: Imp, state: SimState): void {
  if (imp.approachNoGainSince <= 0) {
    imp.approachNoGainSince =
      imp.approachStuckSince > 0 ? imp.approachStuckSince : state.elapsed;
  }
}

function maybeSwitchUnreachableTarget(
  state: SimState,
  imp: Imp,
  target: ImpTarget,
  dTarget: number,
): void {
  if (impInLungeBand(dTarget)) return;
  if (imp.approachNoGainSince <= 0) return;
  if (state.elapsed - imp.approachNoGainSince < IMP_APPROACH_TARGET_SWITCH_SEC) return;
  const alt = pickAlternateImpTarget(state, imp, [target.id]);
  if (!alt) return;
  lockImpAlternateTarget(state, imp, alt, 1.6);
  imp.approachDetourUntil = 0;
  imp.approachWaypointActive = false;
  imp.approachStuckSince = state.elapsed;
  imp.approachNoGainSince = state.elapsed;
  imp.retreatHeadingSlot += 1;
}

function nearestLivingParty(state: SimState, imp: Imp): ImpTarget | null {
  const hero = state.hero;
  let best: ImpTarget | null = null;
  let bestD = Infinity;
  if (hero.alive) {
    const d = dist(imp.x, imp.y, hero.x, hero.y);
    if (d < bestD) {
      bestD = d;
      best = { id: hero.id, x: hero.x, y: hero.y, isHero: true };
    }
  }
  for (const c of state.companions) {
    if (c.ko || !c.alive) continue;
    const d = dist(imp.x, imp.y, c.x, c.y);
    if (d < bestD) {
      bestD = d;
      best = { id: c.id, x: c.x, y: c.y, isHero: false };
    }
  }
  return best;
}

function targetFromId(state: SimState, id: string): ImpTarget | null {
  if (id === state.hero.id && state.hero.alive) {
    return { id: state.hero.id, x: state.hero.x, y: state.hero.y, isHero: true };
  }
  for (const c of state.companions) {
    if (c.id === id && !c.ko && c.alive) {
      return { id: c.id, x: c.x, y: c.y, isHero: false };
    }
  }
  return null;
}

export function resolveImpTarget(state: SimState, imp: Imp): ImpTarget | null {
  if (imp.alternateTargetId && state.elapsed < imp.alternateTargetUntil) {
    const locked = targetFromId(state, imp.alternateTargetId);
    if (locked) return locked;
  }
  return pickImpTarget(state, imp);
}

export function lockImpAlternateTarget(state: SimState, imp: Imp, target: ImpTarget, holdSec = 1.2): void {
  imp.alternateTargetId = target.id;
  imp.alternateTargetUntil = state.elapsed + holdSec;
}

export function pickImpTarget(state: SimState, imp: Imp): ImpTarget | null {
  const hero = state.hero;
  if (!hero.alive) {
    for (const c of state.companions) {
      if (!c.ko && c.alive) return { id: c.id, x: c.x, y: c.y, isHero: false };
    }
    return null;
  }
  let best: ImpTarget | null = { id: hero.id, x: hero.x, y: hero.y, isHero: true };
  let bestScore = dist(imp.x, imp.y, hero.x, hero.y) * 0.82;
  for (const c of state.companions) {
    if (c.ko || !c.alive) continue;
    const d = dist(imp.x, imp.y, c.x, c.y);
    if (d < bestScore) {
      bestScore = d;
      best = { id: c.id, x: c.x, y: c.y, isHero: false };
    }
  }
  return best;
}

function spreadStandPoint(
  target: ImpTarget,
  toTarget: { x: number; y: number },
  impIndex: number,
  lateralScale = 1,
): { x: number; y: number } {
  const standDist = IMP_LUNGE_RANGE.stand;
  const perpX = -toTarget.y;
  const perpY = toTarget.x;
  const lateral = (impIndex - 1) * 18 * lateralScale;
  return {
    x: target.x - toTarget.x * standDist + perpX * lateral,
    y: target.y - toTarget.y * standDist + perpY * lateral,
  };
}

/** Move up to `speed` units/frame along (dx,dy); treats near-unit vectors as direction. */
function moveImp(
  imp: Imp,
  dx: number,
  dy: number,
  speed: number,
  deps: ImpAiDeps,
): number {
  speed *= impWalkSpeedMultiplier(imp);
  const mag = Math.hypot(dx, dy);
  if (mag < 0.01) return 0;
  const step = mag <= 1.05 ? speed : Math.min(speed, mag);
  const n = norm(dx, dy);
  const prevX = imp.x;
  const prevY = imp.y;
  const moved = trySlideMove(
    imp.x,
    imp.y,
    n.x * step,
    n.y * step,
    imp.bodyR,
    deps.obstacles,
    deps.bodiesFor(imp.id),
    deps.bounds,
    imp.id,
  );
  imp.x = moved.x;
  imp.y = moved.y;
  return dist(prevX, prevY, imp.x, imp.y);
}

function retreatHeadings(
  imp: Imp,
  target: ImpTarget,
  slot: number,
): { x: number; y: number }[] {
  const away = norm(imp.x - target.x, imp.y - target.y);
  const perp = { x: -away.y, y: away.x };
  const perp2 = { x: away.y, y: -away.x };
  const base = [
    away,
    perp,
    perp2,
    norm(away.x + perp.x, away.y + perp.y),
    norm(away.x - perp.x, away.y - perp.y),
    norm(away.x * 0.7 + perp.x, away.y * 0.7 + perp.y),
    norm(away.x * 0.7 - perp.x, away.y * 0.7 - perp.y),
    norm(-target.x + imp.x, -target.y + imp.y),
  ];
  const rot = slot % base.length;
  return [...base.slice(rot), ...base.slice(0, rot)];
}

export function impChargeWindupFraction(imp: Imp): number {
  if (imp.chargeTotal <= 0) return 0;
  return 1 - Math.max(0, imp.chargeTimer) / imp.chargeTotal;
}

export function impChargePoseLean(imp: Imp): number {
  const t = impChargeWindupFraction(imp);
  return 0.5 + t * 1.5;
}

export function impChargeLimbTuck(imp: Imp): {
  armDeg: number;
  weaponDeg: number;
  legDegL: number;
  legDegR: number;
} {
  const t = impChargeWindupFraction(imp);
  return {
    armDeg: -22 - t * 10,
    weaponDeg: -18 - t * 8,
    legDegL: 176 - t * 4,
    legDegR: 184 + t * 4,
  };
}

export function beginImpRetreat(
  imp: Imp,
  fromTarget: ImpTarget,
  opts?: { postAttackSlow?: boolean },
): void {
  imp.aiPhase = 'retreat';
  if (opts?.postAttackSlow) armPostChopSlow(imp);
  imp.charging = false;
  imp.animKind = 'hop';
  imp.animFrame = 0;
  const away = norm(imp.x - fromTarget.x, imp.y - fromTarget.y);
  imp.lungeDirX = away.x;
  imp.lungeDirY = away.y;
  imp.rechargeTimer = 0;
  imp.lungeHitIds = new Set();
  imp.retreatTimeLeft = IMP_RETREAT_BUDGET_SEC;
  imp.retreatStuckFrames = 0;
  imp.retreatHeadingSlot = 0;
  imp.lungeDirLocked = false;
  imp.retreatStartX = imp.x;
  imp.retreatStartY = imp.y;
  imp.retreatStartDistFromTarget = dist(imp.x, imp.y, fromTarget.x, fromTarget.y);
  imp.approachWaypointActive = false;
  const tangent = { x: -away.y, y: away.x };
  imp.retreatTangentSign =
    tangent.x * (imp.x - fromTarget.x) + tangent.y * (imp.y - fromTarget.y) >= 0 ? 1 : -1;
}

export function cancelImpChargeForFastHit(imp: Imp, target: ImpTarget): void {
  if (imp.aiPhase !== 'charge' && !imp.charging) return;
  beginImpRetreat(imp, target, { postAttackSlow: false });
}

export function impTakeFastHit(imp: Imp): void {
  applyImpHitFeel(imp, 'flinch', { movementLock: false });
}

export function impTakeHeavyHit(imp: Imp, pushFrom: { x: number; y: number }, power: number): void {
  applyImpHitFeel(imp, 'knockback', { movementLock: true });
  const away = norm(imp.x - pushFrom.x, imp.y - pushFrom.y);
  imp.x += away.x * power;
  imp.y += away.y * power;
}

function beginCharge(imp: Imp, target: ImpTarget): void {
  imp.aiPhase = 'charge';
  imp.charging = true;
  imp.animKind = 'lunge';
  imp.animFrame = 0;
  imp.targetId = target.id;
  imp.chargeTotal =
    IMP_CHARGE_SECONDS.min +
    (imp.id.charCodeAt(imp.id.length - 1) % 10) * ((IMP_CHARGE_SECONDS.max - IMP_CHARGE_SECONDS.min) / 10);
  imp.chargeTimer = imp.chargeTotal;
  imp.lungeDirX = 0;
  imp.lungeDirY = 0;
  imp.lungeDirLocked = false;
  imp.lungeHitIds = new Set();
}

function beginLunge(imp: Imp): void {
  imp.aiPhase = 'lunge';
  imp.charging = true;
  imp.animFrame = 0;
  imp.lungeHitIds = new Set();
}

function startRecharge(imp: Imp): void {
  imp.aiPhase = 'recharge';
  imp.charging = false;
  imp.animKind = 'idle';
  imp.animFrame = 0;
  imp.retreatTimeLeft = 0;
  imp.retreatStuckFrames = 0;
  imp.lungeDirLocked = false;
  const seed = imp.id.charCodeAt(imp.id.length - 1) % 7;
  imp.rechargeTimer =
    IMP_RECHARGE_SECONDS.min +
    (seed / 6) * (IMP_RECHARGE_SECONDS.max - IMP_RECHARGE_SECONDS.min);
}

function bodyTouchDistance(
  cx: number,
  cy: number,
  bodyR: number,
  bx: number,
  by: number,
  br: number,
): number {
  return dist(cx, cy, bx, by) - (bodyR + br);
}

const LUNGE_BODY_TOUCH_SLACK = 2;
/** trySlideMove stops short; blocked lunge steps still count as body contact in this gap band. */
const LUNGE_BLOCKED_CONTACT_MAX_GAP = 8;

function heroInLungeContact(
  imp: Imp,
  hero: SimState['hero'],
  slideBlocked: boolean,
): boolean {
  if (!hero.alive) return false;
  const gap = bodyTouchDistance(imp.x, imp.y, imp.bodyR, hero.x, hero.y, hero.bodyR);
  if (gap <= LUNGE_BODY_TOUCH_SLACK) return true;
  return slideBlocked && gap <= LUNGE_BLOCKED_CONTACT_MAX_GAP;
}

function applyLungeHits(
  imp: Imp,
  state: SimState,
  targets: ImpMeleeTargets,
  slideBlocked = false,
): void {
  const hitHero = () => {
    if (imp.lungeHitIds.has(targets.hero.id)) return;
    const hurtboxHit = bodiesOverlap(
      imp.x,
      imp.y,
      BODY_HURTBOXES.imp,
      targets.hero.x,
      targets.hero.y,
      BODY_HURTBOXES.hero,
    );
    const bodyContact = heroInLungeContact(imp, targets.hero, slideBlocked);
    if (!hurtboxHit && !bodyContact) {
      return;
    }
    imp.lungeHitIds.add(targets.hero.id);
    const dmg = 4;
    state.stats.damageTaken += dmg;
    applyEntityDamage(targets.hero, dmg, false);
    targets.hero.recharge = 0;
    targets.hero.rechargeReadyFlash = 0;
    targets.hero.hurtTintFrames = 3;
    targets.hero.hitFlash = 0.2;
    targets.hero.hitReaction = 'flinch';
    targets.hero.hitReactionTimer = 0;
    if (targets.hero.hp <= 0) {
      targets.hero.alive = false;
      state.phase = 'defeat';
    }
  };
  const hitCompanions = () => {
    for (const comp of targets.companions) {
      if (comp.ko || !comp.alive || imp.lungeHitIds.has(comp.id)) continue;
      const hurtboxHit = bodiesOverlap(
        imp.x,
        imp.y,
        BODY_HURTBOXES.imp,
        comp.x,
        comp.y,
        BODY_HURTBOXES.companion,
      );
      const compGap = bodyTouchDistance(imp.x, imp.y, imp.bodyR, comp.x, comp.y, comp.bodyR);
      const bodyContact =
        compGap <= LUNGE_BODY_TOUCH_SLACK ||
        (slideBlocked && compGap <= LUNGE_BLOCKED_CONTACT_MAX_GAP);
      if (!hurtboxHit && !bodyContact) {
        continue;
      }
      imp.lungeHitIds.add(comp.id);
      const cdmg = 5;
      applyEntityDamage(comp, cdmg, false);
      comp.hurtTintFrames = 3;
      comp.hitFlash = 0.2;
      comp.hitReaction = 'flinch';
      comp.hitReactionTimer = 0;
      if (comp.hp <= 0) {
        comp.hp = 0;
        comp.ko = true;
      }
    }
  };
  hitHero();
  hitCompanions();
}

function touchesActorBody(
  cx: number,
  cy: number,
  bodyR: number,
  bodies: ActorBody[],
): boolean {
  for (const b of bodies) {
    if (bodyTouchDistance(cx, cy, bodyR, b.x, b.y, b.r) <= LUNGE_BODY_TOUCH_SLACK) {
      return true;
    }
  }
  return false;
}

export const IMP_SEPARATION_MAX_STEP = 7;

export function nudgeImpOffActor(imp: Imp, ax: number, ay: number, ar: number): void {
  const d = dist(imp.x, imp.y, ax, ay);
  const minD = imp.bodyR + ar;
  const gap = d - minD;
  if (gap >= 0.35) return;
  let nx = 0;
  let ny = 1;
  if (d >= 0.05) {
    nx = (imp.x - ax) / d;
    ny = (imp.y - ay) / d;
  } else {
    imp.x += 0.6;
    return;
  }
  const want = minD + 0.5 - d;
  const step = Math.min(want, IMP_SEPARATION_MAX_STEP);
  imp.x += nx * step;
  imp.y += ny * step;
}

function segmentHitsExpandedRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rect: Rect,
  pad: number,
): boolean {
  const r = { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 };
  const steps = Math.max(5, Math.ceil(dist(ax, ay, bx, by) / 10));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return true;
  }
  return false;
}

function obstacleBlockingPath(
  imp: Imp,
  gx: number,
  gy: number,
  obstacles: Rect[],
): Rect | null {
  for (const o of obstacles) {
    if (circleRectOverlap(imp.x, imp.y, imp.bodyR, o)) return o;
    if (segmentHitsExpandedRect(imp.x, imp.y, gx, gy, o, imp.bodyR - 1)) return o;
  }
  return null;
}

/** Prefer the obstacle the imp is pressed against, then any blocking segment. */
function primaryRouteObstacle(
  imp: Imp,
  gx: number,
  gy: number,
  obstacles: Rect[],
): Rect | null {
  let nearest: Rect | null = null;
  let nearestD = imp.bodyR + 14;
  for (const o of obstacles) {
    if (circleRectOverlap(imp.x, imp.y, imp.bodyR, o)) return o;
    const nx = Math.max(o.x, Math.min(imp.x, o.x + o.w));
    const ny = Math.max(o.y, Math.min(imp.y, o.y + o.h));
    const d = Math.hypot(imp.x - nx, imp.y - ny);
    if (d < nearestD) {
      nearestD = d;
      nearest = o;
    }
  }
  return nearest ?? obstacleBlockingPath(imp, gx, gy, obstacles);
}

function obstacleCornerWaypoints(rect: Rect, pad: number): { x: number; y: number }[] {
  return [
    { x: rect.x - pad, y: rect.y - pad },
    { x: rect.x + rect.w + pad, y: rect.y - pad },
    { x: rect.x - pad, y: rect.y + rect.h + pad },
    { x: rect.x + rect.w + pad, y: rect.y + rect.h + pad },
  ];
}

/** When flush against an obstacle face, slide along its edge before cutting toward the corner. */
function detourLegGoal(
  imp: Imp,
  block: Rect,
  finalGoal: { x: number; y: number },
  target: ImpTarget,
): { x: number; y: number } {
  const toT = norm(target.x - imp.x, target.y - imp.y);
  const pad = imp.bodyR + WAYPOINT_PAD;
  const southY = block.y + block.h + pad;
  const northY = block.y - pad;
  const eastX = block.x + block.w + pad;
  const westX = block.x - pad;
  const goalWest = finalGoal.x < block.x + block.w * 0.5;
  const goalEast = !goalWest;
  const onEastFace = imp.x >= block.x + block.w - imp.bodyR - 1;
  const onWestFace = imp.x <= block.x + imp.bodyR + 1;
  if (onEastFace && goalWest) {
    if (imp.y < southY - 2) return { x: imp.x, y: southY };
    return { x: westX, y: Math.max(imp.y, southY - 2) };
  }
  if (onWestFace && goalEast) {
    if (imp.y < southY - 2) return { x: imp.x, y: southY };
    return { x: eastX, y: Math.max(imp.y, southY - 2) };
  }
  const spanX =
    imp.x + imp.bodyR > block.x + 2 && imp.x - imp.bodyR < block.x + block.w - 2;
  const southOfBlock = imp.y > block.y + block.h + imp.bodyR - 2;
  const westClearOfBlock = imp.x + imp.bodyR < block.x + 4;
  if (spanX && southOfBlock && goalWest) {
    if (imp.x > westX + 4) return { x: westX, y: imp.y };
    if (Math.abs(imp.y - target.y) > 6) return { x: imp.x, y: target.y };
    return {
      x: target.x - toT.x * IMP_LUNGE_RANGE.stand,
      y: target.y - toT.y * IMP_LUNGE_RANGE.stand,
    };
  }
  if (westClearOfBlock && southOfBlock && goalWest) {
    if (Math.abs(imp.y - target.y) > 8) return { x: imp.x, y: target.y };
    return {
      x: target.x - toT.x * IMP_LUNGE_RANGE.stand,
      y: target.y - toT.y * IMP_LUNGE_RANGE.stand,
    };
  }
  if (imp.y <= block.y + imp.bodyR + 1 && imp.x > block.x && imp.x < block.x + block.w) {
    if (goalWest && imp.x > westX + 2) return { x: westX, y: imp.y };
    if (goalEast && imp.x < eastX - 2) return { x: eastX, y: imp.y };
  }
  if (imp.y >= block.y + block.h - imp.bodyR - 1 && imp.x > block.x && imp.x < block.x + block.w) {
    if (goalWest) return { x: westX, y: northY };
    if (goalEast) return { x: eastX, y: northY };
  }
  if (finalGoal.y < imp.y - 4) return { x: imp.x, y: northY };
  if (finalGoal.y > imp.y + 4) return { x: imp.x, y: southY };
  return { x: goalWest ? westX : eastX, y: imp.y };
}

function pickObstacleWaypoint(
  imp: Imp,
  finalGoal: { x: number; y: number },
  block: Rect,
  obstacles: Rect[],
): { x: number; y: number } {
  const pad = imp.bodyR + WAYPOINT_PAD;
  const goalWest = finalGoal.x < block.x + block.w * 0.5;
  const goalNorth = finalGoal.y < block.y + block.h * 0.5;
  let best = { x: finalGoal.x, y: finalGoal.y };
  let bestScore = Infinity;
  for (const c of obstacleCornerWaypoints(block, pad)) {
    let inside = false;
    for (const o of obstacles) {
      if (o === block) continue;
      if (circleRectOverlap(c.x, c.y, imp.bodyR, o)) {
        inside = true;
        break;
      }
    }
    if (inside) continue;
    let sideBonus = 0;
    if (goalWest && c.x > block.x + block.w) sideBonus += 80;
    if (!goalWest && c.x < block.x) sideBonus += 80;
    if (goalNorth && c.y > block.y + block.h) sideBonus += 40;
    if (!goalNorth && c.y < block.y) sideBonus += 40;
    const score =
      dist(imp.x, imp.y, c.x, c.y) + dist(c.x, c.y, finalGoal.x, finalGoal.y) * 0.85 + sideBonus;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function pickApproachGoal(
  imp: Imp,
  target: ImpTarget,
  toTarget: { x: number; y: number },
  impIndex: number,
  obstacles: Rect[],
): { x: number; y: number } {
  const perpX = -toTarget.y;
  const perpY = toTarget.x;
  const cands = [
    spreadStandPoint(target, toTarget, impIndex, 1),
    spreadStandPoint(target, toTarget, impIndex, 1.4),
    spreadStandPoint(target, toTarget, impIndex, 0.6),
    spreadStandPoint(target, toTarget, (impIndex + 1) % 3, 1),
    { x: target.x - toTarget.x * (IMP_LUNGE_RANGE.stand - 6), y: target.y - toTarget.y * (IMP_LUNGE_RANGE.stand - 6) },
    { x: target.x + perpX * 55, y: target.y + perpY * 55 },
    { x: target.x - perpX * 55, y: target.y - perpY * 55 },
  ];
  let best = cands[0]!;
  let bestScore = dist(imp.x, imp.y, best.x, best.y);
  for (const p of cands) {
    let blocked = false;
    for (const o of obstacles) {
      if (circleRectOverlap(p.x, p.y, imp.bodyR, o)) {
        blocked = true;
        break;
      }
    }
    const score = dist(imp.x, imp.y, p.x, p.y) + (blocked ? 400 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function enforceImpSoftSeparation(
  state: SimState,
  bounds: MoveBounds,
  obstacles: Rect[] = state.obstacles,
): void {
  const live = state.imps.filter((i) => i.alive);
  for (const imp of live) nudgeImpOutOfObstacles(imp, obstacles, bounds);
  const hero = state.hero;
  if (hero.alive) {
    for (const imp of live) {
      const dHero = dist(imp.x, imp.y, hero.x, hero.y);
      if (
        imp.aiPhase === 'approach' &&
        dHero > 4 &&
        dHero < IMP_LUNGE_RANGE.min + 4
      ) {
        continue;
      }
      nudgeImpOffActor(imp, hero.x, hero.y, hero.bodyR);
    }
  }
  for (const imp of live) {
    for (const c of state.companions) {
      if (!c.alive || c.ko) continue;
      nudgeImpOffActor(imp, c.x, c.y, c.bodyR);
    }
  }
  const min = IMP_SOFT_SEP_DIST;
  const push = 0.35;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i]!;
        const b = live[j]!;
        const d = dist(a.x, a.y, b.x, b.y);
        if (d >= min || d < 0.05) continue;
        const nx = (a.x - b.x) / d;
        const ny = (a.y - b.y) / d;
        const half = ((min - d) / 2) * push;
        a.x += nx * half;
        a.y += ny * half;
        b.x -= nx * half;
        b.y -= ny * half;
      }
    }
  }
  for (const imp of live) {
    imp.x = Math.min(bounds.maxX - imp.bodyR, Math.max(bounds.minX + imp.bodyR, imp.x));
    imp.y = Math.min(bounds.maxY - imp.bodyR, Math.max(bounds.minY + imp.bodyR, imp.y));
  }
}

export function stepImpAi(
  imp: Imp,
  state: SimState,
  dt: number,
  deps: ImpAiDeps,
  impIndex: number,
): void {
  if (!imp.alive) return;
  tickPostChopSlow(imp, dt);
  nudgeImpOutOfObstacles(imp, deps.obstacles, deps.bounds);
  const target = resolveImpTarget(state, imp);
  if (!target) {
    imp.aiPhase = 'approach';
    imp.charging = false;
    return;
  }
  imp.targetId = target.id;
  const toTarget = norm(target.x - imp.x, target.y - imp.y);
  const dTarget = dist(imp.x, imp.y, target.x, target.y);
  imp.facing = facingFromAxes(toTarget.x, toTarget.y, imp.facing);

  switch (imp.aiPhase) {
    case 'recharge': {
      imp.rechargeTimer -= dt;
      const menace = nearestLivingParty(state, imp);
      if (menace) {
        const menaceD = dist(imp.x, imp.y, menace.x, menace.y);
        if (menaceD < IMP_RECHARGE_FLEE_DIST && menaceD > 6) {
          const away = norm(imp.x - menace.x, imp.y - menace.y);
          const tangent = { x: -away.y, y: away.x };
          const slideSign = imp.retreatTangentSign >= 0 ? 1 : -1;
          const retreatProgressMin = 0.08 * Math.max(0.5, impWalkSpeedMultiplier(imp));
          let moved = 0;
          for (const h of retreatHeadings(imp, menace, imp.retreatHeadingSlot)) {
            moved = moveImp(imp, h.x, h.y, WALK_SPEED * 1.1, deps);
            if (moved > retreatProgressMin) break;
          }
          if (moved < retreatProgressMin) {
            const slideMoved = moveImp(
              imp,
              tangent.x * slideSign,
              tangent.y * slideSign,
              WALK_SPEED,
              deps,
            );
            if (slideMoved < retreatProgressMin) {
              imp.retreatTangentSign = -imp.retreatTangentSign;
              moveImp(imp, tangent.x * -slideSign, tangent.y * -slideSign, WALK_SPEED, deps);
            }
            imp.retreatHeadingSlot += 1;
          }
          const { minY, maxY } = deps.bounds;
          const r = imp.bodyR;
          if (imp.y >= maxY - r - 0.5 && away.y > 0.2) {
            moveImp(imp, tangent.x * slideSign, tangent.y * slideSign, WALK_SPEED * 1.05, deps);
          }
          if (imp.y <= minY + r + 0.5 && away.y < -0.2) {
            moveImp(imp, tangent.x * slideSign, tangent.y * slideSign, WALK_SPEED * 1.05, deps);
          }
        }
      }
      if (imp.rechargeTimer <= 0) imp.aiPhase = 'approach';
      break;
    }
    case 'retreat': {
      imp.retreatTimeLeft -= dt;
      const hero = state.hero;
      if (hero.alive) nudgeImpOffActor(imp, hero.x, hero.y, hero.bodyR);
      const awayH = norm(imp.x - target.x, imp.y - target.y);
      const tangent = { x: -awayH.y, y: awayH.y };
      const slowMult = impWalkSpeedMultiplier(imp);
      const retreatProgressMin = 0.12 * Math.max(0.5, slowMult);
      const retreatStuckMoveMin = 0.08 * Math.max(0.5, slowMult);
      let moved = 0;
      for (const h of retreatHeadings(imp, target, imp.retreatHeadingSlot)) {
        moved = moveImp(imp, h.x, h.y, WALK_SPEED * 1.35, deps);
        if (moved > retreatProgressMin) break;
      }
      if (moved < retreatStuckMoveMin && imp.postChopSlowTimeLeft <= 0) {
        imp.retreatStuckFrames += 1;
        const sign = imp.retreatTangentSign >= 0 ? 1 : -1;
        const slideMoved = moveImp(
          imp,
          tangent.x * sign,
          tangent.y * sign,
          WALK_SPEED * 1.25,
          deps,
        );
        if (slideMoved < 0.08) {
          imp.retreatTangentSign = -imp.retreatTangentSign;
          moveImp(
            imp,
            tangent.x * -sign,
            tangent.y * -sign,
            WALK_SPEED * 1.25,
            deps,
          );
        }
        if (imp.retreatStuckFrames >= 4) {
          imp.retreatHeadingSlot += 1;
          imp.retreatStuckFrames = 0;
        }
      } else {
        imp.retreatStuckFrames = 0;
      }
      const dAfter = dist(imp.x, imp.y, target.x, target.y);
      const farEnough = dAfter >= IMP_RETREAT_DIST.min + (impIndex % 3) * 8;
      const movedFromStart = dist(imp.x, imp.y, imp.retreatStartX, imp.retreatStartY);
      const awayGain = dAfter - imp.retreatStartDistFromTarget;
      const retreatComplete =
        farEnough && movedFromStart >= 12 && awayGain >= 8;
      if (retreatComplete) {
        startRecharge(imp);
      } else if (imp.retreatTimeLeft <= 0) {
        if (movedFromStart >= 12 || imp.retreatTimeLeft < -1) {
          startRecharge(imp);
        } else {
          moveImp(imp, awayH.x, awayH.y, WALK_SPEED * 1.35, deps);
        }
      }
      break;
    }
    case 'charge': {
      imp.chargeTimer -= dt;
      if (imp.chargeTimer <= IMP_LUNGE_DIR_LOCK_SEC) {
        if (!imp.lungeDirLocked) {
          const lockT = norm(target.x - imp.x, target.y - imp.y);
          imp.lungeDirX = lockT.x;
          imp.lungeDirY = lockT.y;
          imp.lungeDirLocked = true;
        }
      } else {
        moveImp(imp, toTarget.x, toTarget.y, WALK_SPEED * 0.22, deps);
      }
      if (imp.chargeTimer <= 0) beginLunge(imp);
      break;
    }
    case 'lunge': {
      imp.animFrame += 1;
      if (imp.animFrame > 5 && imp.animFrame <= IMP_LUNGE.totalFrames) {
        const travelFrames = IMP_LUNGE.totalFrames - 5;
        const stepDist = IMP_LUNGE.travelDots / travelFrames;
        const bodies = deps.bodiesFor(imp.id);
        let landed = { x: imp.x, y: imp.y };
        let hitBodies = false;
        let lastStepMoved = 0;
        for (const scale of [1, 0.7, 0.42, 0.2, 0]) {
          const moved = trySlideMove(
            imp.x,
            imp.y,
            imp.lungeDirX * stepDist * scale,
            imp.lungeDirY * stepDist * scale,
            imp.bodyR,
            deps.obstacles,
            bodies,
            deps.bounds,
            imp.id,
          );
          landed = moved;
          const stepMoved = dist(imp.x, imp.y, moved.x, moved.y);
          lastStepMoved = stepMoved;
          hitBodies =
            touchesActorBody(moved.x, moved.y, imp.bodyR, bodies) ||
            (stepMoved < stepDist * 0.4 &&
              touchesActorBody(imp.x, imp.y, imp.bodyR, bodies));
          if (!hitBodies || scale === 0) break;
        }
        imp.x = landed.x;
        imp.y = landed.y;
        const slideBlocked = lastStepMoved < stepDist * 0.4;
        const meleeTargets = {
          hero: state.hero,
          companions: state.companions,
        };
        applyLungeHits(imp, state, meleeTargets, slideBlocked);
        const touching = touchesActorBody(imp.x, imp.y, imp.bodyR, bodies);
        const stoppedOnActor =
          slideBlocked &&
          (heroInLungeContact(imp, state.hero, true) ||
            state.companions.some(
              (c) =>
                !c.ko &&
                c.alive &&
                bodyTouchDistance(imp.x, imp.y, imp.bodyR, c.x, c.y, c.bodyR) <=
                  LUNGE_BLOCKED_CONTACT_MAX_GAP,
            ));
        if (touching || hitBodies || stoppedOnActor) {
          imp.animFrame = IMP_LUNGE.totalFrames;
        }
      }
      if (imp.animFrame >= IMP_LUNGE.totalFrames) {
        beginImpRetreat(imp, target, { postAttackSlow: true });
      }
      break;
    }
    case 'approach':
    default: {
      if (state.elapsed < imp.approachDetourUntil) {
        const detourMoved = moveImp(
          imp,
          imp.approachDetourDirX,
          imp.approachDetourDirY,
          WALK_SPEED * 0.9,
          deps,
        );
        if (detourMoved < 0.05) {
          imp.approachDetourUntil = 0;
          imp.retreatHeadingSlot += 1;
        }
        maybeSwitchUnreachableTarget(state, imp, target, dTarget);
        break;
      }
      if (dTarget < IMP_LUNGE_RANGE.min) {
        const ringPt = {
          x: target.x - toTarget.x * IMP_LUNGE_RANGE.stand,
          y: target.y - toTarget.y * IMP_LUNGE_RANGE.stand,
        };
        const standDist = dist(imp.x, imp.y, ringPt.x, ringPt.y);
        if (state.elapsed < imp.approachDetourUntil) {
          moveImp(imp, imp.approachDetourDirX, imp.approachDetourDirY, WALK_SPEED * 0.92, deps);
          break;
        }
        if (imp.approachStuckSince <= 0) {
          imp.approachStuckSince = state.elapsed;
          imp.approachStuckAnchorDist = standDist;
          imp.approachNoGainSince = state.elapsed;
        } else if (standDist <= imp.approachStuckAnchorDist - 3) {
          imp.approachStuckSince = state.elapsed;
          imp.approachStuckAnchorDist = standDist;
          imp.approachNoGainSince = state.elapsed;
        } else if (
          imp.postChopSlowTimeLeft <= 0 &&
          state.elapsed - imp.approachStuckSince >= 0.75
        ) {
          beginApproachDetour(
            state,
            imp,
            toTarget,
            deps,
            0.35 + (impIndex % 2) * 0.1,
            ringPt.x,
            ringPt.y,
          );
          preserveApproachSwitchClockBeforeDetour(imp, state);
          imp.approachStuckSince = state.elapsed;
          if (dTarget > IMP_LUNGE_RANGE.max + 8) {
            const alt = pickAlternateImpTarget(state, imp, [target.id]);
            if (alt) lockImpAlternateTarget(state, imp, alt, 1.3);
          }
          moveImp(imp, imp.approachDetourDirX, imp.approachDetourDirY, WALK_SPEED * 0.9, deps);
          maybeSwitchUnreachableTarget(state, imp, target, dTarget);
          break;
        }
        let away = norm(imp.x - target.x, imp.y - target.y);
        if (Math.hypot(away.x, away.y) < 0.05) {
          away = { x: imp.retreatHeadingSlot % 2 === 0 ? 1 : -1, y: 0 };
        }
        if (dTarget < IMP_LUNGE_RANGE.min - 1) {
          const step = Math.min(WALK_SPEED * 0.98, IMP_SEPARATION_MAX_STEP);
          const minX = deps.bounds.minX + imp.bodyR;
          const maxX = deps.bounds.maxX - imp.bodyR;
          const minY = deps.bounds.minY + imp.bodyR;
          const maxY = deps.bounds.maxY - imp.bodyR;
          let dx = away.x * step;
          let dy = away.y * step;
          if (imp.y >= maxY - 0.05 && dy > 0) {
            dy = 0;
            dx = Math.sign(away.x || -1) * step * 1.15;
          }
          if (imp.y <= minY + 0.05 && dy < 0) {
            dy = 0;
            dx = Math.sign(away.x || 1) * step * 1.15;
          }
          let nx = imp.x + dx;
          let ny = imp.y + dy;
          if (nx < minX + 0.05) {
            nx = minX;
            ny -= step * 1.05;
          }
          if (nx > maxX - 0.05) {
            nx = maxX;
            ny -= step * 1.05;
          }
          if (ny > maxY) {
            ny = maxY;
          }
          if (ny < minY) {
            ny = minY;
          }
          imp.x = nx;
          imp.y = ny;
          break;
        }
        if (target.isHero && state.hero.alive) {
          nudgeImpOffActor(imp, state.hero.x, state.hero.y, COMBAT.bodyHero);
        }
        const block = obstacleBlockingPath(imp, ringPt.x, ringPt.y, deps.obstacles);
        if (block) {
          beginApproachDetour(state, imp, toTarget, deps, 0.4, ringPt.x, ringPt.y);
          moveImp(imp, imp.approachDetourDirX, imp.approachDetourDirY, WALK_SPEED * 0.88, deps);
        } else {
          moveImp(imp, ringPt.x - imp.x, ringPt.y - imp.y, WALK_SPEED * 0.8, deps);
        }
        break;
      }
      maybeSwitchUnreachableTarget(state, imp, target, dTarget);
      if (
        imp.lungeCooldown <= 0 &&
        dTarget >= IMP_LUNGE_RANGE.min &&
        dTarget <= IMP_LUNGE_RANGE.max + 5
      ) {
        beginCharge(imp, target);
        imp.lungeCooldown = 0.35;
        imp.approachStuckFrames = 0;
        break;
      }
      const finalGoal = pickApproachGoal(imp, target, toTarget, impIndex, deps.obstacles);
      const blockToTarget = obstacleBlockingPath(imp, target.x, target.y, deps.obstacles);
      const blockToGoal = obstacleBlockingPath(imp, finalGoal.x, finalGoal.y, deps.obstacles);
      if (!imp.approachWaypointActive && (blockToTarget || blockToGoal)) {
        const block =
          primaryRouteObstacle(imp, finalGoal.x, finalGoal.y, deps.obstacles) ??
          blockToGoal ??
          blockToTarget;
        if (!block) break;
        const wp = pickObstacleWaypoint(imp, finalGoal, block, deps.obstacles);
        imp.approachWaypointX = wp.x;
        imp.approachWaypointY = wp.y;
        imp.approachWaypointActive = true;
        imp.approachStuckFrames = 0;
        imp.approachStuckBestDist = dist(imp.x, imp.y, finalGoal.x, finalGoal.y);
      }
      if (
        imp.approachWaypointActive &&
        !obstacleBlockingPath(imp, finalGoal.x, finalGoal.y, deps.obstacles) &&
        !obstacleBlockingPath(imp, target.x, target.y, deps.obstacles)
      ) {
        imp.approachWaypointActive = false;
      }
      let moveGoal = finalGoal;
      if (imp.approachWaypointActive) {
        const routeBlock = primaryRouteObstacle(imp, finalGoal.x, finalGoal.y, deps.obstacles);
        if (routeBlock) {
          moveGoal = detourLegGoal(imp, routeBlock, finalGoal, target);
        } else {
          moveGoal = { x: imp.approachWaypointX, y: imp.approachWaypointY };
        }
        if (dist(imp.x, imp.y, moveGoal.x, moveGoal.y) < 10 && !routeBlock) {
          imp.approachWaypointActive = false;
          moveGoal = finalGoal;
        }
      }
      const goalDistBefore = dist(imp.x, imp.y, finalGoal.x, finalGoal.y);
      if (imp.approachStuckBestDist <= 0) imp.approachStuckBestDist = goalDistBefore;
      if (imp.approachStuckSince <= 0) {
        imp.approachStuckSince = state.elapsed;
        imp.approachStuckAnchorDist = goalDistBefore;
        imp.approachNoGainSince = state.elapsed;
      } else if (goalDistBefore <= imp.approachStuckAnchorDist - 4) {
        imp.approachStuckSince = state.elapsed;
        imp.approachStuckAnchorDist = goalDistBefore;
        imp.approachNoGainSince = state.elapsed;
      } else if (imp.postChopSlowTimeLeft > 0) {
        imp.approachStuckSince = state.elapsed;
      } else if (state.elapsed - imp.approachStuckSince >= 1) {
        const gained = imp.approachStuckAnchorDist - goalDistBefore;
        if (gained < 4) {
          beginApproachDetour(
            state,
            imp,
            toTarget,
            deps,
            0.35 + (impIndex % 3) * 0.05,
            finalGoal.x,
            finalGoal.y,
          );
          moveImp(imp, imp.approachDetourDirX, imp.approachDetourDirY, WALK_SPEED * 0.85, deps);
          if (dTarget > IMP_LUNGE_RANGE.max + 18) {
            const alt = pickAlternateImpTarget(state, imp, [target.id]);
            if (alt) lockImpAlternateTarget(state, imp, alt, 1.4);
          }
          preserveApproachSwitchClockBeforeDetour(imp, state);
          imp.approachStuckSince = state.elapsed;
          imp.approachStuckAnchorDist = dist(imp.x, imp.y, finalGoal.x, finalGoal.y);
        }
        maybeSwitchUnreachableTarget(state, imp, target, dTarget);
      }
      if (dTarget > 150 && imp.approachStuckFrames < 3) {
        moveImp(imp, toTarget.x, toTarget.y, WALK_SPEED * 0.92, deps);
        break;
      }
      const closingBand = dTarget <= IMP_LUNGE_RANGE.max + 14 && dTarget > IMP_LUNGE_RANGE.min;
      const ringPt = {
        x: target.x - toTarget.x * IMP_LUNGE_RANGE.stand,
        y: target.y - toTarget.y * IMP_LUNGE_RANGE.stand,
      };
      if (
        closingBand &&
        !obstacleBlockingPath(imp, ringPt.x, ringPt.y, deps.obstacles)
      ) {
        imp.approachWaypointActive = false;
        moveImp(
          imp,
          ringPt.x - imp.x,
          ringPt.y - imp.y,
          WALK_SPEED * 0.92,
          deps,
        );
      } else {
        moveImp(imp, moveGoal.x - imp.x, moveGoal.y - imp.y, WALK_SPEED * 0.78, deps);
      }
      const goalDist = dist(imp.x, imp.y, finalGoal.x, finalGoal.y);
      if (goalDist <= imp.approachStuckBestDist - APPROACH_UNSTICK_DIST) {
        imp.approachStuckFrames = 0;
        imp.approachStuckBestDist = goalDist;
      } else if (goalDist >= imp.approachStuckBestDist - 0.4 && imp.postChopSlowTimeLeft <= 0) {
        imp.approachStuckFrames += 1;
        if (imp.approachStuckFrames >= 4 && !imp.approachWaypointActive) {
          const block =
            obstacleBlockingPath(imp, finalGoal.x, finalGoal.y, deps.obstacles) ??
            obstacleBlockingPath(imp, target.x, target.y, deps.obstacles);
          if (block) {
            const wp = pickObstacleWaypoint(imp, finalGoal, block, deps.obstacles);
            imp.approachWaypointX = wp.x;
            imp.approachWaypointY = wp.y;
            imp.approachWaypointActive = true;
            imp.approachStuckFrames = 0;
            imp.approachStuckBestDist = goalDist;
          }
        }
      } else {
        imp.approachStuckBestDist = Math.min(imp.approachStuckBestDist, goalDist);
        imp.approachStuckFrames = 0;
      }
      break;
    }
  }
}

export function initImpAiFields(imp: Imp, index: number): void {
  imp.aiPhase = 'approach';
  imp.targetId = null;
  imp.lungeDirX = 0;
  imp.lungeDirY = 0;
  imp.lungeHitIds = new Set();
  imp.rechargeTimer = 0.2 + (index % 3) * 0.15;
  imp.charging = false;
  imp.chargeTimer = 0;
  imp.chargeTotal = COMBAT.impChargeDuration;
  imp.animKind = 'idle';
  imp.animFrame = 0;
  imp.retreatTimeLeft = 0;
  imp.retreatStuckFrames = 0;
  imp.retreatHeadingSlot = index;
  imp.retreatTangentSign = index % 2 === 0 ? 1 : -1;
  imp.approachStuckFrames = 0;
  imp.approachStuckSince = 0;
  imp.approachStuckAnchorDist = 0;
  imp.approachNoGainSince = 0;
  imp.approachStuckBestDist = 0;
  imp.approachDetourUntil = 0;
  imp.approachDetourDirX = 0;
  imp.approachDetourDirY = 0;
  imp.alternateTargetId = null;
  imp.alternateTargetUntil = 0;
  imp.approachWaypointActive = false;
  imp.approachWaypointX = 0;
  imp.approachWaypointY = 0;
  imp.retreatStartX = 0;
  imp.retreatStartY = 0;
  imp.retreatStartDistFromTarget = 0;
  imp.lungeDirLocked = false;
  imp.postChopSlowTimeLeft = 0;
}
