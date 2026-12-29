import { describe, expect, it } from 'vitest';
import { companionOverlapsBossBody } from '../src/companions.ts';
import { MAGMA_SLAM_RADIUS } from '../src/types.ts';
import { createInitialState, emptyInput, setPartyCompanionStance, stepSimulation } from '../src/sim.ts';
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

describe('v0.2.20 boss grid pathing matrix (headless)', () => {
  it('exact landscape stall: (220,366) → hero (96,386)', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 220;
      s.boss.y = 366;
      s.hero.x = 96;
      s.hero.y = 386;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
      s.imps.forEach((imp, i) => {
        imp.alive = true;
        imp.x = 150 + i * 40;
        imp.y = 360 - i * 8;
      });
    });
    expect(r.maxStill).toBeLessThan(2.05);
    expect(r.reversals).toBeLessThan(30);
  });

  it('(769,374) → (744,260) without imps', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 769;
      s.boss.y = 374;
      s.hero.x = 744;
      s.hero.y = 260;
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
    });
    expect(r.maxStill).toBeLessThan(2.5);
    expect(r.reversals).toBeLessThan(30);
  });

  it('Hold companion block: boss (206,374) hero above (180,300) obstacle', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 206;
      s.boss.y = 374;
      s.hero.x = 200;
      s.hero.y = 250;
      setPartyCompanionStance(s, 'hold');
      s.companions[0]!.x = 240;
      s.companions[0]!.y = 340;
      s.companions[0]!.alive = true;
      s.companions[0]!.ko = false;
      for (const imp of s.imps) imp.alive = false;
    });
    expect(r.maxStill).toBeLessThan(5.5);
  });

  it('(644,305) → (788,305) behind center obstacle', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 644;
      s.boss.y = 305;
      s.hero.x = 788;
      s.hero.y = 305;
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
    });
    expect(r.maxStill).toBeLessThan(2.5);
    expect(r.reversals).toBeLessThan(30);
  });

  it('(93.9,321.2) → top-right hero (906,114)', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 93.9;
      s.boss.y = 321.2;
      s.hero.x = 906;
      s.hero.y = 114;
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
    }, 14);
    expect(r.maxStill).toBeLessThan(2.5);
    expect(r.reversals).toBeLessThan(30);
  });

  it('Hold at (744,374) hero above obstacle', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 744;
      s.boss.y = 374;
      s.hero.x = 720;
      s.hero.y = 280;
      setPartyCompanionStance(s, 'hold');
      for (const imp of s.imps) imp.alive = false;
    });
    expect(r.maxStill).toBeLessThan(2.5);
  });

  it('(660,220) → bottom-right hero (906,386)', () => {
    const r = simulateBossRoute((s) => {
      s.boss.x = 660;
      s.boss.y = 220;
      s.hero.x = 906;
      s.hero.y = 386;
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
    });
    expect(r.maxStill).toBeLessThan(2.5);
    expect(r.slam || r.maxStill < 1).toBe(true);
  });

  it('Hold companion in boss lane: not shoved > ~3 units/frame while overlapping', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.nextWindupAt = 1e9;
    s.nextQuickSweepAt = 1e9;
    for (const imp of s.imps) imp.alive = false;
    s.paused = true;
    setPartyCompanionStance(s, 'hold');
    s.paused = false;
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
      c.ko = false;
      c.hp = c.maxHp;
      c.targetId = null;
    });
    const prev = s.companions.map((c) => ({ x: c.x, y: c.y }));
    let maxStepWhileOverlap = 0;
    for (let t = 0; t < 8 * 60; t++) {
      stepSimulation(s, 1 / 60, emptyInput());
      for (let i = 0; i < s.companions.length; i++) {
        const c = s.companions[i]!;
        const step = Math.hypot(c.x - prev[i]!.x, c.y - prev[i]!.y);
        if (companionOverlapsBossBody(c, s.boss)) {
          maxStepWhileOverlap = Math.max(maxStepWhileOverlap, step);
        }
        prev[i] = { x: c.x, y: c.y };
      }
    }
    expect(maxStepWhileOverlap).toBeLessThan(3.05);
  });
});