import type { Boss, Facing4 } from './types.ts';
import { COMBAT } from './types.ts';
import {
  type ClubSwing,
  BOSS_CLUB_BAR_THICK,
  clubComboContactPhaseT,
  clubComboModelFrame,
  clubComboSwingActive,
  clubComboWorldPoints,
  feetHitByGroundLine,
  sampleAnglesBetween,
  backhandFsz,
  fszToWorld,
} from './bossClubComboModel.ts';

export {
  BOSS_CLUB_BAR_THICK,
  clubComboFacingVector,
  clubComboContactPhaseT,
  clubComboSwingActive,
  feetBehindBoss,
  farthestForwardHitAlongFacing,
  clubComboModelFrame,
  clubComboWorldPoints,
} from './bossClubComboModel.ts';

export type { ClubSwing };

export function partyInClubReach(
  bossX: number,
  bossY: number,
  bossBodyR: number,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  const maxDist = 72 + bossBodyR + bodyR;
  return Math.hypot(feetX - bossX, feetY - bossY) <= maxDist;
}

export function clubComboTipWorld(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'clubComboPhaseT' | 'clubComboFacing'>,
  swing: ClubSwing,
): { x: number; y: number } {
  const state =
    swing === 1
      ? boss.state === 'clubStrike1'
        ? boss.state
        : 'clubStrike1'
      : boss.state === 'clubStrike2'
        ? boss.state
        : 'clubStrike2';
  const frame = clubComboModelFrame(
    state,
    clubComboContactPhaseT(swing),
    boss.clubComboFacing,
  );
  return clubComboWorldPoints(boss.x, boss.y, boss.clubComboFacing, frame).tip;
}

export function clubComboTipGroundWorld(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'clubComboPhaseT' | 'clubComboFacing'>,
  swing: ClubSwing,
  phaseT: number = clubComboContactPhaseT(swing),
): { x: number; y: number } {
  const state = swing === 1 ? 'clubStrike1' : 'clubStrike2';
  const frame = clubComboModelFrame(state, phaseT, boss.clubComboFacing);
  return clubComboWorldPoints(boss.x, boss.y, boss.clubComboFacing, frame).tipGround;
}

export function clubComboWeaponSegmentWorld(
  bossX: number,
  bossY: number,
  facing: Facing4,
  state: Boss['state'],
  phaseT: number,
): { x1: number; y1: number; x2: number; y2: number; thickness: number } {
  const frame = clubComboModelFrame(state, phaseT, facing);
  const pts = clubComboWorldPoints(bossX, bossY, facing, frame);
  return {
    x1: pts.hand.x,
    y1: pts.hand.y,
    x2: pts.tip.x,
    y2: pts.tip.y,
    thickness: BOSS_CLUB_BAR_THICK,
  };
}

export function clubComboArmSegmentWorld(
  bossX: number,
  bossY: number,
  facing: Facing4,
  state: Boss['state'],
  phaseT: number,
): { x1: number; y1: number; x2: number; y2: number } {
  const frame = clubComboModelFrame(state, phaseT, facing);
  const pts = clubComboWorldPoints(bossX, bossY, facing, frame);
  return {
    x1: pts.shoulder.x,
    y1: pts.shoulder.y,
    x2: pts.hand.x,
    y2: pts.hand.y,
  };
}

function hitAtFrame(
  bossX: number,
  bossY: number,
  facing: Facing4,
  frame: ReturnType<typeof clubComboModelFrame>,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  const pts = clubComboWorldPoints(bossX, bossY, facing, frame);
  return feetHitByGroundLine(
    bossX,
    bossY,
    facing,
    pts.tipGround.x,
    pts.tipGround.y,
    feetX,
    feetY,
    bodyR,
  );
}

export function clubComboHitsFeet(
  boss: Pick<
    Boss,
    | 'x'
    | 'y'
    | 'state'
    | 'clubComboPhaseT'
    | 'clubComboFacing'
    | 'clubComboSweepAnglePrev'
  >,
  swing: ClubSwing,
  feetX: number,
  feetY: number,
  bodyKind: 'hero' | 'companion',
): boolean {
  const frame = clubComboModelFrame(boss.state, boss.clubComboPhaseT, boss.clubComboFacing);
  if (!clubComboSwingActive(boss.state, frame, swing)) return false;
  const bodyR = bodyKind === 'hero' ? COMBAT.bodyHero : 12;

  if (swing === 1) {
    return hitAtFrame(boss.x, boss.y, boss.clubComboFacing, frame, feetX, feetY, bodyR);
  }

  const cur = frame.backhandAngleDeg ?? boss.clubComboSweepAnglePrev;
  const prev = boss.clubComboSweepAnglePrev;
  const angles = sampleAnglesBetween(prev, cur, 3);
  for (const ang of angles) {
    const bh = backhandFsz(ang);
    const fr = { ...frame, hand: bh.hand, tip: bh.tip, tipZ: bh.tip.z, backhandAngleDeg: ang };
    if (hitAtFrame(boss.x, boss.y, boss.clubComboFacing, fr, feetX, feetY, bodyR)) {
      return true;
    }
  }
  return false;
}

export function clubComboDrawLayer(
  bossX: number,
  bossY: number,
  facing: Facing4,
  state: Boss['state'],
  phaseT: number,
): 'behind' | 'front' {
  // Swings always draw over the body so the club stays readable, even facing up.
  if (state !== 'clubWindup1' && state !== 'clubRecover') return 'front';
  if (state === 'clubWindup1' && facing === 'up') return 'front';
  const frame = clubComboModelFrame(state, phaseT, facing);
  const hand = fszToWorld(bossX, bossY, facing, frame.hand);
  const bodyCenterY = bossY - 22;
  return hand.y < bodyCenterY ? 'behind' : 'front';
}