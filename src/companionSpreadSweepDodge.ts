import {
  bossQuickSweepHitRect,
  isBossQuickSweepState,
  partyOverlapsSweepSide,
  partySideOfBoss,
} from './bossQuickSweep.ts';
import { ARENA_INSET, pointBlockedByObstacle } from './companionMelee.ts';
import { COMPANION_STRIKE } from './companions.ts';
import { facingFromAxes, trySlideMove, type ActorBody } from './combat.ts';
import type {
  Companion,
  Facing4,
  SimState,
  SpreadSweepFailEntry,
  SpreadSweepFailReason,
} from './types.ts';
import type { CompanionMeleeStep } from './companionMelee.ts';

const DODGE_SPEED = 7;
const DODGE_BURST = 8.55;
const REACT_WINDUP_DELAY = 0.02;
/** boss sweep half-width (38) + companion half hurtbox (5) + margin (6) */
const SWEEP_LATERAL_CLEAR = 49;

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function inArena(x: number, y: number, bodyR: number): boolean {
  return (
    x >= ARENA_INSET.x + bodyR &&
    x <= ARENA_INSET.maxX - bodyR &&
    y >= ARENA_INSET.y + bodyR &&
    y <= ARENA_INSET.maxY - bodyR
  );
}

function clampPoint(x: number, y: number, bodyR: number): { x: number; y: number } {
  return {
    x: Math.min(ARENA_INSET.maxX - bodyR, Math.max(ARENA_INSET.x + bodyR, x)),
    y: Math.min(ARENA_INSET.maxY - bodyR, Math.max(ARENA_INSET.y + bodyR, y)),
  };
}

function holdStep(comp: Companion): CompanionMeleeStep {
  return { dx: 0, dy: 0, facing: comp.facing, startSwing: false };
}

function armSpreadSweepThreat(state: SimState, comp: Companion, urgent: boolean): void {
  const boss = state.boss;
  const dir = boss.quickSweepDir;
  if (!boss.quickSweepThreatenedSpreadIds.has(comp.id)) {
    boss.quickSweepThreatenedSpreadIds.add(comp.id);
    state.stats.spreadSweepThreats += 1;
  }
  comp.sweepDodgePhase = 'pending';
  comp.sweepDodgeReactAt = state.elapsed + (urgent ? 0.01 : REACT_WINDUP_DELAY);
  comp.sweepDodgeThreatDir = dir;
  comp.sweepDodgeBlockedSteps = 0;
  comp.sweepDodgeTravel = 0;
}

function moveToward(comp: Companion, gx: number, gy: number, speed: number): CompanionMeleeStep {
  const dx = gx - comp.x;
  const dy = gy - comp.y;
  const len = Math.hypot(dx, dy) || 1;
  const step = Math.min(speed, len);
  const facing = facingFromAxes(dx, dy, comp.facing);
  return { dx: (dx / len) * step, dy: (dy / len) * step, facing, startSwing: false };
}

function primaryEscapeDir(dir: Facing4): { x: number; y: number } {
  switch (dir) {
    case 'right':
      return { x: -1, y: 0 };
    case 'left':
      return { x: 1, y: 0 };
    case 'up':
      return { x: 0, y: 1 };
    case 'down':
      return { x: 0, y: -1 };
  }
}

function lateralEscapeDir(dir: Facing4): { x: number; y: number } {
  const p = primaryEscapeDir(dir);
  return { x: -p.y, y: p.x };
}

function feetClearOfSweep(
  bossX: number,
  bossY: number,
  dir: Facing4,
  feetX: number,
  feetY: number,
): boolean {
  return !partyOverlapsSweepSide(bossX, bossY, dir, feetX, feetY, 'companion');
}

