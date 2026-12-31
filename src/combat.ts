import { worldToScreen, type ArenaViewport } from './viewport.ts';
import { BOSS_DANGER } from './bossDanger.ts';
import {
  BODY_HURTBOXES,
  BOSS_ENCOUNTER,
  COMBAT,
  type BodyHurtbox,
  type DamageNumber,
  type Facing4,
  type HitReactionKind,
  type Rect,
  type Vec2,
} from './types.ts';
import {
  HERO_CHOP,
  POSE_STEP_FRAMES,
  heroChopHitFrame,
  rechargeDurationFrames as somRechargeDurationFrames,
  type MinimalLimbPose,
} from './animation.ts';
import {
  bladeHitsDrawnBody,
  heroWeaponChainWorld,
  HUMANOID_DRAW,
  isChopSwingFrameActive,
  segmentAabb,
} from './poseGeometry.ts';

export const WALK_SPEED = 2;
export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;

/** World-space tap on the hero (generous for touch; not full swing range). */
export const HERO_TAP_RADIUS = 45;
/** Minimum screen-space radius (CSS px) for hero tap hits on narrow viewports. */
export const HERO_TAP_MIN_SCREEN_RADIUS = 44;

/** Stop walk-to-spot once the hero center is within this distance of the target. */
export const WALK_SPOT_ARRIVAL_RADIUS = 6;

/** SoM close chop action 0: 3×5 frames (see `animation.ts`). */
export const DEED_STRIKES = {
  windupEnd: POSE_STEP_FRAMES,
  activeEnd: HERO_CHOP.totalFrames,
  total: HERO_CHOP.totalFrames,
} as const;

/** Peak chop overlap frame (start of strike step 2). */
export const CHOP_STRIKE_FRAME = POSE_STEP_FRAMES * 2;

export const DAMAGE_NUMBER_BOUNCE_FRAMES = 62;
export const DAMAGE_NUMBER_REST_FRAMES = 36;
export const DAMAGE_NUMBER_TOTAL =
  DAMAGE_NUMBER_BOUNCE_FRAMES + DAMAGE_NUMBER_REST_FRAMES;

const KNOCKDOWN_HP_RATIO = 0.25;

