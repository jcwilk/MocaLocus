import { damageFromItem } from './items.ts';
import { maxHpFromStats, maxManaFromStats } from './character.ts';
import type { Character, Companion, Entity, Stance, Vec2 } from './types.ts';

const MOVE_SPEED = 4.2;
const DASH_SPEED = 14;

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

export function spawnEnemy(id: string, name: string, pos: Vec2, miniboss: boolean): Entity {
  return {
    id,
    name,
    pos: { ...pos },
    vel: { x: 0, y: 0 },
    facing: 0,
    hp: miniboss ? 180 : 45,
    maxHp: miniboss ? 180 : 45,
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
): void {
  const active = entities.find((e) => e.id === activeId);
  if (paused) {
    if (active && active.stunned <= 0 && (move.x || move.y)) {
      active.pos.x += move.x * MOVE_SPEED * dt;
      active.pos.y += move.y * MOVE_SPEED * dt;
    }
    return;
  }

  if (active && active.stunned <= 0) {
  const dir = {
      x: aimWorld.x - active.pos.x,
      y: aimWorld.y - active.pos.y,
    };
    active.facing = Math.atan2(dir.y, dir.x);
    if (dash && active.dashCooldown <= 0 && (move.x || move.y)) {
      active.vel.x = move.x * DASH_SPEED;
      active.vel.y = move.y * DASH_SPEED;
      active.dashCooldown = 0.8;
      active.invuln = 0.25;
    } else if (move.x || move.y) {
      active.vel.x = move.x * MOVE_SPEED;
      active.vel.y = move.y * MOVE_SPEED;
    } else {
      active.vel.x *= 0.85;
      active.vel.y *= 0.85;
    }
    active.pos.x += active.vel.x * dt;
    active.pos.y += active.vel.y * dt;
    if (active.attackCooldown > 0) active.attackCooldown -= dt;
    if (active.dashCooldown > 0) active.dashCooldown -= dt;
    if (active.invuln > 0) active.invuln -= dt;

    if (attack && active.attackCooldown <= 0) {
      meleeAttack(entities, active, playerChar, aimWorld);
      active.attackCooldown = 0.35;
    }
    if (skillQ && active.mana >= 8) {
      active.mana -= 8;
      healEntity(active, 25);
    }
    if (skillE && active.mana >= 12) {
      active.mana -= 12;
      chaosBurst(entities, active);
    }
    if (skillR && active.mana >= 15 && playerChar.mutationIds.includes('crystal_arm')) {
      active.mana -= 15;
      slamAttack(entities, active, playerChar);
    }
  }

  for (const c of party) {
    if (c.id === activeId) continue;
    const ent = entities.find((e) => e.id === c.id);
    if (!ent || ent.hp <= 0) continue;
    aiCompanion(ent, entities, c.stance, activeId, dt);
  }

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
      if (target.invuln <= 0) {
        target.hp -= 8;
        target.stunned = 0.15;
      }
      e.attackCooldown = 1.2;
    }
  }

  maybeChaosTerrainShift();
}

function aiCompanion(
  ent: Entity,
  all: Entity[],
  stance: Stance,
  controlledId: string,
  dt: number,
): void {
  const enemies = all.filter((e) => e.isEnemy && e.hp > 0);
  const allies = all.filter((e) => !e.isEnemy && e.hp > 0);
  const hero =
    all.find((e) => e.id === controlledId && e.hp > 0) ??
    all.find((e) => e.isPlayer && e.hp > 0) ??
    ent;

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
    } else if (hero) {
      ent.pos.x += (hero.pos.x - ent.pos.x) * 2 * dt;
      ent.pos.y += (hero.pos.y - ent.pos.y) * 2 * dt;
    }
    const poke = nearestEnemy(enemies, ent);
    if (poke && Math.hypot(poke.pos.x - ent.pos.x, poke.pos.y - ent.pos.y) < 1.1) {
      poke.hp -= 3 * dt * 60;
    }
    return;
  }

  if (stance === 'defend' && hero) {
    const threat = nearestEnemy(enemies, hero);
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
    } else {
      ent.pos.x += (hero.pos.x - ent.pos.x) * 2.5 * dt;
      ent.pos.y += (hero.pos.y - ent.pos.y) * 2.5 * dt;
    }
    return;
  }

  const target = nearestEnemy(enemies, ent) ?? enemies[0];
  if (!target) {
    if (hero) {
      ent.pos.x += (hero.pos.x - ent.pos.x) * 1.2 * dt;
      ent.pos.y += (hero.pos.y - ent.pos.y) * 1.2 * dt;
    }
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

function meleeAttack(entities: Entity[], _active: Entity, pc: Character, aim: Vec2): void {
  const dmg = damageFromItem(pc.magicItem) * (pc.magicItem.weaponKind === 'thrust' ? 1.2 : 1);
  for (const e of entities) {
    if (!e.isEnemy || e.hp <= 0) continue;
    const d = Math.hypot(e.pos.x - aim.x, e.pos.y - aim.y);
    if (d < 2.2) {
      e.hp -= dmg;
      e.stunned = 0.2;
    }
  }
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