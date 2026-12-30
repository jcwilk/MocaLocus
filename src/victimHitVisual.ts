import type { Facing4 } from './types.ts';
import type { MinimalLimbPose } from './animation.ts';
import { facingFromAxes } from './combat.ts';

export const LIGHT_HIT_FRAMES = 14;
export const KNOCKBACK_TRAVEL_FRAMES = 12;
export const KNOCKBACK_POSE_FRAMES = 18;
export const DEATH_ANIM_FRAMES = 26;
export const HERO_HURT_FRAMES = 20;

export const HERO_FLINCH_HOLD_SEC = HERO_HURT_FRAMES / 60;

export interface VictimVisualFields {
  hitReaction: 'none' | 'flinch' | 'knockdown' | 'knockback';
  hitReactionTimer: number;
  victimVisualFrame: number;
  hitFromFacing: Facing4;
  knockbackTravelFrame: number;
  knockbackTravelTotal: number;
  deathAnimFrame: number;
  victimHitStrong: boolean;
}

export interface HeroHurtFields {
  heroHurtFrame: number;
  heroHurtStrong: boolean;
  heroHurtFromFacing: Facing4;
}

export function victimVisualDefaults(): Pick<
  VictimVisualFields,
  | 'victimVisualFrame'
  | 'hitFromFacing'
  | 'knockbackTravelFrame'
  | 'knockbackTravelTotal'
  | 'deathAnimFrame'
  | 'victimHitStrong'
> {
  return {
    victimVisualFrame: 0,
    hitFromFacing: 'right',
    knockbackTravelFrame: 0,
    knockbackTravelTotal: 0,
    deathAnimFrame: -1,
    victimHitStrong: false,
  };
}

export function heroHurtDefaults(): HeroHurtFields {
  return { heroHurtFrame: 0, heroHurtStrong: false, heroHurtFromFacing: 'right' };
}

/** Unit vector in the facing direction (lean / victim shift “away from attacker”). */
export function facingUnitVector(facing: Facing4): { x: number; y: number } {
  switch (facing) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'up':
      return { x: 0, y: -1 };
    case 'down':
      return { x: 0, y: 1 };
  }
}

export function facingAwayFromPoint(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  prev: Facing4 = 'down',
): Facing4 {
  return facingFromAxes(toX - fromX, toY - fromY, prev);
}

export function impKnockbackBlocksAiMovement(imp: VictimVisualFields): boolean {
  return (
    imp.hitReaction === 'knockback' &&
    imp.knockbackTravelFrame < KNOCKBACK_TRAVEL_FRAMES
  );
}

export function impCorpseDrawActive(imp: {
  alive: boolean;
  deathAnimFrame: number;
}): boolean {
  return (
    !imp.alive &&
    imp.deathAnimFrame >= 0 &&
    imp.deathAnimFrame < DEATH_ANIM_FRAMES
  );
}

export function impActorLayerVisible(imp: {
  alive: boolean;
  deathAnimFrame: number;
}): boolean {
  return imp.alive || impCorpseDrawActive(imp);
}

export function beginVictimLightHit(
  target: VictimVisualFields,
  fromFacing: Facing4,
  holdSec = LIGHT_HIT_FRAMES / 60,
): void {
  target.hitReaction = 'flinch';
  target.hitReactionTimer = holdSec;
  target.victimVisualFrame = 0;
  target.hitFromFacing = fromFacing;
  target.knockbackTravelFrame = 0;
  target.knockbackTravelTotal = 0;
  target.victimHitStrong = false;
}

export function beginVictimStrongHit(
  target: VictimVisualFields,
  fromFacing: Facing4,
  holdSec = HERO_HURT_FRAMES / 60,
): void {
  beginVictimLightHit(target, fromFacing, holdSec);
  target.victimHitStrong = true;
}

export function beginVictimKnockback(
  target: VictimVisualFields,
  fromFacing: Facing4,
  totalPx: number,
): void {
  target.hitReaction = 'knockback';
  target.hitReactionTimer = KNOCKBACK_POSE_FRAMES / 60;
  target.victimVisualFrame = 0;
  target.hitFromFacing = fromFacing;
  target.knockbackTravelFrame = 0;
  target.knockbackTravelTotal = totalPx;
  target.victimHitStrong = true;
}

export function beginDeathAnim(target: VictimVisualFields): void {
  target.deathAnimFrame = 0;
}

