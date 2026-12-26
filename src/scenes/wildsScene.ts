import type { Vec2 } from '../game/types.ts';

export interface Clearing {
  id: string;
  center: Vec2;
  radius: number;
  hasMiniboss: boolean;
  loot: number;
  secret: boolean;
}

export interface WildsMap {
  clearings: Clearing[];
  paths: { from: string; to: string }[];
}

export function generateWildsMap(seed: number): WildsMap {
  const rng = mulberry32(seed);
  const clearings: Clearing[] = [
    { id: 'c0', center: { x: 8, y: 8 }, radius: 4, hasMiniboss: false, loot: 3, secret: false },
    { id: 'c1', center: { x: 18, y: 6 }, radius: 3.5, hasMiniboss: true, loot: 5, secret: rng() > 0.5 },
    { id: 'c2', center: { x: 22, y: 16 }, radius: 4, hasMiniboss: false, loot: 4, secret: true },
    { id: 'c3', center: { x: 10, y: 18 }, radius: 3, hasMiniboss: false, loot: 2, secret: false },
    { id: 'c4', center: { x: 16, y: 12 }, radius: 3.5, hasMiniboss: true, loot: 6, secret: rng() > 0.6 },
  ];
  return {
    clearings,
    paths: [
      { from: 'c0', to: 'c1' },
      { from: 'c1', to: 'c4' },
      { from: 'c4', to: 'c2' },
      { from: 'c0', to: 'c3' },
      { from: 'c3', to: 'c2' },
    ],
  };
}

export function wildsGroundColor(gx: number, gy: number, t: number): string {
  const n = Math.sin(gx * 0.4 + t) * Math.cos(gy * 0.35);
  if (n > 0.3) return '#3d2860';
  if (n > 0) return '#2a4a38';
  return '#1e3048';
}

function mulberry32(a: number): () => number {
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}