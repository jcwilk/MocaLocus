import type { Facing4 } from './types.ts';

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

const chopRight: MinimalLimbPose[] = [
  {
    torsoOx: 0,
    torsoOy: 0,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: 160,
    offArmDeg: 20,
    legDegL: 8,
    legDegR: -8,
    weaponDeg: 165,
    hurtboxShiftX: 0,
    hurtboxShiftY: 0,
    weaponReach: 30,
    weaponThickness: 22,
    weaponOx: -4,
    weaponOy: -18,
  },
  {
    torsoOx: 6,
    torsoOy: 0,
    torsoLeanX: 6,
    headTiltDeg: 4,
    armDeg: 92,
    offArmDeg: -15,
    legDegL: 22,
    legDegR: -5,
    weaponDeg: 88,
    hurtboxShiftX: 6,
    hurtboxShiftY: 0,
    weaponReach: 36,
    weaponThickness: 24,
    weaponOx: 18,
    weaponOy: -8,
  },
  {
    torsoOx: 0,
    torsoOy: 1,
    torsoLeanX: 0,
    headTiltDeg: 2,
    armDeg: 32,
    offArmDeg: 10,
    legDegL: 10,
    legDegR: -6,
    weaponDeg: 28,
    hurtboxShiftX: 2,
    hurtboxShiftY: 4,
    weaponReach: 32,
    weaponThickness: 22,
    weaponOx: 14,
    weaponOy: 6,
  },
];

function mirrorChopPose(p: MinimalLimbPose): MinimalLimbPose {
  return {
    ...p,
    torsoOx: -p.torsoOx,
    torsoLeanX: -p.torsoLeanX,
    armDeg: 180 - p.armDeg,
    offArmDeg: 180 - p.offArmDeg,
    legDegL: -p.legDegR,
    legDegR: -p.legDegL,
    weaponDeg: 180 - p.weaponDeg,
    hurtboxShiftX: -p.hurtboxShiftX,
    weaponOx: -p.weaponOx - 8,
  };
}

function rotateChopForFacing(base: MinimalLimbPose, facing: Facing4): MinimalLimbPose {
  if (facing === 'right') return { ...base };
  if (facing === 'left') return mirrorChopPose(base);
  if (facing === 'up') {
    return {
      ...base,
      armDeg: base.armDeg - 90,
      weaponDeg: base.weaponDeg - 90,
      weaponOx: base.weaponOy,
      weaponOy: -base.weaponOx,
      torsoLeanX: 0,
      torsoOy: base.torsoLeanX,
    };
  }
  return {
    ...base,
    armDeg: base.armDeg + 90,
    weaponDeg: base.weaponDeg + 90,
    weaponOx: -base.weaponOy,
    weaponOy: base.weaponOx,
    torsoLeanX: 0,
    torsoOy: -base.torsoLeanX,
  };
}

const CHOP_WEAPON_UP = [
  { ox: -2, oy: -22, reach: 34, thick: 24 },
  { ox: 0, oy: -34, reach: 42, thick: 26 },
  { ox: 4, oy: -20, reach: 36, thick: 24 },
] as const;

const CHOP_WEAPON_DOWN = [
  { ox: 2, oy: -18, reach: 34, thick: 24 },
  { ox: 0, oy: -4, reach: 40, thick: 26 },
  { ox: -2, oy: 10, reach: 36, thick: 24 },
] as const;

export function heroChopPose(facing: Facing4, swingFrame: number): MinimalLimbPose {
  const step = heroChopStep(swingFrame);
  let pose = rotateChopForFacing(chopRight[step]!, facing);
  if (facing === 'up') {
    const w = CHOP_WEAPON_UP[step]!;
    pose = {
      ...pose,
      weaponOx: w.ox,
      weaponOy: w.oy,
      weaponReach: w.reach,
      weaponThickness: w.thick,
      hurtboxShiftX: 0,
      hurtboxShiftY: 0,
    };
  } else if (facing === 'down') {
    const w = CHOP_WEAPON_DOWN[step]!;
    pose = {
      ...pose,
      weaponOx: w.ox,
      weaponOy: w.oy,
      weaponReach: w.reach,
      weaponThickness: w.thick,
      hurtboxShiftX: 0,
      hurtboxShiftY: 0,
    };
  }
  return pose;
}