/** Sideways escape point along the sweep axis (±SWEEP_LATERAL_CLEAR from boss center). */
export function spreadSweepLateralEscapePoint(
  bossX: number,
  bossY: number,
  dir: Facing4,
  compX: number,
  compY: number,
): { x: number; y: number; side: 1 | -1 } {
  const lat = lateralEscapeDir(dir);
  const sign: 1 | -1 =
    (compX - bossX) * lat.x + (compY - bossY) * lat.y >= 0 ? 1 : -1;
  const offset = SWEEP_LATERAL_CLEAR * sign;
  if (dir === 'left' || dir === 'right') {
    return { x: compX, y: bossY + lat.y * offset, side: sign };
  }
  return { x: bossX + lat.x * offset, y: compY, side: sign };
}

export function pickSpreadSweepEscapeGoal(
  state: SimState,
  comp: Companion,
  dir: Facing4,
): { x: number; y: number } {
  const boss = state.boss;
  const away = primaryEscapeDir(dir);
  const lat = lateralEscapeDir(dir);
  const rect = bossQuickSweepHitRect(boss.x, boss.y, dir);
  const candidates: { x: number; y: number }[] = [];
  for (const d of [24, 34, 46, 58, 72]) {
    candidates.push({ x: comp.x + away.x * d, y: comp.y + away.y * d });
    candidates.push({
      x: comp.x + away.x * d + lat.x * 20,
      y: comp.y + away.y * d + lat.y * 20,
    });
    candidates.push({
      x: comp.x + away.x * d - lat.x * 20,
      y: comp.y + away.y * d - lat.y * 20,
    });
  }
  switch (dir) {
    case 'right':
      candidates.push({ x: rect.x - 32, y: comp.y }, { x: rect.x - 32, y: rect.y - 28 });
      candidates.push({ x: rect.x - 32, y: rect.y + rect.h + 28 });
      break;
    case 'left':
      candidates.push({ x: rect.x + rect.w + 32, y: comp.y });
      break;
    case 'up':
      candidates.push({ x: comp.x, y: rect.y + rect.h + 32 });
      break;
    case 'down':
      candidates.push({ x: comp.x, y: rect.y - 32 });
      break;
  }

  let best: { x: number; y: number; score: number } | null = null;
  for (const raw of candidates) {
    const p = clampPoint(raw.x, raw.y, comp.bodyR);
    if (!inArena(p.x, p.y, comp.bodyR)) continue;
    if (pointBlockedByObstacle(state.obstacles, p.x, p.y, comp.bodyR)) continue;
    if (!feetClearOfSweep(boss.x, boss.y, dir, p.x, p.y)) continue;
    const score = dist(p.x, p.y, comp.x, comp.y);
    if (!best || score < best.score) best = { x: p.x, y: p.y, score };
  }
  if (best) return { x: best.x, y: best.y };
  const nudge = clampPoint(comp.x + away.x * 40, comp.y + away.y * 40, comp.bodyR);
  return nudge;
}

function segmentBlockedByObstacles(
  obstacles: SimState['obstacles'],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bodyR: number,
): boolean {
  const steps = Math.max(6, Math.ceil(Math.hypot(bx - ax, by - ay) / 8));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    if (pointBlockedByObstacle(obstacles, px, py, bodyR)) return true;
  }
  return false;
}

function resolveLateralEscapeGoal(
  state: SimState,
  comp: Companion,
  dir: Facing4,
): { x: number; y: number } {
  const boss = state.boss;
  const latPt = spreadSweepLateralEscapePoint(boss.x, boss.y, dir, comp.x, comp.y);
  const lat = lateralEscapeDir(dir);
  const alt = {
    x: dir === 'left' || dir === 'right' ? comp.x : boss.x + lat.x * SWEEP_LATERAL_CLEAR * -latPt.side,
    y: dir === 'up' || dir === 'down' ? comp.y : boss.y + lat.y * SWEEP_LATERAL_CLEAR * -latPt.side,
  };
  const tryGoal = (x: number, y: number) => {
    const p = clampPoint(x, y, comp.bodyR);
    if (!inArena(p.x, p.y, comp.bodyR)) return null;
    if (segmentBlockedByObstacles(state.obstacles, comp.x, comp.y, p.x, p.y, comp.bodyR)) {
      return null;
    }
    if (!feetClearOfSweep(boss.x, boss.y, dir, p.x, p.y)) return null;
    return p;
  };
  return tryGoal(latPt.x, latPt.y) ?? tryGoal(alt.x, alt.y) ?? pickSpreadSweepEscapeGoal(state, comp, dir);
}

