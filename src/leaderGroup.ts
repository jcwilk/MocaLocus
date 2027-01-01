
import { impWalkSpec, planArenaPath } from './arenaPath.ts';
import { WALK_SPEED, type MoveBounds } from './combat.ts';
import { activeLevel, CORRIDOR_CELL } from './levels.ts';
import { CORRIDOR_GEN_PARAMS } from './levelGen/params.ts';
import { partyNotices } from './notice.ts';
import { applyImpContactMove } from './tickContactMove.ts';
import type { Imp, LeaderGroup, Rect, SimState } from './types.ts';

export const LEADER_HP = 80;
export const AURA_RADIUS = 120;
export const AURA_DAMAGE_MULT = 1.5;
export const AURA_RECHARGE_MULT = 1.5;
export const HEAL_INTERVAL = 4;
export const HEAL_AMOUNT = 12;
export const SCATTER_SECONDS = 1.2;
const LEADER_PATROL_SPEED = WALK_SPEED * 0.55;
const FOLLOW_SPEED = WALK_SPEED * 0.8;
const TRAIL_SPACING = 30;
const LEADER_KEEP_DIST = 150;

function byId(state: SimState, id: string): Imp | undefined {
  return state.imps.find((i) => i.id === id);
}

function moveBody(
  state: SimState,
  imp: Imp,
  tx: number,
  ty: number,
  speed: number,
  _dt: number,
  obstacles: Rect[],
  bounds: MoveBounds,
  path: { x: number; y: number }[],
): { x: number; y: number } {
  void obstacles;
  let gx = tx;
  let gy = ty;
  if (path.length) {
    let i = 0;
    while (i < path.length - 1 && Math.hypot(path[i]!.x - imp.x, path[i]!.y - imp.y) < 10) i++;
    const wp = path[Math.min(i, path.length - 1)]!;
    gx = wp.x;
    gy = wp.y;
  }
  const dx = gx - imp.x;
  const dy = gy - imp.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return { x: imp.x, y: imp.y };
  const step = Math.min(speed, d);
  applyImpContactMove(state, imp, (dx / d) * step, (dy / d) * step, bounds);
  if (Math.abs(dx) > 2) imp.facing = dx > 0 ? 'right' : 'left';
  else if (Math.abs(dy) > 2) imp.facing = dy > 0 ? 'down' : 'up';
  return { x: gx, y: gy };
}

function plan(state: SimState, imp: Imp, tx: number, ty: number, bounds: MoveBounds) {
  return planArenaPath(imp.x, imp.y, tx, ty, state.obstacles, impWalkSpec(imp.bodyR + 1, bounds));
}

/** Spawn roaming groups for a generated corridor level. Appends leaders and followers to state.imps. */
export function spawnLeaderGroups(state: SimState, makeImp: (id: string, x: number, y: number) => Imp): void {
  const level = activeLevel();
  const gen = level.generated;
  state.leaderGroups = [];
  if (level.id === 'arena' || !gen) return;
  gen.groups.forEach((g, gi) => {
    const route = g.route.map((ri) => {
      const r = gen.rooms[ri]!;
      return { x: (r.cx + 0.5) * CORRIDOR_CELL, y: (r.cy + 0.5) * CORRIDOR_CELL };
    });
    if (!route.length) return;
    const home = route[0]!;
    const leaderId = 'leader' + gi;
    const leader = makeImp(leaderId, home.x, home.y + 26);
    leader.groupRole = 'leader';
    leader.groupId = gi;
    leader.hp = LEADER_HP;
    leader.maxHp = LEADER_HP;
    leader.dormant = false;
    state.imps.push(leader);
    const followerIds: string[] = [];
    const count = CORRIDOR_GEN_PARAMS.followersPerGroup;
    for (let k = 0; k < count; k++) {
      const id = 'follower' + gi + '_' + k;
      const f = makeImp(id, home.x + (k - 1) * 22, home.y - 10 - (k % 2) * 14);
      f.groupRole = 'follower';
      f.groupId = gi;
      f.dormant = false;
      state.imps.push(f);
      followerIds.push(id);
    }
    state.leaderGroups!.push({
      id: gi,
      leaderId,
      followerIds,
      route,
      routeIndex: route.length > 1 ? 1 : 0,
      routeDir: 1,
      trail: [{ x: leader.x, y: leader.y }],
      awake: false,
      healTimer: HEAL_INTERVAL,
      leaderAlive: true,
      scatterLeft: 0,
      path: [],
      pathIndex: 0,
      pathGoal: '',
    });
  });
}

