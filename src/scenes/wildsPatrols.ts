import type { Vec2 } from '../game/types.ts';
import { mulberry32 } from './wildsScene.ts';
import type { WildsMap } from './wildsScene.ts';

export interface EnemyPatrol {
  id: string;
  memberIds: string[];
  center: Vec2;
  waypoints: Vec2[];
  aggroRadius: number;
  clearingId: string;
}

const PATROL_SIZE = 3;
export const SPAWN_MIN_FROM_ARRIVAL = 16;
export const PATROL_MIN_FROM_ARRIVAL = 14;

export function distVec(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Push a point outward so it sits at least `minDist` from arrival. */
export function pushAwayFromArrival(pos: Vec2, arrival: Vec2, minDist: number): Vec2 {
  const d = distVec(pos, arrival);
  if (d >= minDist) return { ...pos };
  const angle = d > 0.01 ? Math.atan2(pos.y - arrival.y, pos.x - arrival.x) : Math.random() * Math.PI * 2;
  return {
    x: arrival.x + Math.cos(angle) * minDist,
    y: arrival.y + Math.sin(angle) * minDist,
  };
}

export function spawnWildsPatrols(
  map: WildsMap,
  seed: number,
  runNumber: number,
  arrival: Vec2,
): EnemyPatrol[] {
  const rng = mulberry32(seed ^ 0x51a710 ^ runNumber);
  const patrols: EnemyPatrol[] = [];
  let idx = 0;
  const arrivalCl = map.clearings.find((c) => c.id === map.arrivalId);
  for (const cl of map.clearings) {
    if (cl.id === map.arrivalId) continue;
    const patrolCount = 1 + Math.floor(rng() * 2);
    for (let p = 0; p < patrolCount; p++) {
      let center: Vec2 = { x: 0, y: 0 };
      for (let tryN = 0; tryN < 24; tryN++) {
        const angle = rng() * Math.PI * 2;
        const dist = cl.radius * (0.35 + rng() * 0.45);
        center = pushAwayFromArrival(
          {
            x: cl.center.x + Math.cos(angle) * dist,
            y: cl.center.y + Math.sin(angle) * dist * 0.7,
          },
          arrival,
          SPAWN_MIN_FROM_ARRIVAL,
        );
        if (distVec(center, arrival) >= SPAWN_MIN_FROM_ARRIVAL) break;
      }
      if (arrivalCl && distVec(center, arrivalCl.center) < SPAWN_MIN_FROM_ARRIVAL * 0.85) {
        continue;
      }
      const waypoints: Vec2[] = [];
      const wpN = 3;
      for (let w = 0; w < wpN; w++) {
        const a = (w / wpN) * Math.PI * 2 + rng() * 0.4;
        const r = 1.4 + rng() * 1.2;
        waypoints.push(
          pushAwayFromArrival(
            {
              x: center.x + Math.cos(a) * r,
              y: center.y + Math.sin(a) * r * 0.65,
            },
            arrival,
            SPAWN_MIN_FROM_ARRIVAL,
          ),
        );
      }
      const memberIds: string[] = [];
      for (let m = 0; m < PATROL_SIZE; m++) {
        memberIds.push(`patrol_${cl.id}_${p}_${m}`);
      }
      patrols.push({
        id: `patrol_${idx++}`,
        memberIds,
        center,
        waypoints,
        aggroRadius: 3.8 + rng() * 1.2,
        clearingId: cl.id,
      });
    }
  }
  return patrols;
}

/** Safe arrival pad — no aggro until the party leaves (DR-151). */
export const WILDS_SAFE_ARRIVAL_RADIUS = 3.5;

export function inWildsSafeArrival(pos: Vec2, arrival: Vec2): boolean {
  return distVec(pos, arrival) <= WILDS_SAFE_ARRIVAL_RADIUS;
}