function spreadNeedsLateralEscape(
  bossX: number,
  bossY: number,
  dir: Facing4,
  compX: number,
  compY: number,
): boolean {
  return dir === 'left' || dir === 'right'
    ? Math.abs(compY - bossY) < SWEEP_LATERAL_CLEAR
    : Math.abs(compX - bossX) < SWEEP_LATERAL_CLEAR;
}

export function resetCompanionSpreadSweepDodge(comp: Companion): void {
  comp.sweepDodgePhase = 'idle';
  comp.sweepDodgeReactAt = 0;
  comp.sweepDodgeThreatDir = null;
  comp.sweepDodgeGoalX = comp.x;
  comp.sweepDodgeGoalY = comp.y;
  comp.sweepDodgeBlockedSteps = 0;
  comp.sweepDodgeTravel = 0;
}

export function onBossQuickSweepWindupStart(state: SimState): void {
  const boss = state.boss;
  boss.quickSweepThreatenedSpreadIds = new Set();
  const dir = boss.quickSweepDir;
  for (const comp of state.companions) {
    resetCompanionSpreadSweepDodge(comp);
    if (comp.ko || !comp.alive || comp.stance !== 'spread') continue;
    const onSide = partySideOfBoss(boss.x, boss.y, comp.x, comp.y) === dir;
    const inArc = partyOverlapsSweepSide(boss.x, boss.y, dir, comp.x, comp.y, 'companion');
    if (!onSide && !inArc) continue;
    armSpreadSweepThreat(state, comp, false);
  }
}

export function onBossQuickSweepEnded(state: SimState): void {
  for (const comp of state.companions) {
    if (comp.sweepDodgePhase === 'moving' || comp.sweepDodgePhase === 'pending') {
      comp.sweepDodgePhase = 'return';
    }
    if (comp.sweepDodgePhase === 'return') {
      comp.meleePhase = 'seek';
      comp.recoverTime = 0;
      comp.sweepDodgePhase = 'idle';
      comp.sweepDodgeThreatDir = null;
    }
  }
  state.boss.quickSweepThreatenedSpreadIds = new Set();
}

export function diagnoseSpreadSweepMiss(
  state: SimState,
  comp: Companion,
  dir: Facing4,
): SpreadSweepFailReason {
  const boss = state.boss;
  if (comp.swingActive && comp.swingFrame < COMPANION_STRIKE.windupEnd) {
    return 'busy_in_swing';
  }
  if (comp.sweepDodgePhase === 'idle' || comp.sweepDodgeThreatDir === null) {
    return 'lost_dodge_state';
  }
  if (comp.sweepDodgePhase === 'pending') {
    if (state.elapsed < comp.sweepDodgeReactAt) return 'reaction_too_late';
    return 'never_started_dodge';
  }
  if (comp.sweepDodgePhase === 'moving') {
    const goalInArc = !feetClearOfSweep(boss.x, boss.y, dir, comp.sweepDodgeGoalX, comp.sweepDodgeGoalY);
    if (goalInArc) return 'wrong_direction';
    if (comp.sweepDodgeBlockedSteps >= 4) {
      if (!inArena(comp.x, comp.y, comp.bodyR)) return 'blocked_arena_edge';
      if (pointBlockedByObstacle(state.obstacles, comp.x, comp.y, comp.bodyR)) {
        return 'blocked_obstacle';
      }
      return comp.sweepDodgeTravel < 8 ? 'blocked_body' : 'blocked_body';
    }
    return comp.sweepDodgeTravel < 10 ? 'sidestep_too_slow' : 'sidestep_too_slow';
  }
  return 'unknown';
}

