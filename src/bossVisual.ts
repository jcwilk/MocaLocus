import { bossClawPose } from './animation.ts';
import { ARENA, type Boss } from './types.ts';
import { activeLevel } from './levels.ts';

/** Feet Y anchor used by `drawBoss` (`worldToScreen(b.x, b.y - 22)`). */
export function bossDrawFeetAnchorY(feetY: number): number {
  return feetY - 22;
}

function limbEnd(x: number, y: number, deg: number, len: number): { x: number; y: number } {
  const r = (deg * Math.PI) / 180;
  return { x: x + Math.cos(r) * len, y: y + Math.sin(r) * len };
}

/** World-space AABB matching the minimal boss draw (wind-up claws included). */
export function bossVisualBounds(
  boss: Pick<Boss, 'x' | 'y' | 'state' | 'ringProgress'>,
): { minX: number; maxX: number; minY: number; maxY: number } {
  const claw =
    boss.state === 'windup' ? bossClawPose(boss.ringProgress) : bossClawPose(0);
  const torsoX = boss.x + claw.torsoLeanX;
  const torsoY = bossDrawFeetAnchorY(boss.y) + claw.torsoOy;
  const bh = 52;
  const bw = 46;
  let minY = torsoY - bh * 0.55 - 18;
  let maxY = boss.y + 16;
  let minX = torsoX - bw / 2 - 14;
  let maxX = torsoX + bw / 2 + 12;

  const shoulderY = -bh * 0.35 + 4;
  const hand = limbEnd(-bw / 2 - 4, shoulderY, claw.armDeg, 16);
  const clawLen = claw.weaponOx < -20 ? 18 : 12;
  const tip = limbEnd(hand.x, hand.y, claw.weaponDeg, clawLen);
  minY = Math.min(minY, torsoY + hand.y, torsoY + tip.y);
  minX = Math.min(minX, torsoX + hand.x, torsoX + tip.x);
  maxX = Math.max(maxX, torsoX + hand.x, torsoX + tip.x);

  maxY = Math.max(maxY, torsoY + bh * 0.4);
  return { minX, maxX, minY, maxY };
}

export const PLAY_SURFACE_TOP = ARENA.pad + 52;
export const PLAY_SURFACE_BOTTOM = ARENA.groundY - 10;

export function clampBossFeetForVisual(boss: Boss): void {
  const level = activeLevel();
  if (level.id !== 'arena') {
    const b0 = level.walkBounds;
    boss.x = Math.min(b0.maxX - boss.bodyR, Math.max(b0.minX + boss.bodyR, boss.x));
    boss.y = Math.min(b0.maxY, Math.max(b0.minY + boss.bodyR, boss.y));
    return;
  }
  for (let i = 0; i < 5; i++) {
    const b = bossVisualBounds(boss);
    if (b.minY < PLAY_SURFACE_TOP) boss.y += PLAY_SURFACE_TOP - b.minY;
    if (b.maxY > PLAY_SURFACE_BOTTOM) boss.y -= b.maxY - PLAY_SURFACE_BOTTOM;
    const padX = ARENA.pad + 10;
    if (b.minX < padX) boss.x += padX - b.minX;
    if (b.maxX > ARENA.w - padX) boss.x -= b.maxX - (ARENA.w - padX);
  }
}