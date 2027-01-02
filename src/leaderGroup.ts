
import { impWalkSpec, planArenaPath } from './arenaPath.ts';
import { circleRectOverlap, seededUnit, WALK_SPEED, type MoveBounds } from './combat.ts';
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
const FOLLOW_SPEED = WALK_SPEED * 1.5;
/** v0.2.41 / DR-269: close staggered formation behind the leader, alternating flanks. */
const FORMATION_WIDE: readonly [number, number][] = [[18, -18], [34, 18], [48, -12]];
const FORMATION_MEDIUM: readonly [number, number][] = [[20, -7], [34, 7], [48, -6]];
const NARROW_TRAIL = [20, 33, 46];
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
    // v0.2.49 / DR-278: one living wand inside each pack, behind the followers.
    const wand = makeImp('wand' + gi, home.x, home.y - 48);
    wand.groupRole = 'wand';
    wand.groupId = gi;
    wand.dormant = false;
    wand.wandPhase = 'idle';
    wand.wandTimer = 0.8;
    state.imps.push(wand);
    // v0.2.51 / DR-288: one Charger in each pack, on the leader's flank.
    const charger = makeImp('charger' + gi, home.x + 40, home.y + 6);
    charger.groupRole = 'charger';
    charger.groupId = gi;
    charger.dormant = false;
    charger.hp = charger.maxHp = 70;
    charger.bodyR = 13;
    charger.chargerPhase = 'idle';
    charger.chargerTimer = 0.5;
    state.imps.push(charger);
    // v0.2.52 / DR-291: each pack randomly gets one of three ranged setups (seeded by map seed and pack).
    // 0: 1 bow archer + 1 wand, 1: 2 wands, 2: 1 bow archer + 2 wands.
    const setup = Math.min(2, Math.floor(seededUnit((state.levelSeed ?? 1) * 31 + gi * 7 + 11) * 3));
    const makeWand = (id: string, x: number, y: number) => {
      const w = makeImp(id, x, y);
      w.groupRole = 'wand';
      w.groupId = gi;
      w.dormant = false;
      w.wandPhase = 'idle';
      w.wandTimer = 0.8;
      state.imps.push(w);
    };
    if (setup !== 0) makeWand('wand' + gi + 'b', home.x - 26, home.y - 44);
    if (setup !== 1) {
      const archer = makeImp('archer' + gi, home.x + 26, home.y - 44);
      archer.groupRole = 'archer';
      archer.groupId = gi;
      archer.dormant = false;
      archer.archerPhase = 'idle';
      archer.archerTimer = 0.7;
      state.imps.push(archer);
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

/** Smoothed roaming heading of each leader, kept while the leader is idle. */
const roamHeadings = new WeakMap<LeaderGroup, { x: number; y: number }>();

function headingOf(group: LeaderGroup, leader: Imp): { x: number; y: number } {
  let h = roamHeadings.get(group);
  if (!h) {
    const goal = group.route[group.routeIndex] ?? leader;
    const dx = goal.x - leader.x;
    const dy = goal.y - leader.y;
    const d = Math.hypot(dx, dy);
    h = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: 1 };
    roamHeadings.set(group, h);
  }
  return h;
}

function updateHeading(group: LeaderGroup, leader: Imp, dx: number, dy: number): void {
  const h = headingOf(group, leader);
  const d = Math.hypot(dx, dy);
  if (d < 0.05) return;
  const ux = dx / d;
  const uy = dy / d;
  // A reversal flips the formation around; other turns ease into the new heading.
  const blend = h.x * ux + h.y * uy < -0.5 ? 1 : 0.15;
  const nx = h.x + (ux - h.x) * blend;
  const ny = h.y + (uy - h.y) * blend;
  const n = Math.hypot(nx, ny) || 1;
  h.x = nx / n;
  h.y = ny / n;
}

function clearLine(state: SimState, ax: number, ay: number, bx: number, by: number, r: number, bounds: MoveBounds): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    if (x < bounds.minX + r || x > bounds.maxX - r || y < bounds.minY + r || y > bounds.maxY - r) return false;
    for (const o of state.obstacles) if (circleRectOverlap(x, y, r, o)) return false;
  }
  return true;
}

