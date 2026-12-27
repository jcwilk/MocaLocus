import {
  attackCooldownForItem,
  damageFromItem,
  meleeReachForItem,
} from './items.ts';
import type { PaintedLayout } from '../render/sceneSpace.ts';
import { worldToPainted } from '../render/sceneSpace.ts';
import { maxHpFromStats, maxManaFromStats } from './character.ts';
import type { Character, Companion, Entity, Stance, Vec2 } from './types.ts';
import type { EnemyPatrol } from '../scenes/wildsPatrols.ts';
import { inWildsSafeArrival, PATROL_MIN_FROM_ARRIVAL } from '../scenes/wildsPatrols.ts';

const MOVE_SPEED = 4.2;
const DASH_SPEED = 14;

export interface CombatEnv {
  patrols?: EnemyPatrol[];
  safeArrival?: Vec2 | null;
  formationTargets?: Map<string, Vec2>;
  runNumber?: number;
}

export function characterToEntity(c: Character, pos: Vec2): Entity {
  return {
    id: c.id,
    name: c.name,
    pos: { ...pos },
    vel: { x: 0, y: 0 },
    facing: 0,
    hp: maxHpFromStats(c),
    maxHp: maxHpFromStats(c),
    mana: maxManaFromStats(c),
    maxMana: maxManaFromStats(c),
    isPlayer: c.id === 'player',
    isEnemy: false,
    species: c.species,
    attackCooldown: 0,
    stunned: 0,
    dashCooldown: 0,
    invuln: 0,
  };
}

export function spawnEnemy(
  id: string,
  name: string,
  pos: Vec2,
  miniboss: boolean,
  hpScale = 1,
): Entity {
  const base = (miniboss ? 180 : 45) * Math.max(0.75, hpScale);
  const hp = Math.round(base);
  return {
    id,
    name,
    pos: { ...pos },
    vel: { x: 0, y: 0 },
    facing: 0,
    hp,
    maxHp: hp,
    mana: 0,
    maxMana: 0,
    isPlayer: false,
    isEnemy: true,
    attackCooldown: 1 + Math.random() * 2,
    stunned: 0,
    dashCooldown: 0,
    invuln: 0,
    windup: undefined,
  };
}

