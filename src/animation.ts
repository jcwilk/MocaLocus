import type { Facing4 } from './types.ts';

/**
 * Limb angles (arms, legs, weapon line):
 * - 0° = straight up
 * - Positive = clockwise (90° = right, 180° = down)
 * - Rendered via `limbEndFromDeg` in `poseGeometry.ts` (sin/cos, screen Y-down).
 */

/** SoM advances poses once every 5 video frames at 60 Hz. */
export const POSE_STEP_FRAMES = 5;

export const HERO_CHOP = {
  steps: 3,
  framesPerStep: POSE_STEP_FRAMES,
  totalFrames: 15,
} as const;

export const HERO_WALK = {
  steps: 6,
  framesPerStep: POSE_STEP_FRAMES,
  totalFrames: 30,
} as const;

export const HERO_FLINCH = {
  totalFrames: 65,
  slideDots: 55,
  peakLiftDots: 15,
} as const;

export const IMP_FLINCH = {
  squashFrames: 35,
  recoverFrames: 5,
  totalFrames: 40,
} as const;

export const IMP_KNOCKDOWN = {
  slideFrames: 15,
  slideDots: 40,
  getUpHopLift: 15,
} as const;

export const IMP_SHORT_HOP = { totalFrames: 30, liftDots: 15, travelDots: 15 } as const;
export const IMP_LONG_HOP = { totalFrames: 35, liftDots: 30, travelDots: 30 } as const;
export const IMP_LUNGE = { totalFrames: 25, travelDots: 40, liftDots: 20 } as const;
export const IMP_BITE = { windupFrames: 10, strikeFrames: 10, totalFrames: 20 } as const;

export const BOSS_CLAW = {
  windupVideoFrames: 16,
  strikeVideoFrames: 16,
  totalVideoFrames: 32,
} as const;

export function poseStepIndex(frame: number, framesPerStep = POSE_STEP_FRAMES): number {
  return Math.floor(frame / framesPerStep);
}

export function heroChopStep(swingFrame: number): 0 | 1 | 2 {
  return Math.min(2, poseStepIndex(swingFrame)) as 0 | 1 | 2;
}

/** SoM action-0: strike box on all three chop steps. */
export function heroChopHitFrame(swingFrame: number): boolean {
  return swingFrame >= 0 && swingFrame < HERO_CHOP.totalFrames;
}

export function heroWalkStep(cycleFrame: number): number {
  return poseStepIndex(cycleFrame % HERO_WALK.totalFrames, HERO_WALK.framesPerStep) % HERO_WALK.steps;
}

export function isWalkContactStep(step: number): boolean {
  return step === 0 || step === 3;
}

/** SoM recharge: 50 + (100 - agility) / 2 frames after swing ends. */
export function rechargeDurationFrames(agility: number): number {
  return 50 + Math.floor((100 - agility) / 2);
}

export interface MinimalLimbPose {
  torsoOx: number;
  torsoOy: number;
  torsoLeanX: number;
  headTiltDeg: number;
  armDeg: number;
  offArmDeg: number;
  legDegL: number;
  legDegR: number;
  weaponDeg: number;
  hurtboxShiftX: number;
  hurtboxShiftY: number;
  weaponReach: number;
  weaponThickness: number;
  weaponOx: number;
  weaponOy: number;
}

const pose0 = (): LimbCore => ({
  torsoOx: 0,
  torsoOy: 0,
  torsoLeanX: 0,
  headTiltDeg: 0,
  armDeg: 0,
  offArmDeg: 0,
  legDegL: 0,
  legDegR: 0,
  weaponDeg: 0,
  hurtboxShiftX: 0,
  hurtboxShiftY: 0,
  weaponOx: 0,
  weaponOy: 0,
});

type LimbCore = Omit<MinimalLimbPose, 'weaponReach' | 'weaponThickness'>;

function fillWeaponDefaults(p: LimbCore): MinimalLimbPose {
  return {
    weaponReach: 0,
    weaponThickness: 0,
    ...p,
  };
}

