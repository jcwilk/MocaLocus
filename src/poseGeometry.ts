import { bossClawPose, heroChopPose, type MinimalLimbPose } from './animation.ts';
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
  offArmLen: 4,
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
  pose: MinimalLimbPose,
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

export function heroWeaponChainWorld(
  feetX: number,
  feetY: number,
  pose: MinimalLimbPose,
  facing: Facing4 = 'right',
): WeaponChainWorld {
  const lift = HUMANOID_DRAW.feetToTorso;
  const pivot = { x: feetX, y: feetY - lift };
  const torso = humanoidTorsoOrigin(feetX, feetY, lift, pose);
  const rawTorsoX = feetX + pose.torsoOx + pose.torsoLeanX;
  const rawTorsoY = pivot.y + pose.torsoOy;
  const bh = HUMANOID_DRAW.bodyH;
  const shoulderY = -bh / 2 + 3;
  const weaponShoulderX = HUMANOID_DRAW.bodyW / 2 - 1;
  let shoulder = {
    x: rawTorsoX + localSideX(weaponShoulderX, facing),
    y: rawTorsoY + shoulderY,
  };
  let hand = limbEndFromDeg(shoulder.x, shoulder.y, pose.armDeg, HUMANOID_DRAW.armLen);
  let tip = limbEndFromDeg(hand.x, hand.y, pose.weaponDeg, HUMANOID_DRAW.bladeLen);
  if (Math.abs(pose.bodyRotDeg) > 1e-5) {
    shoulder = rotateAround(shoulder.x, shoulder.y, pivot.x, pivot.y, pose.bodyRotDeg);
    hand = rotateAround(hand.x, hand.y, pivot.x, pivot.y, pose.bodyRotDeg);
    tip = rotateAround(tip.x, tip.y, pivot.x, pivot.y, pose.bodyRotDeg);
  }
  return { torso, shoulder, hand, tip };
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
    heroChopPose(facing, swingFrame, { fullFollowThrough }),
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
  const headCy = torso.y - bh / 2 - headR + 2;
  const headRect: Rect = {
    x: torso.x - headR,
    y: headCy - headR,
    w: headR * 2,
    h: headR * 2,
  };
  return [torsoRect, headRect];
}

export function bossDrawnBodyRects(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'ringProgress'>,
): Rect[] {
  const claw =
    boss.state === 'windup' ? bossClawPose(boss.ringProgress) : bossClawPose(0);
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
  const pose = targetPose ?? defaultTargetPose();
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

function defaultTargetPose(): MinimalLimbPose {
  return {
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
}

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
  const bw = HUMANOID_DRAW.bodyW;
  const bh = HUMANOID_DRAW.bodyH;
  const shoulderY = -bh / 2 + 3;
  const shoulderX = localSideX(bw / 2 - 1, facing);
  const hand = limbEndFromDeg(shoulderX, shoulderY, pose.armDeg, HUMANOID_DRAW.armLen);
  const tip = limbEndFromDeg(hand.x, hand.y, pose.weaponDeg, HUMANOID_DRAW.bladeLen);
  return { hand, tip };
}