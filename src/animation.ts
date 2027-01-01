import type { Facing4 } from './types.ts';
import { snapChopFeetToGround } from './humanoidPoseRules.ts';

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

/** Feet planted, ~1 unit breathing (allies and small enemies at rest). */
export function calmStandingPose(breathPhase: number): MinimalLimbPose {
  const t = breathPhase * Math.PI * 2;
  const breath = Math.sin(t) * 0.5 + Math.sin(t * 0.47) * 0.5;
  const lift = breath * 1.0;
  return {
    ...heroIdlePose(),
    torsoOy: lift * 0.35,
    headTiltDeg: breath * 0.8,
    torsoLeanX: breath * 0.15,
  };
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
  /** Rotation of upper body around hip pivot (degrees, screen space). */
  bodyRotDeg: number;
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
  bodyRotDeg: 0,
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

const UPRIGHT_STANCE = {
  legDegL: 174,
  legDegR: 186,
} as const;

/** Right-facing chop: weapon angles unchanged; body poses per step. */
const chopRight: MinimalLimbPose[] = [
  fillWeaponDefaults({
    ...pose0(),
    ...UPRIGHT_STANCE,
    bodyRotDeg: -6,
    torsoLeanX: -3,
    headTiltDeg: -8,
    armDeg: -58,
    offArmDeg: 122,
    legDegL: 172,
    legDegR: 190,
    weaponDeg: -52,
  }),
  fillWeaponDefaults({
    ...pose0(),
    ...UPRIGHT_STANCE,
    bodyRotDeg: 10,
    torsoLeanX: 4,
    headTiltDeg: 2,
    armDeg: 90,
    offArmDeg: -118,
    legDegL: 176,
    legDegR: 184,
    weaponDeg: 88,
  }),
  fillWeaponDefaults({
    ...pose0(),
    bodyRotDeg: 12,
    torsoLeanX: 4,
    torsoOy: 1,
    headTiltDeg: 8,
    armDeg: 132,
    offArmDeg: 118,
    legDegL: 165,
    legDegR: 195,
    weaponDeg: 128,
  }),
];

const chopRightPartialFollow: MinimalLimbPose = fillWeaponDefaults({
  ...pose0(),
  ...UPRIGHT_STANCE,
  bodyRotDeg: 5,
  torsoLeanX: 3,
  headTiltDeg: 4,
  armDeg: 132,
  offArmDeg: 118,
  weaponDeg: 128,
});

type ChopWeaponStep = { armDeg: number; weaponDeg: number; torsoLeanX: number; torsoOy?: number };

const chopDownWeapon: readonly ChopWeaponStep[] = [
  { armDeg: -74, weaponDeg: -70, torsoLeanX: 0 },
  { armDeg: 178, weaponDeg: 176, torsoLeanX: 0 },
  { armDeg: 177, weaponDeg: 175, torsoLeanX: 0 },
];

const chopUpWeapon: readonly ChopWeaponStep[] = [
  { armDeg: 128, weaponDeg: 124, torsoLeanX: 0 },
  { armDeg: 0, weaponDeg: 2, torsoLeanX: 0 },
  { armDeg: -10, weaponDeg: -8, torsoLeanX: 0 },
];

function uprightBodyFrom(base: MinimalLimbPose): MinimalLimbPose {
  return fillWeaponDefaults({
    torsoOx: base.torsoOx,
    torsoOy: base.torsoOy,
    torsoLeanX: 0,
    bodyRotDeg: 0,
    headTiltDeg: base.headTiltDeg,
    armDeg: 0,
    offArmDeg: base.offArmDeg,
    legDegL: base.legDegL,
    legDegR: base.legDegR,
    weaponDeg: 0,
    hurtboxShiftX: base.hurtboxShiftX,
    hurtboxShiftY: base.hurtboxShiftY,
    weaponOx: base.weaponOx,
    weaponOy: base.weaponOy,
  });
}

/** Mirror left/right while keeping legs pointing down. */
export function mirrorChopPose(p: MinimalLimbPose): MinimalLimbPose {
  return {
    ...p,
    torsoOx: -p.torsoOx,
    torsoLeanX: -p.torsoLeanX,
    bodyRotDeg: -p.bodyRotDeg,
    headTiltDeg: -p.headTiltDeg,
    offArmDeg: -p.offArmDeg,
    legDegL: p.legDegR,
    legDegR: p.legDegL,
    armDeg: -p.armDeg,
    weaponDeg: -p.weaponDeg,
    hurtboxShiftX: -p.hurtboxShiftX,
    weaponOx: -p.weaponOx,
  };
}

export interface HeroChopPoseOpts {
  fullFollowThrough?: boolean;
}

function chopVerticalBody(
  step: 0 | 1 | 2,
  facing: 'up' | 'down',
  fullFollow: boolean,
  right: MinimalLimbPose,
) {
  const sign = facing === 'down' ? 1 : -1;
  if (step === 0) {
    return {
      bodyRotDeg: 0,
      torsoOy: -2 * sign,
      headTiltDeg: -6 * sign,
      offArmDeg: right.offArmDeg,
      legDegL: UPRIGHT_STANCE.legDegL,
      legDegR: UPRIGHT_STANCE.legDegR,
    };
  }
  if (step === 1) {
    return {
      bodyRotDeg: 0,
      torsoOy: 3 * sign,
      headTiltDeg: 2 * sign,
      offArmDeg: right.offArmDeg,
      legDegL: 176,
      legDegR: 184,
    };
  }
  if (!fullFollow) {
    return {
      bodyRotDeg: 0,
      torsoOy: sign,
      headTiltDeg: 4 * sign,
      offArmDeg: right.offArmDeg,
      ...UPRIGHT_STANCE,
    };
  }
  return {
    bodyRotDeg: 0,
    torsoOy: 3 * sign,
    headTiltDeg: 8 * sign,
    offArmDeg: right.offArmDeg,
    legDegL: 165,
    legDegR: 195,
  };
}

// Every chop pose depends only on direction, one of three steps, and follow-through.
const heroChopPoseCache = new Map<Facing4, (MinimalLimbPose | undefined)[]>();

function cachedHeroChopPose(
  facing: Facing4,
  swingFrame: number,
  fullFollowThrough: boolean,
): MinimalLimbPose {
  const step = heroChopStep(swingFrame);
  if (step !== 0 && step !== 1 && step !== 2) {
    return buildHeroChopPose(facing, swingFrame, { fullFollowThrough });
  }
  let poses = heroChopPoseCache.get(facing);
  if (!poses) {
    poses = [];
    heroChopPoseCache.set(facing, poses);
  }
  const index = step * 2 + (fullFollowThrough ? 1 : 0);
  let pose = poses[index];
  if (!pose) {
    pose = buildHeroChopPose(facing, swingFrame, { fullFollowThrough });
    poses[index] = pose;
  }
  return pose;
}

export function heroChopPose(
  facing: Facing4,
  swingFrame: number,
  opts: HeroChopPoseOpts = {},
): MinimalLimbPose {
  // Return an independent copy so callers cannot change the cached pose.
  return { ...cachedHeroChopPose(facing, swingFrame, opts.fullFollowThrough !== false) };
}

export function heroChopPoseReadOnly(
  facing: Facing4,
  swingFrame: number,
  fullFollowThrough = true,
): Readonly<MinimalLimbPose> {
  return cachedHeroChopPose(facing, swingFrame, fullFollowThrough);
}

function buildHeroChopPose(
  facing: Facing4,
  swingFrame: number,
  opts: HeroChopPoseOpts = {},
): MinimalLimbPose {
  const step = heroChopStep(swingFrame);
  const fullFollow = opts.fullFollowThrough !== false;
  const right =
    step === 2 && !fullFollow ? { ...chopRightPartialFollow } : { ...chopRight[step]! };
  if (facing === 'right') return snapChopFeetToGround(right);
  if (facing === 'left') return snapChopFeetToGround(mirrorChopPose(right));
  const body = uprightBodyFrom(right);
  const vert = chopVerticalBody(step, facing, fullFollow, right);
  if (facing === 'down') {
    const w = chopDownWeapon[step]!;
    return snapChopFeetToGround(
      fillWeaponDefaults({
        ...body,
        ...vert,
        armDeg: w.armDeg,
        weaponDeg: w.weaponDeg,
        torsoOy: vert.torsoOy + (w.torsoOy ?? 0),
      }),
    );
  }
  const w = chopUpWeapon[step]!;
  return snapChopFeetToGround(
    fillWeaponDefaults({
      ...body,
      ...vert,
      armDeg: w.armDeg,
      weaponDeg: w.weaponDeg,
      torsoOy: vert.torsoOy + (w.torsoOy ?? 0),
    }),
  );
}

export function mergeChopWithWalkLegs(
  chop: MinimalLimbPose,
  walk: MinimalLimbPose,
): MinimalLimbPose {
  return { ...chop, legDegL: walk.legDegL, legDegR: walk.legDegR };
}

const walkSide: MinimalLimbPose[] = [
  fillWeaponDefaults({
    ...pose0(),
    torsoOy: 1,
    armDeg: 164,
    offArmDeg: 196,
    legDegL: 172,
    legDegR: 188,
    weaponDeg: 128,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 168,
    offArmDeg: 184,
    legDegL: 178,
    legDegR: 182,
    weaponDeg: 132,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 172,
    offArmDeg: 176,
    legDegL: 188,
    legDegR: 172,
    weaponDeg: 124,
  }),
  fillWeaponDefaults({
    ...pose0(),
    torsoOy: 1,
    armDeg: 166,
    offArmDeg: 190,
    legDegL: 176,
    legDegR: 184,
    weaponDeg: 126,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 168,
    offArmDeg: 184,
    legDegL: 178,
    legDegR: 182,
    weaponDeg: 132,
  }),
  fillWeaponDefaults({
    ...pose0(),
    armDeg: 164,
    offArmDeg: 196,
    legDegL: 172,
    legDegR: 188,
    weaponDeg: 128,
  }),
];

const IDLE_POSE: MinimalLimbPose = fillWeaponDefaults({
  ...pose0(),
  torsoLeanX: 0,
  legDegL: 179,
  legDegR: 181,
  armDeg: 168,
  offArmDeg: 188,
  weaponDeg: 130,
});


/**
 * Resting / walking poses are authored facing right. Mirror them for left.
 * Up/down keep the authored side and hold the sword low beside the body.
 */
export function orientRestPose(pose: MinimalLimbPose, facing: Facing4): MinimalLimbPose {
  if (facing === 'left') return mirrorChopPose(pose);
  if (facing === 'up' || facing === 'down') {
    return {
      ...pose,
      armDeg: 170,
      weaponDeg: facing === 'down' ? 162 : 152,
      offArmDeg: 188,
    };
  }
  return { ...pose };
}

export function heroIdlePose(): MinimalLimbPose {
  return { ...IDLE_POSE };
}

export function heroWalkPose(facing: Facing4, cycleFrame: number): MinimalLimbPose {
  const step = heroWalkStep(cycleFrame);
  const base = walkSide[step]!;
  if (facing === 'left') return mirrorChopPose(base);
  if (facing === 'up' || facing === 'down') {
    const bob = isWalkContactStep(step) ? 1 : -1;
  const stride = step % 2 === 0;
    return fillWeaponDefaults({
      ...pose0(),
      ...UPRIGHT_STANCE,
      torsoOy: bob,
      legDegL: stride ? 170 : 182,
      legDegR: stride ? 182 : 170,
      offArmDeg: stride ? 194 : 184,
      armDeg: stride ? 166 : 172,
      weaponDeg: facing === 'up' ? (stride ? 150 : 156) : stride ? 158 : 164,
    });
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