/** Right-facing chop: windup high-behind, strike level right, follow down-right. */
const chopRight: MinimalLimbPose[] = [
  fillWeaponDefaults({
    ...pose0(),
    torsoLeanX: -2,
    headTiltDeg: -6,
    armDeg: -55,
    offArmDeg: 25,
    legDegL: 172,
    legDegR: 188,
    weaponDeg: -50,
  }),
  fillWeaponDefaults({
    ...pose0(),
    torsoLeanX: 5,
    headTiltDeg: 4,
    armDeg: 88,
    offArmDeg: -18,
    legDegL: 166,
    legDegR: 194,
    weaponDeg: 86,
  }),
  fillWeaponDefaults({
    ...pose0(),
    torsoLeanX: 4,
    torsoOy: 1,
    headTiltDeg: 2,
    armDeg: 128,
    offArmDeg: -8,
    legDegL: 170,
    legDegR: 190,
    weaponDeg: 125,
  }),
];

/** Mirror across vertical axis: negate angles (0=up convention). */
export function mirrorChopPose(p: MinimalLimbPose): MinimalLimbPose {
  return {
    ...p,
    torsoOx: -p.torsoOx,
    torsoLeanX: -p.torsoLeanX,
    headTiltDeg: -p.headTiltDeg,
    armDeg: -p.armDeg,
    offArmDeg: -p.offArmDeg,
    legDegL: -p.legDegR,
    legDegR: -p.legDegL,
    weaponDeg: -p.weaponDeg,
    hurtboxShiftX: -p.hurtboxShiftX,
    weaponOx: -p.weaponOx,
  };
}

function rotatePoseDelta(p: MinimalLimbPose, deltaDeg: number): MinimalLimbPose {
  const rot = (d: number) => d + deltaDeg;
  return {
    ...p,
    armDeg: rot(p.armDeg),
    offArmDeg: rot(p.offArmDeg),
    legDegL: rot(p.legDegL),
    legDegR: rot(p.legDegR),
    weaponDeg: rot(p.weaponDeg),
    torsoLeanX: 0,
  };
}

function rotateChopForFacing(base: MinimalLimbPose, facing: Facing4): MinimalLimbPose {
  if (facing === 'right') return { ...base };
  if (facing === 'left') return mirrorChopPose(base);
  if (facing === 'up') return rotatePoseDelta(base, -90);
  return rotatePoseDelta(base, 90);
}

export function heroChopPose(facing: Facing4, swingFrame: number): MinimalLimbPose {
  const step = heroChopStep(swingFrame);
  return rotateChopForFacing(chopRight[step]!, facing);
}

const walkSide: MinimalLimbPose[] = [
  fillWeaponDefaults({
    ...pose0(),
    torsoOy: 1,
    armDeg: 22,
    offArmDeg: -28,
    legDegL: 168,
    legDegR: 192,
    weaponDeg: 18,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 15,
    offArmDeg: -18,
    legDegL: 180,
    legDegR: 180,
    weaponDeg: 12,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: -22,
    offArmDeg: 28,
    legDegL: 192,
    legDegR: 168,
    weaponDeg: -25,
  }),
  fillWeaponDefaults({
    ...pose0(),
    torsoOy: 1,
    armDeg: -28,
    offArmDeg: 22,
    legDegL: 174,
    legDegR: 186,
    weaponDeg: -32,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 15,
    offArmDeg: -18,
    legDegL: 180,
    legDegR: 180,
    weaponDeg: 12,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 22,
    offArmDeg: -28,
    legDegL: 168,
    legDegR: 192,
    weaponDeg: 18,
  }),
];

const IDLE_POSE: MinimalLimbPose = fillWeaponDefaults({
  ...pose0(),
  armDeg: 28,
  offArmDeg: -32,
  legDegL: 172,
  legDegR: 188,
  weaponDeg: 32,
});

export function heroIdlePose(): MinimalLimbPose {
  return { ...IDLE_POSE };
}

export function heroWalkPose(facing: Facing4, cycleFrame: number): MinimalLimbPose {
  const step = heroWalkStep(cycleFrame);
  const base = walkSide[step]!;
  if (facing === 'left') return mirrorChopPose(base);
  if (facing === 'up' || facing === 'down') {
    const bob = isWalkContactStep(step) ? 1 : -1;
    const facingBob = rotatePoseDelta(heroIdlePose(), facing === 'up' ? -90 : 90);
    return {
      ...facingBob,
      torsoOy: bob,
      legDegL: step % 2 === 0 ? facingBob.legDegL - 8 : facingBob.legDegL + 8,
      legDegR: step % 2 === 0 ? facingBob.legDegR + 8 : facingBob.legDegR - 8,
      armDeg: step % 2 === 0 ? facingBob.armDeg + 12 : facingBob.armDeg - 12,
      weaponDeg: step % 2 === 0 ? facingBob.weaponDeg + 12 : facingBob.weaponDeg - 12,
    };
  }
  return { ...base };
}

