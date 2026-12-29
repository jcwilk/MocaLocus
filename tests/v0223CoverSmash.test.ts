import { describe, expect, it } from 'vitest';
import { bossWalkSpec, planArenaPath } from '../src/arenaPath.ts';
import { resolveBossQuickSweepHits } from '../src/bossQuickSweep.ts';
import { feetOverlapObstacle, trySlideMove } from '../src/combat.ts';
import { attackLineBlockedByObstacles } from '../src/obstacleCover.ts';
import {
  ARENA_OBSTACLES,
  COMBAT,
  MAGMA_SLAM_RADIUS,
  type Rect,
} from '../src/types.ts';
import { createInitialState, emptyInput, resolveMagmaBurst, stepSimulation } from '../src/sim.ts';

const TEST_WALL: Rect = { x: 420, y: 285, w: 14, h: 56 };

function slamFight(): ReturnType<typeof createInitialState> {
  const s = createInitialState();
  s.phase = 'playing';
  for (const imp of s.imps) imp.alive = false;
  s.boss.alive = true;
  s.boss.state = 'detonate';
  s.boss.x = 520;
  s.boss.y = 320;
  s.hero.alive = true;
  s.hero.shieldActive = 0;
  s.hero.iFrames = 0;
  s.obstacles = [TEST_WALL];
  s.rubble = [];
  return s;
}

describe('v0.2.23 cover and smashable obstacles', () => {
  it('slam and sweep skip covered hero; open hero takes slam damage', () => {
    const covered = slamFight();
    covered.hero.x = 390;
    covered.hero.y = 318;
    const hp0 = covered.hero.hp;
    resolveMagmaBurst(covered);
    expect(covered.hero.hp).toBe(hp0);
    expect(covered.rubble.length).toBeGreaterThan(0);

    const open = slamFight();
    open.obstacles = [];
    open.hero.x = 480;
    open.hero.y = 318;
    const hpOpen = open.hero.hp;
    resolveMagmaBurst(open);
    expect(open.hero.hp).toBeLessThan(hpOpen);

    const sweep = slamFight();
    sweep.boss.state = 'sweepStrike';
    sweep.boss.quickSweepDir = 'right';
    sweep.boss.quickSweepHitIds = new Set();
    sweep.hero.x = 390;
    sweep.hero.y = 318;
    const hpSweep = sweep.hero.hp;
    resolveBossQuickSweepHits(sweep);
    expect(sweep.hero.hp).toBe(hpSweep);
    expect(sweep.boss.quickSweepHitIds.has(sweep.hero.id)).toBe(false);

    const sweepOpen = slamFight();
    sweepOpen.obstacles = [];
    sweepOpen.boss.state = 'sweepStrike';
    sweepOpen.boss.quickSweepDir = 'right';
    sweepOpen.boss.quickSweepHitIds = new Set();
    sweepOpen.hero.x = 560;
    sweepOpen.hero.y = 318;
    const hpSweepOpen = sweepOpen.hero.hp;
    resolveBossQuickSweepHits(sweepOpen);
    expect(sweepOpen.hero.hp).toBeLessThan(hpSweepOpen);
  });

  it('slam cover uses boss feet; slam range stays at boss.y + 28 above a horizontal wall', () => {
    const ledge: Rect = { x: 440, y: 305, w: 100, h: 18 };
    const s = slamFight();
    s.obstacles = [ledge];
    s.boss.x = 490;
    s.boss.y = 285;
    s.hero.x = 590;
    s.hero.y = 290;
    const hpOpen = s.hero.hp;
    resolveMagmaBurst(s);
    expect(s.hero.hp).toBeLessThan(hpOpen);

    const below = slamFight();
    below.obstacles = [ledge];
    below.boss.x = 490;
    below.boss.y = 285;
    below.hero.x = 490;
    below.hero.y = 350;
    const hpBelow = below.hero.hp;
    resolveMagmaBurst(below);
    expect(below.hero.hp).toBe(hpBelow);
  });

  it('slam smashes wall then second slam damages; sweep and interrupted slam smash nothing extra', () => {
    expect(attackLineBlockedByObstacles(520, 320, 390, 318, [TEST_WALL])).toBe(true);

    const first = slamFight();
    first.hero.x = 390;
    first.hero.y = 318;
    resolveMagmaBurst(first);
    expect(first.obstacles).toHaveLength(0);
    expect(first.rubble).toHaveLength(1);

    const second = slamFight();
    second.obstacles = [];
    second.rubble = [...first.rubble];
    second.hero.x = 455;
    second.hero.y = 318;
    const hp2 = second.hero.hp;
    resolveMagmaBurst(second);
    expect(second.hero.hp).toBeLessThan(hp2);

    const sweepOnly = slamFight();
    const obsBefore = sweepOnly.obstacles.length;
    sweepOnly.boss.state = 'sweepStrike';
    sweepOnly.boss.quickSweepDir = 'left';
    sweepOnly.boss.quickSweepHitIds = new Set();
    resolveBossQuickSweepHits(sweepOnly);
    expect(sweepOnly.obstacles).toHaveLength(obsBefore);
    expect(sweepOnly.rubble).toHaveLength(0);

    const interrupted = createInitialState();
    interrupted.phase = 'playing';
    interrupted.boss.state = 'stagger';
    interrupted.obstacles = [...slamFight().obstacles];
    interrupted.rubble = [];
    const n0 = interrupted.obstacles.length;
    stepSimulation(interrupted, 1 / 60, emptyInput());
    expect(interrupted.obstacles).toHaveLength(n0);
    expect(interrupted.rubble).toHaveLength(0);
  });

  it('hero walks over rubble; boss path uses gap; new fight restores obstacles', () => {
    const wall: Rect = { x: 350, y: 260, w: 18, h: 80 };
    const spec = bossWalkSpec(COMBAT.bodyBoss);
    const blocked = planArenaPath(300, 300, 500, 300, [wall], spec);
    const clear = planArenaPath(300, 300, 500, 300, [], spec);

    const s = slamFight();
    s.obstacles = [wall];
    s.rubble = [];
    s.hero.x = 320;
    s.hero.y = 300;
    resolveMagmaBurst(s);
    expect(feetOverlapObstacle(s.hero.x, s.hero.y, s.hero.bodyR, s.rubble)).toBe(false);
    const moved = trySlideMove(s.hero.x, s.hero.y, 80, 0, s.hero.bodyR, s.obstacles, [], {
      minX: 40,
      maxX: 920,
      minY: 100,
      maxY: 400,
    }, 'hero');
    expect(moved.x).toBeGreaterThan(s.hero.x);

    const afterSmash = planArenaPath(300, 300, 500, 300, s.obstacles, spec);
    expect(afterSmash.length).toBeGreaterThan(0);
    expect(clear.length).toBeLessThanOrEqual(blocked.length + 2);

    const fresh = createInitialState();
    expect(fresh.obstacles).toEqual(ARENA_OBSTACLES);
    expect(fresh.rubble).toEqual([]);
  });

  it('slam still smashes when hero shields', () => {
    const s = slamFight();
    s.hero.shieldActive = 1;
    s.hero.x = 390;
    s.hero.y = 318;
    resolveMagmaBurst(s);
    expect(s.obstacles).toHaveLength(0);
    expect(s.stats.blocks).toBe(1);
  });
});