function nearestParty(state: SimState, x: number, y: number): { x: number; y: number } | null {
  const party = [
    ...(state.hero.alive ? [state.hero] : []),
    ...state.companions.filter((c) => c.alive && !c.ko),
  ];
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (const p of party) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function recordTrail(group: LeaderGroup, leader: Imp): void {
  const last = group.trail[group.trail.length - 1]!;
  if (Math.hypot(leader.x - last.x, leader.y - last.y) >= 6) group.trail.push({ x: leader.x, y: leader.y });
  while (group.trail.length > 80) group.trail.shift();
}

/** Point on the leader trail about dist behind the newest point. */
function trailPoint(group: LeaderGroup, leader: Imp, dist: number): { x: number; y: number } {
  let left = dist;
  let px = leader.x;
  let py = leader.y;
  for (let i = group.trail.length - 1; i >= 0; i--) {
    const q = group.trail[i]!;
    const seg = Math.hypot(px - q.x, py - q.y);
    if (seg >= left && seg > 0) {
      const t = left / seg;
      return { x: px + (q.x - px) * t, y: py + (q.y - py) * t };
    }
    left -= seg;
    px = q.x;
    py = q.y;
  }
  return { x: px, y: py };
}

function advanceRoute(group: LeaderGroup, leader: Imp): void {
  const goal = group.route[group.routeIndex]!;
  if (Math.hypot(goal.x - leader.x, goal.y - leader.y) > 52) return;
  if (group.route.length < 2) return;
  let next = group.routeIndex + group.routeDir;
  if (next >= group.route.length || next < 0) {
    group.routeDir = group.routeDir === 1 ? -1 : 1;
    next = group.routeIndex + group.routeDir;
  }
  group.routeIndex = Math.max(0, Math.min(group.route.length - 1, next));
  group.path = [];
  group.pathGoal = '';
}

export function stepLeaderGroups(state: SimState, dt: number, bounds: MoveBounds): void {
  const groups = state.leaderGroups;
  if (!groups || !groups.length) return;
  for (const imp of state.imps) {
    if (imp.alive && groupControlledPhase(state, imp)) imp.aiPhase = 'recharge';
  }
  for (const group of groups) {
    const leader = byId(state, group.leaderId);
    const followers = group.followerIds.map((id) => byId(state, id)).filter((f): f is Imp => !!f);

    if (leader && leader.alive && group.leaderAlive) {
      if (!group.awake) {
        const seen = [leader, ...followers.filter((f) => f.alive)].some(
          (m) => m.hp < m.maxHp || partyNotices(m.x, m.y, state),
        );
        if (seen) group.awake = true;
      }
      if (!group.awake) {
        advanceRoute(group, leader);
        const goal = group.route[group.routeIndex]!;
        const key = Math.round(goal.x) + ',' + Math.round(goal.y);
        if (group.pathGoal !== key) {
          group.path = plan(state, leader, goal.x, goal.y, bounds);
          group.pathGoal = key;
          group.pathIndex = 0;
        }
        moveAlong(state, leader, group, goal, LEADER_PATROL_SPEED, dt, bounds);
      } else {
        // Support: keep distance from the party, behind the followers.
        const threat = nearestParty(state, leader.x, leader.y);
        if (threat) {
          const d = Math.hypot(threat.x - leader.x, threat.y - leader.y);
          if (d < LEADER_KEEP_DIST) {
            const dx = leader.x - threat.x;
            const dy = leader.y - threat.y;
            const m = Math.hypot(dx, dy) || 1;
            const tx = leader.x + (dx / m) * 40;
            const ty = leader.y + (dy / m) * 40;
            moveBody(state, leader, tx, ty, WALK_SPEED * 0.7, dt, state.obstacles, bounds, []);
          }
        }
      }
      recordTrail(group, leader);

      // Aura + heal.
      for (const f of followers) {
        f.auraBuffed = f.alive && Math.hypot(f.x - leader.x, f.y - leader.y) <= AURA_RADIUS;
      }
      group.healTimer -= dt;
      if (group.healTimer <= 0) {
        group.healTimer = HEAL_INTERVAL;
        let hurt: Imp | null = null;
        for (const f of followers) {
          if (!f.alive || f.hp >= f.maxHp) continue;
          if (Math.hypot(f.x - leader.x, f.y - leader.y) > AURA_RADIUS) continue;
          if (!hurt || f.hp / f.maxHp < hurt.hp / hurt.maxHp) hurt = f;
        }
        if (hurt) {
          hurt.hp = Math.min(hurt.maxHp, hurt.hp + HEAL_AMOUNT);
          hurt.healFlash = 0.8;
        }
      }
    } else if (group.leaderAlive) {
      group.leaderAlive = false;
      group.scatterLeft = SCATTER_SECONDS;
      for (const f of followers) {
        f.auraBuffed = false;
        f.scatterTimer = SCATTER_SECONDS;
        const dx = leader ? f.x - leader.x : 0;
        const dy = leader ? f.y - leader.y : -1;
        const m = Math.hypot(dx, dy) || 1;
        f.scatterDirX = dx / m;
        f.scatterDirY = dy / m;
      }
    }

    for (const f of followers) {
      if (f.healFlash && f.healFlash > 0) f.healFlash = Math.max(0, f.healFlash - dt);
    }

    const leaderUp = !!leader && leader.alive && group.leaderAlive;
    for (let k = 0; k < followers.length; k++) {
      const f = followers[k]!;
      if (!f.alive) continue;
      if (!leaderUp) {
        if ((f.scatterTimer ?? 0) > 0) {
          f.scatterTimer = Math.max(0, (f.scatterTimer ?? 0) - dt);
          moveBody(
            state,
            f,
            f.x + (f.scatterDirX ?? 0) * 30,
            f.y + (f.scatterDirY ?? 0) * 30,
            WALK_SPEED * 1.1,
            dt,
            state.obstacles,
            bounds,
            [],
          );
        }
        // After scatter, normal imp AI fights the party.
        continue;
      }
      if (!group.awake) {
        const slot = trailPoint(group, leader!, TRAIL_SPACING * (k + 1));
        const path = plan(state, f, slot.x, slot.y, bounds);
        moveBody(state, f, slot.x, slot.y, FOLLOW_SPEED, dt, state.obstacles, bounds, path.length > 1 ? path : []);
      }
      // Awake followers use normal imp AI (called from sim).
    }
  }
}

function moveAlong(
  state: SimState,
  leader: Imp,
  group: LeaderGroup,
  goal: { x: number; y: number },
  speed: number,
  _dt: number,
  bounds: MoveBounds,
): void {
  const path = group.path;
  let gx = goal.x;
  let gy = goal.y;
  if (path.length > 1) {
    while (group.pathIndex < path.length - 1 && Math.hypot(path[group.pathIndex]!.x - leader.x, path[group.pathIndex]!.y - leader.y) < 10) {
      group.pathIndex++;
    }
    const wp = path[Math.min(group.pathIndex, path.length - 1)]!;
    gx = wp.x;
    gy = wp.y;
  }
  moveBody(state, leader, gx, gy, speed, _dt, state.obstacles, bounds, []);
}

/** True when this imp should skip normal combat AI this frame. */
function groupControlledPhase(state: SimState, imp: Imp): boolean {
  return groupControlsImp(state, imp);
}

export function groupControlsImp(state: SimState, imp: Imp): boolean {
  if (!imp.groupRole) return false;
  if (imp.groupRole === 'leader') return true;
  const group = state.leaderGroups?.find((g) => g.id === imp.groupId);
  if (!group) return false;
  if (group.leaderAlive && !group.awake) return true;
  if (!group.leaderAlive && (imp.scatterTimer ?? 0) > 0) return true;
  return false;
}

export function followerDamageMult(imp: Imp): number {
  return imp.groupRole === 'follower' && imp.auraBuffed ? AURA_DAMAGE_MULT : 1;
}
