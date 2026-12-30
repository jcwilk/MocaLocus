import { bodyHurtboxRect, hitboxForFacing, rectsOverlap } from './combat.ts';
import { BOSS_CLOSE_PRESSURE } from './bossDanger.ts';
import type { Boss, Facing4, Rect } from './types.ts';
import { BODY_HURTBOXES } from './types.ts';

export type ClubSwing = 1 | 2;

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

/** Behind the boss is safe from the frontal club combo. */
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
  const maxDist = BOSS_CLOSE_PRESSURE.clubReach + bossBodyR + bodyR;
  return Math.hypot(feetX - bossX, feetY - bossY) <= maxDist;
}

function strike1PhaseActive(state: Boss['state'], t: number): boolean {
  return state === 'clubStrike1' && t >= 0.35 && t <= 0.98;
}

function strike2PhaseActive(state: Boss['state'], t: number): boolean {
  return state === 'clubStrike2' && t >= 0.4 && t <= 0.98;
}

export function clubComboSwingActive(state: Boss['state'], t: number, swing: ClubSwing): boolean {
  return swing === 1 ? strike1PhaseActive(state, t) : strike2PhaseActive(state, t);
}

/** Thick hitbox in front of the boss for the active swing (club + arm path). */
export function clubComboStrikeHitbox(
  bossX: number,
  bossY: number,
  facing: Facing4,
  swing: ClubSwing,
): Rect {
  const anchorY = bossY - 14;
  const reach = swing === 1 ? 46 : 40;
  const thickness = swing === 1 ? 52 : 60;
  const forward = swing === 1 ? 8 : 4;
  const ox = bossX + clubComboFacingVector(facing).x * forward;
  const oy = anchorY + clubComboFacingVector(facing).y * forward;
  return hitboxForFacing(ox, oy, facing, reach, thickness);
}

export function clubComboHitsFeet(
  boss: Pick<Boss, 'x' | 'y' | 'facing' | 'state' | 'clubComboPhaseT' | 'clubComboFacing'>,
  swing: ClubSwing,
  feetX: number,
  feetY: number,
  bodyKind: 'hero' | 'companion',
): boolean {
  if (!clubComboSwingActive(boss.state, boss.clubComboPhaseT, swing)) return false;
  const facing = boss.clubComboFacing;
  if (feetBehindBoss(boss.x, boss.y, facing, feetX, feetY)) return false;
  const hurt =
    bodyKind === 'hero' ? BODY_HURTBOXES.hero : BODY_HURTBOXES.companion;
  const body = bodyHurtboxRect(feetX, feetY, hurt);
  const weapon = clubComboStrikeHitbox(boss.x, boss.y, facing, swing);
  return rectsOverlap(weapon, body);
}