const walkSide: MinimalLimbPose[] = [
  {
    torsoOx: 0,
    torsoOy: 2,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: 75,
    offArmDeg: -40,
    legDegL: -22,
    legDegR: 18,
    weaponDeg: 70,
    hurtboxShiftX: 0,
    hurtboxShiftY: 0,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: 3,
    weaponOy: -10,
  } satisfies MinimalLimbPose,
  {
    torsoOx: 0,
    torsoOy: 0,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: 55,
    offArmDeg: -25,
    legDegL: 0,
    legDegR: 24,
    weaponDeg: 50,
    hurtboxShiftX: 0,
    hurtboxShiftY: -2,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: 3,
    weaponOy: -8,
  },
  {
    torsoOx: 0,
    torsoOy: 0,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: 20,
    offArmDeg: 35,
    legDegL: 22,
    legDegR: -5,
    weaponDeg: 15,
    hurtboxShiftX: 0,
    hurtboxShiftY: -2,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: -1,
    weaponOy: 0,
  },
  {
    torsoOx: 0,
    torsoOy: 2,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: -50,
    offArmDeg: 40,
    legDegL: 18,
    legDegR: -22,
    weaponDeg: -55,
    hurtboxShiftX: 0,
    hurtboxShiftY: 0,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: -9,
    weaponOy: 0,
  },
  {
    torsoOx: 0,
    torsoOy: 0,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: 20,
    offArmDeg: 35,
    legDegL: -5,
    legDegR: 22,
    weaponDeg: 15,
    hurtboxShiftX: 0,
    hurtboxShiftY: -2,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: -1,
    weaponOy: 0,
  },
  {
    torsoOx: 0,
    torsoOy: 0,
    torsoLeanX: 0,
    headTiltDeg: 0,
    armDeg: 55,
    offArmDeg: -25,
    legDegL: 24,
    legDegR: 0,
    weaponDeg: 50,
    hurtboxShiftX: 0,
    hurtboxShiftY: -2,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: 3,
    weaponOy: -8,
  },
] satisfies MinimalLimbPose[];

const IDLE_POSE: MinimalLimbPose = {
  torsoOx: 0,
  torsoOy: 0,
  torsoLeanX: 0,
  headTiltDeg: 0,
  armDeg: 70,
  offArmDeg: -20,
  legDegL: 5,
  legDegR: -5,
  weaponDeg: 65,
  hurtboxShiftX: 0,
  hurtboxShiftY: 0,
  weaponReach: 0,
  weaponThickness: 0,
  weaponOx: -6,
  weaponOy: -10,
};

export function heroIdlePose(): MinimalLimbPose {
  return { ...IDLE_POSE };
}

export function heroWalkPose(facing: Facing4, cycleFrame: number): MinimalLimbPose {
  const step = heroWalkStep(cycleFrame);
  const base = walkSide[step]!;
  if (facing === 'left') return mirrorChopPose(base);
  if (facing === 'up' || facing === 'down') {
    const bob = isWalkContactStep(step) ? 1 : -1;
    return {
      ...heroIdlePose(),
      torsoOy: bob,
      legDegL: step % 2 === 0 ? -18 : 14,
      legDegR: step % 2 === 0 ? 14 : -18,
      armDeg: step % 2 === 0 ? 40 : -30,
      weaponDeg: step % 2 === 0 ? 35 : -35,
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
    return {
      torsoOx: 0,
      torsoOy: -strikeT * 2,
      torsoLeanX: -2,
      headTiltDeg: -8,
      armDeg: 120 + strikeT * 40,
      offArmDeg: 30,
      legDegL: 0,
      legDegR: 0,
      weaponDeg: 130 + strikeT * 35,
      hurtboxShiftX: 0,
      hurtboxShiftY: -strikeT * 3,
      weaponReach: 0,
      weaponThickness: 0,
      weaponOx: -20 - strikeT * 8,
      weaponOy: -28 - strikeT * 8,
    };
  }
  const t = Math.min(1, strikeT);
  return {
    torsoOx: 4,
    torsoOy: 2,
    torsoLeanX: 6,
    headTiltDeg: 6,
    armDeg: 75 - t * 25,
    offArmDeg: -10,
    legDegL: 8,
    legDegR: -4,
    weaponDeg: 40 - t * 20,
    hurtboxShiftX: 4,
    hurtboxShiftY: 2,
    weaponReach: 0,
    weaponThickness: 0,
    weaponOx: -28 + t * 6,
    weaponOy: -8 + t * 14,
  };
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