export function heroFlinchOffset(frame: number, facing: Facing4): { x: number; y: number; tiltDeg: number } {
  const f = Math.min(frame, HERO_FLINCH.totalFrames - 1);
  let slide = 0;
  if (f < 5) slide = -3 * (f + 1);
  else if (f < 10) slide += -2 * (f - 4);
  else if (f < 15) slide += -1 * (f - 9);
  else if (f < 40) slide += -1 * (f - 14);
  const slideScale = HERO_FLINCH.slideDots / 55;
  slide *= slideScale;
  let lift = 0;
  if (f < 10) lift = 2 * (f + 1);
  else if (f < 15) lift = HERO_FLINCH.peakLiftDots - (f - 10);
  else if (f < 20) lift = Math.max(0, HERO_FLINCH.peakLiftDots - (f - 10) * 2);
  const sign = facing === 'right' ? -1 : facing === 'left' ? 1 : facing === 'up' ? 1 : -1;
  const vy = facing === 'up' || facing === 'down' ? sign * slide : 0;
  const vx = facing === 'left' || facing === 'right' ? sign * slide : 0;
  return { x: vx, y: vy - lift, tiltDeg: f < 15 ? -12 : 0 };
}

export function impFlinchSquash(frame: number): number {
  if (frame >= IMP_FLINCH.totalFrames) return 0;
  return frame < IMP_FLINCH.squashFrames ? 2 : 0;
}

export function impFlinchTremble(frame: number): number {
  return frame < IMP_FLINCH.squashFrames ? (frame % 2 === 0 ? 1 : -1) : 0;
}

export function bossClawPose(ringProgress: number): MinimalLimbPose {
  const videoFrame = Math.floor(ringProgress * BOSS_CLAW.totalVideoFrames);
  const windup = videoFrame < BOSS_CLAW.windupVideoFrames;
  const strikeT = windup
    ? videoFrame / BOSS_CLAW.windupVideoFrames
    : (videoFrame - BOSS_CLAW.windupVideoFrames) / BOSS_CLAW.strikeVideoFrames;
  if (windup) {
    const t = strikeT;
    return fillWeaponDefaults({
      ...pose0(),
      torsoOy: -t * 2,
      torsoLeanX: -2,
      headTiltDeg: -8,
      armDeg: -75 - t * 35,
      offArmDeg: 28,
      legDegL: 178,
      legDegR: 182,
      weaponDeg: -70 - t * 30,
      hurtboxShiftY: -t * 3,
      weaponOx: -8,
      weaponOy: -12,
    });
  }
  const t = Math.min(1, strikeT);
  return fillWeaponDefaults({
    ...pose0(),
    torsoOx: 2,
    torsoOy: 2,
    torsoLeanX: 4,
    headTiltDeg: 6,
    armDeg: 40 - t * 20,
    offArmDeg: -12,
    legDegL: 172,
    legDegR: 188,
    weaponDeg: 55 - t * 15,
    hurtboxShiftX: 2,
    hurtboxShiftY: 2,
    weaponOx: -6 + t * 4,
    weaponOy: 4 + t * 6,
  });
}

export function heroChopTimingTable(): ReadonlyArray<{
  step: number;
  frameStart: number;
  frameEnd: number;
  hits: boolean;
}> {
  return [0, 1, 2].map((step) => ({
    step,
    frameStart: step * POSE_STEP_FRAMES,
    frameEnd: step * POSE_STEP_FRAMES + POSE_STEP_FRAMES - 1,
    hits: true,
  }));
}

export function heroWalkTimingTable(): ReadonlyArray<{
  step: number;
  frameStart: number;
  frameEnd: number;
  contact: boolean;
}> {
  return Array.from({ length: HERO_WALK.steps }, (_, step) => ({
    step,
    frameStart: step * POSE_STEP_FRAMES,
    frameEnd: step * POSE_STEP_FRAMES + POSE_STEP_FRAMES - 1,
    contact: isWalkContactStep(step),
  }));
}