export function updateCombat(
  entities: Entity[],
  activeId: string,
  party: Companion[],
  playerChar: Character,
  dt: number,
  move: Vec2,
  aimWorld: Vec2,
  dash: boolean,
  attack: boolean,
  skillQ: boolean,
  skillE: boolean,
  skillR: boolean,
  paused: boolean,
  env: CombatEnv = {},
): void {
  const active = entities.find((e) => e.id === activeId);
  if (paused) {
    return;
  }

  if (active && active.stunned <= 0) {
    const dir = {
      x: aimWorld.x - active.pos.x,
      y: aimWorld.y - active.pos.y,
    };
    active.facing = Math.atan2(dir.y, dir.x);
    if (dash && active.dashCooldown <= 0 && (move.x || move.y)) {
      active.pos.x += move.x * DASH_SPEED * dt;
      active.pos.y += move.y * DASH_SPEED * dt;
      active.dashCooldown = 0.8;
      active.invuln = 0.25;
    } else if (move.x || move.y) {
      const speedMul = active.isPlayer && playerChar.bobaBuff === 'mango_dash' ? 1.15 : 1;
      active.pos.x += move.x * MOVE_SPEED * speedMul * dt;
      active.pos.y += move.y * MOVE_SPEED * speedMul * dt;
    }
    active.vel.x = 0;
    active.vel.y = 0;
    if (active.attackCooldown > 0) active.attackCooldown -= dt;
    if (active.dashCooldown > 0) active.dashCooldown -= dt;
    if (active.invuln > 0) active.invuln -= dt;
    if ((active.healCooldown ?? 0) > 0) active.healCooldown! -= dt;
    if ((active.shieldBubble ?? 0) > 0) active.shieldBubble! -= dt;

    if (attack && active.attackCooldown <= 0) {
      meleeAttack(entities, active, playerChar, aimWorld);
      active.attackCooldown = attackCooldownForItem(playerChar.magicItem);
    }
    if (skillQ && (active.healCooldown ?? 0) <= 0 && active.mana >= 5) {
      active.mana -= 5;
      healEntity(active, 22);
      active.healCooldown = 2.2;
    }
    if (skillE && active.mana >= 12) {
      active.mana -= 12;
      if (interruptEnemyWindups(entities, active)) {
        active.shieldBubble = 0.6;
      } else {
        chaosBurst(entities, active);
      }
    }
    if (skillR && active.mana >= 15 && playerChar.mutationIds.includes('crystal_arm')) {
      active.mana -= 15;
      slamAttack(entities, active, playerChar);
    }
  }

  let partyIdx = 0;
  for (const c of party) {
    if (c.id === activeId) continue;
    const ent = entities.find((e) => e.id === c.id);
    if (!ent || ent.hp <= 0) continue;
    const form = env.formationTargets?.get(c.id);
    aiCompanion(ent, entities, c.stance, activeId, dt, form, partyIdx, env);
    partyIdx++;
  }

  const patrols = env.patrols ?? [];
  const partyAnchor = active ?? entities.find((e) => !e.isEnemy && e.hp > 0);
  const inSafe =
    env.safeArrival && partyAnchor
      ? inWildsSafeArrival(partyAnchor.pos, env.safeArrival)
      : false;

  for (const e of entities) {
    if (!e.isEnemy || e.hp <= 0) continue;
    if (e.stunned > 0) {
      e.stunned -= dt;
      continue;
    }
    if (e.windup) {
      e.windup.timer -= dt;
      if (e.windup.timer <= 0) {
        burstDamage(entities, e, e.windup.radius);
        e.windup = undefined;
        e.attackCooldown = 2.5;
      }
      continue;
    }
    if (e.attackCooldown > 0) e.attackCooldown -= dt;

  const patrol = patrols.find((p) => e.patrolId === p.id);
    if (patrol && partyAnchor) {
      const nearParty = Math.hypot(partyAnchor.pos.x - patrol.center.x, partyAnchor.pos.y - patrol.center.y);
      if (!inSafe && nearParty < patrol.aggroRadius) {
        e.aggro = true;
        for (const mid of patrol.memberIds) {
          const mate = entities.find((x) => x.id === mid);
          if (mate) mate.aggro = true;
        }
      }
    }

    if (!e.aggro && patrol) {
      patrolRoam(e, patrol, dt, env.safeArrival ?? null);
      continue;
    }
    if (inSafe && (env.runNumber ?? 1) <= 1) continue;

    const target = nearestPlayerSide(entities, e);
    if (!target) continue;
    const dx = target.pos.x - e.pos.x;
    const dy = target.pos.y - e.pos.y;
    const dist = Math.hypot(dx, dy);
    e.facing = Math.atan2(dy, dx);
    if (dist > 1.2) {
      e.pos.x += (dx / dist) * 2 * dt;
      e.pos.y += (dy / dist) * 2 * dt;
    } else if (e.attackCooldown <= 0 && e.maxHp > 100) {
      e.windup = { timer: 1.4, max: 1.4, radius: 2.5 };
    } else if (e.attackCooldown <= 0) {
      if (target.invuln <= 0 && (target.shieldBubble ?? 0) <= 0) {
        target.hp -= 8;
        target.stunned = 0.15;
      }
      e.attackCooldown = 1.2;
    }
  }

  maybeChaosTerrainShift();
}

function patrolRoam(e: Entity, patrol: EnemyPatrol, dt: number, arrival: Vec2 | null): void {
  let wp = patrol.waypoints[e.patrolWp ?? 0] ?? patrol.center;
  if (arrival) {
    const dArr = Math.hypot(wp.x - arrival.x, wp.y - arrival.y);
    if (dArr < PATROL_MIN_FROM_ARRIVAL) {
      e.patrolWp = ((e.patrolWp ?? 0) + 1) % patrol.waypoints.length;
      wp = patrol.waypoints[e.patrolWp ?? 0] ?? patrol.center;
    }
  }
  const dx = wp.x - e.pos.x;
  const dy = wp.y - e.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.25) {
    e.patrolWp = ((e.patrolWp ?? 0) + 1) % patrol.waypoints.length;
    return;
  }
  e.pos.x += (dx / dist) * 1.4 * dt;
  e.pos.y += (dy / dist) * 1.4 * dt;
  e.facing = Math.atan2(dy, dx);
}

function interruptEnemyWindups(entities: Entity[], active: Entity): boolean {
  let hit = false;
  for (const e of entities) {
    if (!e.isEnemy || e.hp <= 0 || !e.windup) continue;
    const d = Math.hypot(e.pos.x - active.pos.x, e.pos.y - active.pos.y);
    if (d < 4.5) {
      e.windup = undefined;
      e.stunned = 0.5;
      e.attackCooldown = 1.8;
      hit = true;
    }
  }
  return hit;
}

