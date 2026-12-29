import { describe, expect, it } from 'vitest';
import {
  feetOverlapObstacle,
  nudgeFeetOutOfObstacles,
  pushFeetFromFacingClipped,
} from '../src/combat.ts';
import { ARENA, ARENA_OBSTACLES, COMBAT, type Facing4 } from '../src/types.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';

const bounds = {
  minX: ARENA.pad,
  maxX: ARENA.w - ARENA.pad,
  minY: ARENA.pad + 60,
  maxY: ARENA.groundY,
};

const facings: Facing4[] = ['left', 'right', 'up', 'down'];

describe('v0.2.19 clipped knockback and obstacle escape', () => {
  it('boss at QA stuck position can be nudged free and take damage after clipped push', () => {
    const s = createInitialState();
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.boss.hp = 400;
    s.boss.x = 597;
    s.boss.y = 325;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = 520;
    s.hero.y = 325;
    s.hero.facing = 'left';
    s.hero.recharge = s.hero.rechargeMax;

    expect(feetOverlapObstacle(s.boss.x, s.boss.y, s.boss.bodyR, s.obstacles)).toBe(true);
    nudgeFeetOutOfObstacles(s.boss, s.obstacles, bounds);
    expect(feetOverlapObstacle(s.boss.x, s.boss.y, s.boss.bodyR, s.obstacles)).toBe(false);

    s.hero.x = s.boss.x - 28;
    s.hero.y = s.boss.y;
    s.hero.facing = 'right';
    let hits = 0;
    for (let round = 0; round < 8 && s.boss.hp > 0; round++) {
      s.hero.recharge = s.hero.rechargeMax;
      for (let i = 0; i < 80; i++) {
        stepSimulation(s, 1 / 60, { ...emptyInput(), attack: i === 0 });
        if (!s.hero.swingActive && i > 20) break;
      }
      if (s.boss.hp < 400) hits += 1;
    }
    expect(hits).toBeGreaterThan(0);
  });

  it('full chop knockback from four directions never leaves boss inside an obstacle', () => {
    for (const o of LEGACY_ARENA_OBSTACLES) {
      for (const facing of facings) {
        const s = createInitialState();
        s.obstacles = [...LEGACY_ARENA_OBSTACLES];
        const boss = s.boss;
        boss.alive = true;
        boss.x = o.x + o.w / 2;
        boss.y = o.y + o.h / 2;
        pushFeetFromFacingClipped(
          boss,
          facing,
          48,
          s.obstacles,
          [],
          bounds,
        );
        expect(
          feetOverlapObstacle(boss.x, boss.y, boss.bodyR, s.obstacles),
          `${facing} push near obstacle ${o.x},${o.y}`,
        ).toBe(false);
      }
    }
  });

  it('full chop knockback from four directions never leaves imps inside an obstacle', () => {
    for (const o of LEGACY_ARENA_OBSTACLES) {
      for (const facing of facings) {
        const imp = {
          id: 't-imp',
          x: o.x + o.w / 2,
          y: o.y + o.h / 2,
          bodyR: COMBAT.bodyImp,
        };
        pushFeetFromFacingClipped(imp, facing, 40, LEGACY_ARENA_OBSTACLES, [], bounds);
        expect(feetOverlapObstacle(imp.x, imp.y, imp.bodyR, LEGACY_ARENA_OBSTACLES)).toBe(false);
      }
    }
  });
});