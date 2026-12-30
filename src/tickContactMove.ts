import {
  clearMoveHeading,
  resolveMoveHeading,
  tryContactMove,
} from './contactMove.ts';
import { trySlideMove } from './combat.ts';
import {
  actorsBlockingCompanion,
  actorsBlockingHero,
  actorsBlockingImp,
  passThroughIdsForMover,
} from './movementPolicy.ts';
import type { ActorBody, MoveBounds } from './combat.ts';
import type { Companion, Hero, Imp, SimState } from './types.ts';

const STAND_EPS = 5;

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function companionMoveGoal(comp: Companion): { gx: number; gy: number } {
  if (comp.sweepDodgePhase === 'moving') {
    return { gx: comp.sweepDodgeGoalX, gy: comp.sweepDodgeGoalY };
  }
  if (comp.stance === 'hold') {
    return { gx: comp.holdAnchorX, gy: comp.holdAnchorY };
  }
  return { gx: comp.standGoalX || comp.standX, gy: comp.standGoalY || comp.standY };
}

function goalChanged(entity: Hero | Companion | Imp, gx: number, gy: number): boolean {
  const prevX = entity.moveGoalPrevX;
  const prevY = entity.moveGoalPrevY;
  entity.moveGoalPrevX = gx;
  entity.moveGoalPrevY = gy;
  if (prevX === 0 && prevY === 0 && gx === 0 && gy === 0) return false;
  return dist(prevX, prevY, gx, gy) > 0.5;
}

export interface ContactMoveResult {
  moved: number;
  blocked: boolean;
}

export function applyHeroContactMove(
  state: SimState,
  hero: Hero,
  dx: number,
  dy: number,
  bounds: MoveBounds,
): ContactMoveResult {
  const intent = Math.hypot(dx, dy);
  let arrived = false;
  let goalMoved = false;
  if (hero.walkSpotTarget) {
    const gx = hero.walkSpotTarget.x;
    const gy = hero.walkSpotTarget.y;
    arrived = dist(hero.x, hero.y, gx, gy) <= 6 && intent < 0.02;
    goalMoved = goalChanged(hero, gx, gy);
  } else {
    hero.moveGoalPrevX = hero.x;
    hero.moveGoalPrevY = hero.y;
  }
  const headed = resolveMoveHeading(hero, dx, dy, {
    blocked: false,
    arrived,
    goalChanged: goalMoved,
    intentLen: intent,
  });
  const pass = passThroughIdsForMover(state, hero.id);
  const bodies = actorsBlockingHero(state).filter((b) => !pass.has(b.id));
  const prevX = hero.x;
  const prevY = hero.y;
  const landed = trySlideMove(
    hero.x,
    hero.y,
    headed.dx,
    headed.dy,
    hero.bodyR,
    state.obstacles,
    bodies,
    bounds,
    hero.id,
  );
  hero.x = landed.x;
  hero.y = landed.y;
  const movedDist = Math.hypot(hero.x - prevX, hero.y - prevY);
  hero.lastMoveDist = movedDist;
  const headedLen = Math.hypot(headed.dx, headed.dy);
  if (movedDist < headedLen - 0.08 && headedLen > 0.05) clearMoveHeading(hero);
  if (movedDist > 0.08) {
    hero.calmBreathPhase = 0;
  } else {
    hero.calmBreathPhase += 1 / 60;
  }
  return {
    moved: movedDist,
    blocked: movedDist < headedLen - 0.08 && headedLen > 0.05,
  };
}

function companionSlideStep(
  state: SimState,
  comp: Companion,
  dx: number,
  dy: number,
  bounds: MoveBounds,
): { movedDist: number; headedLen: number } {
  const pass = passThroughIdsForMover(state, comp.id);
  const bodies = actorsBlockingCompanion(state, comp.id).filter((b) => !pass.has(b.id));
  const prevX = comp.x;
  const prevY = comp.y;
  const headedLen = Math.hypot(dx, dy);
  const landed = trySlideMove(
    comp.x,
    comp.y,
    dx,
    dy,
    comp.bodyR,
    state.obstacles,
    bodies,
    bounds,
    comp.id,
  );
  comp.x = landed.x;
  comp.y = landed.y;
  const movedDist = Math.hypot(comp.x - prevX, comp.y - prevY);
  comp.lastMoveDist = movedDist;
  return { movedDist, headedLen };
}