function aiCompanion(
  ent: Entity,
  all: Entity[],
  stance: Stance,
  controlledId: string,
  dt: number,
  formationTarget: Vec2 | undefined,
  _partySlot: number,
  env: CombatEnv,
): void {
  const enemies = all.filter((e) => e.isEnemy && e.hp > 0);
  const allies = all.filter((e) => !e.isEnemy && e.hp > 0);
  const hero =
    all.find((e) => e.id === controlledId && e.hp > 0) ??
    all.find((e) => e.isPlayer && e.hp > 0) ??
    ent;
  const heroInSafe =
    !!env.safeArrival && !!hero && inWildsSafeArrival(hero.pos, env.safeArrival);
  const engageRadius = 4.5;
  const enemyNearHero = (e: Entity) =>
    !!hero && Math.hypot(e.pos.x - hero.pos.x, e.pos.y - hero.pos.y) <= engageRadius;
  const enemiesEngageable = enemies.filter(
    (e) => !heroInSafe && (e.aggro === true || enemyNearHero(e)),
  );
  const holdFormation = (): void => {
    const slot = formationTarget ?? hero?.pos;
    if (slot) {
      ent.pos.x += (slot.x - ent.pos.x) * 3 * dt;
      ent.pos.y += (slot.y - ent.pos.y) * 3 * dt;
    }
  };

  if (stance === 'heal') {
    const healTargets = allies
      .filter((a) => a.hp < a.maxHp * 0.92)
      .sort((a, b) => {
        const pri = (e: Entity) => (e.id === controlledId ? -1 : e.hp / e.maxHp);
        return pri(a) - pri(b);
      });
    const needy = healTargets[0];
    if (needy && ent.mana > 4) {
      const dNeed = Math.hypot(needy.pos.x - ent.pos.x, needy.pos.y - ent.pos.y);
      if (dNeed > 1.3) {
        ent.pos.x += ((needy.pos.x - ent.pos.x) / dNeed) * 2.4 * dt;
        ent.pos.y += ((needy.pos.y - ent.pos.y) / dNeed) * 2.4 * dt;
      }
      ent.mana -= 6 * dt;
      healEntity(needy, 18 * dt);
    } else if (formationTarget) {
      ent.pos.x += (formationTarget.x - ent.pos.x) * 3 * dt;
      ent.pos.y += (formationTarget.y - ent.pos.y) * 3 * dt;
    } else if (hero) {
      ent.pos.x += (hero.pos.x - ent.pos.x) * 2 * dt;
      ent.pos.y += (hero.pos.y - ent.pos.y) * 2 * dt;
    }
    const poke = nearestEnemy(enemiesEngageable, ent);
    if (poke && Math.hypot(poke.pos.x - ent.pos.x, poke.pos.y - ent.pos.y) < 1.1) {
      poke.hp -= 3 * dt * 60;
    }
    return;
  }

  if (stance === 'defend' && hero) {
    const threat = nearestEnemy(enemiesEngageable, hero);
    if (threat) {
      const midX = (hero.pos.x + threat.pos.x) / 2;
      const midY = (hero.pos.y + threat.pos.y) / 2;
      const dx = midX - ent.pos.x;
      const dy = midY - ent.pos.y;
      const dist = Math.hypot(dx, dy) || 1;
      ent.pos.x += (dx / dist) * 2.2 * dt;
      ent.pos.y += (dy / dist) * 2.2 * dt;
      const td = Math.hypot(threat.pos.x - ent.pos.x, threat.pos.y - ent.pos.y);
      if (td < 1.5) {
        threat.facing = Math.atan2(ent.pos.y - threat.pos.y, ent.pos.x - threat.pos.x);
        ent.facing = Math.atan2(threat.pos.y - ent.pos.y, threat.pos.x - ent.pos.x);
        if (Math.random() < 0.035) threat.hp -= 5;
      }
    } else if (formationTarget) {
      ent.pos.x += (formationTarget.x - ent.pos.x) * 3 * dt;
      ent.pos.y += (formationTarget.y - ent.pos.y) * 3 * dt;
    } else {
      ent.pos.x += (hero.pos.x - ent.pos.x) * 2.5 * dt;
      ent.pos.y += (hero.pos.y - ent.pos.y) * 2.5 * dt;
    }
    return;
  }

  const target = nearestEnemy(enemiesEngageable, ent);
  if (!target) {
    holdFormation();
    return;
  }
  const dx = target.pos.x - ent.pos.x;
  const dy = target.pos.y - ent.pos.y;
  const dist = Math.hypot(dx, dy);
  ent.facing = Math.atan2(dy, dx);
  if (dist > 1.05) {
    ent.pos.x += (dx / dist) * 3.1 * dt;
    ent.pos.y += (dy / dist) * 3.1 * dt;
  }
  if (dist < 1.45) {
    const rate = stance === 'attack' ? 0.045 : 0.02;
    if (Math.random() < rate) target.hp -= stance === 'attack' ? 12 : 6;
  }
}

function nearestEnemy(enemies: Entity[], from: Entity): Entity | undefined {
  return enemies
    .slice()
    .sort(
      (a, b) =>
        Math.hypot(a.pos.x - from.pos.x, a.pos.y - from.pos.y) -
        Math.hypot(b.pos.x - from.pos.x, b.pos.y - from.pos.y),
    )[0];
}

