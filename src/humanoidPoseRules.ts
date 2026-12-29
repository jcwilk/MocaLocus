import type { Facing4 } from './types.ts';
import type { MinimalLimbPose } from './animation.ts';
import { HUMANOID_DRAW, humanoidTorsoOrigin, limbEndFromDeg } from './poseGeometry.ts';

/** Legs stay near vertical for standing humanoids. */
export const LEG_DOWN_DEG = 180;
export const LEG_MAX_DEVIATION_DEG = 25;

export function legAngleDeviationDeg(deg: number): number {
  const norm = ((deg - LEG_DOWN_DEG + 180) % 360) - 180;
  return Math.abs(norm);
}

export function isUprightLegAngle(deg: number): boolean {
  return legAngleDeviationDeg(deg) <= LEG_MAX_DEVIATION_DEG;
}

/** Local Y from torso origin where feet meet the ground/shadow center. */
export function groundLocalY(): number {
  return HUMANOID_DRAW.feetToTorso;
}

export function hipLocalY(bodyH = HUMANOID_DRAW.bodyH): number {
  return bodyH / 2 - HUMANOID_DRAW.hipInset;
}

export function legDrawLength(bodyH = HUMANOID_DRAW.bodyH): number {
  return groundLocalY() - hipLocalY(bodyH);
}

export interface HumanoidLimbsLocal {
  headCx: number;
  headCy: number;
  headR: number;
  hipL: { x: number; y: number };
  hipR: { x: number; y: number };
  footL: { x: number; y: number };
  footR: { x: number; y: number };
  offArmA: { x: number; y: number };
  offArmB: { x: number; y: number };
}

export function humanoidLimbsLocal(pose: MinimalLimbPose): HumanoidLimbsLocal {
  const bw = HUMANOID_DRAW.bodyW;
  const bh = HUMANOID_DRAW.bodyH;
  const headR = HUMANOID_DRAW.headR;
  const shoulderY = -bh / 2 + 3;
  const hipY = hipLocalY(bh);
  const legLen = legDrawLength(bh);
  const hipL = { x: -bw / 4, y: hipY };
  const hipR = { x: bw / 4, y: hipY };
  const footL = limbEndFromDeg(hipL.x, hipL.y, pose.legDegL, legLen);
  const footR = limbEndFromDeg(hipR.x, hipR.y, pose.legDegR, legLen);
  const offAx = -bw / 2 + 1;
  const offAy = -bh / 2 + 9;
  const offArmB = limbEndFromDeg(offAx, offAy, pose.offArmDeg, HUMANOID_DRAW.offArmLen);
  const headCy = shoulderY - headR + 2;
  return {
    headCx: 0,
    headCy,
    headR,
    hipL,
    hipR,
    footL,
    footR,
    offArmA: { x: offAx, y: offAy },
    offArmB,
  };
}

export function feetOnGroundLocal(limbs: HumanoidLimbsLocal, tolerance = 2): boolean {
  const gy = groundLocalY();
  return (
    Math.abs(limbs.footL.y - gy) <= tolerance && Math.abs(limbs.footR.y - gy) <= tolerance
  );
}

function distPointSeg(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return Math.hypot(px - qx, py - qy);
}

export function offArmClearsHead(pose: MinimalLimbPose, padding = 0.5): boolean {
  const l = humanoidLimbsLocal(pose);
  const d = distPointSeg(
    l.headCx,
    l.headCy,
    l.offArmA.x,
    l.offArmA.y,
    l.offArmB.x,
    l.offArmB.y,
  );
  return d >= l.headR + padding;
}

export function uprightLegs(pose: MinimalLimbPose): boolean {
  return isUprightLegAngle(pose.legDegL) && isUprightLegAngle(pose.legDegR);
}

export const HUMANOID_FACINGS: Facing4[] = ['right', 'left', 'up', 'down'];

export function footWorldY(
  feetY: number,
  feetAnchorLift: number,
  pose: MinimalLimbPose,
  footLocalY: number,
): number {
  const torso = humanoidTorsoOrigin(0, feetY, feetAnchorLift, pose);
  return torso.y + footLocalY;
}

export function feetOnGroundWorld(
  feetY: number,
  feetAnchorLift: number,
  pose: MinimalLimbPose,
  tolerance = 2,
): boolean {
  const limbs = humanoidLimbsLocal(pose);
  return (
    Math.abs(footWorldY(feetY, feetAnchorLift, pose, limbs.footL.y) - feetY) <= tolerance &&
    Math.abs(footWorldY(feetY, feetAnchorLift, pose, limbs.footR.y) - feetY) <= tolerance
  );
}