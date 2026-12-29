import { describe, expect, it } from 'vitest';
import { bossWalkSpec, PATH_CELL, planArenaPath } from '../src/arenaPath.ts';
import { feetOverlapObstacle } from '../src/combat.ts';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';
import {
  ARENA,
  ARENA_OBSTACLES,
  COMBAT,
  MAGMA_SLAM_RADIUS,
  type Rect,
} from '../src/types.ts';

function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

function bossWalkableComponentCount(obstacles: Rect[]): number {
  const spec = bossWalkSpec(COMBAT.bodyBoss);
  const b = spec.bounds;
  const r = spec.bodyR;
  const cols = Math.max(1, Math.ceil((b.maxX - b.minX) / PATH_CELL));
  const rows = Math.max(1, Math.ceil((b.maxY - b.minY) / PATH_CELL));
  const walkable: boolean[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = b.minX + (col + 0.5) * PATH_CELL;
      const y = b.minY + (row + 0.5) * PATH_CELL;
      let ok =
        x - r >= b.minX && x + r <= b.maxX && y - r >= b.minY && y + r <= b.maxY;
      if (ok) {
        for (const o of obstacles) {
          if (circleRectOverlap(x, y, r, o)) {
            ok = false;
            break;
          }
        }
      }
      walkable.push(ok);
    }
  }
  const seen = new Uint8Array(walkable.length);
  let components = 0;
  const q: number[] = [];
  const idx = (c: number, row: number) => row * cols + c;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = idx(col, row);
      if (!walkable[i] || seen[i]) continue;
      components += 1;
      q.length = 0;
      q.push(i);
      seen[i] = 1;
      while (q.length) {
        const cur = q.pop()!;
        const c = cur % cols;
        const r0 = (cur - c) / cols;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nc = c + dc;
          const nr = r0 + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const ni = idx(nc, nr);
          if (!walkable[ni] || seen[ni]) continue;
          seen[ni] = 1;
          q.push(ni);
        }
      }
    }
  }
  return components;
}

function slamReachable(boss: { x: number; y: number }, hero: { x: number; y: number }): boolean {
  return Math.hypot(boss.x - hero.x, boss.y + 28 - hero.y) <= MAGMA_SLAM_RADIUS + 4;
}

describe('v0.2.22 obstacle layout', () => {
  const bossSpawn = { x: ARENA.w * 0.5, y: ARENA.groundY - 92 };
  const cornerPockets = [
    { x: 220, y: 220, tag: 'left' },
    { x: 742, y: 220, tag: 'right' },
  ] as const;

  it('spawn feet clear; boss walkable area is one component; boss reaches slam at corner pockets', () => {
    const s = createInitialState();
    expect(s.obstacles).toEqual(ARENA_OBSTACLES);

    expect(feetOverlapObstacle(s.hero.x, s.hero.y, s.hero.bodyR, s.obstacles)).toBe(false);
    expect(feetOverlapObstacle(s.boss.x, s.boss.y, s.boss.bodyR, s.obstacles)).toBe(false);
    for (const imp of s.imps) {
      expect(feetOverlapObstacle(imp.x, imp.y, imp.bodyR, s.obstacles), imp.id).toBe(false);
    }

    expect(bossWalkableComponentCount(s.obstacles)).toBe(1);

    for (const pocket of cornerPockets) {
      const path = planArenaPath(
        bossSpawn.x,
        bossSpawn.y,
        pocket.x,
        pocket.y + 16,
        s.obstacles,
        bossWalkSpec(COMBAT.bodyBoss),
      );
      expect(path.length, `path to ${pocket.tag}`).toBeGreaterThan(0);

      const sim = createInitialState();
      sim.phase = 'playing';
      sim.boss.alive = true;
      sim.boss.state = 'chase';
      sim.boss.x = bossSpawn.x;
      sim.boss.y = bossSpawn.y;
      sim.hero.x = pocket.x;
      sim.hero.y = pocket.y;
      sim.nextWindupAt = 1e9;
      sim.nextQuickSweepAt = 1e9;
      for (const imp of sim.imps) imp.alive = false;
      for (const c of sim.companions) c.ko = true;

      for (let t = 0; t < 22 * 60 && !slamReachable(sim.boss, sim.hero); t++) {
        stepSimulation(sim, 1 / 60, emptyInput());
      }
      expect(slamReachable(sim.boss, sim.hero), `slam at ${pocket.tag}`).toBe(true);
    }
  });
});