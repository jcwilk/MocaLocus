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
  opts?: { poseInterrupt?: boolean },
): void {
  target.hurtTintFrames = HURT_TINT_FRAMES;
  target.hitFlash = HURT_TINT_FRAMES / 60;
  const poseInterrupt = opts?.poseInterrupt !== false;
  if (poseInterrupt) {
    target.hitReaction = reaction;
    target.hitReactionTimer = swingHitReactionTimer(reaction);
  }
}

export function applyBossHitFeel(boss: Boss, reaction: HitReactionKind): void {
  boss.hurtTintFrames = HURT_TINT_FRAMES;
  boss.hitFlash = HURT_TINT_FRAMES / 60;
  const uninterruptible =
    boss.state === 'windup' || boss.state === 'detonate';
  if (!uninterruptible) {
    boss.hitReaction = reaction;
    boss.hitReactionTimer = Math.min(0.12, swingHitReactionTimer(reaction));
  }
}

export function tickHurtTint(entity: { hurtTintFrames: number }): void {
  if (entity.hurtTintFrames > 0) entity.hurtTintFrames -= 1;
}

export function applyImpHitFeel(imp: Imp, reaction: HitReactionKind): void {
  applyEnemyHitFeel(imp, reaction);
}