export function applyCompanionContactMove(
  state: SimState,
  comp: Companion,
  dx: number,
  dy: number,
  bounds: MoveBounds,
): ContactMoveResult {
  const intent = Math.hypot(dx, dy);
  const { gx, gy } = companionMoveGoal(comp);
  const arrived = dist(comp.x, comp.y, gx, gy) <= STAND_EPS && intent < 0.04;
  const headed =
    comp.sweepDodgePhase === 'moving'
      ? { dx, dy }
      : resolveMoveHeading(comp, dx, dy, {
          blocked: false,
          arrived,
          goalChanged: goalChanged(comp, gx, gy),
          intentLen: intent,
        });
  if (arrived && intent < 0.04) {
    clearMoveHeading(comp);
    comp.lastMoveDist = 0;
    comp.calmBreathPhase += 1 / 60;
    return { moved: 0, blocked: false };
  }
  const { movedDist, headedLen } = companionSlideStep(state, comp, headed.dx, headed.dy, bounds);
  if (comp.sweepDodgePhase !== 'moving' && movedDist < headedLen - 0.08 && headedLen > 0.05) {
    clearMoveHeading(comp);
  }
  if (movedDist > 0.08) {
    comp.calmBreathPhase = 0;
  } else {
    comp.calmBreathPhase += 1 / 60;
  }
  return {
    moved: movedDist,
    blocked: movedDist < headedLen - 0.08 && headedLen > 0.05,
  };
}

/** Dodge slide: primary step then optional lateral — only when blocked, not when arrived at dodge goal. */
export function applyCompanionDodgeContactMove(
  state: SimState,
  comp: Companion,
  dx: number,
  dy: number,
  lateralDx: number,
  lateralDy: number,
  bounds: MoveBounds,
): ContactMoveResult {
  clearMoveHeading(comp);
  const primary = applyCompanionContactMove(state, comp, dx, dy, bounds);
  const { gx, gy } = companionMoveGoal(comp);
  const atGoal = dist(comp.x, comp.y, gx, gy) <= STAND_EPS;
  if (atGoal || !primary.blocked) {
    return primary;
  }
  if (Math.hypot(lateralDx, lateralDy) < 0.01) return primary;
  return applyCompanionContactMove(state, comp, lateralDx, lateralDy, bounds);
}

export function applyImpContactMove(
  state: SimState,
  imp: Imp,
  dx: number,
  dy: number,
  bounds: MoveBounds,
): ContactMoveResult {
  const intent = Math.hypot(dx, dy);
  const headed = resolveMoveHeading(imp, dx, dy, {
    blocked: false,
    arrived: intent < 0.01,
    goalChanged: false,
    intentLen: intent,
  });
  const pass = passThroughIdsForMover(state, imp.id);
  const bodies = actorsBlockingImp(state, imp.id).filter((b) => !pass.has(b.id));
  const prevX = imp.x;
  const prevY = imp.y;
  const landed = trySlideMove(
    imp.x,
    imp.y,
    headed.dx,
    headed.dy,
    imp.bodyR,
    state.obstacles,
    bodies,
    bounds,
    imp.id,
  );
  imp.x = landed.x;
  imp.y = landed.y;
  const movedDist = Math.hypot(imp.x - prevX, imp.y - prevY);
  imp.lastMoveDist = movedDist;
  const headedLen = Math.hypot(headed.dx, headed.dy);
  if (movedDist < headedLen - 0.08 && headedLen > 0.05) clearMoveHeading(imp);
  if (movedDist > 0.08) {
    imp.calmBreathPhase = 0;
  } else {
    imp.calmBreathPhase += 1 / 60;
  }
  return {
    moved: movedDist,
    blocked: movedDist < headedLen - 0.08 && headedLen > 0.05,
  };
}

export function companionDodgeBodies(state: SimState, compId: string): ActorBody[] {
  return actorsBlockingCompanion(state, compId);
}