export function logSpreadSweepMiss(
  state: SimState,
  comp: Companion,
  dir: Facing4,
): void {
  const entry: SpreadSweepFailEntry = {
    companionId: comp.id,
    reason: diagnoseSpreadSweepMiss(state, comp, dir),
    dir,
    elapsed: state.elapsed,
  };
  state.stats.spreadSweepFailLog.push(entry);
}

export function tallySpreadSweepAvoidance(state: SimState): void {
  const boss = state.boss;
  const threatened = boss.quickSweepThreatenedSpreadIds;
  const dir = boss.quickSweepDir;
  for (const id of threatened) {
    if (boss.quickSweepHitIds.has(id)) {
      state.stats.spreadSweepCompHits += 1;
      const comp = state.companions.find((c) => c.id === id);
      if (comp) logSpreadSweepMiss(state, comp, dir);
    } else {
      state.stats.spreadSweepAvoided += 1;
    }
  }
}

/** Spread-only boss sweep dodge; returns movement override when active. */
export function spreadSweepDodgeStep(
  state: SimState,
  comp: Companion,
  dt: number,
): CompanionMeleeStep | null {
  void dt;
  if (comp.stance !== 'spread') {
    if (comp.sweepDodgePhase !== 'idle') resetCompanionSpreadSweepDodge(comp);
    return null;
  }

  const boss = state.boss;
  if (!isBossQuickSweepState(boss.state)) {
    if (comp.sweepDodgePhase !== 'idle') {
      comp.sweepDodgePhase = 'idle';
      comp.sweepDodgeThreatDir = null;
    }
    return null;
  }

  const dir = comp.sweepDodgeThreatDir ?? boss.quickSweepDir;

  if (comp.sweepDodgePhase === 'idle') {
    const sweepSide = partySideOfBoss(boss.x, boss.y, comp.x, comp.y);
    const inArc = partyOverlapsSweepSide(boss.x, boss.y, boss.quickSweepDir, comp.x, comp.y, 'companion');
    if (
      (inArc || sweepSide === boss.quickSweepDir) &&
      (boss.state === 'sweepWindup' || boss.state === 'sweepStrike')
    ) {
      armSpreadSweepThreat(state, comp, boss.state === 'sweepStrike' || inArc);
    } else if (boss.state === 'sweepWindup') {
      return holdStep(comp);
    }
  }

  if (comp.sweepDodgePhase === 'pending') {
    if (!boss.quickSweepThreatenedSpreadIds.has(comp.id)) {
      comp.sweepDodgePhase = 'idle';
      return null;
    }
    if (state.elapsed < comp.sweepDodgeReactAt) {
      return holdStep(comp);
    }
    if (comp.swingActive && comp.swingFrame < COMPANION_STRIKE.windupEnd) {
      return holdStep(comp);
    }
    if (comp.swingActive && comp.swingFrame >= COMPANION_STRIKE.windupEnd) {
      // Strike windup finished; step out while follow-through frames play.
    }
    const goal = spreadNeedsLateralEscape(boss.x, boss.y, dir, comp.x, comp.y)
      ? resolveLateralEscapeGoal(state, comp, dir)
      : pickSpreadSweepEscapeGoal(state, comp, dir);
    comp.sweepDodgeGoalX = goal.x;
    comp.sweepDodgeGoalY = goal.y;
    comp.sweepDodgePhase = 'moving';
    comp.sweepDodgeBlockedSteps = 0;
    comp.sweepDodgeTravel = 0;
  }

  if (comp.sweepDodgePhase === 'moving') {
    if (comp.sweepDodgeBlockedSteps >= 2 && comp.sweepDodgeBlockedSteps % 2 === 0) {
      const alt = pickSpreadSweepEscapeGoal(state, comp, dir);
      comp.sweepDodgeGoalX = alt.x;
      comp.sweepDodgeGoalY = alt.y;
    }
    const clear = feetClearOfSweep(boss.x, boss.y, dir, comp.x, comp.y);
    if (boss.state === 'sweepRecover' && clear) {
      comp.sweepDodgePhase = 'idle';
      comp.sweepDodgeThreatDir = null;
      comp.meleePhase = 'seek';
      comp.recoverTime = 0;
      return null;
    }
    if (clear && (boss.state === 'sweepWindup' || boss.state === 'sweepStrike')) {
      comp.meleePhase = 'seek';
      comp.recoverTime = 0;
      return holdStep(comp);
    }
    if (!clear) {
      return moveToward(comp, comp.sweepDodgeGoalX, comp.sweepDodgeGoalY, DODGE_BURST);
    }
    if (comp.sweepDodgeBlockedSteps >= 3) {
      const lat = lateralEscapeDir(dir);
      const facing = facingFromAxes(lat.x, lat.y, comp.facing);
      return { dx: lat.x * DODGE_SPEED, dy: lat.y * DODGE_SPEED, facing, startSwing: false };
    }
    return moveToward(comp, comp.sweepDodgeGoalX, comp.sweepDodgeGoalY, DODGE_SPEED);
  }

  return null;
}

