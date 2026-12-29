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
  facingFromAxes,
  weaponOverlapsHurtbox,
} from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyBossHitFeel, applyImpHitFeel } from './hitFeel.ts';
import { bossDrawnBodyRects, rectsOverlap as geomRectsOverlap } from './poseGeometry.ts';
import { BODY_HURTBOXES, type Boss, type Imp } from './types.ts';

export const COMPANION_STRIKE = {
  windupEnd: 4,
  activeEnd: 8,
  total: 14,
} as const;

export const COMPANION_MELEE_RANGE = 48;
export const COMPANION_HOLD_HERO_MELEE = 40;
export const SPREAD_MIN_HERO_DIST = 72;
export const SPREAD_MIN_PEER_DIST = 48;

/** World Y of companion torso draw anchor (matches `drawCompanion`). */
export function companionBodyAnchorY(feetY: number): number {
  return feetY - 14;
}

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

export interface CompanionMoveIntent {
  dx: number;
  dy: number;
}

const SPREAD_ATTACK_RING = 42;

function spreadRoleAngle(role: Companion['role']): number {
  return role === 'front' ? -0.35 : role === 'flank' ? 2.35 : -2.05;
}

function spreadIdlePoint(hero: { x: number; y: number }, role: Companion['role']): {
  x: number;
  y: number;
} {
  const dx =
    role === 'flank' ? -(SPREAD_MIN_HERO_DIST + 24) : role === 'back' ? 24 : SPREAD_MIN_HERO_DIST + 12;
  const dy = role === 'back' ? SPREAD_MIN_PEER_DIST + 52 : 32;
  return { x: hero.x + dx, y: hero.y + dy };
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

/** Rotating spread companion that may step into melee range. */
export function spreadAttackTurnId(state: SimState): string | null {
  const live = state.companions.filter((c) => !c.ko && c.alive && c.stance === 'spread');
  if (live.length === 0) return null;
  const tick =
    Math.floor(state.boss.stompPhase * 2 + state.hero.walkCycleFrame * 0.04) % live.length;
  return live[tick]!.id;
}

function spreadEngageAngle(state: SimState, comp: Companion, boss: Boss): number {
  const hero = state.hero;
  const roleSlot = spreadRoleAngle(comp.role);
  if (dist(hero, boss) < 90) {
    const heroSide = Math.atan2(hero.y - boss.y, hero.x - boss.x);
    return heroSide + Math.PI + roleSlot;
  }
  return roleSlot;
}

function spreadMeleeRingDist(state: SimState, comp: Companion, boss: Boss): number {
  const bodyR = bossDrawnBodyRadius(boss);
  const turnIn = spreadAttackTurnId(state) === comp.id;
  return bodyR + (turnIn ? 12 : 24);
}

export function companionCanHitBoss(comp: Companion, boss: Boss): boolean {
  if (!boss.alive) return false;
  const dx = boss.x - comp.x;
  const dy = boss.y - comp.y;
  const face = facingFromAxes(dx, dy, comp.facing);
  const weapon = companionWeaponRect(comp.x, comp.y, face);
  for (const rect of bossDrawnBodyRects(boss)) {
    if (geomRectsOverlap(weapon, rect)) return true;
  }
  const bodyR = bossDrawnBodyRadius(boss);
  return dist(comp, boss) < COMPANION_MELEE_RANGE + bodyR * 0.45;
}

export function companionOverlapsBossBody(comp: Companion, boss: Boss): boolean {
  if (!boss.alive) return false;
  const pad = comp.bodyR + 1;
  const feet = { x: comp.x, y: comp.y, w: pad * 2, h: pad * 2 };
  feet.x -= pad;
  feet.y -= pad;
  return bossDrawnBodyRects(boss).some((r) => geomRectsOverlap(feet, r));
}

/** Push companion feet out of the boss drawn body (solid for spread). */
export function pushCompanionOutOfBossBody(state: SimState, comp: Companion): void {
  const boss = state.boss;
  if (!boss.alive || comp.ko) return;
  for (let pass = 0; pass < 6; pass++) {
    if (!companionOverlapsBossBody(comp, boss)) return;
    const rects = bossDrawnBodyRects(boss);
    let bestPushX = 0;
    let bestPushY = 0;
    let bestDepth = 0;
    for (const r of rects) {
      const cx = Math.max(r.x, Math.min(comp.x, r.x + r.w));
      const cy = Math.max(r.y, Math.min(comp.y, r.y + r.h));
      const dx = comp.x - cx;
      const dy = comp.y - cy;
      const dist = Math.hypot(dx, dy) || 0.001;
      const need = comp.bodyR + 3;
      if (dist < need) {
        const depth = need - dist;
        if (depth > bestDepth) {
          bestDepth = depth;
          bestPushX = (dx / dist) * depth;
          bestPushY = (dy / dist) * depth;
        }
      }
    }
    if (bestDepth < 0.01) {
      comp.x += comp.x < boss.x ? -8 : 8;
      continue;
    }
    comp.x += bestPushX;
    comp.y += bestPushY;
  }
}

/** Distinct melee ring slot around a live target (spread combat). */
export function spreadEngagePoint(
  state: SimState,
  comp: Companion,
  target: EnemyRef,
): { x: number; y: number } {
  const hero = state.hero;
  const roleAngle = spreadRoleAngle(comp.role);
  const boss =
    state.boss.alive && target.id === state.boss.id ? state.boss : null;
  let wx: number;
  let wy: number;
  if (boss) {
    const angle = spreadEngageAngle(state, comp, boss);
    const ring = spreadMeleeRingDist(state, comp, boss);
    wx = boss.x + Math.cos(angle) * ring;
    wy = boss.y + Math.sin(angle) * ring;
  } else {
    wx = target.x + Math.cos(roleAngle) * SPREAD_ATTACK_RING;
    wy = target.y + Math.sin(roleAngle) * SPREAD_ATTACK_RING;
  }
  const hd = Math.hypot(wx - hero.x, wy - hero.y);
  if (hd < SPREAD_MIN_HERO_DIST && hd > 0.05) {
    const scale = SPREAD_MIN_HERO_DIST / hd;
    wx = hero.x + (wx - hero.x) * scale;
    wy = hero.y + (wy - hero.y) * scale;
  }
  return { x: wx, y: wy };
}

export function spreadSeparationAdjust(
  state: SimState,
  comp: Companion,
  wx: number,
  wy: number,
): { x: number; y: number } {
  const hero = state.hero;
  let x = wx;
  let y = wy;
  const hd = dist({ x, y }, hero);
  if (hd < SPREAD_MIN_HERO_DIST && hd > 0.05) {
    const push = (SPREAD_MIN_HERO_DIST - hd + 10) / hd;
    x += ((x - hero.x) / hd) * push * 12;
    y += ((y - hero.y) / hd) * push * 12;
  }
  for (const other of state.companions) {
    if (other.id === comp.id || other.ko) continue;
    const d = dist({ x, y }, other);
    if (d < SPREAD_MIN_PEER_DIST && d > 0.05) {
      const push = (SPREAD_MIN_PEER_DIST - d + 10) / d;
      x += ((x - other.x) / d) * push * 12;
      y += ((y - other.y) / d) * push * 12;
    }
  }
  return { x, y };
}

/** Hard formation step when spread spacing is violated (combat-safe pass-through). */
export function enforceSpreadFormation(state: SimState): void {
  const hero = state.hero;
  for (const comp of state.companions) {
    if (comp.ko || comp.alive === false || comp.stance !== 'spread') continue;
    const target = enemyById(state, comp.targetId);
    const anchor = target
      ? spreadEngagePoint(state, comp, target)
      : spreadIdlePoint(hero, comp.role);
    const goal = spreadSeparationAdjust(state, comp, anchor.x, anchor.y);
    if (spreadSpacingSatisfied(state, comp)) continue;
    const dx = goal.x - comp.x;
    const dy = goal.y - comp.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.25) continue;
    const step = Math.min(comp.swingActive ? 3.2 : 6.5, len);
    comp.x += (dx / len) * step;
    comp.y += (dy / len) * step;
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const comp of state.companions) {
      if (comp.ko || comp.stance !== 'spread') continue;
      for (const other of state.companions) {
        if (other.id === comp.id || other.ko) continue;
        const d = dist(comp, other);
        if (d >= SPREAD_MIN_PEER_DIST || d < 0.05) continue;
        const push = (SPREAD_MIN_PEER_DIST - d + 2) / d;
        comp.x += (comp.x - other.x) * push;
        comp.y += (comp.y - other.y) * push;
      }
      const hd = dist(comp, hero);
      if (hd < SPREAD_MIN_HERO_DIST && hd > 0.05) {
        const push = (SPREAD_MIN_HERO_DIST - hd + 2) / hd;
        comp.x += (comp.x - hero.x) * push;
        comp.y += (comp.y - hero.y) * push;
      }
    }
  }
  for (const comp of state.companions) {
    if (!comp.ko && comp.alive && comp.stance === 'spread') {
      pushCompanionOutOfBossBody(state, comp);
    }
  }
}