export function beginHeroHurt(
  hero: HeroHurtFields & {
    hurtTintFrames: number;
    hitFlash: number;
    hitReactionTimer: number;
  },
  fromFacing: Facing4,
  strong: boolean,
): void {
  hero.heroHurtFrame = 0;
  hero.heroHurtStrong = strong;
  hero.heroHurtFromFacing = fromFacing;
  hero.hurtTintFrames = 3;
  hero.hitFlash = strong ? 0.35 : 0.2;
  hero.hitReactionTimer = HERO_FLINCH_HOLD_SEC;
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) ** 2;
}

/** Px to move this tick (frame index 0..11). */
export function knockbackTravelDeltaPx(frame: number, totalPx: number): number {
  if (frame >= KNOCKBACK_TRAVEL_FRAMES || totalPx <= 0) return 0;
  const nextT = (frame + 1) / KNOCKBACK_TRAVEL_FRAMES;
  const prevT = frame / KNOCKBACK_TRAVEL_FRAMES;
  return totalPx * (easeOutQuad(nextT) - easeOutQuad(prevT));
}

export interface VictimDrawMods {
  scaleX: number;
  scaleY: number;
  torsoOx: number;
  torsoOy: number;
  headTiltDeg: number;
  armDeg: number;
  offArmDeg: number;
  bodyRotDeg: number;
  alpha: number;
}

function strongMul(strong: boolean, light: number, heavy: number): number {
  return strong ? heavy : light;
}

export function victimDrawMods(
  target: VictimVisualFields,
  opts?: { bossHalf?: boolean },
): VictimDrawMods {
  const half = opts?.bossHalf ? 0.5 : 1;
  const strong = target.victimHitStrong;
  const away = facingUnitVector(target.hitFromFacing);
  const frame = target.victimVisualFrame;
  const base: VictimDrawMods = {
    scaleX: 1,
    scaleY: 1,
    torsoOx: 0,
    torsoOy: 0,
    headTiltDeg: 0,
    armDeg: 0,
    offArmDeg: 0,
    bodyRotDeg: 0,
    alpha: 1,
  };

  if (target.deathAnimFrame >= 0 && target.deathAnimFrame < DEATH_ANIM_FRAMES) {
    const f = target.deathAnimFrame;
    const fallT = Math.min(1, f / 8);
    const axis = away.x !== 0 ? away.x : away.y;
    const rot = fallT * 90 * axis;
    let alpha = 1;
    if (f >= 16) alpha = Math.max(0, 1 - (f - 16) / 10);
    return { ...base, bodyRotDeg: rot, alpha };
  }

  if (target.hitReaction === 'knockback' && frame < KNOCKBACK_POSE_FRAMES) {
    const travelT = Math.min(1, frame / KNOCKBACK_TRAVEL_FRAMES);
    const contact = frame < 3;
    const scaleY = contact ? 0.82 : 1;
    const scaleX = contact ? 1.18 : 1;
    const rotPeak = strongMul(true, 25, 30);
    const rotAway =
      travelT < 1 ? rotPeak * travelT : Math.max(0, rotPeak * (1 - (frame - 11) / 7));
    const lift =
      travelT < 1 && frame > 2 ? strongMul(true, 6, 9) * Math.sin(travelT * Math.PI) : 0;
    const headTrail = frame < 12 ? 18 * travelT : 0;
    const armSwing = contact ? 28 : 10;
    const shift = (contact ? 4 : 1) * half;
    return {
      scaleX,
      scaleY,
      torsoOx: shift * away.x,
      torsoOy: shift * away.y - lift,
      headTiltDeg: -12 * half + headTrail,
      armDeg: armSwing,
      offArmDeg: -armSwing,
      bodyRotDeg: rotAway * (away.x !== 0 ? away.x : away.y),
      alpha: 1,
    };
  }

  if (target.hitReaction === 'flinch' && frame < LIGHT_HIT_FRAMES) {
    const f = frame;
    const contact = f <= 2;
    const sSquashY = strongMul(strong, 0.85, 0.78);
    const sSquashX = strongMul(strong, 1.12, 1.2);
    const sShift = strongMul(strong, 3, 5);
    const sHead = strongMul(strong, -10, -16);
    const sArms = strongMul(strong, 20, 30);
    let scaleY = 1;
    let scaleX = 1;
    let torsoShift = 0;
    let head = 0;
    let arms = 0;
    let lean = 0;
    if (contact) {
      scaleY = sSquashY;
      scaleX = sSquashX;
      torsoShift = sShift;
      head = sHead;
      arms = sArms;
      lean = strong ? 10 : 4;
    } else if (f <= 8) {
      const t = (f - 3) / 5;
      scaleY = sSquashY + (1 - sSquashY) * t;
      scaleX = sSquashX + (1 - sSquashX) * t;
      torsoShift = sShift * (1 - t);
      head = sHead * (1 - t) - 6 * t;
      arms = sArms * (1 - t) + 6 * t;
      lean = lean * (1 - t);
    } else {
      const t = (f - 9) / 5;
      head = -6 * (1 - t);
      arms = 6 * (1 - t);
    }
    return {
      scaleX,
      scaleY,
      torsoOx: torsoShift * away.x,
      torsoOy: torsoShift * away.y,
      headTiltDeg: head * half,
      armDeg: arms * half,
      offArmDeg: -arms * half,
      bodyRotDeg: lean * (away.x !== 0 ? away.x : away.y),
      alpha: 1,
    };
  }

  return base;
}