export interface AxisInput {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export function axisVelocity(input: AxisInput): { vx: number; vy: number } {
  return {
    vx: input.x * WALK_SPEED,
    vy: input.y * WALK_SPEED,
  };
}

export function facingFromAxes(
  vx: number,
  vy: number,
  prev: Facing4,
): Facing4 {
  if (vx === 0 && vy === 0) return prev;
  if (vx === 0) return vy < 0 ? 'up' : 'down';
  if (vy === 0) return vx < 0 ? 'left' : 'right';
  const horiz: Facing4 = vx < 0 ? 'left' : 'right';
  const vert: Facing4 = vy < 0 ? 'up' : 'down';
  if (prev === horiz || prev === vert) return prev;
  return Math.abs(vx) >= Math.abs(vy) ? horiz : vert;
}

export function bodyHurtboxRect(
  feetX: number,
  feetY: number,
  box: BodyHurtbox,
): Rect {
  return {
    x: feetX + box.ox - box.w / 2,
    y: feetY + box.oy - box.h / 2,
    w: box.w,
    h: box.h,
  };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

export function heroWeaponRect(
  feetX: number,
  feetY: number,
  facing: Facing4,
  reach = 36,
  thickness = 24,
): Rect {
  return hitboxForFacing(feetX, feetY - 4, facing, reach, thickness);
}

/** Blade AABB shared with renderer (`poseGeometry`). */
export function heroBladeRectForPose(
  feetX: number,
  feetY: number,
  facing: Facing4,
  pose: MinimalLimbPose,
): Rect {
  const chain = heroWeaponChainWorld(feetX, feetY, pose, facing);
  return segmentAabb(
    chain.hand.x,
    chain.hand.y,
    chain.tip.x,
    chain.tip.y,
    HUMANOID_DRAW.bladeThick,
  );
}

export function heroWeaponRectForPose(
  feetX: number,
  feetY: number,
  facing: Facing4,
  pose: MinimalLimbPose,
): Rect {
  return heroBladeRectForPose(feetX, feetY, facing, pose);
}

export function heroHurtboxForPose(
  feetX: number,
  feetY: number,
  pose: MinimalLimbPose,
  box: BodyHurtbox = BODY_HURTBOXES.hero,
): Rect {
  return bodyHurtboxRect(feetX + pose.torsoLeanX, feetY, box);
}

export function heroChopHitsEntity(
  feetX: number,
  feetY: number,
  facing: Facing4,
  swingFrame: number,
  targetX: number,
  targetY: number,
  hurtbox: BodyHurtbox,
): boolean {
  if (!isChopSwingFrameActive(swingFrame)) return false;
  const kind = hurtbox === BODY_HURTBOXES.boss ? 'boss' : 'imp';
  return bladeHitsDrawnBody(
    feetX,
    feetY,
    facing,
    swingFrame,
    targetX,
    targetY,
    kind,
  );
}

export function entityHurtbox(
  kind: keyof typeof BODY_HURTBOXES,
  feetX: number,
  feetY: number,
): Rect {
  return bodyHurtboxRect(feetX, feetY, BODY_HURTBOXES[kind]);
}

export function weaponOverlapsHurtbox(
  weapon: Rect,
  feetX: number,
  feetY: number,
  hurtbox: BodyHurtbox,
): boolean {
  return rectsOverlap(weapon, bodyHurtboxRect(feetX, feetY, hurtbox));
}

export function companionWeaponRect(
  feetX: number,
  feetY: number,
  facing: Facing4,
): Rect {
  return hitboxForFacing(feetX, feetY - 2, facing, 28, 18);
}

export function bodiesOverlap(
  feetAX: number,
  feetAY: number,
  boxA: BodyHurtbox,
  feetBX: number,
  feetBY: number,
  boxB: BodyHurtbox,
): boolean {
  return rectsOverlap(
    bodyHurtboxRect(feetAX, feetAY, boxA),
    bodyHurtboxRect(feetBX, feetBY, boxB),
  );
}

export function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const min = ar + br;
  return dx * dx + dy * dy < min * min;
}

export interface ActorBody {
  id: string;
  x: number;
  y: number;
  r: number;
}

export interface MoveBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function trySlideMove(
  x: number,
  y: number,
  dx: number,
  dy: number,
  bodyR: number,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
  selfId: string,
): { x: number; y: number } {
  const startX = x;
  const startY = y;
  const intent = Math.hypot(dx, dy);
  if (intent < 1e-5) return { x, y };

  const tryPos = (tx: number, ty: number): { x: number; y: number } | null => {
    const cx = Math.min(bounds.maxX - bodyR, Math.max(bounds.minX + bodyR, tx));
    const cy = Math.min(bounds.maxY - bodyR, Math.max(bounds.minY + bodyR, ty));
    for (const o of obstacles) {
      if (circleRectOverlap(cx, cy, bodyR, o)) return null;
    }
    for (const a of actors) {
      if (a.id === selfId) continue;
      if (circlesOverlap(cx, cy, bodyR, a.x, a.y, a.r)) return null;
    }
    return { x: cx, y: cy };
  };

  const minProgress = Math.min(0.2, intent * 0.15);
  const pickBest = (candidates: { tx: number; ty: number }[]): { x: number; y: number } | null => {
    let best: { x: number; y: number; d: number } | null = null;
    for (const c of candidates) {
      const pos = tryPos(c.tx, c.ty);
      if (!pos) continue;
      const d = Math.hypot(pos.x - startX, pos.y - startY);
      if (d < minProgress) continue;
      if (!best || d > best.d) best = { x: pos.x, y: pos.y, d };
    }
    return best ? { x: best.x, y: best.y } : null;
  };

  const ux = dx / intent;
  const uy = dy / intent;
  const perpX = -uy;
  const perpY = ux;
  const slide = intent * 0.55;
  const diagonal = intent * 0.82;
  const pos =
    pickBest([
      { tx: x + dx, ty: y + dy },
      { tx: x + dx, ty: y },
      { tx: x, ty: y + dy },
      { tx: x + ux * diagonal + perpX * slide, ty: y + uy * diagonal + perpY * slide },
      { tx: x + ux * diagonal - perpX * slide, ty: y + uy * diagonal - perpY * slide },
      { tx: x + perpX * slide, ty: y + perpY * slide },
      { tx: x - perpX * slide, ty: y - perpY * slide },
    ]) ?? pickBest([{ tx: x + dx * 0.35, ty: y + dy * 0.35 }]);
  if (pos) return pos;
  return { x, y };
}

export function feetOverlapObstacle(
  x: number,
  y: number,
  bodyR: number,
  obstacles: Rect[],
): boolean {
  for (const o of obstacles) {
    if (circleRectOverlap(x, y, bodyR, o)) return true;
  }
  return false;
}

/** One frame of obstacle escape, capped so overlap clears over several frames. */
export function nudgeFeetOutOfObstaclesGradual(
  entity: { x: number; y: number; bodyR: number },
  obstacles: Rect[],
  bounds: MoveBounds,
  maxStep = 7,
): void {
  if (!feetOverlapObstacle(entity.x, entity.y, entity.bodyR, obstacles)) return;
  const startX = entity.x;
  const startY = entity.y;
  const scratch = { x: entity.x, y: entity.y, bodyR: entity.bodyR };
  for (const o of obstacles) {
    if (!circleRectOverlap(scratch.x, scratch.y, scratch.bodyR, o)) continue;
    const nx = Math.max(o.x, Math.min(scratch.x, o.x + o.w));
    const ny = Math.max(o.y, Math.min(scratch.y, o.y + o.h));
    let dx = scratch.x - nx;
    let dy = scratch.y - ny;
    let dist = Math.hypot(dx, dy);
    if (dist < 1e-4) {
      const left = scratch.x - (o.x - scratch.bodyR);
      const right = o.x + o.w + scratch.bodyR - scratch.x;
      const top = scratch.y - (o.y - scratch.bodyR);
      const bottom = o.y + o.h + scratch.bodyR - scratch.y;
      const minEdge = Math.min(left, right, top, bottom);
      if (minEdge === left) scratch.x = o.x - scratch.bodyR - 0.5;
      else if (minEdge === right) scratch.x = o.x + o.w + scratch.bodyR + 0.5;
      else if (minEdge === top) scratch.y = o.y - scratch.bodyR - 0.5;
      else scratch.y = o.y + o.h + scratch.bodyR + 0.5;
    } else {
      const pen = scratch.bodyR - dist + 0.6;
      scratch.x += (dx / dist) * pen;
      scratch.y += (dy / dist) * pen;
    }
    break;
  }
  scratch.x = Math.min(bounds.maxX - scratch.bodyR, Math.max(bounds.minX + scratch.bodyR, scratch.x));
  scratch.y = Math.min(bounds.maxY - scratch.bodyR, Math.max(bounds.minY + scratch.bodyR, scratch.y));
  const total = Math.hypot(scratch.x - startX, scratch.y - startY);
  if (total <= maxStep) {
    entity.x = scratch.x;
    entity.y = scratch.y;
  } else {
    const s = maxStep / total;
    entity.x = startX + (scratch.x - startX) * s;
    entity.y = startY + (scratch.y - startY) * s;
  }
}

/** Slide feet out of scenery without a visible jump. */
export function nudgeFeetOutOfObstacles(
  entity: { x: number; y: number; bodyR: number },
  obstacles: Rect[],
  bounds: MoveBounds,
): void {
  for (let iter = 0; iter < 6; iter++) {
    let moved = false;
    for (const o of obstacles) {
      if (!circleRectOverlap(entity.x, entity.y, entity.bodyR, o)) continue;
      const nx = Math.max(o.x, Math.min(entity.x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(entity.y, o.y + o.h));
      let dx = entity.x - nx;
      let dy = entity.y - ny;
      let d = Math.hypot(dx, dy);
      if (d < 1e-4) {
        const left = entity.x - (o.x - entity.bodyR);
        const right = o.x + o.w + entity.bodyR - entity.x;
        const top = entity.y - (o.y - entity.bodyR);
        const bottom = o.y + o.h + entity.bodyR - entity.y;
        const minEdge = Math.min(left, right, top, bottom);
        if (minEdge === left) {
          entity.x = o.x - entity.bodyR - 0.5;
          moved = true;
          continue;
        }
        if (minEdge === right) {
          entity.x = o.x + o.w + entity.bodyR + 0.5;
          moved = true;
          continue;
        }
        if (minEdge === top) {
          entity.y = o.y - entity.bodyR - 0.5;
          moved = true;
          continue;
        }
        entity.y = o.y + o.h + entity.bodyR + 0.5;
        moved = true;
        continue;
      }
      const pen = entity.bodyR - d + 0.6;
      entity.x += (dx / d) * pen;
      entity.y += (dy / d) * pen;
      moved = true;
    }
    entity.x = Math.min(bounds.maxX - entity.bodyR, Math.max(bounds.minX + entity.bodyR, entity.x));
    entity.y = Math.min(bounds.maxY - entity.bodyR, Math.max(bounds.minY + entity.bodyR, entity.y));
    if (!moved) break;
  }
}

export function facingPushDelta(facing: Facing4, step: number): { dx: number; dy: number } {
  switch (facing) {
    case 'left':
      return { dx: -step, dy: 0 };
    case 'right':
      return { dx: step, dy: 0 };
    case 'up':
      return { dx: 0, dy: -step };
    case 'down':
      return { dx: 0, dy: step };
    default:
      return { dx: 0, dy: 0 };
  }
}

/** Knockback that respects arena bounds, obstacles, and other actors. */
export function pushFeetFromFacingClipped(
  entity: { id: string; x: number; y: number; bodyR: number },
  facing: Facing4,
  power: number,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
): void {
  let remaining = power;
  while (remaining > 0.2) {
    const step = Math.min(remaining, 3.5);
    const { dx, dy } = facingPushDelta(facing, step);
    const landed = trySlideMove(
      entity.x,
      entity.y,
      dx,
      dy,
      entity.bodyR,
      obstacles,
      actors,
      bounds,
      entity.id,
    );
    entity.x = landed.x;
    entity.y = landed.y;
    remaining -= step;
  }
  nudgeFeetOutOfObstacles(entity, obstacles, bounds);
}

export function pushFeetByDeltaClipped(
  entity: { id: string; x: number; y: number; bodyR: number },
  dirX: number,
  dirY: number,
  power: number,
  obstacles: Rect[],
  actors: ActorBody[],
  bounds: MoveBounds,
): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;
  let remaining = power;
  while (remaining > 0.2) {
    const step = Math.min(remaining, 3.5);
    const landed = trySlideMove(
      entity.x,
      entity.y,
      ux * step,
      uy * step,
      entity.bodyR,
      obstacles,
      actors,
      bounds,
      entity.id,
    );
    entity.x = landed.x;
    entity.y = landed.y;
    remaining -= step;
  }
  nudgeFeetOutOfObstacles(entity, obstacles, bounds);
}

export function rechargeDurationFrames(agility: number): number {
  return somRechargeDurationFrames(agility);
}

export { heroChopHitFrame, POSE_STEP_FRAMES };

export function isFullRechargeSwing(recharge: number, rechargeMax: number): boolean {
  return recharge >= rechargeMax;
}

export function swingDamage(
  strength: number,
  recharge: number,
  rechargeMax: number,
): number {
  if (isFullRechargeSwing(recharge, rechargeMax)) return strength;
  return Math.max(1, Math.round(strength * COMBAT.unchargedJabDamageRatio));
}

export function swingHitChance(recharge: number, rechargeMax: number): number {
  void recharge;
  void rechargeMax;
  return 1;
}

export function swingAllowsCrit(recharge: number, rechargeMax: number): boolean {
  return isFullRechargeSwing(recharge, rechargeMax);
}

export function swingHitReaction(recharge: number, rechargeMax: number): HitReactionKind {
  return isFullRechargeSwing(recharge, rechargeMax) ? 'knockback' : 'flinch';
}

export function swingPushPower(recharge: number, rechargeMax: number): number {
  return isFullRechargeSwing(recharge, rechargeMax)
    ? COMBAT.heavyKnockbackPx
    : COMBAT.lightFlinchPx;
}

export function swingHitReactionTimer(reaction: HitReactionKind): number {
  if (reaction === 'knockback' || reaction === 'knockdown') return 0.45;
  if (reaction === 'flinch') return 0.14;
  return 0;
}

export function damageWithArmorBreak(baseDamage: number, armorBreakTimer: number): number {
  if (armorBreakTimer <= 0) return baseDamage;
  return baseDamage * COMBAT.armorBreakDamageMult;
}

export function isChopActiveFrame(swingFrame: number): boolean {
  return heroChopHitFrame(swingFrame);
}

export function chopMoveSpeedMultiplier(swingActive: boolean): number {
  return swingActive ? 0.5 : 1;
}

export function heroSwingMoveInputLocked(_swingFrame: number, _swingActive: boolean): boolean {
  return false;
}

export function bossInterruptWindowOpen(ringProgress: number): boolean {
  return ringProgress >= 1 - BOSS_ENCOUNTER.interruptWindowFrac;
}

export function bossWindupDuration(index: number): number {
  const list = BOSS_ENCOUNTER.windupDurations;
  return list[Math.min(index, list.length - 1)]!;
}

export function bossChaseInterval(index: number): number {
  const list = BOSS_DANGER.slamGapSeconds;
  return list[Math.min(index, list.length - 1)]!;
}

export function classifyHitReaction(damage: number, maxHp: number): HitReactionKind {
  if (damage > maxHp * KNOCKDOWN_HP_RATIO) return 'knockdown';
  return 'flinch';
}

export function hitboxForFacing(
  x: number,
  y: number,
  facing: Facing4,
  reach = 34,
  thickness = 22,
): Rect {
  switch (facing) {
    case 'left':
      return { x: x - reach, y: y - thickness / 2, w: reach, h: thickness };
    case 'right':
      return { x, y: y - thickness / 2, w: reach, h: thickness };
    case 'up':
      return { x: x - thickness / 2, y: y - reach, w: thickness, h: reach };
    case 'down':
      return { x: x - thickness / 2, y, w: thickness, h: reach };
  }
}

export function rectContainsPoint(rect: Rect, px: number, py: number): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

export function damageNumberOffset(frame: number): number {
  if (frame >= DAMAGE_NUMBER_BOUNCE_FRAMES) {
    return 0;
  }
  const bounceIndex = Math.floor(frame / 8);
  const local = frame % 8;
  const amplitude = 18 / Math.pow(2, bounceIndex);
  const t = local / 8;
  return -amplitude * 4 * t * (1 - t);
}

export function stepDamageNumber(dn: DamageNumber): DamageNumber | null {
  const nextFrame = dn.frame + 1;
  if (nextFrame >= DAMAGE_NUMBER_TOTAL) return null;
  if (nextFrame >= DAMAGE_NUMBER_BOUNCE_FRAMES) {
    return { ...dn, frame: nextFrame, phase: 'rest' };
  }
  return { ...dn, frame: nextFrame, phase: 'bounce' };
}

export function isDamageNumberSettling(dn: DamageNumber | null): boolean {
  return dn !== null;
}

/** Quantize screen delta to 8-way d-pad (-1, 0, 1) per axis (unnormalized diagonals). */
export function quantizePointerDirection(dx: number, dy: number): AxisInput {
  if (Math.hypot(dx, dy) < 4) return { x: 0, y: 0 };
  const angle = Math.atan2(dy, dx);
  const oct = Math.round(angle / (Math.PI / 4));
  const map: Record<number, AxisInput> = {
    0: { x: 1, y: 0 },
    1: { x: 1, y: 1 },
    2: { x: 0, y: 1 },
    3: { x: -1, y: 1 },
    4: { x: -1, y: 0 },
    [-4]: { x: -1, y: 0 },
    5: { x: -1, y: -1 },
    6: { x: 0, y: -1 },
    7: { x: 1, y: -1 },
    [-1]: { x: 1, y: -1 },
    [-2]: { x: 0, y: -1 },
    [-3]: { x: -1, y: -1 },
  };
  return map[oct] ?? { x: 0, y: 0 };
}

export interface HeroTapMotionState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  walkSpotTarget: Vec2 | null;
}

