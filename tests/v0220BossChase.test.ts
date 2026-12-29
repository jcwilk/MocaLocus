import { describe, expect, it } from 'vitest';
import { feetOverlapObstacle } from '../src/combat.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';
import { ARENA, MAGMA_SLAM_RADIUS } from '../src/types.ts';

function slamReachable(boss: { x: number; y: number }, hero: { x: number; y: number }): boolean {
  return Math.hypot(boss.x - hero.x, boss.y + 28 - hero.y) <= MAGMA_SLAM_RADIUS + 4;
}

describe('v0.2.20 boss chase pathing', () => {
  it('boss behind obstacle keeps moving toward hero (QA landscape stall)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = false;
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.boss.x = 220;
    s.boss.y = 366;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.hero.x = 96;
    s.hero.y = 386;
    for (const c of s.companions) c.ko = true;
    s.imps.forEach((imp, i) => {
      imp.alive = true;
      imp.hp = imp.maxHp;
      imp.x = 150 + i * 40;
      imp.y = ARENA.groundY - 80;
    });

    let stillSince = -1;
    let maxStill = 0;
    let prevX = s.boss.x;
    let prevY = s.boss.y;
    for (let t = 0; t < 8 * 60; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      const moved = Math.hypot(s.boss.x - prevX, s.boss.y - prevY);
      prevX = s.boss.x;
      prevY = s.boss.y;
      const outOfSlam = !slamReachable(s.boss, s.hero);
      if (moved < 0.08 && outOfSlam) {
        if (stillSince < 0) stillSince = s.elapsed;
        maxStill = Math.max(maxStill, s.elapsed - stillSince);
      } else {
        stillSince = -1;
      }
    }
    expect(maxStill).toBeLessThan(2.05);
    expect(
      feetOverlapObstacle(s.boss.x, s.boss.y, s.boss.bodyR, s.obstacles),
    ).toBe(false);
  });

  it('embedded boss escapes overlap gradually while windup', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.state = 'windup';
    s.boss.windupTimer = 1.2;
    s.boss.windupTotal = 1.4;
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
    s.boss.x = 597;
    s.boss.y = 325;
    expect(feetOverlapObstacle(s.boss.x, s.boss.y, s.boss.bodyR, s.obstacles)).toBe(
      true,
    );
    let maxStep = 0;
    const x0 = s.boss.x;
    const y0 = s.boss.y;
    for (let t = 0; t < 30; t++) {
      const bx = s.boss.x;
      const by = s.boss.y;
      stepSimulation(s, 1 / 60, emptyInput());
      maxStep = Math.max(maxStep, Math.hypot(s.boss.x - bx, s.boss.y - by));
    }
    expect(maxStep).toBeLessThanOrEqual(7.01);
    expect(maxStep).toBeGreaterThan(0.5);
    expect(
      Math.hypot(s.boss.x - x0, s.boss.y - y0),
    ).toBeLessThan(28);
  });
});