function nearestPlayerSide(entities: Entity[], from: Entity): Entity | undefined {
  return entities
    .filter((e) => !e.isEnemy && e.hp > 0)
    .sort(
      (a, b) =>
        Math.hypot(a.pos.x - from.pos.x, a.pos.y - from.pos.y) -
        Math.hypot(b.pos.x - from.pos.x, b.pos.y - from.pos.y),
    )[0];
}

const MELEE_REACH = 2.55;

/** Torso-anchored hit test for touch/mouse (DR-05 v0.10). */
export function findEnemyAtPointer(
  entities: Entity[],
  layout: PaintedLayout,
  screenX: number,
  screenY: number,
  touch: boolean,
): Entity | undefined {
  const radius = touch ? 68 : 48;
  const torsoOffsetY = -36;
  const enemies = entities.filter((e) => e.isEnemy && e.hp > 0);
  let best: Entity | undefined;
  let bestD = Infinity;
  for (const e of enemies) {
    const p = worldToPainted(e.pos, layout);
    const d = Math.hypot(screenX - p.x, screenY - (p.y + torsoOffsetY));
    if (d < radius && d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

/** Enemies within melee reach of `from` (world units). */
export function enemiesInMeleeRange(
  entities: Entity[],
  from: Vec2,
  maxDist = MELEE_REACH,
  itemReachBonus = 0,
): Entity[] {
  const reach = maxDist + itemReachBonus;
  return entities.filter(
    (e) => e.isEnemy && e.hp > 0 && Math.hypot(e.pos.x - from.x, e.pos.y - from.y) <= reach,
  );
}

export function meleeAttack(entities: Entity[], active: Entity, pc: Character, aim: Vec2): number {
  const kind = pc.magicItem.weaponKind;
  const kindMul =
    kind === 'thrust' ? 1.2 : kind === 'bow' ? 1.05 : kind === 'blade' ? 1.15 : 1;
  const dmg = damageFromItem(pc.magicItem) * kindMul;
  if (dmg <= 0) return 0;
  const reachBonus = meleeReachForItem(pc.magicItem) - MELEE_REACH;
  const inReach = enemiesInMeleeRange(entities, active.pos, MELEE_REACH, reachBonus);
  if (!inReach.length) return 0;
  const toAim = Math.atan2(aim.y - active.pos.y, aim.x - active.pos.x);
  const arc = Math.PI * 0.72;
  const inArc = inReach.filter((e) => {
    let ang = Math.abs(Math.atan2(e.pos.y - active.pos.y, e.pos.x - active.pos.x) - toAim);
    if (ang > Math.PI) ang = 2 * Math.PI - ang;
    return ang <= arc;
  });
  const pool = inArc.length ? inArc : inReach;
  pool.sort(
    (a, b) =>
      Math.hypot(a.pos.x - aim.x, a.pos.y - aim.y) - Math.hypot(b.pos.x - aim.x, b.pos.y - aim.y),
  );
  const hit = pool[0]!;
  hit.hp -= dmg;
  hit.stunned = 0.2;
  return dmg;
}

function slamAttack(entities: Entity[], _active: Entity, pc: Character): void {
  const dmg = damageFromItem(pc.magicItem) * 1.8;
  for (const e of entities) {
    if (!e.isEnemy || e.hp <= 0) continue;
    const d = Math.hypot(e.pos.x - _active.pos.x, e.pos.y - _active.pos.y);
    if (d < 3) e.hp -= dmg;
  }
}

function chaosBurst(entities: Entity[], active: Entity): void {
  for (const e of entities) {
    if (!e.isEnemy || e.hp <= 0) continue;
    const d = Math.hypot(e.pos.x - active.pos.x, e.pos.y - active.pos.y);
    if (d < 4) {
      e.hp -= 15 + Math.random() * 20;
      e.pos.x += (Math.random() - 0.5) * 2;
      e.pos.y += (Math.random() - 0.5) * 2;
    }
  }
}

function burstDamage(entities: Entity[], source: Entity, radius: number): void {
  for (const e of entities) {
    if (e.isEnemy || e.hp <= 0) continue;
    const d = Math.hypot(e.pos.x - source.pos.x, e.pos.y - source.pos.y);
    if (d < radius && e.invuln <= 0) e.hp -= 35;
  }
}

function healEntity(e: Entity, amt: number): void {
  e.hp = Math.min(e.maxHp, e.hp + amt);
}

let chaosTimer = 8;
function maybeChaosTerrainShift(): void {
  chaosTimer -= 1 / 60;
  if (chaosTimer <= 0) {
    chaosTimer = 12 + Math.random() * 8;
  }
}

export function pickupMana(ent: Entity, amount: number): void {
  ent.mana = Math.min(ent.maxMana, ent.mana + amount);
}