export function isWithinHeroTapRadius(
  world: Vec2,
  hero: Pick<HeroTapMotionState, 'x' | 'y'>,
  vp?: ArenaViewport,
  screen?: Vec2,
): boolean {
  if (Math.hypot(world.x - hero.x, world.y - hero.y) <= HERO_TAP_RADIUS) return true;
  if (vp && screen) {
    const hs = worldToScreen(hero.x, hero.y, vp);
    if (Math.hypot(screen.x - hs.x, screen.y - hs.y) <= HERO_TAP_MIN_SCREEN_RADIUS) {
      return true;
    }
  }
  return false;
}

export function heroIsMoving(hero: HeroTapMotionState): boolean {
  if (hero.walkSpotTarget !== null) return true;
  return hero.vx !== 0 || hero.vy !== 0;
}

export type PointerTapIntent =
  | { kind: 'walk'; target: Vec2 }
  | { kind: 'stop' }
  | { kind: 'attack' };

export function pointerTapIntent(
  hero: HeroTapMotionState,
  worldTap: Vec2,
  clamp: (p: Vec2) => Vec2,
  vp?: ArenaViewport,
  screenTap?: Vec2,
): PointerTapIntent {
  if (!isWithinHeroTapRadius(worldTap, hero, vp, screenTap)) {
    return { kind: 'walk', target: clamp(worldTap) };
  }
  if (heroIsMoving(hero)) return { kind: 'stop' };
  return { kind: 'attack' };
}

/** Deterministic 0..1 roll from integer seed (tests). */
export function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}