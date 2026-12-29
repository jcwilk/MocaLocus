import {
  ARENA,
  MAGMA_SLAM_RADIUS,
  type Companion,
  type CompanionStance,
  type SimState,
  type Vec2,
} from './types.ts';
import {
  bodyHurtboxRect,
  companionWeaponRect,
  damageWithArmorBreak,
  weaponOverlapsHurtbox,
} from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { BODY_HURTBOXES, type Boss, type Imp } from './types.ts';

export const COMPANION_STRIKE = {
  windupEnd: 4,
  activeEnd: 8,
  total: 14,
} as const;

export const COMPANION_MELEE_RANGE = 48;
export const COMPANION_HOLD_HERO_MELEE = 40;
export const SPREAD_MIN_HERO_DIST = 56;
export const SPREAD_MIN_PEER_DIST = 36;

export function isCompanionActionBusy(c: Companion): boolean {
  return c.swingActive || c.hitReactionTimer > 0;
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

export interface CompanionMoveIntent {
  dx: number;
  dy: number;
}

export function spreadSpacingSatisfied(state: SimState, comp: Companion): boolean {
  const hero = state.hero;
  if (dist(comp, hero) < SPREAD_MIN_HERO_DIST - 2) return false;
  for (const other of state.companions) {
    if (other.id === comp.id || other.ko) continue;
    if (dist(comp, other) < SPREAD_MIN_PEER_DIST - 2) return false;
  }
  return true;
}

export function companionMoveIntent(
  state: SimState,
  comp: Companion,
  stance: CompanionStance,
  target: EnemyRef | null,
): CompanionMoveIntent {
  const hero = state.hero;
  const speed = 1.85;
  let wantX = comp.x;
  let wantY = comp.y;

  if (stance === 'aggressive' && target) {
    wantX = target.x;
    wantY = target.y;
  } else if (stance === 'hold') {
    wantX = comp.holdAnchorX;
    wantY = comp.holdAnchorY;
  } else if (stance === 'spread') {
    const spacingOk = spreadSpacingSatisfied(state, comp);
    if (!spacingOk) {
      let sepX = 0;
      let sepY = 0;
      const hd = dist(comp, hero);
      if (hd < SPREAD_MIN_HERO_DIST && hd > 0.05) {
        const push = (SPREAD_MIN_HERO_DIST - hd + 8) / hd;
        sepX += (comp.x - hero.x) * push;
        sepY += (comp.y - hero.y) * push;
      }
      for (const other of state.companions) {
        if (other.id === comp.id || other.ko) continue;
        const d = dist(comp, other);
        if (d < SPREAD_MIN_PEER_DIST && d > 0.05) {
          const push = (SPREAD_MIN_PEER_DIST - d + 8) / d;
          sepX += (comp.x - other.x) * push;
          sepY += (comp.y - other.y) * push;
        }
      }
      const sepLen = Math.hypot(sepX, sepY);
      if (sepLen > 0.1) {
        const step = Math.min(28, sepLen);
        wantX = comp.x + (sepX / sepLen) * step;
        wantY = comp.y + (sepY / sepLen) * step;
      }
    } else {
      wantX = hero.x + (comp.role === 'flank' ? -72 : comp.role === 'back' ? 12 : 56);
      wantY = hero.y + (comp.role === 'back' ? 78 : 18);
      for (const other of state.companions) {
        if (other.id === comp.id || other.ko) continue;
        const d = dist(comp, other);
        if (d < SPREAD_MIN_PEER_DIST + 4 && d > 0.1) {
          const push = (SPREAD_MIN_PEER_DIST - d) * 0.35;
          wantX += ((comp.x - other.x) / d) * push;
          wantY += ((comp.y - other.y) / d) * push;
        }
      }
    }
  }

  if (stance !== 'aggressive' && isInBossDanger(state.boss, comp.x, comp.y)) {
    const cx = state.boss.x;
    const cy = state.boss.y + 28;
    const d = dist(comp, { x: cx, y: cy }) || 1;
    wantX = comp.x + ((comp.x - cx) / d) * 64;
    wantY = comp.y + ((comp.y - cy) / d) * 64;
    wantX = Math.min(ARENA.w - ARENA.pad, Math.max(ARENA.pad, wantX));
    wantY = Math.min(ARENA.groundY, Math.max(ARENA.pad + 60, wantY));
  }

  if (stance === 'spread' && target && !isInBossDanger(state.boss, comp.x, comp.y)) {
    const td = dist(comp, target);
    if (spreadSpacingSatisfied(state, comp) && td > COMPANION_MELEE_RANGE + 16) {
      const nx = (target.x - wantX) / td;
      const ny = (target.y - wantY) / td;
      wantX += nx * Math.min(10, td * 0.15);
      wantY += ny * Math.min(10, td * 0.15);
    }
  }

  const dx = Math.sign(wantX - comp.x) * Math.min(speed, Math.abs(wantX - comp.x));
  const dy = Math.sign(wantY - comp.y) * Math.min(speed, Math.abs(wantY - comp.y));
  return { dx, dy };
}

export function tryApplyQueuedStance(comp: Companion): void {
  if (comp.queuedStance === null || isCompanionActionBusy(comp)) return;
  comp.stance = comp.queuedStance;
  comp.queuedStance = null;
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
}

export function companionIdAtWorldPoint(
  companions: Companion[],
  wx: number,
  wy: number,
): string | null {
  for (const c of companions) {
    if (c.ko || !c.alive) continue;
    const box = bodyHurtboxRect(c.x, c.y, BODY_HURTBOXES.companion);
    if (
      wx >= box.x &&
      wx <= box.x + box.w &&
      wy >= box.y &&
      wy <= box.y + box.h
    ) {
      return c.id;
    }
  }
  return null;
}

export function companionStrikeHitsTarget(
  comp: Companion,
  target: Imp | Boss,
): boolean {
  const hurtKind = 'hopPhase' in target ? 'imp' : 'boss';
  const weapon = companionWeaponRect(comp.x, comp.y, comp.facing);
  return weaponOverlapsHurtbox(weapon, target.x, target.y, BODY_HURTBOXES[hurtKind]);
}

export function companionCanStrike(
  state: SimState,
  comp: Companion,
  stance: CompanionStance,
  target: EnemyRef | null,
): boolean {
  if (!target || comp.attackCooldown > 0) return false;
  if (stance === 'hold' && dist(target, state.hero) > COMPANION_HOLD_HERO_MELEE) return false;
  if (stance !== 'aggressive' && isInBossDanger(state.boss, comp.x, comp.y)) return false;
  return dist(comp, target) < COMPANION_MELEE_RANGE;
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
    state.boss.hitFlash = 0.2;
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
    imp.hitFlash = 0.2;
    if (imp.hp <= 0) {
      imp.hp = 0;
      imp.alive = false;
    }
    return dmg;
  }
  return 0;
}

/** Companion damage tuning for boss showcase (~50–60s). */
export const COMPANION_DAMAGE = {
  magmaSlam: 22,
  impLunge: 5,
} as const;