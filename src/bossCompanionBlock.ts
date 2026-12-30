import { isBossQuickSweepState, partySideOfBoss } from './bossQuickSweep.ts';
import { isBossCloseStompState } from './bossCloseStomp.ts';
import type { ActorBody } from './combat.ts';
import type { Boss, BossState, Companion, Facing4, Hero } from './types.ts';

/** Continuous companion body block before the boss swaps chase/attack focus. */
export const BOSS_COMPANION_BLOCK_TIME = 0.5;
/** Focus window; also ends after one attack on the blocker completes. */
export const BOSS_COMPANION_BLOCK_FOCUS_DURATION = 3.5;
/** Must overlap boss + companion body radii (touch block), plus this margin. */
export const BOSS_COMPANION_BLOCK_TOUCH_MARGIN = 6;

const CHASE_MOVE_EPS = 0.28;
const CHASE_WANT_MOVE_DIST = 8;

function clearBossCompanionFocus(boss: Boss): void {
  boss.chaseFocusCompanionId = null;
  boss.chaseFocusUntil = 0;
  boss.chaseStuckCompanionId = null;
  boss.chaseStuckTimer = 0;
  boss.chaseFocusAttackOpen = false;
  boss.chaseFocusExpireAfterAttack = false;
}

export function isBossCompanionFocusAttackState(state: BossState): boolean {
  return (
    state === 'windup' ||
    state === 'detonate' ||
    isBossQuickSweepState(state) ||
    isBossCloseStompState(state)
  );
}

export function companionTouchingBoss(boss: Boss, comp: Companion): boolean {
  const maxDist = boss.bodyR + comp.bodyR + BOSS_COMPANION_BLOCK_TOUCH_MARGIN;
  return Math.hypot(comp.x - boss.x, comp.y - boss.y) <= maxDist;
}

export function bossChaseFocusCompanion(
  companions: Companion[],
  focusId: string | null,
): Companion | null {
  if (!focusId) return null;
  const comp = companions.find((c) => c.id === focusId);
  if (!comp || comp.ko || !comp.alive) return null;
  return comp;
}

export function bossChaseGoalPoint(
  boss: Boss,
  hero: Hero,
  companions: Companion[],
): { x: number; y: number } {
  const focus = bossChaseFocusCompanion(companions, boss.chaseFocusCompanionId);
  if (focus) return { x: focus.x, y: focus.y + 12 };
  return { x: hero.x, y: hero.y + 16 };
}

export function bossAttackAimPoint(
  state: { hero: Hero; companions: Companion[]; boss: Boss },
): { x: number; y: number } {
  const focus = bossChaseFocusCompanion(state.companions, state.boss.chaseFocusCompanionId);
  if (focus) return { x: focus.x, y: focus.y };
  return { x: state.hero.x, y: state.hero.y };
}

function pickCompanionBlockerInPath(
  boss: Boss,
  intentX: number,
  intentY: number,
  companionActors: ActorBody[],
  companions: Companion[],
): Companion | null {
  const ux = intentX - boss.x;
  const uy = intentY - boss.y;
  const mag = Math.hypot(ux, uy);
  if (mag < 1) return null;
  const dx = ux / mag;
  const dy = uy / mag;
  let best: Companion | null = null;
  let bestScore = -Infinity;
  for (const a of companionActors) {
    const comp = companions.find((c) => c.id === a.id);
    if (!comp || !companionTouchingBoss(boss, comp)) continue;
    const vx = comp.x - boss.x;
    const vy = comp.y - boss.y;
    const proj = vx * dx + vy * dy;
    if (proj < boss.bodyR * 0.3) continue;
    const perp = Math.abs(vx * dy - vy * dx);
    const score = proj - perp * 1.8;
    if (score > bestScore) {
      bestScore = score;
      best = comp;
    }
  }
  return best;
}

/** Runs in every boss state: focus timer, facing, deferred expiry during attacks. */
export function tickBossCompanionFocus(
  boss: Boss,
  companions: Companion[],
  elapsed: number,
): void {
  if (!boss.chaseFocusCompanionId) return;
  const focus = bossChaseFocusCompanion(companions, boss.chaseFocusCompanionId);
  if (!focus) {
    clearBossCompanionFocus(boss);
    return;
  }
  const timedOut = elapsed >= boss.chaseFocusUntil;
  if (timedOut) {
    if (boss.state === 'chase') {
      clearBossCompanionFocus(boss);
      return;
    }
    if (isBossCompanionFocusAttackState(boss.state)) {
      boss.chaseFocusExpireAfterAttack = true;
    }
  }
  if (boss.chaseFocusCompanionId) {
    boss.facing = partySideOfBoss(boss.x, boss.y, focus.x, focus.y);
  }
}

export function onBossCompanionFocusAttackStart(boss: Boss): void {
  if (boss.chaseFocusCompanionId) boss.chaseFocusAttackOpen = true;
}

export function onBossCompanionFocusAttackEnd(boss: Boss, elapsed: number): void {
  if (!boss.chaseFocusCompanionId) {
    boss.chaseFocusAttackOpen = false;
    boss.chaseFocusExpireAfterAttack = false;
    return;
  }
  const timeExpired = elapsed >= boss.chaseFocusUntil;
  if (boss.chaseFocusAttackOpen || boss.chaseFocusExpireAfterAttack || timeExpired) {
    clearBossCompanionFocus(boss);
  }
}

/** Chase only: accumulate body block before a new focus can begin. */
export function updateBossCompanionBlockFocus(
  boss: Boss,
  companions: Companion[],
  companionActors: ActorBody[],
  elapsed: number,
  dt: number,
  slideMoved: number,
  intentX: number,
  intentY: number,
): void {
  if (boss.chaseFocusCompanionId) return;

  const wantMove = Math.hypot(intentX - boss.x, intentY - boss.y) > CHASE_WANT_MOVE_DIST;
  if (!wantMove || slideMoved >= CHASE_MOVE_EPS) {
    boss.chaseStuckCompanionId = null;
    boss.chaseStuckTimer = 0;
    return;
  }

  const blocker = pickCompanionBlockerInPath(boss, intentX, intentY, companionActors, companions);
  if (!blocker) {
    boss.chaseStuckCompanionId = null;
    boss.chaseStuckTimer = 0;
    return;
  }

  if (boss.chaseStuckCompanionId === blocker.id) {
    boss.chaseStuckTimer += dt;
  } else {
    boss.chaseStuckCompanionId = blocker.id;
    boss.chaseStuckTimer = 0;
  }

  if (boss.chaseStuckTimer >= BOSS_COMPANION_BLOCK_TIME) {
    boss.chaseFocusCompanionId = blocker.id;
    boss.chaseFocusUntil = elapsed + BOSS_COMPANION_BLOCK_FOCUS_DURATION;
    boss.chaseStuckCompanionId = null;
    boss.chaseStuckTimer = 0;
    boss.chaseFocusAttackOpen = false;
    boss.chaseFocusExpireAfterAttack = false;
    boss.facing = partySideOfBoss(boss.x, boss.y, blocker.x, blocker.y);
  }
}

export function bossQuickSweepDirWithFocus(
  boss: Boss,
  companions: Companion[],
  defaultDir: Facing4 | null,
  partyOnSide: (dir: Facing4) => number,
): Facing4 | null {
  const focus = bossChaseFocusCompanion(companions, boss.chaseFocusCompanionId);
  if (!focus) return defaultDir;
  const dir = partySideOfBoss(boss.x, boss.y, focus.x, focus.y);
  if (partyOnSide(dir) > 0) return dir;
  return defaultDir;
}