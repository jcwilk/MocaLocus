import { seededUnit, WALK_SPEED, circleRectOverlap, type MoveBounds } from './combat.ts';
import { applyEntityDamage } from './entityDamage.ts';
import { applyHeroLightHurt } from './heroHurt.ts';
import { attackLineBlockedByObstacles } from './obstacleCover.ts';
import { applyImpContactMove } from './tickContactMove.ts';
import { impWalkSpec, planArenaPath } from './arenaPath.ts';
import type { Facing4, Imp, Rect, SimState } from './types.ts';

/** v0.2.49 / DR-280..283: ranged "living wand" placed inside each Corridors leader pack. */
export type WandAmmo = 'rock' | 'spit' | 'orb';
export const WAND_AMMO: readonly WandAmmo[] = ['rock', 'spit', 'orb'];
export const WAND_WINDUP = 0.5;
export const WAND_FOLLOW_THROUGH = 0.3;
export const WAND_SHOT_GAP = 1.3;
export const WAND_RANGE = 280;
export const WAND_CLOSE = 120;
export const WAND_DAMAGE = 4;
export const WAND_ROCK_RADIUS = 26;

export interface WandProjectile {
  id: number;
  ownerId: string;
  ammo: WandAmmo;
  x: number;
  y: number;
  /** Previous position, for swept wall checks. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** Rock: locked landing spot and flight progress. */
  tx: number;
  ty: number;
  t: number;
  flight: number;
  sx: number;
  sy: number;
  life: number;
  targetId: string | null;
}

export interface WandEvent {
  kind: 'windup' | 'shot' | 'hit' | 'blocked' | 'land';
  wandId: string;
  ammo: WandAmmo;
  t: number;
  x: number;
  y: number;
  target?: string;
}

/** Scenario-visible log of wand actions (bounded). */
export const wandLog: WandEvent[] = [];
function log(state: SimState, e: Omit<WandEvent, 't'>): void {
  wandLog.push({ ...e, t: state.elapsed });
  if (wandLog.length > 4000) wandLog.splice(0, 2000);
}

let nextProjectileId = 1;

const paths = new WeakMap<Imp, { path: { x: number; y: number }[]; at: number; tx: number; ty: number }>();

function clearLine(ax: number, ay: number, bx: number, by: number, r: number, obstacles: readonly Rect[]): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    for (const o of obstacles) if (circleRectOverlap(x, y, r, o)) return false;
  }
  return true;
}

function face(imp: Imp, dx: number, dy: number): void {
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  const f: Facing4 = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  imp.facing = f;
}

function moveToward(state: SimState, imp: Imp, tx: number, ty: number, speed: number, bounds: MoveBounds): void {
  if (clearLine(imp.x, imp.y, tx, ty, imp.bodyR - 0.5, state.obstacles)) {
    const dx = tx - imp.x;
    const dy = ty - imp.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      imp.lastMoveDist = 0;
      return;
    }
    const step = Math.min(speed, d);
    applyImpContactMove(state, imp, (dx / d) * step, (dy / d) * step, bounds);
    return;
  }
  let cached = paths.get(imp);
  if (!cached || state.elapsed < cached.at || state.elapsed - cached.at >= 0.35 || Math.hypot(tx - cached.tx, ty - cached.ty) > 50) {
    cached = {
      path: planArenaPath(imp.x, imp.y, tx, ty, state.obstacles, impWalkSpec(imp.bodyR + 1, bounds)),
      at: state.elapsed,
      tx,
      ty,
    };
    paths.set(imp, cached);
  }
  while (cached.path.length > 1 && Math.hypot(cached.path[0]!.x - imp.x, cached.path[0]!.y - imp.y) < 10) cached.path.shift();
  for (let i = Math.min(cached.path.length - 1, 6); i > 0; i--) {
    const p = cached.path[i]!;
    if (clearLine(imp.x, imp.y, p.x, p.y, imp.bodyR - 0.5, state.obstacles)) {
      cached.path.splice(0, i);
      break;
    }
  }
  const wp = cached.path[0] ?? { x: tx, y: ty };
  const dx = wp.x - imp.x;
  const dy = wp.y - imp.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) {
    imp.lastMoveDist = 0;
    return;
  }
  const step = Math.min(speed, d);
  applyImpContactMove(state, imp, (dx / d) * step, (dy / d) * step, bounds);
}

