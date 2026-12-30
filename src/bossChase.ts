import {
  bossWalkSpec,
  pathLookahead,
  pathRemainingLength,
  planArenaPath,
  PATH_CELL,
  slideToward,
  type SlamWaitHint,
} from './arenaPath.ts';
import type { ActorBody, MoveBounds } from './combat.ts';
import { bossChaseStepSpeed } from './bossDanger.ts';
import { MAGMA_SLAM_RADIUS } from './types.ts';
import type { Boss, Hero, Rect } from './types.ts';

const RECALC_INTERVAL = 0.35;

/** Grid A* chase ignores actors; slide step treats living companions as solid (not imps). */
export function stepBossChaseMovement(
  boss: Boss,
  chaseGoalX: number,
  chaseGoalY: number,
  hero: Hero,
  obstacles: Rect[],
  bounds: MoveBounds,
  elapsed: number,
  actors: ActorBody[],
): { moved: number; intentX: number; intentY: number } {
  const spec = bossWalkSpec(boss.bodyR);
  const goalX = chaseGoalX;
  const goalY = chaseGoalY;
  const slam: SlamWaitHint = {
    heroX: hero.x,
    heroY: hero.y,
    slamAnchorY: 28,
    slamRadius: MAGMA_SLAM_RADIUS,
  };

  const goalShift = Math.hypot(
    goalX - boss.chasePathGoalX,
    goalY - boss.chasePathGoalY,
  );
  const needRecalc =
    elapsed >= boss.chasePathRecalcAt ||
    goalShift > PATH_CELL * 0.9 ||
    boss.chasePath.length === 0;

  if (needRecalc) {
    const candidate = planArenaPath(
      boss.x,
      boss.y,
      goalX,
      goalY,
      obstacles,
      spec,
      slam,
    );
    const newLen = pathRemainingLength(boss.x, boss.y, candidate, 0);
    const oldLen = pathRemainingLength(
      boss.x,
      boss.y,
      boss.chasePath,
      boss.chasePathIndex,
    );
    const clearlyBetter = boss.chasePath.length === 0 || newLen < oldLen * 0.88;
    if (clearlyBetter || goalShift > PATH_CELL * 2 || elapsed >= boss.chasePathRecalcAt + 0.6) {
      boss.chasePath = candidate;
      boss.chasePathIndex = 0;
      boss.chasePathGoalX = goalX;
      boss.chasePathGoalY = goalY;
    }
    boss.chasePathRecalcAt = elapsed + RECALC_INTERVAL;
  }

  let targetX = goalX;
  let targetY = goalY;
  if (boss.chasePath.length > 0) {
    let idx = boss.chasePathIndex;
    const wp = boss.chasePath[idx]!;
    if (
      Math.hypot(boss.x - wp.x, boss.y - wp.y) < PATH_CELL * 0.5 &&
      idx < boss.chasePath.length - 1
    ) {
      idx += 1;
      boss.chasePathIndex = idx;
    }
    const la = pathLookahead(
      boss.x,
      boss.y,
      boss.chasePath,
      boss.chasePathIndex,
      boss.bodyR,
      obstacles,
    );
    boss.chasePathIndex = la;
    const pt = boss.chasePath[la]!;
    targetX = pt.x;
    targetY = pt.y;
  }

  const slide = slideToward(
    boss.x,
    boss.y,
    targetX,
    targetY,
    bossChaseStepSpeed(boss),
    boss.bodyR,
    obstacles,
    actors,
    bounds,
    boss.id,
  );
  boss.x = slide.x;
  boss.y = slide.y;
  return { moved: slide.moved, intentX: targetX, intentY: targetY };
}