import {
  MAGMA_SLAM_RADIUS,
  type Companion,
  type CompanionStance,
  type SimState,
  type Vec2,
} from './types.ts';
import { bodyHurtboxRect, damageWithArmorBreak } from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { pushScenarioEvent } from './scenarioEvents.ts';
import { applyBossHitFeel, applyImpHitFeel } from './hitFeel.ts';
import { beginDeathAnim } from './victimHitVisual.ts';
import { bossDrawnBodyRects, rectsOverlap as geomRectsOverlap } from './poseGeometry.ts';
import { BODY_HURTBOXES, type Boss } from './types.ts';

export const COMPANION_STRIKE = {
  windupEnd: 4,
  activeEnd: 8,
  total: 14,
} as const;

export const COMPANION_MELEE_RANGE = 48;
export const COMPANION_HOLD_HERO_MELEE = 40;
/** v0.2.40: holders engage enemies this close to themselves. */
export const COMPANION_HOLD_REACH = 44;
/** v0.2.40: holders never chase beyond this distance from their hold spot. */
export const COMPANION_HOLD_LEASH = 60;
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
    // v0.2.40: holders fight enemies that come within reach of their hold spot (short leash).
    const nearHero = enemies.filter(
      (e) =>
        dist(e, comp) <= COMPANION_HOLD_REACH + 8 &&
        Math.hypot(e.x - comp.holdAnchorX, e.y - comp.holdAnchorY) <= COMPANION_HOLD_LEASH,
    );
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

/** Boss moved into an ally: ease out once (no oscillating push-out). */
export function easeCompanionOutOfBossOverlap(state: SimState, comp: Companion): void {
  const boss = state.boss;
  if (!boss.alive || comp.ko || !companionOverlapsBossBody(comp, boss)) return;
  const rects = bossDrawnBodyRects(boss);
  let bestPushX = 0;
  let bestPushY = 0;
  let bestDepth = 0;
  for (const r of rects) {
    const cx = Math.max(r.x, Math.min(comp.x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(comp.y, r.y + r.h));
    const dx = comp.x - cx;
    const dy = comp.y - cy;
    const d = Math.hypot(dx, dy) || 0.001;
    const need = comp.bodyR + 4;
    if (d < need) {
      const depth = need - d;
      if (depth > bestDepth) {
        bestDepth = depth;
        bestPushX = (dx / d) * depth;
        bestPushY = (dy / d) * depth;
      }
    }
  }
  if (bestDepth > 0.01) {
    comp.x += bestPushX;
    comp.y += bestPushY;
  } else {
    comp.x += comp.x < boss.x ? -10 : 10;
  }
}

/** @deprecated use contact move + easeCompanionOutOfBossOverlap */
export function pushCompanionOutOfBossBody(state: SimState, comp: Companion): void {
  easeCompanionOutOfBossOverlap(state, comp);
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
    pushScenarioEvent(state, {
      kind: 'hit_landed',
      attacker: comp.id,
      target: state.boss.id,
      damage: dmg,
      fullGauge: true,
    });
    applyBossHitFeel(state.boss, 'flinch', { movementLock: false });
    if (state.boss.hp <= 0) {
      state.boss.hp = 0;
      beginDeathAnim(state.boss);
      state.boss.alive = false;
      state.boss.state = 'dead';
      pushScenarioEvent(state, { kind: 'death', target: state.boss.id });
    }
    return dmg;
  }
  const imp = state.imps.find((i) => i.id === targetId && i.alive);
  if (imp) {
    dmg = damageWithArmorBreak(dmg, imp.armorBreakTimer);
    applyEntityDamage(imp, dmg, false);
    pushScenarioEvent(state, {
      kind: 'hit_landed',
      attacker: comp.id,
      target: imp.id,
      damage: dmg,
      fullGauge: true,
    });
    applyImpHitFeel(imp, 'flinch', {
      movementLock: false,
      fromFacing: comp.facing,
    });
    if (imp.hp <= 0) {
      imp.hp = 0;
      beginDeathAnim(imp);
      imp.alive = false;
      pushScenarioEvent(state, { kind: 'death', target: imp.id });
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