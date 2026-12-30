import type { Facing4 } from './types.ts';
import type { MinimalLimbPose } from './animation.ts';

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
> {
  return {
    victimVisualFrame: 0,
    hitFromFacing: 'right',
    knockbackTravelFrame: 0,
    knockbackTravelTotal: 0,
    deathAnimFrame: -1,
  };
}

export function heroHurtDefaults(): HeroHurtFields {
  return { heroHurtFrame: 0, heroHurtStrong: false, heroHurtFromFacing: 'right' };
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

function awaySign(fromFacing: Facing4): { x: number; y: number } {
  switch (fromFacing) {
    case 'left':
      return { x: 1, y: 0 };
    case 'right':
      return { x: -1, y: 0 };
    case 'up':
      return { x: 0, y: 1 };
    case 'down':
      return { x: 0, y: -1 };
  }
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
  liftPx: number;
  alpha: number;
}

export function victimDrawMods(
  target: VictimVisualFields,
  opts?: { bossHalf?: boolean },
): VictimDrawMods {
  const half = opts?.bossHalf ? 0.5 : 1;
  const away = awaySign(target.hitFromFacing);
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
    liftPx: 0,
    alpha: 1,
  };

  if (target.deathAnimFrame >= 0 && target.deathAnimFrame < DEATH_ANIM_FRAMES) {
    const f = target.deathAnimFrame;
    const fallT = Math.min(1, f / 8);
    const rot = fallT * 90 * (away.x !== 0 ? away.x : away.y);
    let alpha = 1;
    if (f >= 16) alpha = Math.max(0, 1 - (f - 16) / 10);
    return { ...base, bodyRotDeg: rot, alpha };
  }

  if (target.hitReaction === 'knockback' && frame < KNOCKBACK_POSE_FRAMES) {
    const travelT = Math.min(1, frame / KNOCKBACK_TRAVEL_FRAMES);
    const contact = frame < 3;
    const scaleY = contact ? 0.85 : 1;
    const scaleX = contact ? 1.12 : 1;
    const rotAway = travelT < 1 ? 25 * travelT : Math.max(0, 25 * (1 - (frame - 11) / 7));
    const lift = travelT < 1 && frame > 2 ? 6 * Math.sin(travelT * Math.PI) : 0;
  const headLead = frame < 12 ? 15 * travelT : 0;
    return {
      scaleX,
      scaleY,
      torsoOx: (contact ? 3 : 0) * away.x * half,
      torsoOy: (contact ? 3 : 0) * away.y * half,
      headTiltDeg: -10 * half + headLead,
      armDeg: (contact ? 20 : 6) * half,
      offArmDeg: -(contact ? 20 : 6) * half,
      bodyRotDeg: rotAway * (away.x !== 0 ? away.x : away.y),
      liftPx: lift,
      alpha: 1,
    };
  }

  if (target.hitReaction === 'flinch' && frame < LIGHT_HIT_FRAMES) {
    const f = frame;
    const contact = f <= 2;
    let scaleY = 1;
    let scaleX = 1;
    let torsoShift = 0;
    let head = 0;
    let arms = 0;
    if (contact) {
      scaleY = 0.85;
      scaleX = 1.12;
      torsoShift = 3;
      head = -10;
      arms = 20;
    } else if (f <= 8) {
      const t = (f - 3) / 5;
      scaleY = 0.85 + 0.15 * t;
      scaleX = 1.12 - 0.12 * t;
      torsoShift = 3 * (1 - t);
      head = -10 * (1 - t) - 6 * t;
      arms = 20 * (1 - t) + 6 * t;
    } else {
      const t = (f - 9) / 5;
      head = -6 * (1 - t);
      arms = 6 * (1 - t);
    }
    return {
      scaleX,
      scaleY,
      torsoOx: torsoShift * away.x * half,
      torsoOy: torsoShift * away.y * half,
      headTiltDeg: head * half,
      armDeg: arms * half,
      offArmDeg: -arms * half,
      bodyRotDeg: 0,
      liftPx: 0,
      alpha: 1,
    };
  }

  return base;
}

export function heroHurtDrawMods(hero: HeroHurtFields): VictimDrawMods {
  const base = victimDrawMods({
    hitReaction: 'flinch',
    hitReactionTimer: 1,
    victimVisualFrame: hero.heroHurtFrame,
    hitFromFacing: hero.heroHurtFromFacing,
    knockbackTravelFrame: 0,
    knockbackTravelTotal: 0,
    deathAnimFrame: -1,
  });
  if (hero.heroHurtFrame >= HERO_HURT_FRAMES) return { ...base, alpha: 1 };
  const away = awaySign(hero.heroHurtFromFacing);
  const f = hero.heroHurtFrame;
  const strong = hero.heroHurtStrong;
  const height = strong ? 0.8 : f < 4 ? 0.88 : 0.88 + (Math.min(f, 10) - 3) * 0.012;
  const lean = strong ? 16 : f < 4 ? 12 : Math.max(0, 12 - (f - 3) * 1.2);
  const arms = strong ? 25 : f < 4 ? 25 : Math.max(0, 25 - (f - 3) * 2);
  let lift = 0;
  if (f >= 3 && f < 10) lift = ((f - 3) / 7) * 10;
  else if (f >= 10) lift = Math.max(0, 10 - (f - 10));

  return {
    ...base,
    scaleY: height,
    headTiltDeg: -lean,
    armDeg: arms,
    offArmDeg: -arms,
    bodyRotDeg: lean * (away.x !== 0 ? away.x : away.y) * 0.6,
    torsoOx: lean * 0.2 * away.x,
    torsoOy: lift - lean * 0.15 * away.y,
    liftPx: lift,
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
  if (target.hitReaction === 'knockback') {
    target.victimVisualFrame = Math.min(
      KNOCKBACK_POSE_FRAMES,
      target.victimVisualFrame + 1,
    );
  } else if (target.hitReaction === 'flinch') {
    target.victimVisualFrame = Math.min(LIGHT_HIT_FRAMES, target.victimVisualFrame + 1);
  } else if (target.victimVisualFrame > 0) {
    target.victimVisualFrame = 0;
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