import { feetOverlapObstacle } from './combat.ts';
import type { SimState } from './types.ts';

const SPAWN_GAP = 6;

interface SpawnRef {
  id: string;
  x: number;
  y: number;
  r: number;
  move?: (x: number, y: number) => void;
}

function tooClose(a: SpawnRef, b: SpawnRef): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + SPAWN_GAP;
}

/** Corridors: keep hero, allies, boss, enemies, leaders, followers and treasures apart at spawn. */
export function separateCorridorSpawns(state: SimState): void {
  const fixed: SpawnRef[] = [
    { id: 'hero', x: state.hero.x, y: state.hero.y, r: state.hero.bodyR },
    ...state.companions.map((c) => ({ id: c.id, x: c.x, y: c.y, r: c.bodyR })),
  ];
  if (state.boss.alive) fixed.push({ id: 'boss', x: state.boss.x, y: state.boss.y, r: state.boss.bodyR });
  const movable: SpawnRef[] = [];
  for (const imp of state.imps) {
    movable.push({
      id: imp.id,
      x: imp.x,
      y: imp.y,
      r: imp.bodyR,
      move: (x, y) => {
        imp.x = x;
        imp.y = y;
        imp.moveGoalPrevX = x;
        imp.moveGoalPrevY = y;
      },
    });
  }
  for (const tr of state.treasures ?? []) {
    movable.push({ id: 'treasure', x: tr.x, y: tr.y, r: 8, move: (x, y) => { tr.x = x; tr.y = y; } });
  }
  const placed: SpawnRef[] = [...fixed];
  for (const m of movable) {
    const clear = (x: number, y: number) =>
      !feetOverlapObstacle(x, y, m.r + 2, state.obstacles) &&
      !placed.some((q) => tooClose({ ...m, x, y }, q));
    if (!clear(m.x, m.y)) {
      let found = false;
      for (let ring = 1; ring <= 8 && !found; ring++) {
        const rad = ring * 12;
        for (let k = 0; k < 16 && !found; k++) {
          const ang = (k / 16) * Math.PI * 2;
          const x = m.x + Math.cos(ang) * rad;
          const y = m.y + Math.sin(ang) * rad;
          if (clear(x, y)) {
            m.x = x;
            m.y = y;
            m.move!(x, y);
            found = true;
          }
        }
      }
    }
    placed.push(m);
  }
}
