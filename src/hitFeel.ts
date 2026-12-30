import type { Boss, Facing4, HitReactionKind, Imp } from './types.ts';
import { swingHitReactionTimer } from './combat.ts';
import {
  LIGHT_HIT_FRAMES,
  KNOCKBACK_POSE_FRAMES,
  beginVictimKnockback,
  beginVictimLightHit,
} from './victimHitVisual.ts';

export const HURT_TINT_FRAMES = 3;

type Hurtable = {
  hitReaction: HitReactionKind;
  hitReactionTimer: number;
  hitFlash: number;
  hurtTintFrames: number;
};

type HurtableVisual = Hurtable & {
  victimVisualFrame: number;
  hitFromFacing: Facing4;
  knockbackTravelFrame: number;
  knockbackTravelTotal: number;
  deathAnimFrame: number;
  victimHitStrong: boolean;
};

export function applyEnemyHitFeel(
  target: HurtableVisual,
  reaction: HitReactionKind,
  opts?: {
    poseInterrupt?: boolean;
    movementLock?: boolean;
    fromFacing?: Facing4;
    knockbackPx?: number;
  },
): void {
  target.hurtTintFrames = HURT_TINT_FRAMES;
  target.hitFlash = HURT_TINT_FRAMES / 60;
  const poseInterrupt = opts?.poseInterrupt !== false;
  const movementLock = opts?.movementLock ?? (reaction !== 'flinch');
  const fromFacing = opts?.fromFacing ?? 'right';
  if (!poseInterrupt) return;
  if (reaction === 'knockback' && opts?.knockbackPx != null) {
    beginVictimKnockback(target, fromFacing, opts.knockbackPx);
    target.hitReactionTimer = KNOCKBACK_POSE_FRAMES / 60;
    return;
  }
  if (reaction === 'flinch') {
    beginVictimLightHit(
      target,
      fromFacing,
      movementLock ? swingHitReactionTimer(reaction) : LIGHT_HIT_FRAMES / 60,
    );
    return;
  }
  target.hitReaction = reaction;
  target.hitReactionTimer = movementLock ? swingHitReactionTimer(reaction) : 0;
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
    boss.state === 'sweepRecover' ||
    boss.state === 'clubWindup1' ||
    boss.state === 'clubStrike1' ||
    boss.state === 'clubBetween' ||
    boss.state === 'clubStrike2' ||
    boss.state === 'clubRecover';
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
  opts?: {
    movementLock?: boolean;
    fromFacing?: Facing4;
    knockbackPx?: number;
  },
): void {
  applyEnemyHitFeel(imp, reaction, {
    poseInterrupt: true,
    movementLock: opts?.movementLock ?? reaction !== 'flinch',
    fromFacing: opts?.fromFacing,
    knockbackPx: opts?.knockbackPx,
  });
}