/** Separation nudge while spread companions attack (even mid-swing). */
export function applySpreadCombatNudge(state: SimState, comp: Companion): void {
  if (comp.ko || comp.stance !== 'spread') return;
  let sepX = 0;
  let sepY = 0;
  const hero = state.hero;
  const hd = dist(comp, hero);
  if (hd < SPREAD_MIN_HERO_DIST && hd > 0.05) {
    const f = (SPREAD_MIN_HERO_DIST - hd + 6) / hd;
    sepX += (comp.x - hero.x) * f;
    sepY += (comp.y - hero.y) * f;
  }
  for (const other of state.companions) {
    if (other.id === comp.id || other.ko) continue;
    const d = dist(comp, other);
    if (d < SPREAD_MIN_PEER_DIST && d > 0.05) {
      const f = (SPREAD_MIN_PEER_DIST - d + 6) / d;
      sepX += (comp.x - other.x) * f;
      sepY += (comp.y - other.y) * f;
    }
  }
  const len = Math.hypot(sepX, sepY);
  if (len > 0.1) {
    comp.x += (sepX / len) * Math.min(5, len);
    comp.y += (sepY / len) * Math.min(5, len);
  }
  pushCompanionOutOfBossBody(state, comp);
}

export function spreadSpacingSatisfied(state: SimState, comp: Companion): boolean {
  const hero = state.hero;
  if (dist(comp, hero) < SPREAD_MIN_HERO_DIST) return false;
  for (const other of state.companions) {
    if (other.id === comp.id || other.ko) continue;
    if (dist(comp, other) < SPREAD_MIN_PEER_DIST) return false;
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
  const spacingOk = stance === 'spread' ? spreadSpacingSatisfied(state, comp) : true;
  const speed =
    stance === 'spread' ? (spacingOk ? 2.35 : 4.2) : 1.85;
  let wantX = comp.x;
  let wantY = comp.y;

  if (stance === 'aggressive' && target) {
    wantX = target.x;
    wantY = target.y;
  } else if (stance === 'hold') {
    wantX = comp.holdAnchorX;
    wantY = comp.holdAnchorY;
  } else if (stance === 'spread') {
    if (target) {
      const engage = spreadEngagePoint(state, comp, target);
      wantX = engage.x;
      wantY = engage.y;
    } else {
      const idle = spreadIdlePoint(hero, comp.role);
      wantX = idle.x;
      wantY = idle.y;
    }
    if (!spacingOk) {
      const idle = spreadIdlePoint(hero, comp.role);
      wantX = wantX * 0.25 + idle.x * 0.75;
      wantY = wantY * 0.25 + idle.y * 0.75;
    }
    if (stance === 'spread') {
      const sep = spreadSeparationAdjust(state, comp, wantX, wantY);
      wantX = sep.x;
      wantY = sep.y;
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
  let best: { id: string; d: number } | null = null;
  for (const c of companions) {
    if (c.ko || !c.alive) continue;
    const box = bodyHurtboxRect(c.x, c.y, BODY_HURTBOXES.companion);
    if (wx < box.x || wx > box.x + box.w || wy < box.y || wy > box.y + box.h) {
      continue;
    }
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const d = Math.hypot(wx - cx, wy - cy);
    if (!best || d < best.d) best = { id: c.id, d };
  }
  return best?.id ?? null;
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
  if (stance === 'spread' && !spreadSpacingSatisfied(state, comp)) return false;
  if (stance !== 'aggressive' && isInBossDanger(state.boss, comp.x, comp.y)) return false;
  if (
    state.boss.alive &&
    target.id === state.boss.id &&
    companionOverlapsBossBody(comp, state.boss)
  ) {
    return false;
  }
  if (state.boss.alive && target.id === state.boss.id) {
    return companionCanHitBoss(comp, state.boss);
  }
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
    applyBossHitFeel(state.boss, 'flinch');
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
    applyImpHitFeel(imp, 'flinch');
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