import { seededUnit } from './combat.ts';
import { activeLevel } from './levels.ts';
import type { Imp } from './types.ts';

/**
 * v0.2.53 / DR-292: cosmetic enemy appearance variety.
 * Each enemy type has its own shape family and colour family; within a type, each enemy gets
 * seeded variations of proportions, shade and weapon. Visual only: no hitbox, stat or AI changes.
 */
export type EnemyLookKind = 'small' | 'soldier' | 'wand' | 'charger' | 'archer';

export interface EnemyLook {
  kind: EnemyLookKind;
  /** Shape within the family: small = hunched | blob | beast; soldier = spear | sword | axe; others = weapon name. */
  shape: string;
  weapon: string;
  body: string;
  dark: string;
  head: string;
  /** Proportion multipliers, about 0.86..1.14. */
  wide: number;
  tall: number;
  headScale: number;
  /** Extra feature index 0..2 (horns, shield, hood, crest...). */
  feature: number;
  key: string;
}

export function enemyLookKind(imp: Imp): EnemyLookKind {
  switch (imp.groupRole) {
    case 'leader':
    case 'follower':
      return 'soldier';
    case 'wand':
      return 'wand';
    case 'charger':
      return 'charger';
    case 'archer':
      return 'archer';
    default:
      return 'small';
  }
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PALETTES: Record<EnemyLookKind, { body: string; dark: string; head: string }[]> = {
  // Purple family (beasts/blobs).
  small: [
    { body: '#7a4a9a', dark: '#5a3080', head: '#9160b3' },
    { body: '#8a4f8e', dark: '#643268', head: '#a466a8' },
    { body: '#6b3f8f', dark: '#4c2a6c', head: '#8356a6' },
    { body: '#94497f', dark: '#6c315c', head: '#ab6296' },
  ],
  // Crimson/maroon family (humanoid soldiers).
  soldier: [
    { body: '#a33a3a', dark: '#6e2424', head: '#c25a52' },
    { body: '#8f3038', dark: '#5e1e24', head: '#b04a4a' },
    { body: '#b0463a', dark: '#78302a', head: '#cc6452' },
    { body: '#963444', dark: '#64202c', head: '#b44e5c' },
  ],
  // Teal-green family (wand creatures).
  wand: [
    { body: '#3f8f78', dark: '#2b6656', head: '#6fc2a6' },
    { body: '#3a8462', dark: '#275c44', head: '#66b892' },
    { body: '#4a9470', dark: '#336a50', head: '#78c4a0' },
    { body: '#358a80', dark: '#24625a', head: '#62bcb0' },
  ],
  // Rust/orange family (stocky brutes).
  charger: [
    { body: '#c4622d', dark: '#7e3a18', head: '#e08a4a' },
    { body: '#b8562a', dark: '#743216', head: '#d8803f' },
    { body: '#cc6e2c', dark: '#86441a', head: '#e6944c' },
    { body: '#b85a34', dark: '#76361e', head: '#d67e52' },
  ],
  // Khaki/mustard family (humanoid archers).
  archer: [
    { body: '#b9a24a', dark: '#7a6826', head: '#d8c47a' },
    { body: '#ad9a3e', dark: '#706020', head: '#ccba6a' },
    { body: '#c2a850', dark: '#826e2a', head: '#e0cc82' },
    { body: '#a89848', dark: '#6a5e24', head: '#c6b670' },
  ],
};

export const SMALL_ENEMY_SHADES: readonly string[] = PALETTES.small.flatMap((c) => [c.body, c.dark, c.head]);

const SHAPES: Record<EnemyLookKind, string[]> = {
  small: ['hunched', 'blob', 'beast'],
  soldier: ['spear', 'sword', 'axe'],
  wand: ['staff', 'rod', 'branch'],
  charger: ['blades', 'clubs', 'axes'],
  archer: ['longbow', 'shortbow', 'recurve'],
};

const cache = new Map<string, EnemyLook>();

export function enemyLook(imp: Imp, seed: number = activeLevel().seed ?? 1): EnemyLook {
  const kind = enemyLookKind(imp);
  const cacheKey = seed + '|' + imp.id + '|' + kind;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const base = (seed >>> 0) * 7919 + hashId(imp.id);
  const r = (k: number) => seededUnit((base % 1000003) + k * 101);
  const shapes = SHAPES[kind];
  const shape = shapes[Math.min(shapes.length - 1, Math.floor(r(1) * shapes.length))]!;
  const pal = PALETTES[kind][Math.min(3, Math.floor(r(2) * 4))]!;
  const look: EnemyLook = {
    kind,
    shape,
    weapon: shape,
    body: pal.body,
    dark: pal.dark,
    head: pal.head,
    wide: 0.86 + r(3) * 0.28,
    tall: 0.88 + r(4) * 0.26,
    headScale: 0.88 + r(5) * 0.26,
    feature: Math.floor(r(6) * 3),
    key: '',
  };
  look.key = [kind, shape, pal.body, look.wide.toFixed(2), look.tall.toFixed(2), look.headScale.toFixed(2), look.feature].join(':');
  if (cache.size > 2000) cache.clear();
  cache.set(cacheKey, look);
  return look;
}

/** True when a colour's hue sits in the ally/hero blue band (about 190..260 degrees) and is saturated. */
export function isAllyBlueHue(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const rr = ((n >> 16) & 255) / 255;
  const gg = ((n >> 8) & 255) / 255;
  const bb = (n & 255) / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  if (d < 0.08) return false;
  let h = 0;
  if (max === rr) h = ((gg - bb) / d) % 6;
  else if (max === gg) h = (bb - rr) / d + 2;
  else h = (rr - gg) / d + 4;
  h = (h * 60 + 360) % 360;
  return h >= 190 && h <= 260;
}

export function allEnemyPaletteColors(): string[] {
  return Object.values(PALETTES).flatMap((p) => p.flatMap((c) => [c.body, c.dark, c.head]));
}