type Party = { id: string; x: number; y: number; bodyR: number };

function partyMembers(state: SimState): Party[] {
  return [
    ...(state.hero.alive ? [state.hero] : []),
    ...state.companions.filter((c) => c.alive && !c.ko),
  ];
}

function nearest(list: Party[], x: number, y: number): Party | null {
  let best: Party | null = null;
  let bd = Infinity;
  for (const p of list) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function packMembers(state: SimState, wand: Imp): Imp[] {
  return state.imps.filter((m) => m !== wand && m.alive && m.groupRole && m.groupId === wand.groupId);
}

function fire(state: SimState, wand: Imp, target: Party): void {
  const ammo = wand.wandAmmo ?? 'spit';
  const list = (state.wandProjectiles ??= []);
  const ox = wand.x;
  const oy = wand.y - 16;
  const dx = target.x - ox;
  const dy = target.y - 6 - oy;
  const d = Math.hypot(dx, dy) || 1;
  const base: WandProjectile = {
    id: nextProjectileId++,
    ownerId: wand.id,
    ammo,
    x: ox,
    y: oy,
    px: ox,
    py: oy,
    vx: 0,
    vy: 0,
    tx: target.x,
    ty: target.y,
    t: 0,
    flight: 1,
    sx: ox,
    sy: oy,
    life: 3,
    targetId: target.id,
  };
  if (ammo === 'spit') {
    base.vx = (dx / d) * 380;
    base.vy = (dy / d) * 380;
    base.life = 1.6;
  } else if (ammo === 'orb') {
    base.vx = (dx / d) * 95;
    base.vy = (dy / d) * 95;
    base.life = 4.5;
  } else {
    const ground = Math.hypot(target.x - ox, target.y - oy);
    base.flight = Math.max(0.45, ground / 230);
    base.life = base.flight + 0.01;
  }
  list.push(base);
  log(state, { kind: 'shot', wandId: wand.id, ammo, x: ox, y: oy, target: target.id });
}

export function stepLivingWands(state: SimState, dt: number, bounds: MoveBounds): void {
  const wands = state.imps.filter((m) => m.groupRole === 'wand');
  if (!wands.length) return;
  const party = partyMembers(state);
  for (const wand of wands) {
    if (!wand.alive) continue;
    wand.wandPhase ??= 'idle';
    wand.wandTimer ??= 0.6;
    wand.wandFollow ??= 0;
    if (wand.wandFollow > 0) wand.wandFollow = Math.max(0, wand.wandFollow - dt);
    const group = state.leaderGroups?.find((g) => g.id === wand.groupId);
    const pack = packMembers(state, wand);
    const threat = nearest(party, wand.x, wand.y);
    const threatD = threat ? Math.hypot(threat.x - wand.x, threat.y - wand.y) : Infinity;

    if (!group?.awake) {
      // Roam with the pack: trail behind the leader, opposite its heading.
      const leader = pack.find((m) => m.groupRole === 'leader');
      wand.wandPhase = 'idle';
      wand.wandTimer = Math.max(wand.wandTimer, 0.4);
      if (leader) {
        const anchor = pack.filter((m) => m.groupRole === 'follower');
        const back = anchor.length
          ? anchor.reduce((f, m) => (Math.hypot(m.x - leader.x, m.y - leader.y) > Math.hypot(f.x - leader.x, f.y - leader.y) ? m : f), anchor[0]!)
          : leader;
        let dx = back.x - leader.x;
        let dy = back.y - leader.y;
        const d = Math.hypot(dx, dy);
        if (d < 4) {
          dx = 0;
          dy = 1;
        } else {
          dx /= d;
          dy /= d;
        }
        const tx = back.x + dx * 22;
        const ty = back.y + dy * 22;
        const gap = Math.hypot(tx - wand.x, ty - wand.y);
        if (gap > 6) moveToward(state, wand, tx, ty, Math.min(WALK_SPEED * 1.5, WALK_SPEED * 0.55 + gap * 2), bounds);
        else wand.lastMoveDist = 0;
        wand.facing = leader.facing;
      }
      continue;
    }

    if (!threat) continue;
    const close = threatD < WAND_CLOSE;
    if (close) {
      // DR-282: run away and hide behind the group, keeping the pack between itself and the threat.
      let gx = wand.x;
      let gy = wand.y;
      if (pack.length) {
        gx = pack.reduce((s, m) => s + m.x, 0) / pack.length;
        gy = pack.reduce((s, m) => s + m.y, 0) / pack.length;
      }
      let ax = gx - threat.x;
      let ay = gy - threat.y;
      const ad = Math.hypot(ax, ay);
      if (ad < 1) {
        ax = wand.x - threat.x;
        ay = wand.y - threat.y;
      }
      const am = Math.hypot(ax, ay) || 1;
      const tx = pack.length ? gx + (ax / am) * 58 : wand.x + ((wand.x - threat.x) / (threatD || 1)) * 80;
      const ty = pack.length ? gy + (ay / am) * 58 : wand.y + ((wand.y - threat.y) / (threatD || 1)) * 80;
      if (Math.hypot(tx - wand.x, ty - wand.y) > 8) moveToward(state, wand, tx, ty, WALK_SPEED * 1.25, bounds);
      else wand.lastMoveDist = 0;
    } else if (pack.length) {
      // Stay near the pack, on its far side from the party when possible.
      const gx = pack.reduce((s, m) => s + m.x, 0) / pack.length;
      const gy = pack.reduce((s, m) => s + m.y, 0) / pack.length;
      const gd = Math.hypot(gx - wand.x, gy - wand.y);
      if (gd > 110) moveToward(state, wand, gx, gy, WALK_SPEED * 1.1, bounds);
      else wand.lastMoveDist = 0;
    } else {
      wand.lastMoveDist = 0;
    }
    face(wand, threat.x - wand.x, threat.y - wand.y);

    // Shooting: wind up (lean back and glow) for 0.5 s, release, follow through, then wait.
    const los = !attackLineBlockedByObstacles(wand.x, wand.y - 16, threat.x, threat.y - 6, state.obstacles);
    if (wand.wandPhase === 'windup') {
      wand.wandTimer -= dt;
      if (wand.wandTimer <= 0) {
        const aim = party.find((p) => p.id === wand.wandTargetId) ?? threat;
        fire(state, wand, aim);
        wand.wandPhase = 'recover';
        wand.wandTimer = WAND_SHOT_GAP;
        wand.wandFollow = WAND_FOLLOW_THROUGH;
      }
      continue;
    }
    wand.wandTimer -= dt;
    if (wand.wandPhase === 'recover' && wand.wandTimer <= WAND_SHOT_GAP - WAND_FOLLOW_THROUGH) wand.wandPhase = 'idle';
    if (wand.wandTimer <= 0 && threatD <= WAND_RANGE && los) {
      wand.wandAmmo = WAND_AMMO[Math.floor(seededUnit(state.statsSeed++) * 3)] ?? 'spit';
      wand.wandTargetId = threat.id;
      wand.wandPhase = 'windup';
      wand.wandTimer = WAND_WINDUP;
      wand.wandWindupStart = state.elapsed;
      log(state, { kind: 'windup', wandId: wand.id, ammo: wand.wandAmmo, x: wand.x, y: wand.y, target: threat.id });
    }
  }
}

function hitsWall(p: WandProjectile, obstacles: readonly Rect[], r: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = p.px + (p.x - p.px) * t;
    const y = p.py + (p.y - p.py) * t;
    for (const o of obstacles) if (circleRectOverlap(x, y, r, o)) return true;
  }
  return false;
}