export function spreadSweepDodgeLateralNudge(comp: Companion): { dx: number; dy: number } {
  if (!comp.sweepDodgeThreatDir) return { dx: 0, dy: 0 };
  const lat = lateralEscapeDir(comp.sweepDodgeThreatDir);
  return { dx: lat.x * DODGE_SPEED * 0.65, dy: lat.y * DODGE_SPEED * 0.65 };
}

/** @deprecated use applyCompanionDodgeContactMove from tickContactMove */
export function applySpreadSweepDodgeSlide(
  comp: Companion,
  step: CompanionMeleeStep,
  obstacles: SimState['obstacles'],
  bodies: ActorBody[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): void {
  const prevX = comp.x;
  const prevY = comp.y;
  const atDodgeGoal =
    dist(comp.x, comp.y, comp.sweepDodgeGoalX, comp.sweepDodgeGoalY) <= 5;
  if (atDodgeGoal) {
    noteSpreadSweepDodgeMove(comp, comp.x, comp.y, prevX, prevY);
    return;
  }
  let moved = trySlideMove(
    comp.x,
    comp.y,
    step.dx,
    step.dy,
    comp.bodyR,
    obstacles,
    bodies,
    bounds,
    comp.id,
  );
  let d = dist(prevX, prevY, moved.x, moved.y);
  const blocked = d < 0.07;
  if (blocked && !atDodgeGoal && comp.sweepDodgeThreatDir) {
    const lat = spreadSweepDodgeLateralNudge(comp);
    const nudge = trySlideMove(
      comp.x,
      comp.y,
      lat.dx,
      lat.dy,
      comp.bodyR,
      obstacles,
      bodies,
      bounds,
      comp.id,
    );
    const d2 = dist(prevX, prevY, nudge.x, nudge.y);
    if (d2 > d) {
      moved = nudge;
      d = d2;
    }
  }
  comp.x = moved.x;
  comp.y = moved.y;
  noteSpreadSweepDodgeMove(comp, comp.x, comp.y, prevX, prevY);
}

export function noteSpreadSweepDodgeMove(
  comp: Companion,
  movedX: number,
  movedY: number,
  prevX: number,
  prevY: number,
): void {
  if (comp.sweepDodgePhase !== 'moving') return;
  const d = dist(prevX, prevY, movedX, movedY);
  comp.sweepDodgeTravel += d;
  if (d < 0.07) comp.sweepDodgeBlockedSteps += 1;
}