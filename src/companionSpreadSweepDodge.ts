import {
  bossQuickSweepHitRect,
  isBossQuickSweepState,
  partyOverlapsSweepSide,
} from './bossQuickSweep.ts';
import { ARENA_INSET, pointBlockedByObstacle } from './companionMelee.ts';
import { COMPANION_STRIKE } from './companions.ts';
import { facingFromAxes } from './combat.ts';
import type { Companion, Facing4, SimState } from './types.ts';
import type { CompanionMeleeStep } from './companionMelee.ts';

const DODGE_SPEED = 4.4;
const REACT_MIN = 0.1;
const REACT_MAX = 0.17;

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function inArena(x: number, y: number): boolean {
  return x >= ARENA_INSET.x && x <= ARENA_INSET.maxX && y >= ARENA_INSET.y && y <= ARENA_INSET.maxY;
}

function clampPoint(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(ARENA_INSET.maxX, Math.max(ARENA_INSET.x, x)),
    y: Math.min(ARENA_INSET.maxY, Math.max(ARENA_INSET.y, y)),
  };
}

function moveToward(comp: Companion, gx: number, gy: number, speed: number): CompanionMeleeStep {
  const dx = gx - comp.x;
  const dy = gy - comp.y;
  const len = Math.hypot(dx, dy) || 1;
  const step = Math.min(speed, len);
  const facing = facingFromAxes(dx, dy, comp.facing);
  return { dx: (dx / len) * step, dy: (dy / len) * step, facing, startSwing: false };
}

function escapeCandidates(
  bossX: number,
  bossY: number,
  dir: Facing4,
  comp: Companion,
): { x: number; y: number }[] {
  const rect = bossQuickSweepHitRect(bossX, bossY, dir);
  const pad = 26;
  const side = 30;
  switch (dir) {
    case 'right':
      return [
        { x: rect.x - pad, y: comp.y },
        { x: comp.x, y: rect.y - side },
        { x: comp.x, y: rect.y + side },
        { x: bossX - 36, y: comp.y },
      ];
    case 'left':
      return [
        { x: rect.x + rect.w + pad, y: comp.y },
        { x: comp.x, y: rect.y - side },
        { x: comp.x, y: rect.y + side },
        { x: bossX + 36, y: comp.y },
      ];
    case 'up':
      return [
        { x: comp.x, y: rect.y + rect.h + pad },
        { x: comp.x - side, y: comp.y },
        { x: comp.x + side, y: comp.y },
        { x: comp.x, y: bossY + 40 },
      ];
    case 'down':
      return [
        { x: comp.x, y: rect.y - pad },
        { x: comp.x - side, y: comp.y },
        { x: comp.x + side, y: comp.y },
        { x: comp.x, y: bossY - 36 },
      ];
  }
}

export function pickSpreadSweepEscapeGoal(
  state: SimState,
  comp: Companion,
  dir: Facing4,
): { x: number; y: number } {
  const boss = state.boss;
  const candidates = escapeCandidates(boss.x, boss.y, dir, comp);
  let best: { x: number; y: number; score: number } | null = null;
  for (const raw of candidates) {
    const p = clampPoint(raw.x, raw.y);
    if (!inArena(p.x, p.y)) continue;
    if (pointBlockedByObstacle(state.obstacles, p.x, p.y, comp.bodyR)) continue;
    if (
      partyOverlapsSweepSide(boss.x, boss.y, dir, p.x, p.y, 'companion')
    ) {
      continue;
    }
    const score = dist(p.x, p.y, comp.x, comp.y);
    if (!best || score < best.score) best = { x: p.x, y: p.y, score };
  }
  if (best) return { x: best.x, y: best.y };
  const fallback = candidates[0]!;
  return clampPoint(fallback.x, fallback.y);
}

export function resetCompanionSpreadSweepDodge(comp: Companion): void {
  comp.sweepDodgePhase = 'idle';
  comp.sweepDodgeReactAt = 0;
  comp.sweepDodgeThreatDir = null;
  comp.sweepDodgeGoalX = comp.x;
  comp.sweepDodgeGoalY = comp.y;
}

export function onBossQuickSweepWindupStart(state: SimState): void {
  const boss = state.boss;
  boss.quickSweepThreatenedSpreadIds = new Set();
  const dir = boss.quickSweepDir;
  for (const comp of state.companions) {
    resetCompanionSpreadSweepDodge(comp);
    if (comp.ko || !comp.alive || comp.stance !== 'spread') continue;
    if (!partyOverlapsSweepSide(boss.x, boss.y, dir, comp.x, comp.y, 'companion')) {
      continue;
    }
    boss.quickSweepThreatenedSpreadIds.add(comp.id);
    const seed = comp.id.charCodeAt(comp.id.length - 1) % 10;
    const delay = REACT_MIN + seed * ((REACT_MAX - REACT_MIN) / 10);
    comp.sweepDodgePhase = 'pending';
    comp.sweepDodgeReactAt = state.elapsed + delay;
    comp.sweepDodgeThreatDir = dir;
    state.stats.spreadSweepThreats += 1;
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

export function tallySpreadSweepAvoidance(state: SimState): void {
  const boss = state.boss;
  const threatened = boss.quickSweepThreatenedSpreadIds;
  for (const id of threatened) {
    if (boss.quickSweepHitIds.has(id)) state.stats.spreadSweepCompHits += 1;
    else state.stats.spreadSweepAvoided += 1;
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
  if (comp.sweepDodgePhase === 'pending') {
    if (comp.swingActive && comp.swingFrame < COMPANION_STRIKE.windupEnd) return null;
    if (state.elapsed < comp.sweepDodgeReactAt) return null;
    if (
      !partyOverlapsSweepSide(boss.x, boss.y, dir, comp.x, comp.y, 'companion')
    ) {
      comp.sweepDodgePhase = 'idle';
      return null;
    }
    const goal = pickSpreadSweepEscapeGoal(state, comp, dir);
    comp.sweepDodgeGoalX = goal.x;
    comp.sweepDodgeGoalY = goal.y;
    comp.sweepDodgePhase = 'moving';
  }

  if (comp.sweepDodgePhase === 'moving') {
    const clear = !partyOverlapsSweepSide(
      boss.x,
      boss.y,
      dir,
      comp.x,
      comp.y,
      'companion',
    );
    const atGoal = dist(comp.x, comp.y, comp.sweepDodgeGoalX, comp.sweepDodgeGoalY) < 6;
    if (clear && (atGoal || boss.state === 'sweepRecover')) {
      comp.sweepDodgePhase = 'idle';
      comp.meleePhase = 'seek';
      return null;
    }
    if (boss.state === 'sweepRecover' && clear) {
      comp.sweepDodgePhase = 'return';
      comp.meleePhase = 'seek';
      return null;
    }
    return moveToward(comp, comp.sweepDodgeGoalX, comp.sweepDodgeGoalY, DODGE_SPEED);
  }

  return null;
}