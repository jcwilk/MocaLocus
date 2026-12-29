import {
  MAGMA_SLAM_RADIUS,
  type Companion,
  type CompanionStance,
  type Rect,
  type SimState,
  type Vec2,
} from './types.ts';
import { bodyHurtboxRect, damageWithArmorBreak, trySlideMove, type MoveBounds } from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyBossHitFeel, applyImpHitFeel } from './hitFeel.ts';
import { bossDrawnBodyRects, rectsOverlap as geomRectsOverlap } from './poseGeometry.ts';
import { BODY_HURTBOXES, type Boss } from './types.ts';

export const COMPANION_STRIKE = {
  windupEnd: 4,
  activeEnd: 8,
  total: 14,
} as const;

export const COMPANION_MELEE_RANGE = 48;
export const COMPANION_HOLD_HERO_MELEE = 40;
export const SPREAD_MIN_HERO_DIST = 72;
export const SPREAD_MIN_PEER_DIST = 48;

export function companionBodyAnchorY(feetY: number): number {
  return feetY - 14;
}

export function isCompanionActionBusy(c: Companion): boolean {
  return (
    c.swingActive ||
    (c.hitReactionTimer > 0 &&
      (c.hitReaction === 'knockback' || c.hitReaction === 'knockdown'))
  );
}

