import type { Vec2 } from '../game/types.ts';

export type WildsObjectiveKind = 'beacon' | 'relic' | 'guardian';

export interface Clearing {
  id: string;
  center: Vec2;
  radius: number;
  hasMiniboss: boolean;
  loot: number;
  secret: boolean;
  role: 'arrival' | 'objective' | 'normal';
}

export interface WildsMap {
  clearings: Clearing[];
  paths: { from: string; to: string }[];
  arrivalId: string;
  objectiveId: string;
  objectiveKind: WildsObjectiveKind;
  seed: number;
  runNumber: number;
}

export const OBJECTIVE_KINDS: WildsObjectiveKind[] = ['beacon', 'relic', 'guardian'];

/** Cycles beacon → relic → guardian on consecutive run numbers (1-based). */
export function objectiveKindForRun(runNumber: number, _seed = 0): WildsObjectiveKind {
  const idx =
    (((runNumber - 1) % OBJECTIVE_KINDS.length) + OBJECTIVE_KINDS.length) %
    OBJECTIVE_KINDS.length;
  return OBJECTIVE_KINDS[idx]!;
}

export function objectiveLabel(kind: WildsObjectiveKind): string {
  switch (kind) {
    case 'beacon':
      return 'Reach the Marked Clearing';
    case 'relic':
      return 'Recover the Lost Relic';
    case 'guardian':
      return 'Defeat the Clearing Guardian';
  }
}

export function nextWildsSeed(current: number): number {
  return (current * 1664525 + 1013904223) >>> 0;
}

export function mulberry32(a: number): () => number {
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function buildMstPaths(
  clearings: Clearing[],
  rng: () => number,
): { from: string; to: string }[] {
  if (clearings.length < 2) return [];
  const inTree = new Set<string>([clearings[0]!.id]);
  const paths: { from: string; to: string }[] = [];
  while (inTree.size < clearings.length) {
    let best: { from: string; to: string; d: number } | null = null;
    for (const a of clearings) {
      if (!inTree.has(a.id)) continue;
      for (const b of clearings) {
        if (inTree.has(b.id)) continue;
        const d = dist(a.center, b.center) + rng() * 0.01;
        if (!best || d < best.d) best = { from: a.id, to: b.id, d };
      }
    }
    if (!best) break;
    paths.push({ from: best.from, to: best.to });
    inTree.add(best.to);
  }
  // Optional braid for variety
  if (rng() > 0.45 && clearings.length > 3) {
    const a = clearings[Math.floor(rng() * clearings.length)]!;
    const b = clearings[Math.floor(rng() * clearings.length)]!;
    if (a.id !== b.id && dist(a.center, b.center) < 14) {
      const key = `${a.id}-${b.id}`;
      const rev = `${b.id}-${a.id}`;
      if (!paths.some((p) => `${p.from}-${p.to}` === key || `${p.from}-${p.to}` === rev)) {
        paths.push({ from: a.id, to: b.id });
      }
    }
  }
  return paths;
}

export function generateWildsMap(seed: number, runNumber = 1): WildsMap {
  const rng = mulberry32(seed ^ (runNumber * 0x9e3779b9));
  const count = 5 + Math.floor(rng() * 3);
  const clearings: Clearing[] = [];
  const minSep = 5.5;
  const bounds = { minX: 4, maxX: 26, minY: 4, maxY: 22 };

  const arrivalCenter: Vec2 = {
    x: 7 + rng() * 3,
    y: 7 + rng() * 3,
  };

  for (let i = 0; i < count; i++) {
    let center: Vec2 = { x: 0, y: 0 };
    let tries = 0;
    do {
      if (i === 0) {
        center = { ...arrivalCenter };
      } else {
        center = {
          x: bounds.minX + rng() * (bounds.maxX - bounds.minX),
          y: bounds.minY + rng() * (bounds.maxY - bounds.minY),
        };
      }
      tries++;
    } while (
      i > 0 &&
      tries < 40 &&
      clearings.some((c) => dist(c.center, center) < minSep)
    );
    clearings.push({
      id: `c${i}`,
      center,
      radius: 2.8 + rng() * 1.4,
      hasMiniboss: false,
      loot: 2 + Math.floor(rng() * 5),
      secret: rng() > 0.62,
      role: i === 0 ? 'arrival' : 'normal',
    });
  }

  let objectiveIdx = 1;
  let bestD = -1;
  for (let i = 1; i < clearings.length; i++) {
    const d = dist(clearings[0]!.center, clearings[i]!.center);
    if (d > bestD) {
      bestD = d;
      objectiveIdx = i;
    }
  }

  const objectiveKind = objectiveKindForRun(runNumber, seed);
  const objective = clearings[objectiveIdx]!;
  objective.role = 'objective';
  objective.hasMiniboss = objectiveKind === 'guardian';

  for (const c of clearings) {
    if (c.role === 'normal' && rng() > 0.55) {
      c.hasMiniboss = rng() > 0.72;
    }
  }

  const paths = buildMstPaths(clearings, rng);

  return {
    clearings,
    paths,
    arrivalId: clearings[0]!.id,
    objectiveId: objective.id,
    objectiveKind,
    seed,
    runNumber,
  };
}

export function wildsGroundColor(gx: number, gy: number, t: number): string {
  const n = Math.sin(gx * 0.4 + t) * Math.cos(gy * 0.35);
  if (n > 0.3) return '#3d2860';
  if (n > 0) return '#2a4a38';
  return '#1e3048';
}

export function mapSignature(map: WildsMap): string {
  return map.clearings.map((c) => `${c.id}:${c.center.x.toFixed(1)},${c.center.y.toFixed(1)}`).join('|');
}