import { describe, expect, it } from 'vitest';
import { floorConnected, generateCorridor } from '../src/levelGen/generate.ts';
import { CORRIDOR_GEN_PARAMS } from '../src/levelGen/params.ts';
import { buildCorridorLevel } from '../src/levels.ts';
import { createInitialState } from '../src/sim.ts';

const p = CORRIDOR_GEN_PARAMS;
const seeds = Array.from({ length: 50 }, (_, i) => i + 1);

function isFloor(map: string[], x: number, y: number): boolean {
  const col = Math.floor(x / p.cellSize);
  const row = Math.floor(y / p.cellSize);
  return map[row]?.[col] === '.';
}

describe('random corridor generator', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    expect(generateCorridor(42).map).toEqual(generateCorridor(42).map);
    const layouts = new Set(seeds.map((s) => generateCorridor(s).map.join('')));
    expect(layouts.size).toBeGreaterThan(40);
  });

  it('meets connectivity, loop, chokepoint, boss and spawn rules for 50 seeds', () => {
    for (const seed of seeds) {
      const g = generateCorridor(seed);
      expect(floorConnected(g.map), 'seed ' + seed + ' connected').toBe(true);
      expect(g.loops, 'seed ' + seed + ' loops').toBeGreaterThanOrEqual(p.loopCount);
      expect(g.chokepoints, 'seed ' + seed + ' chokepoints').toBeGreaterThanOrEqual(p.chokepointCount);
      expect(g.rooms.length).toBeGreaterThanOrEqual(p.roomCount[0]);
      expect(g.bossRoom).not.toBe(g.startRoom);
      expect(g.bossDepthPercentile).toBeGreaterThanOrEqual(p.bossDepthBand[0] - 1e-9);
      expect(g.bossDepthPercentile).toBeLessThanOrEqual(p.bossDepthBand[1] + 1e-9);
      expect(g.treasureRooms.length).toBeGreaterThanOrEqual(p.treasureCount[0]);
      expect(g.treasureRooms.length).toBeLessThanOrEqual(p.treasureCount[1]);
      expect(g.treasureRooms).not.toContain(g.startRoom);
      for (const r of g.enemyRooms) expect(g.roomSteps[r]).toBeGreaterThanOrEqual(p.enemyMinRoomSteps);

      const level = buildCorridorLevel(seed);
      const spots = [level.heroSpawn, ...level.companionSpawns, ...level.impSpawns];
      for (const s of spots) expect(isFloor(g.map, s.x, s.y), 'seed ' + seed + ' spawn on floor').toBe(true);
      for (const t of g.treasureSpots) expect(isFloor(g.map, (t.x + 0.5) * p.cellSize, (t.y + 0.5) * p.cellSize)).toBe(true);

      const state = createInitialState('corridors', seed);
      expect(state.levelSeed).toBe(seed);
      expect(state.imps.length).toBe(p.enemyClusters * p.enemiesPerCluster);
      expect(state.boss.alive).toBe(true);
    }
  });

  it('uses chokepoint and normal corridor widths from the params', () => {
    for (const seed of seeds) {
      for (const e of generateCorridor(seed).edges) {
        if (e.chokepoint) expect(e.width).toBe(p.chokepointWidth);
        else {
          const narrow = e.width >= p.corridorWidth[0] && e.width <= p.corridorWidth[1];
          const wide = e.width >= p.wideCorridorWidth[0] && e.width <= p.wideCorridorWidth[1];
          expect(narrow || wide, 'seed ' + seed + ' width ' + e.width).toBe(true);
        }
      }
    }
  });

  it('keeps most corridors on the narrow end (DR-268)', () => {
    let all = 0;
    let narrow = 0;
    for (const seed of seeds) {
      for (const e of generateCorridor(seed).edges) {
        all++;
        if (e.width * p.cellSize <= 60) narrow++;
      }
    }
    expect(all).toBeGreaterThan(0);
    expect(narrow / all).toBeGreaterThanOrEqual(0.7);
  });
});