export function companionStrikeDamage(role: Companion['role']): number {
  return role === 'front' ? 4 : role === 'flank' ? 3 : 2;
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function bossDangerRadius(boss: Boss): number {
  if (!boss.alive) return 0;
  if (boss.state === 'detonate') return MAGMA_SLAM_RADIUS;
  if (boss.state === 'windup') {
    return MAGMA_SLAM_RADIUS * (0.42 + boss.ringProgress * 0.58);
  }
  return 0;
}

export function isInBossDanger(boss: Boss, x: number, y: number): boolean {
  const r = bossDangerRadius(boss);
  if (r <= 0) return false;
  const cx = boss.x;
  const cy = boss.y + 28;
  return dist({ x, y }, { x: cx, y: cy }) <= r;
}

type EnemyRef = { id: string; x: number; y: number; alive: boolean; armorBreakTimer: number };

function livingEnemies(state: SimState): EnemyRef[] {
  const out: EnemyRef[] = [];
  if (state.boss.alive) {
    out.push({
      id: state.boss.id,
      x: state.boss.x,
      y: state.boss.y,
      alive: true,
      armorBreakTimer: state.boss.armorBreakTimer,
    });
  }
  for (const imp of state.imps) {
    if (imp.alive) {
      out.push({
        id: imp.id,
        x: imp.x,
        y: imp.y,
        alive: true,
        armorBreakTimer: imp.armorBreakTimer,
      });
    }
  }
  return out;
}

/** Pick attack target; aggressive prefers Armor-Broken enemies. */
export function pickCompanionTarget(
  state: SimState,
  comp: Companion,
  stance: CompanionStance,
): string | null {
  const enemies = livingEnemies(state);
  if (enemies.length === 0) return null;

  if (stance === 'hold') {
    const hero = state.hero;
    const nearHero = enemies.filter((e) => dist(e, hero) <= COMPANION_HOLD_HERO_MELEE);
    if (nearHero.length === 0) return null;
    const ab = nearHero.filter((e) => e.armorBreakTimer > 0);
    const pool = ab.length > 0 ? ab : nearHero;
    pool.sort((a, b) => dist(comp, a) - dist(comp, b));
    return pool[0]!.id;
  }

  const bossEnemy = enemies.find((e) => e.id === state.boss.id);
  if (
    bossEnemy &&
    comp.role === 'back' &&
    !state.hero.swingActive &&
    stance === 'aggressive'
  ) {
    return bossEnemy.id;
  }

  const broken = enemies.filter((e) => e.armorBreakTimer > 0);
  const pool = broken.length > 0 ? broken : enemies;
  pool.sort((a, b) => dist(comp, a) - dist(comp, b));
  return pool[0]!.id;
}

export function enemyById(state: SimState, id: string | null): EnemyRef | null {
  if (!id) return null;
  if (state.boss.id === id && state.boss.alive) {
    return {
      id: state.boss.id,
      x: state.boss.x,
      y: state.boss.y,
      alive: true,
      armorBreakTimer: state.boss.armorBreakTimer,
    };
  }
  const imp = state.imps.find((i) => i.id === id && i.alive);
  if (imp) {
    return {
      id: imp.id,
      x: imp.x,
      y: imp.y,
      alive: true,
      armorBreakTimer: imp.armorBreakTimer,
    };
  }
  return null;
}

export function bossDrawnBodyRadius(boss: Boss): number {
  let radius = 0;
  for (const r of bossDrawnBodyRects(boss)) {
    for (const px of [r.x, r.x + r.w]) {
      for (const py of [r.y, r.y + r.h]) {
        radius = Math.max(radius, Math.hypot(px - boss.x, py - boss.y));
      }
    }
  }
  return radius + 4;
}

export function companionOverlapsBossBody(comp: Companion, boss: Boss): boolean {
  if (!boss.alive) return false;
  const pad = comp.bodyR + 1;
  const feet = { x: comp.x, y: comp.y, w: pad * 2, h: pad * 2 };
  feet.x -= pad;
  feet.y -= pad;
  return bossDrawnBodyRects(boss).some((r) => geomRectsOverlap(feet, r));
}

/** Feet circle inside drawn boss body (no companion padding). */
export function companionFeetInsideBossDrawnBody(comp: Companion, boss: Boss): boolean {
  if (!boss.alive) return false;
  const r = comp.bodyR;
  for (const rect of bossDrawnBodyRects(boss)) {
    const nx = Math.max(rect.x, Math.min(comp.x, rect.x + rect.w));
    const ny = Math.max(rect.y, Math.min(comp.y, rect.y + rect.h));
    const dx = comp.x - nx;
    const dy = comp.y - ny;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

/** Push a melee stand point just outside the boss outline while staying on the same bearing. */
export function nudgeMeleeStandOutsideBossOutline(
  px: number,
  py: number,
  comp: Companion,
  boss: Boss,
): { x: number; y: number } {
  if (!boss.alive) return { x: px, y: py };
  const probe = { ...comp, x: px, y: py };
  if (!companionFeetInsideBossDrawnBody(probe, boss)) return { x: px, y: py };
  const cx = boss.x;
  const cy = boss.y + 28;
  let x = px;
  let y = py;
  for (let i = 0; i < 24; i++) {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy) || 1;
    x += (dx / d) * 1.15;
    y += (dy / d) * 1.15;
    if (!companionFeetInsideBossDrawnBody({ ...comp, x, y }, boss)) return { x, y };
  }
  return { x: px, y: py };
}

const EASE_OUT_OF_BOSS_MAX = 1.5;

/**
 * When the boss is not walking, ease a companion out of his drawn body (≤1.5 u/frame).
 * Boss chase overlap is allowed; this is only for when he stops on top of someone.
 */
export function easeCompanionOutOfBossBodyWhenBossIdle(
  comp: Companion,
  boss: Boss,
  obstacles: Rect[],
  bounds: MoveBounds,
): void {
  if (
    !boss.alive ||
    comp.ko ||
    comp.stance === 'hold' ||
    comp.swingActive ||
    !companionFeetInsideBossDrawnBody(comp, boss)
  ) {
    return;
  }

  let bestPushX = 0;
  let bestPushY = 0;
  let bestDepth = 0;
  for (const r of bossDrawnBodyRects(boss)) {
    const cx = Math.max(r.x, Math.min(comp.x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(comp.y, r.y + r.h));
    const dx = comp.x - cx;
    const dy = comp.y - cy;
    const d = Math.hypot(dx, dy) || 0.001;
    const need = comp.bodyR + 2;
    if (d < need) {
      const depth = need - d;
      if (depth > bestDepth) {
        bestDepth = depth;
        bestPushX = (dx / d) * depth;
        bestPushY = (dy / d) * depth;
      }
    }
  }
  if (bestDepth < 0.01) {
    const dx = comp.x - boss.x;
    const dy = comp.y - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    bestPushX = (dx / d) * EASE_OUT_OF_BOSS_MAX;
    bestPushY = (dy / d) * EASE_OUT_OF_BOSS_MAX;
  } else {
    const mag = Math.hypot(bestPushX, bestPushY);
    if (mag > EASE_OUT_OF_BOSS_MAX) {
      const s = EASE_OUT_OF_BOSS_MAX / mag;
      bestPushX *= s;
      bestPushY *= s;
    }
  }

  const landed = trySlideMove(
    comp.x,
    comp.y,
    bestPushX,
    bestPushY,
    comp.bodyR,
    obstacles,
    [],
    bounds,
    comp.id,
  );
  comp.x = landed.x;
  comp.y = landed.y;
}

/** After boss movement: never shove companions while he walked; ease only when he stayed put. */
export function easeCompanionsOutOfBossIfBossStationary(
  state: SimState,
  bossPrevX: number,
  bossPrevY: number,
  bounds: MoveBounds,
): void {
  const boss = state.boss;
  if (!boss.alive) return;
  const bossMoved = Math.hypot(boss.x - bossPrevX, boss.y - bossPrevY) > 0.06;
  if (bossMoved) return;
  for (const comp of state.companions) {
    if (comp.ko || !comp.alive || comp.stance === 'hold' || comp.swingActive) continue;
    easeCompanionOutOfBossBodyWhenBossIdle(comp, boss, state.obstacles, bounds);
  }
}

export function tryApplyQueuedStance(comp: Companion): void {
  if (comp.queuedStance === null || isCompanionActionBusy(comp)) return;
  comp.stance = comp.queuedStance;
  comp.queuedStance = null;
  comp.meleePhase = 'seek';
  comp.stuckTime = 0;
  comp.reachWaitTime = 0;
}

export function requestCompanionStance(comp: Companion, stance: CompanionStance): void {
  if (comp.ko) return;
  if (stance === 'hold') {
    comp.holdAnchorX = comp.x;
    comp.holdAnchorY = comp.y;
  }
  if (isCompanionActionBusy(comp)) {
    comp.queuedStance = stance;
    return;
  }
  comp.stance = stance;
  comp.queuedStance = null;
  comp.meleePhase = 'seek';
  comp.stuckTime = 0;
  comp.reachWaitTime = 0;
}

export function companionIdAtWorldPoint(
  companions: Companion[],
  wx: number,
  wy: number,
): string | null {
  let best: { id: string; d: number } | null = null;
  for (const c of companions) {
    if (c.ko || !c.alive) continue;
    const box = bodyHurtboxRect(c.x, c.y, BODY_HURTBOXES.companion);
    if (wx < box.x || wx > box.x + box.w || wy < box.y || wy > box.y + box.h) continue;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const d = Math.hypot(wx - cx, wy - cy);
    if (!best || d < best.d) best = { id: c.id, d };
  }
  return best?.id ?? null;
}

export function applyCompanionStrikeDamage(
  state: SimState,
  comp: Companion,
  targetId: string,
): number {
  let dmg = companionStrikeDamage(comp.role);
  if (state.boss.id === targetId && state.boss.alive) {
    dmg = damageWithArmorBreak(dmg, state.boss.armorBreakTimer);
    applyEntityDamage(state.boss, dmg, false);
    applyBossHitFeel(state.boss, 'flinch', { movementLock: false });
    if (state.boss.hp <= 0) {
      state.boss.hp = 0;
      state.boss.alive = false;
      state.boss.state = 'dead';
    }
    return dmg;
  }
  const imp = state.imps.find((i) => i.id === targetId && i.alive);
  if (imp) {
    dmg = damageWithArmorBreak(dmg, imp.armorBreakTimer);
    applyEntityDamage(imp, dmg, false);
    applyImpHitFeel(imp, 'flinch', { movementLock: false });
    if (imp.hp <= 0) {
      imp.hp = 0;
      imp.alive = false;
    }
    return dmg;
  }
  return 0;
}

export const COMPANION_DAMAGE = {
  magmaSlam: 22,
  impLunge: 5,
} as const;

export type { EnemyRef };