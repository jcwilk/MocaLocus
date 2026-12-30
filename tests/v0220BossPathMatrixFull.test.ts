import { describe, expect, it } from 'vitest';
import { MAGMA_SLAM_RADIUS } from '../src/types.ts';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../src/sim.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';

function slamReachable(boss: { x: number; y: number }, hero: { x: number; y: number }): boolean {
  return Math.hypot(boss.x - hero.x, boss.y + 28 - hero.y) <= MAGMA_SLAM_RADIUS + 4;
}

function simulateBossRoute(
  setup: (s: ReturnType<typeof createInitialState>) => void,
  seconds = 12,
): { maxStill: number; reversals: number; slam: boolean } {
  const s = createInitialState();
  s.obstacles = [...LEGACY_ARENA_OBSTACLES];
  s.phase = 'playing';
  s.paused = false;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.nextWindupAt = 1e9;
  s.nextQuickSweepAt = 1e9;
  s.boss.nextClubComboAt = 1e9;
  s.bossAttackReadyAt = 0;
  s.boss.closeRangeHeroTimer = 0;
  setup(s);
  let stillSince = -1;
  let maxStill = 0;
  let reversals = 0;
  let prevDir: { x: number; y: number } | null = null;
  let px = s.boss.x;
  let py = s.boss.y;
  for (let t = 0; t < seconds * 60; t++) {
    stepSimulation(s, 1 / 60, emptyInput());
    const moved = Math.hypot(s.boss.x - px, s.boss.y - py);
    const outOfSlam = !slamReachable(s.boss, s.hero);
    if (moved < 0.08 && outOfSlam) {
      if (stillSince < 0) stillSince = s.elapsed;
      maxStill = Math.max(maxStill, s.elapsed - stillSince);
    } else {
      stillSince = -1;
    }
    if (moved > 0.12) {
      const dir = { x: (s.boss.x - px) / moved, y: (s.boss.y - py) / moved };
      if (prevDir && dir.x * prevDir.x + dir.y * prevDir.y < -0.6) reversals += 1;
      prevDir = dir;
    }
    px = s.boss.x;
    py = s.boss.y;
  }
  return { maxStill, reversals, slam: slamReachable(s.boss, s.hero) };
}

const BOSS_STARTS: { x: number; y: number }[] = [
  { x: 220, y: 366 },
  { x: 400, y: 360 },
  { x: 500, y: 220 },
  { x: 660, y: 220 },
  { x: 769, y: 374 },
  { x: 644, y: 305 },
  { x: 93.9, y: 321.2 },
];

function heroSpots(): { x: number; y: number; tag: string }[] {
  const spots: { x: number; y: number; tag: string }[] = [
    { x: 96, y: 386, tag: 'corner-bl' },
    { x: 906, y: 386, tag: 'corner-br' },
    { x: 906, y: 114, tag: 'corner-tr' },
    { x: 96, y: 180, tag: 'corner-tl' },
  ];
  for (let oi = 0; oi < LEGACY_ARENA_OBSTACLES.length; oi++) {
    const o = LEGACY_ARENA_OBSTACLES[oi]!;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const pad = 28;
    spots.push(
      { x: cx, y: o.y - pad, tag: `ob${oi}-n` },
      { x: cx, y: o.y + o.h + pad, tag: `ob${oi}-s` },
      { x: o.x - pad, y: cy, tag: `ob${oi}-w` },
      { x: o.x + o.w + pad, y: cy, tag: `ob${oi}-e` },
    );
  }
  return spots;
}

type Group = 'noImps' | 'imps' | 'agg' | 'spread' | 'hold';

function applyGroup(s: ReturnType<typeof createInitialState>, group: Group): void {
  if (group === 'noImps') {
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) {
      c.ko = true;
      c.hp = 0;
    }
    return;
  }
  if (group === 'imps') {
    for (const c of s.companions) {
      c.ko = true;
      c.hp = 0;
    }
    s.imps.forEach((imp, i) => {
      imp.alive = true;
      imp.hp = imp.maxHp;
      imp.x = (s.hero.x + s.boss.x) / 2 + i * 18;
      imp.y = (s.hero.y + s.boss.y) / 2 - i * 10;
    });
    return;
  }
  for (const imp of s.imps) imp.alive = false;
  const stance = group === 'agg' ? 'aggressive' : group === 'spread' ? 'spread' : 'hold';
  setPartyCompanionStance(s, stance);
  for (const c of s.companions) {
    c.alive = true;
    c.ko = false;
    c.hp = c.maxHp;
    c.x = s.hero.x + 35;
    c.y = s.hero.y + 20;
  }
}

describe('v0.2.20 boss pathing full matrix (headless)', () => {
  it(
    'no case stalls >2s outside slam range with >30 reversals in 12s',
    { timeout: 180_000 },
    () => {
      const failures: string[] = [];
      let cases = 0;
      let worstStill = 0;
      let worstReversals = 0;
      const groups: Group[] = ['noImps', 'imps'];
      for (const group of groups) {
        for (const boss of BOSS_STARTS) {
          for (const hero of heroSpots()) {
            cases += 1;
            const r = simulateBossRoute((s) => {
              s.boss.x = boss.x;
              s.boss.y = boss.y;
              s.hero.x = hero.x;
              s.hero.y = hero.y;
              applyGroup(s, group);
            });
            worstStill = Math.max(worstStill, r.maxStill);
            worstReversals = Math.max(worstReversals, r.reversals);
            if (r.maxStill > 2.05) {
              failures.push(
                `${group} boss(${boss.x},${boss.y}) hero(${hero.tag}) still=${r.maxStill.toFixed(2)}`,
              );
            }
            if (r.reversals > 30) {
              failures.push(
                `${group} boss(${boss.x},${boss.y}) hero(${hero.tag}) rev=${r.reversals}`,
              );
            }
          }
        }
      }
      const companionCases: { boss: typeof BOSS_STARTS[0]; hero: ReturnType<typeof heroSpots>[0]; group: Group }[] = [
        { boss: { x: 206, y: 374 }, hero: { x: 200, y: 250, tag: 'hold-above' }, group: 'hold' },
        { boss: { x: 744, y: 374 }, hero: { x: 720, y: 280, tag: 'hold-above2' }, group: 'hold' },
      ];
      for (const cc of companionCases) {
        cases += 1;
        const r = simulateBossRoute((s) => {
          s.boss.x = cc.boss.x;
          s.boss.y = cc.boss.y;
          s.hero.x = cc.hero.x;
          s.hero.y = cc.hero.y;
          applyGroup(s, cc.group);
        });
        worstStill = Math.max(worstStill, r.maxStill);
        worstReversals = Math.max(worstReversals, r.reversals);
        if (r.maxStill > 2.05) {
          failures.push(
            `${cc.group} boss(${cc.boss.x},${cc.boss.y}) hero(${cc.hero.tag}) still=${r.maxStill.toFixed(2)}`,
          );
        }
        if (r.reversals > 30) {
          failures.push(`${cc.group} ... rev=${r.reversals}`);
        }
      }
      if (failures.length) {
        // eslint-disable-next-line no-console
        console.info('matrix failures (first 20)', failures.slice(0, 20), {
          cases,
          worstStill,
          worstReversals,
        });
      }
      expect(failures, failures.join('\n')).toEqual([]);
    },
  );
});