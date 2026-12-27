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

export function spawnWildsPatrols(map: WildsMap, seed: number, runNumber: number): EnemyPatrol[] {
  const rng = mulberry32(seed ^ 0x51a710 ^ runNumber);
  const patrols: EnemyPatrol[] = [];
  let idx = 0;
  for (const cl of map.clearings) {
    if (cl.id === map.arrivalId) continue;
    const patrolCount = 1 + Math.floor(rng() * 2);
    for (let p = 0; p < patrolCount; p++) {
      const angle = rng() * Math.PI * 2;
      const dist = cl.radius * (0.35 + rng() * 0.45);
      const center: Vec2 = {
        x: cl.center.x + Math.cos(angle) * dist,
        y: cl.center.y + Math.sin(angle) * dist * 0.7,
      };
      const waypoints: Vec2[] = [];
      const wpN = 3;
      for (let w = 0; w < wpN; w++) {
        const a = (w / wpN) * Math.PI * 2 + rng() * 0.4;
        const r = 1.4 + rng() * 1.2;
        waypoints.push({
          x: center.x + Math.cos(a) * r,
          y: center.y + Math.sin(a) * r * 0.65,
        });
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
export const WILDS_SAFE_ARRIVAL_RADIUS = 3.4;

export function inWildsSafeArrival(pos: Vec2, arrival: Vec2): boolean {
  return Math.hypot(pos.x - arrival.x, pos.y - arrival.y) < WILDS_SAFE_ARRIVAL_RADIUS;
}