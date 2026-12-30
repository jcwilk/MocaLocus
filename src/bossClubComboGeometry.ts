import { bodyHurtboxRect, rectsOverlap } from './combat.ts';
import { limbEndFromDeg } from './poseGeometry.ts';
import type { Boss, Facing4, Rect } from './types.ts';
import { BODY_HURTBOXES } from './types.ts';
import {
  type BossClubComboShape,
  bossClubComboPose,
} from './bossClubCombo.ts';

export type ClubSwing = 1 | 2;

/** Draw + hit reach (world units) from shoulder pivot. */
export const BOSS_CLUB_ARM_LEN = 18;
export const BOSS_CLUB_BAR_LEN = 42;
export const BOSS_CLUB_BAR_THICK = 16;

export function clubComboFacingVector(facing: Facing4): { x: number; y: number } {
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

export function feetBehindBoss(
  bossX: number,
  bossY: number,
  facing: Facing4,
  feetX: number,
  feetY: number,
): boolean {
  const f = clubComboFacingVector(facing);
  const dx = feetX - bossX;
  const dy = feetY - bossY;
  return dx * f.x + dy * f.y < -6;
}

export function partyInClubReach(
  bossX: number,
  bossY: number,
  bossBodyR: number,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  const maxDist = 52 + bossBodyR + bodyR;
  return Math.hypot(feetX - bossX, feetY - bossY) <= maxDist;
}

export function clubComboSwingActive(
  state: Boss['state'],
  t: number,
  swing: ClubSwing,
): boolean {
  if (swing === 1) return state === 'clubStrike1' && t >= 0.32 && t <= 0.98;
  return state === 'clubStrike2' && t >= 0.36 && t <= 0.98;
}

export function clubComboContactPhaseT(swing: ClubSwing): number {
  return swing === 1 ? 0.88 : 0.85;
}

function shoulderLocal(facing: Facing4): { x: number; y: number } {
  switch (facing) {
    case 'right':
      return { x: -20, y: -36 };
    case 'left':
      return { x: 20, y: -36 };
    case 'down':
      return { x: -4, y: -34 };
    case 'up':
      return { x: 4, y: -40 };
  }
}

export interface ClubWeaponSegmentWorld {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export function clubComboShapeAt(
  boss: Pick<Boss, 'state' | 'clubComboPhaseT' | 'clubComboFacing'>,
  swing: ClubSwing,
  phaseT: number,
): BossClubComboShape {
  const st =
    swing === 1
      ? boss.state === 'clubStrike1'
        ? 'clubStrike1'
        : 'clubWindup1'
      : boss.state === 'clubStrike2'
        ? 'clubStrike2'
        : 'clubBetween';
  const t = boss.state === st ? boss.clubComboPhaseT : phaseT;
  return bossClubComboPose(st, t, boss.clubComboFacing, swing);
}

export function clubComboWeaponSegmentWorld(
  bossX: number,
  bossY: number,
  facing: Facing4,
  shape: BossClubComboShape,
  swing: ClubSwing,
): ClubWeaponSegmentWorld {
  const shoulder = shoulderLocal(facing);
  const lean = shape.torsoLeanX;
  const step = shape.torsoOy;
  const fv = clubComboFacingVector(facing);
  const leanX =
    facing === 'left' || facing === 'right'
      ? lean * 0.35 * (facing === 'right' ? 1 : -1)
      : 0;
  let sx = bossX + shoulder.x + leanX + fv.x * step * 0.25;
  let sy =
    bossY +
    shoulder.y +
    step * (facing === 'up' || facing === 'down' ? 0.35 : 0.2) +
    fv.y * step * 0.2;
  let hand = limbEndFromDeg(sx, sy, shape.armDeg, BOSS_CLUB_ARM_LEN);
  let tip = limbEndFromDeg(
    hand.x,
    hand.y,
    shape.weaponDeg,
    BOSS_CLUB_BAR_LEN + shape.weaponOx * 0.15,
  );
  if (facing === 'left') {
    const mx = (x: number) => bossX - (x - bossX);
    hand = { x: mx(hand.x), y: hand.y };
    tip = { x: mx(tip.x), y: tip.y };
  }
  void swing;
  return {
    x1: hand.x,
    y1: hand.y,
    x2: tip.x,
    y2: tip.y,
    thickness: BOSS_CLUB_BAR_THICK,
  };
}

export function clubSegmentHitbox(seg: ClubWeaponSegmentWorld): Rect {
  const thick = seg.thickness / 2;
  return {
    x: Math.min(seg.x1, seg.x2) - thick,
    y: Math.min(seg.y1, seg.y2) - thick,
    w: Math.abs(seg.x2 - seg.x1) + seg.thickness,
    h: Math.abs(seg.y2 - seg.y1) + seg.thickness,
  };
}

export function clubComboTipWorld(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'clubComboPhaseT' | 'clubComboFacing'>,
  swing: ClubSwing,
): { x: number; y: number } {
  const shape = clubComboShapeAt(boss, swing, clubComboContactPhaseT(swing));
  const seg = clubComboWeaponSegmentWorld(
    boss.x,
    boss.y,
    boss.clubComboFacing,
    shape,
    swing,
  );
  return { x: seg.x2, y: seg.y2 };
}

export function clubComboHitboxFarEdgeDistance(
  boss: Pick<Boss, 'x' | 'y' | 'clubComboFacing'>,
  swing: ClubSwing,
  t: number,
): number {
  const shape = bossClubComboPose(
    swing === 1 ? 'clubStrike1' : 'clubStrike2',
    t,
    boss.clubComboFacing,
    swing,
  );
  const seg = clubComboWeaponSegmentWorld(
    boss.x,
    boss.y,
    boss.clubComboFacing,
    shape,
    swing,
  );
  const fv = clubComboFacingVector(boss.clubComboFacing);
  const dx = seg.x2 - boss.x;
  const dy = seg.y2 - boss.y;
  const along = dx * fv.x + dy * fv.y;
  return Math.max(0, along);
}

function stackedOnBossFront(
  bossX: number,
  bossY: number,
  facing: Facing4,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  if (feetBehindBoss(bossX, bossY, facing, feetX, feetY)) return false;
  const d = Math.hypot(feetX - bossX, feetY - bossY);
  return d <= bodyR + 10;
}

export function clubComboHitsFeet(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'clubComboPhaseT' | 'clubComboFacing'>,
  swing: ClubSwing,
  feetX: number,
  feetY: number,
  bodyKind: 'hero' | 'companion',
): boolean {
  if (!clubComboSwingActive(boss.state, boss.clubComboPhaseT, swing)) return false;
  const facing = boss.clubComboFacing;
  const hurt =
    bodyKind === 'hero' ? BODY_HURTBOXES.hero : BODY_HURTBOXES.companion;
  const bodyR = bodyKind === 'hero' ? 14 : 12;
  if (
    stackedOnBossFront(boss.x, boss.y, facing, feetX, feetY, bodyR)
  ) {
    return true;
  }
  if (feetBehindBoss(boss.x, boss.y, facing, feetX, feetY)) return false;
  const shape = clubComboShapeAt(boss, swing, boss.clubComboPhaseT);
  const seg = clubComboWeaponSegmentWorld(
    boss.x,
    boss.y,
    facing,
    shape,
    swing,
  );
  const body = bodyHurtboxRect(feetX, feetY, hurt);
  const weapon = clubSegmentHitbox(seg);
  return rectsOverlap(weapon, body);
}

export function clubComboDrawLayer(
  facing: Facing4,
  state: Boss['state'],
): 'behind' | 'front' {
  if (state === 'clubWindup1' && facing === 'up') return 'behind';
  if (facing === 'up' && (state === 'clubStrike1' || state === 'clubBetween')) {
    return 'behind';
  }
  return 'front';
}