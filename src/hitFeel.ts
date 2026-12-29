import type { Boss, HitReactionKind, Imp } from './types.ts';
import { swingHitReactionTimer } from './combat.ts';

export const HURT_TINT_FRAMES = 3;

type Hurtable = {
  hitReaction: HitReactionKind;
  hitReactionTimer: number;
  hitFlash: number;
  hurtTintFrames: number;
};

export function applyEnemyHitFeel(
  target: Hurtable,
  reaction: HitReactionKind,
  opts?: { poseInterrupt?: boolean; movementLock?: boolean },
): void {
  target.hurtTintFrames = HURT_TINT_FRAMES;
  target.hitFlash = HURT_TINT_FRAMES / 60;
  const poseInterrupt = opts?.poseInterrupt !== false;
  const movementLock = opts?.movementLock ?? (reaction !== 'flinch');
  if (poseInterrupt) {
    target.hitReaction = reaction;
    target.hitReactionTimer = movementLock ? swingHitReactionTimer(reaction) : 0;
  }
}

export function applyBossHitFeel(
  boss: Boss,
  reaction: HitReactionKind,
  opts?: { movementLock?: boolean },
): void {
  boss.hurtTintFrames = HURT_TINT_FRAMES;
  boss.hitFlash = HURT_TINT_FRAMES / 60;
  const uninterruptible =
    boss.state === 'windup' ||
    boss.state === 'detonate' ||
    boss.state === 'sweepWindup' ||
    boss.state === 'sweepStrike' ||
    boss.state === 'sweepRecover';
  const movementLock = opts?.movementLock ?? false;
  if (!uninterruptible) {
    boss.hitReaction = reaction;
    boss.hitReactionTimer = movementLock
      ? Math.min(0.12, swingHitReactionTimer(reaction))
      : 0;
  }
}

export function tickHurtTint(entity: { hurtTintFrames: number }): void {
  if (entity.hurtTintFrames > 0) entity.hurtTintFrames -= 1;
}

export function applyImpHitFeel(
  imp: Imp,
  reaction: HitReactionKind,
  opts?: { movementLock?: boolean },
): void {
  applyEnemyHitFeel(imp, reaction, {
    poseInterrupt: true,
    movementLock: opts?.movementLock ?? reaction !== 'flinch',
  });
}