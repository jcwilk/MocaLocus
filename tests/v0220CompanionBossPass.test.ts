import { describe, expect, it } from 'vitest';
import { companionOverlapsBossBody } from '../src/companions.ts';
import { nudgeImpOutOfObstacles } from '../src/impAI.ts';
import {
  ARENA_OBSTACLES,
  COMBAT,
  MAGMA_SLAM_RADIUS,
  type CompanionStance,
} from '../src/types.ts';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../src/sim.ts';

const COMP_WALK_STEP = 2.4 * 1.05 + 0.06;

function slamReachable(boss: { x: number; y: number }, hero: { x: number; y: number }): boolean {
  return Math.hypot(boss.x - hero.x, boss.y + 28 - hero.y) <= MAGMA_SLAM_RADIUS + 4;
}

function simulateBossThroughCompanions(
  stance: CompanionStance,
  layout: 'open' | 'bottom',
): {
  bossArrived: boolean;
  maxCompStep: number;
  maxHoldDrift: number;
  maxPushWhileBossMoved: number;
} {
  const s = createInitialState();
  s.phase = 'playing';
  s.paused = true;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.nextWindupAt = 1e9;
  s.nextQuickSweepAt = 1e9;
  for (const imp of s.imps) imp.alive = false;
  setPartyCompanionStance(s, stance);
  s.paused = false;

  if (layout === 'open') {
    s.boss.x = 280;
    s.boss.y = 220;
    s.hero.x = 820;
    s.hero.y = 220;
    const spots = [
      { x: 440, y: 208 },
      { x: 452, y: 220 },
      { x: 464, y: 212 },
    ];
    s.companions.forEach((c, i) => {
      const p = spots[i]!;
      c.x = p.x;
      c.y = p.y;
      c.holdAnchorX = p.x;
      c.holdAnchorY = p.y;
      c.alive = true;
      c.ko = false;
      c.hp = c.maxHp;
      c.targetId = null;
    });
  } else {
    s.boss.x = 300;
    s.boss.y = 368;
    s.hero.x = 780;
    s.hero.y = 368;
    const spots = [
      { x: 520, y: 368 },
      { x: 536, y: 362 },
      { x: 548, y: 370 },
    ];
    s.companions.forEach((c, i) => {
      const p = spots[i]!;
      c.x = p.x;
      c.y = p.y;
      c.holdAnchorX = p.x;
      c.holdAnchorY = p.y;
      c.alive = true;
      c.ko = false;
      c.hp = c.maxHp;
      c.targetId = null;
    });
  }

  const anchors = s.companions.map((c) => ({ x: c.holdAnchorX, y: c.holdAnchorY }));
  let maxCompStep = 0;
  let maxHoldDrift = 0;
  let maxPushWhileBossMoved = 0;
  let bossArrived = false;
  let prevBoss = { x: s.boss.x, y: s.boss.y };

  const simSeconds = 8;
  for (let t = 0; t < simSeconds * 60; t++) {
    const compsBefore = s.companions.map((c) => ({ x: c.x, y: c.y }));
    stepSimulation(s, 1 / 60, emptyInput());
    const bossMoved = Math.hypot(s.boss.x - prevBoss.x, s.boss.y - prevBoss.y) > 0.06;
    prevBoss = { x: s.boss.x, y: s.boss.y };

    for (let i = 0; i < s.companions.length; i++) {
      const c = s.companions[i]!;
      const before = compsBefore[i]!;
      const step = Math.hypot(c.x - before.x, c.y - before.y);
      maxCompStep = Math.max(maxCompStep, step);
      if (bossMoved && companionOverlapsBossBody(c, s.boss)) {
        maxPushWhileBossMoved = Math.max(maxPushWhileBossMoved, step);
      }
    }
    if (slamReachable(s.boss, s.hero)) bossArrived = true;
  }

  if (stance === 'hold') {
    for (let i = 0; i < s.companions.length; i++) {
      const c = s.companions[i]!;
      const a = anchors[i]!;
      maxHoldDrift = Math.max(maxHoldDrift, Math.hypot(c.x - a.x, c.y - a.y));
    }
  }

  return { bossArrived, maxCompStep, maxHoldDrift, maxPushWhileBossMoved };
}

describe('v0.2.20 boss passes companions without shoving', () => {
  for (const stance of ['aggressive', 'spread', 'hold'] as const) {
    for (const layout of ['open', 'bottom'] as const) {
      it(`${stance} — ${layout} ground: boss arrives, no companion shove while he walks`, { timeout: 15_000 }, () => {
        const r = simulateBossThroughCompanions(stance, layout);
        expect(r.bossArrived).toBe(true);
        expect(r.maxPushWhileBossMoved).toBeLessThan(COMP_WALK_STEP);
        if (stance === 'hold') {
          expect(r.maxHoldDrift).toBeLessThan(3.05);
        }
      });
    }
  }

  it('imp inside each obstacle exits at ≤7 units per frame', () => {
    const bounds = {
      minX: 50,
      maxX: 910,
      minY: 120,
      maxY: 400,
    };
    for (const block of ARENA_OBSTACLES) {
      const imp = {
        x: block.x + block.w / 2,
        y: block.y + block.h / 2,
        bodyR: COMBAT.bodyImp,
      } as import('../src/types.ts').Imp;
      for (let f = 0; f < 8; f++) {
        const px = imp.x;
        const py = imp.y;
        nudgeImpOutOfObstacles(imp, ARENA_OBSTACLES, bounds);
        const step = Math.hypot(imp.x - px, imp.y - py);
        expect(step).toBeLessThanOrEqual(7.01);
      }
    }
  });
});