export function heroHurtDrawMods(hero: HeroHurtFields): VictimDrawMods {
  if (hero.heroHurtFrame >= HERO_HURT_FRAMES) {
    return victimDrawMods({
      hitReaction: 'none',
      hitReactionTimer: 0,
      victimVisualFrame: 0,
      hitFromFacing: 'right',
      knockbackTravelFrame: 0,
      knockbackTravelTotal: 0,
      deathAnimFrame: -1,
      victimHitStrong: false,
    });
  }
  const away = facingUnitVector(hero.heroHurtFromFacing);
  const f = hero.heroHurtFrame;
  const strong = hero.heroHurtStrong;
  const settleStart = HERO_HURT_FRAMES - 6;
  let settleT = 0;
  if (f >= settleStart) {
    settleT = (f - settleStart) / (HERO_HURT_FRAMES - settleStart);
  }
  const easeUp = (v: number) => v * (1 - easeOutQuad(settleT));
  const height = strong
    ? 0.78 + easeOutQuad(settleT) * 0.22
    : f < 4
      ? 0.88
      : 0.88 + (Math.min(f, 10) - 3) * 0.012 * (1 - settleT);
  const lean = easeUp(strong ? 18 : f < 4 ? 12 : Math.max(0, 12 - (f - 3) * 1.2));
  const arms = easeUp(strong ? 30 : f < 4 ? 25 : Math.max(0, 25 - (f - 3) * 2));
  const headTrail = easeUp(strong && f < 12 ? 14 : 0);
  let lift = 0;
  if (f >= 3 && f < 10) lift = ((f - 3) / 7) * strongMul(strong, 10, 12);
  else if (f >= 10) lift = Math.max(0, strongMul(strong, 10, 12) - (f - 10)) * (1 - settleT);

  return {
    scaleX: 1,
    scaleY: height,
    torsoOx: lean * 0.35 * away.x,
    torsoOy: lean * 0.35 * away.y - lift,
    headTiltDeg: -lean + headTrail,
    armDeg: arms,
    offArmDeg: -arms,
    bodyRotDeg: lean * (away.x !== 0 ? away.x : away.y) * 0.65,
    alpha: 1,
  };
}

export function applyVictimDrawToPose(pose: MinimalLimbPose, mods: VictimDrawMods): MinimalLimbPose {
  return {
    ...pose,
    torsoOx: pose.torsoOx + mods.torsoOx,
    torsoOy: pose.torsoOy + mods.torsoOy,
    headTiltDeg: pose.headTiltDeg + mods.headTiltDeg,
    armDeg: pose.armDeg + mods.armDeg,
    offArmDeg: pose.offArmDeg + mods.offArmDeg,
  };
}

export function tickVictimVisualFrame(target: VictimVisualFields, dt: number): void {
  if (target.deathAnimFrame >= 0 && target.deathAnimFrame < DEATH_ANIM_FRAMES) {
    target.deathAnimFrame += 1;
    return;
  }
  const maxFrame =
    target.victimHitStrong && target.hitReaction === 'flinch'
      ? HERO_HURT_FRAMES
      : target.hitReaction === 'knockback'
        ? KNOCKBACK_POSE_FRAMES
        : LIGHT_HIT_FRAMES;
  if (target.hitReaction === 'knockback' || target.hitReaction === 'flinch') {
    target.victimVisualFrame = Math.min(maxFrame, target.victimVisualFrame + 1);
  } else {
    target.victimVisualFrame = 0;
    target.victimHitStrong = false;
  }
  void dt;
}

export function tickHeroHurtFrame(
  hero: HeroHurtFields & { hitReactionTimer: number; hurtTintFrames: number },
  dt: number,
): void {
  if (hero.hurtTintFrames > 0 || hero.hitReactionTimer > 0 || hero.heroHurtFrame > 0) {
    hero.heroHurtFrame = Math.min(HERO_HURT_FRAMES, hero.heroHurtFrame + 1);
  } else {
    hero.heroHurtFrame = 0;
    hero.heroHurtStrong = false;
  }
  void dt;
}