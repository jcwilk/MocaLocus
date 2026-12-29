import { IMP_LUNGE } from './animation.ts';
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
export const IMP_RECHARGE_SECONDS = { min: 0.8, max: 1.4 } as const;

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

/** Per-enemy stand slot around the target so paths do not stack on one point. */
function spreadStandPoint(
  target: ImpTarget,
  toTarget: { x: number; y: number },
  impIndex: number,
): { x: number; y: number } {
  const standDist = IMP_LUNGE_RANGE.stand;
  const perpX = -toTarget.y;
  const perpY = toTarget.x;
  const lateral = (impIndex - 1) * 18;
  return {
    x: target.x - toTarget.x * standDist + perpX * lateral,
    y: target.y - toTarget.y * standDist + perpY * lateral,
  };
}

function moveImp(
  imp: Imp,
  dx: number,
  dy: number,
  speed: number,
  deps: ImpAiDeps,
): void {
  const step = Math.min(speed, Math.hypot(dx, dy));
  if (step < 0.01) return;
  const n = norm(dx, dy);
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
}

export function impChargeWindupFraction(imp: Imp): number {
  if (imp.chargeTotal <= 0) return 0;
  return 1 - Math.max(0, imp.chargeTimer) / imp.chargeTotal;
}

/** Slight feet-anchor dip during charge (no deep crouch). */
export function impChargePoseLean(imp: Imp): number {
  const t = impChargeWindupFraction(imp);
  return 0.5 + t * 1.5;
}

/** Subtle limb tuck during charge windup. */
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

export function beginImpRetreat(imp: Imp, fromTarget: ImpTarget): void {
  imp.aiPhase = 'retreat';
  imp.charging = false;
  imp.animKind = 'hop';
  imp.animFrame = 0;
  const away = norm(imp.x - fromTarget.x, imp.y - fromTarget.y);
  imp.lungeDirX = away.x;
  imp.lungeDirY = away.y;
  imp.rechargeTimer = 0;
  imp.lungeHitIds = new Set();
}

export function cancelImpChargeForFastHit(imp: Imp, target: ImpTarget): void {
  if (imp.aiPhase !== 'charge' && !imp.charging) return;
  beginImpRetreat(imp, target);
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
  imp.lungeHitIds = new Set();
}

function beginLunge(imp: Imp, target: ImpTarget): void {
  const to = norm(target.x - imp.x, target.y - imp.y);
  imp.lungeDirX = to.x;
  imp.lungeDirY = to.y;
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
  const seed = imp.id.charCodeAt(imp.id.length - 1) % 7;
  imp.rechargeTimer =
    IMP_RECHARGE_SECONDS.min +
    (seed / 6) * (IMP_RECHARGE_SECONDS.max - IMP_RECHARGE_SECONDS.min);
}

function applyLungeHits(imp: Imp, state: SimState, targets: ImpMeleeTargets): void {
  const hitHero = () => {
    if (imp.lungeHitIds.has(targets.hero.id)) return;
    if (
      !bodiesOverlap(
        imp.x,
        imp.y,
        BODY_HURTBOXES.imp,
        targets.hero.x,
        targets.hero.y,
        BODY_HURTBOXES.hero,
      )
    ) {
      return;
    }
    imp.lungeHitIds.add(targets.hero.id);
    const dmg = 6;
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
      if (
        !bodiesOverlap(
          imp.x,
          imp.y,
          BODY_HURTBOXES.imp,
          comp.x,
          comp.y,
          BODY_HURTBOXES.companion,
        )
      ) {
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

export function stepImpAi(
  imp: Imp,
  state: SimState,
  dt: number,
  deps: ImpAiDeps,
  impIndex: number,
): void {
  if (!imp.alive) return;
  const target = pickImpTarget(state, imp);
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
      if (imp.rechargeTimer <= 0) imp.aiPhase = 'approach';
      break;
    }
    case 'retreat': {
      moveImp(imp, imp.lungeDirX, imp.lungeDirY, WALK_SPEED * 1.35, deps);
      const dAfter = dist(imp.x, imp.y, target.x, target.y);
      if (dAfter >= IMP_RETREAT_DIST.min + (impIndex % 3) * 8) {
        startRecharge(imp);
      }
      break;
    }
    case 'charge': {
      imp.chargeTimer -= dt;
      if (imp.chargeTimer <= imp.chargeTotal * 0.35) {
        const lockT = norm(target.x - imp.x, target.y - imp.y);
        imp.lungeDirX = lockT.x;
        imp.lungeDirY = lockT.y;
      } else {
        moveImp(imp, toTarget.x, toTarget.y, WALK_SPEED * 0.22, deps);
      }
      if (imp.chargeTimer <= 0) beginLunge(imp, target);
      break;
    }
    case 'lunge': {
      imp.animFrame += 1;
      if (imp.animFrame > 5 && imp.animFrame <= IMP_LUNGE.totalFrames) {
        const travelFrames = IMP_LUNGE.totalFrames - 5;
        const stepDist = IMP_LUNGE.travelDots / travelFrames;
        imp.x += imp.lungeDirX * stepDist;
        imp.y += imp.lungeDirY * stepDist;
        applyLungeHits(imp, state, {
          hero: state.hero,
          companions: state.companions,
        });
      }
      if (imp.animFrame >= IMP_LUNGE.totalFrames) {
        beginImpRetreat(imp, target);
      }
      break;
    }
    case 'approach':
    default: {
      if (dTarget < IMP_LUNGE_RANGE.min) {
        const ang = imp.hopPhase + impIndex * 0.8;
        moveImp(imp, Math.cos(ang), Math.sin(ang), WALK_SPEED * 0.95, deps);
        break;
      }
      if (
        imp.lungeCooldown <= 0 &&
        dTarget >= IMP_LUNGE_RANGE.min &&
        dTarget <= IMP_LUNGE_RANGE.max + 2
      ) {
        beginCharge(imp, target);
        imp.lungeCooldown = 0.35;
        break;
      }
      const stand = spreadStandPoint(target, toTarget, impIndex);
      moveImp(imp, stand.x - imp.x, stand.y - imp.y, WALK_SPEED * 0.78, deps);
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
}