function damageParty(state: SimState, p: WandProjectile, victim: Party & { shieldActive?: number; iFrames?: number }): void {
  if (victim.id === state.hero.id) {
    const hero = state.hero;
    if (hero.shieldActive > 0 || hero.iFrames > 0) return;
    applyHeroLightHurt(state, hero, WAND_DAMAGE, 'down');
  } else {
    const comp = state.companions.find((c) => c.id === victim.id);
    if (!comp || comp.ko || !comp.alive) return;
    applyEntityDamage(comp, WAND_DAMAGE + 1, false);
    comp.hurtTintFrames = 3;
    comp.hitFlash = 0.2;
    if (comp.hp <= 0) {
      comp.hp = 0;
      comp.ko = true;
    }
  }
  void p;
}

export function stepWandProjectiles(state: SimState, dt: number): void {
  const list = state.wandProjectiles;
  if (!list || !list.length) return;
  const party = partyMembers(state);
  const keep: WandProjectile[] = [];
  for (const p of list) {
    p.px = p.x;
    p.py = p.y;
    p.life -= dt;
    let done = false;
    if (p.ammo === 'rock') {
      p.t += dt;
      const u = Math.min(1, p.t / p.flight);
      p.x = p.sx + (p.tx - p.sx) * u;
      p.y = p.sy + (p.ty - p.sy) * u;
      // Cavern walls block the lob along its ground path.
      if (hitsWall(p, state.obstacles, 3)) {
        done = true;
        log(state, { kind: 'blocked', wandId: p.ownerId, ammo: p.ammo, x: p.x, y: p.y });
      } else if (u >= 1) {
        done = true;
        const onWall = state.obstacles.some((o) => circleRectOverlap(p.tx, p.ty, 2, o));
        log(state, { kind: onWall ? 'blocked' : 'land', wandId: p.ownerId, ammo: p.ammo, x: p.tx, y: p.ty });
        if (!onWall) {
          for (const v of party) {
            if (Math.hypot(v.x - p.tx, v.y - p.ty) <= WAND_ROCK_RADIUS + v.bodyR * 0.5) {
              const before = v.id === state.hero.id ? state.hero.hp : 0;
              damageParty(state, p, v);
              if (v.id !== state.hero.id || state.hero.hp < before)
                log(state, { kind: 'hit', wandId: p.ownerId, ammo: p.ammo, x: p.tx, y: p.ty, target: v.id });
            }
          }
        }
      }
    } else {
      if (p.ammo === 'orb') {
        const target = party.find((v) => v.id === p.targetId) ?? nearest(party, p.x, p.y);
        if (target) {
          const speed = Math.hypot(p.vx, p.vy) || 95;
          const want = Math.atan2(target.y - 6 - p.y, target.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          let diff = want - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 1.6 * dt;
          const next = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
          p.vx = Math.cos(next) * speed;
          p.vy = Math.sin(next) * speed;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (hitsWall(p, state.obstacles, 3)) {
        done = true;
        log(state, { kind: 'blocked', wandId: p.ownerId, ammo: p.ammo, x: p.x, y: p.y });
      } else {
        for (const v of party) {
          // Compare against the swept segment.
          const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 3));
          let hit = false;
          for (let i = 0; i <= steps && !hit; i++) {
            const t = i / steps;
            const x = p.px + (p.x - p.px) * t;
            const y = p.py + (p.y - p.py) * t;
            hit = Math.hypot(v.x - x, (v.y - 8) - y) <= v.bodyR + 4;
          }
          if (hit) {
            const before = v.id === state.hero.id ? state.hero.hp : 0;
            damageParty(state, p, v);
            if (v.id !== state.hero.id || state.hero.hp < before)
              log(state, { kind: 'hit', wandId: p.ownerId, ammo: p.ammo, x: p.x, y: p.y, target: v.id });
            done = true;
            break;
          }
        }
      }
    }
    if (!done && p.life > 0) keep.push(p);
  }
  state.wandProjectiles = keep;
}