/** Tight formation behind the leader: open ground uses the flanks; narrow passages close up along the leader's trail. */
function formationSlots(state: SimState, group: LeaderGroup, leader: Imp, followers: Imp[], bounds: MoveBounds): { x: number; y: number }[] {
  const h = headingOf(group, leader);
  for (const formation of [FORMATION_WIDE, FORMATION_MEDIUM]) {
    const slots = followers.map((_, k) => {
      const [back, side] = formation[k] ?? [48 + (k - 2) * 14, 0];
      return { x: leader.x - h.x * back - h.y * side, y: leader.y - h.y * back + h.x * side };
    });
    const ok = slots.every((s, k) => {
      const f = followers[k]!;
      return !f.alive || clearLine(state, leader.x, leader.y, s.x, s.y, f.bodyR - 0.5, bounds);
    });
    if (ok) return slots;
  }
  return followers.map((_, k) => {
    const back = NARROW_TRAIL[k] ?? 46 + (k - 2) * 13;
    const trail = trailPoint(group, leader, back);
    // Before enough trail exists, stand directly behind the heading if that spot is free.
    if (Math.hypot(trail.x - leader.x, trail.y - leader.y) < back - 1) {
      const x = leader.x - h.x * back;
      const y = leader.y - h.y * back;
      if (clearLine(state, leader.x, leader.y, x, y, followers[k]!.bodyR - 0.5, bounds)) return { x, y };
    }
    return trail;
  });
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

const regroupingFollowers = new WeakSet<Imp>();
const packQuiet = new WeakMap<LeaderGroup, { time: number; disengaged: boolean; hp: number }>();
const packPaths = new WeakMap<Imp, { path: { x: number; y: number }[]; at: number; tx: number; ty: number }>();

function groupHp(leader: Imp, followers: Imp[]): number {
  return [leader, ...followers].reduce((sum, m) => sum + (m.alive ? m.hp : 0), 0);
}

/** Full pace while the pack is close; slow down and stop as the last follower falls behind. */
function leaderPace(leader: Imp, followers: Imp[], slowAt: number, stopAt: number): number {
  let far = 0;
  for (const f of followers) if (f.alive) far = Math.max(far, Math.hypot(f.x - leader.x, f.y - leader.y));
  if (far <= slowAt) return 1;
  if (far >= stopAt) return 0;
  return (stopAt - far) / (stopAt - slowAt);
}

function movePackToward(
  state: SimState,
  imp: Imp,
  tx: number,
  ty: number,
  speed: number,
  dt: number,
  bounds: MoveBounds,
): void {
  if (speed <= 0) {
    imp.lastMoveDist = 0;
    return;
  }
  if (clearLine(state, imp.x, imp.y, tx, ty, imp.bodyR - 0.5, bounds)) {
    moveBody(state, imp, tx, ty, speed, dt, state.obstacles, bounds, []);
    return;
  }
  let cached = packPaths.get(imp);
  if (!cached || state.elapsed < cached.at || state.elapsed - cached.at >= 0.35 || Math.hypot(tx - cached.tx, ty - cached.ty) > 60) {
    cached = { path: plan(state, imp, tx, ty, bounds), at: state.elapsed, tx, ty };
    packPaths.set(imp, cached);
  }
  while (cached.path.length > 1 && Math.hypot(cached.path[0]!.x - imp.x, cached.path[0]!.y - imp.y) < 10) {
    cached.path.shift();
  }
  // Skip ahead to the furthest nearby waypoint that can be reached directly.
  for (let i = Math.min(cached.path.length - 1, 6); i > 0; i--) {
    const p = cached.path[i]!;
    if (clearLine(state, imp.x, imp.y, p.x, p.y, imp.bodyR - 0.5, bounds)) {
      cached.path.splice(0, i);
      break;
    }
  }
  const wp = cached.path[0] ?? { x: tx, y: ty };
  moveBody(state, imp, wp.x, wp.y, speed, dt, state.obstacles, bounds, []);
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
      const members = [leader, ...followers.filter((f) => f.alive),
        ...state.imps.filter((m) => m.alive && (m.groupRole === 'wand' || m.groupRole === 'archer') && m.groupId === group.id)];
      const noticed = members.some((m) => partyNotices(m.x, m.y, state));
      const hp = groupHp(leader, followers);
      const quiet = packQuiet.get(group);
      if (!group.awake) {
        const damaged = quiet?.disengaged ? hp < quiet.hp - 0.001 : members.some((m) => m.hp < m.maxHp);
        if (noticed || damaged) {
          group.awake = true;
          if (quiet) quiet.time = 0;
        }
      } else if (followers.some((f) => f.alive)) {
        const q = quiet ?? { time: 0, disengaged: false, hp };
        if (noticed || hp < q.hp - 0.001) q.time = 0;
        else q.time += dt;
        if (q.time >= 1.5) {
          // The party has left: return to the patrol formation and let the followers gather.
          group.awake = false;
          group.path = [];
          group.pathGoal = '';
          group.pathIndex = 0;
          q.time = 0;
          q.disengaged = true;
          for (const f of followers) {
            regroupingFollowers.delete(f);
            f.charging = false;
            f.aiPhase = 'recharge';
          }
        }
        packQuiet.set(group, q);
      }
      const currentQuiet = packQuiet.get(group);
      if (currentQuiet) currentQuiet.hp = hp;
      else packQuiet.set(group, { time: 0, disengaged: false, hp });
      if (!group.awake) {
        advanceRoute(group, leader);
        const goal = group.route[group.routeIndex]!;
        const key = Math.round(goal.x) + ',' + Math.round(goal.y);
        if (group.pathGoal !== key) {
          group.path = plan(state, leader, goal.x, goal.y, bounds);
          group.pathGoal = key;
          group.pathIndex = 0;
        }
        headingOf(group, leader);
        const lx = leader.x;
        const ly = leader.y;
        const pace = leaderPace(leader, followers, 50, 75);
        if (pace > 0) moveAlong(state, leader, group, goal, LEADER_PATROL_SPEED * pace, dt, bounds);
        else leader.lastMoveDist = 0;
        updateHeading(group, leader, leader.x - lx, leader.y - ly);
        const h = headingOf(group, leader);
        leader.facing = Math.abs(h.x) >= Math.abs(h.y) ? (h.x > 0 ? 'right' : 'left') : h.y > 0 ? 'down' : 'up';
      } else {
        // Support: advance with the followers, but stay behind them and wait for stragglers.
        const living = followers.filter((f) => f.alive);
        const cx = living.length ? living.reduce((sum, f) => sum + f.x, 0) / living.length : leader.x;
        const cy = living.length ? living.reduce((sum, f) => sum + f.y, 0) / living.length : leader.y;
        const threat = nearestParty(state, cx, cy);
        leader.lastMoveDist = 0;
        if (threat) {
          const d = Math.hypot(threat.x - leader.x, threat.y - leader.y);
          if (!living.length) {
            if (d < LEADER_KEEP_DIST) {
              const dx = leader.x - threat.x;
              const dy = leader.y - threat.y;
              const m = Math.hypot(dx, dy) || 1;
              moveBody(state, leader, leader.x + (dx / m) * 40, leader.y + (dy / m) * 40,
                WALK_SPEED * 0.7, dt, state.obstacles, bounds, []);
            }
          } else {
            // Support leader stays with its followers rather than running ahead to the party.
            const toPack = Math.hypot(cx - leader.x, cy - leader.y);
            let far = living[0]!;
            for (const f of living)
              if (Math.hypot(f.x - leader.x, f.y - leader.y) > Math.hypot(far.x - leader.x, far.y - leader.y)) far = f;
            const farD = Math.hypot(far.x - leader.x, far.y - leader.y);
            if (farD > 75) {
              movePackToward(state, leader, far.x, far.y, WALK_SPEED * 0.9, dt, bounds);
            } else if (toPack > 45) {
              const pace = leaderPace(leader, living, 65, 100);
              movePackToward(state, leader, cx, cy, WALK_SPEED * 0.9 * pace, dt, bounds);
            } else if (d < 45) {
              const dx = leader.x - threat.x;
              const dy = leader.y - threat.y;
              const m = Math.hypot(dx, dy) || 1;
              const pace = leaderPace(leader, living, 65, 100);
              moveBody(state, leader, leader.x + (dx / m) * 40, leader.y + (dy / m) * 40,
                WALK_SPEED * 0.7 * pace, dt, state.obstacles, bounds, []);
            }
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
    const slots = leaderUp && !group.awake ? formationSlots(state, group, leader!, followers, bounds) : null;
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
        const slot = slots![k]!;
        const direct = clearLine(state, f.x, f.y, slot.x, slot.y, f.bodyR - 0.5, bounds);
        const path = direct ? [] : plan(state, f, slot.x, slot.y, bounds);
        const remaining = Math.hypot(slot.x - f.x, slot.y - f.y);
        // Keep pace with the leader, and hurry when out of position.
        const speed = Math.min(FOLLOW_SPEED, LEADER_PATROL_SPEED + remaining * 0.08);
        if (remaining >= 0.5) {
          moveBody(state, f, slot.x, slot.y, speed, dt, state.obstacles, bounds, path.length > 1 ? path : []);
        } else {
          f.lastMoveDist = 0;
        }
        const h = headingOf(group, leader!);
        f.facing = Math.abs(h.x) >= Math.abs(h.y) ? (h.x > 0 ? 'right' : 'left') : h.y > 0 ? 'down' : 'up';
      }
      // Awake followers fight normally, but return to the leader before leaving its aura.
      if (group.awake && leader) {
        const d = Math.hypot(f.x - leader.x, f.y - leader.y);
        if (!regroupingFollowers.has(f) && d > 80) {
          regroupingFollowers.add(f);
          f.charging = false;
          f.aiPhase = 'approach';
        }
        if (regroupingFollowers.has(f)) {
          if (d <= 50) {
            regroupingFollowers.delete(f);
            f.aiPhase = 'approach';
          } else {
            f.charging = false;
            movePackToward(state, f, leader.x, leader.y, FOLLOW_SPEED, dt, bounds);
          }
        }
      }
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
  if (imp.groupRole === 'leader' || imp.groupRole === 'wand' || imp.groupRole === 'charger' || imp.groupRole === 'archer') return true;
  const group = state.leaderGroups?.find((g) => g.id === imp.groupId);
  if (!group) return false;
  if (group.leaderAlive && !group.awake) return true;
  if (group.leaderAlive && regroupingFollowers.has(imp)) return true;
  if (!group.leaderAlive && (imp.scatterTimer ?? 0) > 0) return true;
  return false;
}

export function followerDamageMult(imp: Imp): number {
  return imp.groupRole === 'follower' && imp.auraBuffed ? AURA_DAMAGE_MULT : 1;
}
