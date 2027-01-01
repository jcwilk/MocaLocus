import { bossClawPose, heroChopPoseReadOnly, type MinimalLimbPose } from './animation.ts';
import { bossDrawFeetAnchorY } from './bossVisual.ts';
import type { Boss, Facing4, Rect } from './types.ts';

/** Matches `drawHumanoidPose` limb convention (screen Y-down, 0° = up). */
export function limbEndFromDeg(
  cx: number,
  cy: number,
  deg: number,
  len: number,
): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + Math.sin(rad) * len, y: cy - Math.cos(rad) * len };
}

export const HUMANOID_DRAW = {
  feetToTorso: 14,
  bodyW: 12,
  bodyH: 16,
  headR: 6,
  hipInset: 2,
  armLen: 7,
  offArmLen: 6,
  bladeLen: 13,
  bladeThick: 6,
} as const;

export function rotateAround(
  px: number,
  py: number,
  cx: number,
  cy: number,
  deg: number,
): { x: number; y: number } {
  if (Math.abs(deg) < 1e-5) return { x: px, y: py };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

export function humanoidTorsoOrigin(
  feetX: number,
  feetY: number,
  feetAnchorLift: number,
  pose: Readonly<MinimalLimbPose>,
): { x: number; y: number } {
  const pivotY = feetY - feetAnchorLift;
  const raw = {
    x: feetX + pose.torsoOx + pose.torsoLeanX,
    y: pivotY + pose.torsoOy,
  };
  return rotateAround(raw.x, raw.y, feetX, pivotY, pose.bodyRotDeg);
}

export interface WeaponChainWorld {
  torso: { x: number; y: number };
  shoulder: { x: number; y: number };
  hand: { x: number; y: number };
  tip: { x: number; y: number };
}

function localSideX(localX: number, facing: Facing4): number {
  return facing === 'left' ? -localX : localX;
}


export interface HumanoidJointLocals {
  hipL: { x: number; y: number };
  hipR: { x: number; y: number };
  weaponShoulder: { x: number; y: number };
  offShoulder: { x: number; y: number };
  neck: { x: number; y: number };
  head: { x: number; y: number };
  hand: { x: number; y: number };
  tip: { x: number; y: number };
  offHand: { x: number; y: number };
  footL: { x: number; y: number };
  footR: { x: number; y: number };
}

/** Attachment points in torso-local space, before body tilt. Drawing and hits share this. */
export function humanoidJointLocals(
  pose: MinimalLimbPose,
  facing: Facing4,
  offArmAttachY = 9,
): HumanoidJointLocals {
  const bw = HUMANOID_DRAW.bodyW;
  const bh = HUMANOID_DRAW.bodyH;
  const headR = HUMANOID_DRAW.headR;
  const hipY = bh / 2 - HUMANOID_DRAW.hipInset;
  const shoulderY = -bh / 2 + 1;
  const legLen = HUMANOID_DRAW.feetToTorso - bh / 2 + HUMANOID_DRAW.hipInset;
  const hipL = { x: -bw / 4, y: hipY };
  const hipR = { x: bw / 4, y: hipY };
  const weaponShoulder = { x: localSideX(bw / 2 - 1, facing), y: shoulderY };
  // Both shoulders sit on the torso's top corners, inset 1. The off arm is on the back corner.
  void offArmAttachY;
  const offShoulder = { x: -localSideX(bw / 2 - 1, facing), y: shoulderY };
  const hand = limbEndFromDeg(weaponShoulder.x, weaponShoulder.y, pose.armDeg, HUMANOID_DRAW.armLen);
  const tip = limbEndFromDeg(hand.x, hand.y, pose.weaponDeg, HUMANOID_DRAW.bladeLen);
  return {
    hipL,
    hipR,
    weaponShoulder,
    offShoulder,
    neck: { x: 0, y: -bh / 2 },
    head: { x: 0, y: -bh / 2 - headR + 2 },
    hand,
    tip,
    offHand: limbEndFromDeg(offShoulder.x, offShoulder.y, pose.offArmDeg, HUMANOID_DRAW.offArmLen),
    footL: limbEndFromDeg(hipL.x, hipL.y, pose.legDegL, legLen),
    footR: limbEndFromDeg(hipR.x, hipR.y, pose.legDegR, legLen),
  };
}

/** Map a torso-local point through torso offset and body tilt around the feet. */
export function humanoidLocalToWorld(
  feetX: number,
  feetY: number,
  feetAnchorLift: number,
  pose: MinimalLimbPose,
  local: { x: number; y: number },
  bodyRotDeg = pose.bodyRotDeg,
): { x: number; y: number } {
  const pivotY = feetY - feetAnchorLift;
  const rawX = feetX + pose.torsoOx + pose.torsoLeanX + local.x;
  const rawY = pivotY + pose.torsoOy + local.y;
  return rotateAround(rawX, rawY, feetX, pivotY, bodyRotDeg);
}

export function humanoidJointsWorld(
  feetX: number,
  feetY: number,
  feetAnchorLift: number,
  pose: MinimalLimbPose,
  facing: Facing4,
  bodyRotDeg = pose.bodyRotDeg,
  offArmAttachY = 9,
): HumanoidJointLocals {
  const local = humanoidJointLocals(pose, facing, offArmAttachY);
  const map = (pt: { x: number; y: number }) =>
    humanoidLocalToWorld(feetX, feetY, feetAnchorLift, pose, pt, bodyRotDeg);
  return {
    hipL: map(local.hipL),
    hipR: map(local.hipR),
    weaponShoulder: map(local.weaponShoulder),
    offShoulder: map(local.offShoulder),
    neck: map(local.neck),
    head: map(local.head),
    hand: map(local.hand),
    tip: map(local.tip),
    offHand: map(local.offHand),
    footL: map(local.footL),
    footR: map(local.footR),
  };
}


/**
 * Draw the weapon arm and blade behind the head when the blade is raised above
 * shoulder height and lies behind the body line (opposite the facing direction).
 */
export function weaponDrawnBehindHead(pose: MinimalLimbPose, facing: Facing4): boolean {
  const j = humanoidJointLocals(pose, facing);
  const shoulderY = j.weaponShoulder.y;
  const bladeTop = Math.min(j.hand.y, j.tip.y);
  if (!(bladeTop < shoulderY - 0.5)) return false;
  if (bladeOverlapsHeadLocal(j)) return true;
  const mx = (j.hand.x + j.tip.x) / 2;
  const my = (j.hand.y + j.tip.y) / 2;
  if (facing === 'right') return mx < 0 || j.tip.x < 0;
  if (facing === 'left') return mx > 0 || j.tip.x > 0;
  if (facing === 'up') return my < shoulderY;
  return false;
}

export function bladeOverlapsHeadLocal(j: HumanoidJointLocals): boolean {
  const r = HUMANOID_DRAW.headR;
  const dist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  const arm = dist(j.head.x, j.head.y, j.weaponShoulder.x, j.weaponShoulder.y, j.hand.x, j.hand.y);
  const blade = dist(j.head.x, j.head.y, j.hand.x, j.hand.y, j.tip.x, j.tip.y);
  return arm < r || blade < r;
}

/** Elbow between shoulder and hand, bent slightly so upper arm and forearm read separately. */
export function humanoidElbowLocal(
  shoulder: { x: number; y: number },
  hand: { x: number; y: number },
  facing: Facing4,
): { x: number; y: number } {
  const mx = (shoulder.x + hand.x) / 2;
  const my = (shoulder.y + hand.y) / 2;
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular, bent toward the back side so the arm stays off the face.
  let px = -dy / len;
  let py = dx / len;
  const backSign = facing === 'left' ? 1 : -1;
  if (px * backSign < 0) {
    px = -px;
    py = -py;
  }
  const bend = 1.4;
  return { x: mx + px * bend, y: my + py * bend };
}

export function heroWeaponChainWorld(
  feetX: number,
  feetY: number,
  pose: Readonly<MinimalLimbPose>,
  facing: Facing4 = 'right',
): WeaponChainWorld {
  const lift = HUMANOID_DRAW.feetToTorso;
  const torso = humanoidTorsoOrigin(feetX, feetY, lift, pose);
  const joints = humanoidJointsWorld(feetX, feetY, lift, pose, facing);
  return { torso, shoulder: joints.weaponShoulder, hand: joints.hand, tip: joints.tip };
}

export function heroChopWeaponChain(
  feetX: number,
  feetY: number,
  facing: Facing4,
  swingFrame: number,
  fullFollowThrough = true,
): WeaponChainWorld {
  return heroWeaponChainWorld(
    feetX,
    feetY,
    heroChopPoseReadOnly(facing, swingFrame, fullFollowThrough),
    facing,
  );
}

export function segmentAabb(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  thickness: number,
): Rect {
  const thick = thickness / 2;
  const minX = Math.min(ax, bx) - thick;
  const maxX = Math.max(ax, bx) + thick;
  const minY = Math.min(ay, by) - thick;
  const maxY = Math.max(ay, by) + thick;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Torso + head rects in world space (minimal humanoid draw). */
export function humanoidDrawnBodyRects(
  feetX: number,
  feetY: number,
  feetAnchorLift: number,
  pose: MinimalLimbPose,
): Rect[] {
  const torso = humanoidTorsoOrigin(feetX, feetY, feetAnchorLift, pose);
  const bw = HUMANOID_DRAW.bodyW;
  const bh = HUMANOID_DRAW.bodyH;
  const headR = HUMANOID_DRAW.headR;
  const torsoRect: Rect = {
    x: torso.x - bw / 2,
    y: torso.y - bh / 2,
    w: bw,
    h: bh,
  };
  const head = humanoidLocalToWorld(feetX, feetY, feetAnchorLift, pose, {
    x: 0,
    y: -bh / 2 - headR + 2,
  });
  const headRect: Rect = {
    x: head.x - headR,
    y: head.y - headR,
    w: headR * 2,
    h: headR * 2,
  };
  return [torsoRect, headRect];
}

// Lazy because animation and geometry modules can import each other.
let restingBossPose: MinimalLimbPose | undefined;

export function bossDrawnBodyRects(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'ringProgress'>,
): Rect[] {
  const claw =
    boss.state === 'windup' ? bossClawPose(boss.ringProgress) : (restingBossPose ??= bossClawPose(0));
  const torsoX = boss.x + claw.torsoLeanX;
  const torsoY = bossDrawFeetAnchorY(boss.y) + claw.torsoOy;
  const bh = 50;
  const bw = 44;
  const body: Rect = {
    x: torsoX - bw / 2,
    y: torsoY - bh * 0.35,
    w: bw,
    h: bh * 0.75,
  };
  const headR = 16;
  const head: Rect = {
    x: torsoX - headR,
    y: torsoY - bh * 0.55 - headR,
    w: headR * 2,
    h: headR * 2,
  };
  const horn: Rect = {
    x: torsoX - bw / 2 - 8,
    y: torsoY - 4,
    w: 10,
    h: 22,
  };
  return [body, head, horn];
}

export function bladeHitsDrawnBody(
  feetX: number,
  feetY: number,
  facing: Facing4,
  swingFrame: number,
  targetFeetX: number,
  targetFeetY: number,
  targetKind: 'imp' | 'boss',
  targetPose?: MinimalLimbPose,
  fullFollowThrough = true,
): boolean {
  if (!isChopSwingFrameActive(swingFrame)) return false;
  const chain = heroChopWeaponChain(feetX, feetY, facing, swingFrame, fullFollowThrough);
  const blade = segmentAabb(
    chain.hand.x,
    chain.hand.y,
    chain.tip.x,
    chain.tip.y,
    HUMANOID_DRAW.bladeThick,
  );
  const pose = targetPose ?? DEFAULT_TARGET_POSE;
  const lift = targetKind === 'imp' ? 12 : 22;
  const bodies =
    targetKind === 'boss'
      ? bossDrawnBodyRects({
          x: targetFeetX,
          y: targetFeetY,
          state: 'chase',
          ringProgress: 0,
        })
      : humanoidDrawnBodyRects(targetFeetX, targetFeetY, lift, pose);
  return bodies.some((r) => rectsOverlap(blade, r));
}

const DEFAULT_TARGET_POSE: MinimalLimbPose = {
  torsoOx: 0,
  torsoOy: 0,
  torsoLeanX: 0,
  bodyRotDeg: 0,
  headTiltDeg: 0,
  armDeg: 75,
  offArmDeg: -40,
  legDegL: 172,
  legDegR: 188,
  weaponDeg: 32,
  hurtboxShiftX: 0,
  hurtboxShiftY: 0,
  weaponReach: 0,
  weaponThickness: 0,
  weaponOx: 0,
  weaponOy: 0,
};


export function isChopSwingFrameActive(swingFrame: number): boolean {
  return swingFrame >= 0 && swingFrame < 15;
}

/** Strike frame with maximal blade reach for facing (for tests / snapshots). */
export function chopPeakStrikeFrame(_facing: Facing4): number {
  return 7;
}

/** Local-space weapon chain inside `drawHumanoidPose` (matches world chain). */
export function humanoidWeaponChainLocal(
  pose: MinimalLimbPose,
  facing: Facing4,
): { hand: { x: number; y: number }; tip: { x: number; y: number } } {
  const joints = humanoidJointLocals(pose, facing);
  return { hand: joints.hand, tip: joints.tip };
}