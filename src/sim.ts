import {
  ARENA,
  COMBAT,
  MAGMA_SLAM_RADIUS,
  TIMING,
  VERSION,
  type Boss,
  type Companion,
  type Hero,
  type Imp,
  type Particle,
  type QueuedActionKind,
  type SimState,
  type Vec2,
} from './types.ts';

const IMP_IDS = ['imp0', 'imp1', 'imp2', 'imp3'] as const;

export interface SimInput {
  moveTarget: Vec2 | null;
  attack: boolean;
  dodge: boolean;
  interrupt: boolean;
  shield: boolean;
  heal: boolean;
  dodgeAim: Vec2 | null;
  togglePause: boolean;
  restart: boolean;
  startPlay: boolean;
}

export const emptyInput = (): SimInput => ({
  moveTarget: null,
  attack: false,
  dodge: false,
  interrupt: false,
  shield: false,
  heal: false,
  dodgeAim: null,
  togglePause: false,
  restart: false,
  startPlay: false,
});

function vec(x: number, y: number): Vec2 {
  return { x, y };
}

function dist(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function norm(v: Vec2): Vec2 {
  const d = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / d, y: v.y / d };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function spawnParticle(
  state: SimState,
  x: number,
  y: number,
  kind: Particle['kind'],
  hue: number,
  count = 8,
): void {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const sp = 40 + Math.random() * 120;
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 30,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      kind,
      hue,
      size: 2 + Math.random() * 4,
    });
  }
}

function floatText(state: SimState, x: number, y: number, text: string, hue: number): void {
  state.floatTexts.push({ x, y, text, life: 1.1, hue, scale: 1 });
}

function damageHero(state: SimState, amount: number): void {
  if (state.hero.iFrames > 0 || state.hero.shieldActive > 0) return;
  state.hero.hp = Math.max(0, state.hero.hp - amount);
  state.stats.damageTaken += amount;
  if (state.hero.hp <= 0) {
    state.hero.alive = false;
    state.phase = 'defeat';
  }
}

export function createInitialState(): SimState {
  const hero: Hero = {
    id: 'hero',
    x: ARENA.w * 0.5,
    y: ARENA.groundY - 30,
    hp: COMBAT.heroHp,
    maxHp: COMBAT.heroHp,
    alive: true,
    state: 'idle',
    stateTimer: 0,
    moveTarget: null,
    dodgeDir: vec(1, 0),
    iFrames: 0,
    shieldActive: 0,
    attackCooldown: 0,
    healCharges: COMBAT.heroHealCharges,
    facing: 1,
  };

  const companions: Companion[] = [
    {
      id: 'comp-front',
      role: 'front',
      x: hero.x,
      y: hero.y + 36,
      hp: 60,
      maxHp: 60,
      alive: true,
      attackCooldown: 0,
      animPhase: 0,
    },
    {
      id: 'comp-flank',
      role: 'flank',
      x: hero.x - 54,
      y: hero.y + 8,
      hp: 45,
      maxHp: 45,
      alive: true,
      attackCooldown: 0,
      animPhase: 0,
    },
    {
      id: 'comp-back',
      role: 'back',
      x: hero.x,
      y: hero.y + 72,
      hp: 50,
      maxHp: 50,
      alive: true,
      attackCooldown: 0,
      animPhase: 0,
    },
  ];

  const boss: Boss = {
    id: 'golem',
    x: ARENA.w * 0.5,
    y: ARENA.groundY - 110,
    hp: COMBAT.bossHp,
    maxHp: COMBAT.bossHp,
    alive: true,
    state: 'chase',
    windupTimer: 0,
    windupTotal: TIMING.windupDuration,
    ringProgress: 0,
    staggerTimer: 0,
    vulnerable: false,
    stompPhase: 0,
    interrupted: false,
  };

  const imps: Imp[] = IMP_IDS.map((id, i) => ({
    id,
    x: ARENA.w * 0.25 + (i % 2) * ARENA.w * 0.5,
    y: ARENA.groundY - 80 - Math.floor(i / 2) * 40,
    hp: COMBAT.impHp,
    maxHp: COMBAT.impHp,
    alive: true,
    hopPhase: i * 0.7,
    lungeCooldown: 0.5 + i * 0.15,
  }));

  return {
    phase: 'splash',
    paused: false,
    elapsed: 0,
    introTimer: TIMING.introBanner,
    hero,
    companions,
    boss,
    imps,
    queued: null,
    dodgeAim: null,
    stats: {
      windUpsRead: 0,
      interrupts: 0,
      dodges: 0,
      blocks: 0,
      damageTaken: 0,
      healsUsed: 0,
    },
    particles: [],
    floatTexts: [],
    hitstop: 0,
    screenShake: 0,
    nextWindupAt: TIMING.firstWindupAt,
    magmaBurstTimer: 0,
    pendingExecuteQueue: false,
    version: VERSION,
  };
}

function resetCombat(state: SimState): void {
  Object.assign(state, createInitialState());
}

function formationOffset(role: Companion['role']): Vec2 {
  switch (role) {
    case 'front':
      return vec(0, 38);
    case 'flank':
      return vec(-58, 6);
    case 'back':
      return vec(0, 78);
  }
}

function nearestEnemy(state: SimState, from: Vec2): { x: number; y: number; kind: 'boss' | 'imp'; ref: Boss | Imp } | null {
  let best: { x: number; y: number; kind: 'boss' | 'imp'; ref: Boss | Imp; d: number } | null = null;
  if (state.boss.alive) {
    const d = dist(from, state.boss);
    best = { x: state.boss.x, y: state.boss.y, kind: 'boss', ref: state.boss, d };
  }
  for (const imp of state.imps) {
    if (!imp.alive) continue;
    const d = dist(from, imp);
    if (!best || d < best.d) best = { x: imp.x, y: imp.y, kind: 'imp', ref: imp, d };
  }
  return best;
}

function applyMeleeDamage(
  state: SimState,
  from: Vec2,
  power: number,
  range: number,
  vulnerableBonus = 1,
): void {
  const bossD = state.boss.alive ? dist(from, state.boss) : Infinity;
  if (state.boss.alive && bossD < range) {
    const mult = state.boss.vulnerable ? 1.6 * vulnerableBonus : vulnerableBonus;
    state.boss.hp -= power * mult;
    spawnParticle(state, state.boss.x, state.boss.y - 40, 'spark', 45, 5);
    if (state.boss.hp <= 0) {
      state.boss.hp = 0;
      state.boss.alive = false;
      state.boss.state = 'dead';
    }
    return;
  }
  for (const imp of state.imps) {
    if (!imp.alive) continue;
    if (dist(from, imp) < range) {
      imp.hp -= power;
      spawnParticle(state, imp.x, imp.y, 'spark', 280, 4);
      if (imp.hp <= 0) {
        imp.hp = 0;
        imp.alive = false;
      }
      return;
    }
  }
}

function scheduleNextWindup(state: SimState): void {
  state.nextWindupAt = state.elapsed + TIMING.windupRepeatInterval;
}

function startBossWindup(state: SimState): void {
  state.boss.state = 'windup';
  state.boss.windupTimer = TIMING.windupDuration;
  state.boss.windupTotal = TIMING.windupDuration;
  state.boss.ringProgress = 0;
  state.boss.interrupted = false;
  state.stats.windUpsRead += 1;
}

function tryStartScheduledWindup(state: SimState): void {
  const boss = state.boss;
  if (!boss.alive || boss.state !== 'chase') return;
  if (state.elapsed + 0.001 < state.nextWindupAt) return;
  startBossWindup(state);
}

function resolveMagmaBurst(state: SimState): void {
  const cx = state.boss.x;
  const cy = state.boss.y + 28;
  spawnParticle(state, cx, cy, 'magma', 25, 24);
  state.screenShake = 0.35;
  state.hitstop = TIMING.hitstopHeavyMs;

  if (state.hero.shieldActive > 0) {
    state.stats.blocks += 1;
    floatText(state, state.hero.x, state.hero.y - 50, 'BLOCKED!', 48);
    spawnParticle(state, state.hero.x, state.hero.y, 'spark', 48, 16);
    return;
  }

  if (state.hero.iFrames > 0) {
    state.stats.dodges += 1;
    floatText(state, state.hero.x, state.hero.y - 50, 'DODGED!', 200);
    return;
  }

  const heroDist = dist(state.hero, { x: cx, y: cy });
  if (heroDist <= MAGMA_SLAM_RADIUS) {
    damageHero(state, 34);
    floatText(state, state.hero.x, state.hero.y - 40, '-34', 0);
  }
}

function executeQueued(state: SimState): void {
  const q = state.queued;
  state.queued = null;
  state.pendingExecuteQueue = false;
  if (!q) return;

  const boss = state.boss;
  switch (q.kind) {
    case 'interrupt': {
      state.hero.state = 'interrupt';
      state.hero.stateTimer = 0.42;
      const dir = norm({ x: boss.x - state.hero.x, y: boss.y - state.hero.y });
      state.hero.x += dir.x * 52;
      state.hero.y += dir.y * 52;
      if (boss.state === 'windup') {
        boss.state = 'stagger';
        boss.staggerTimer = TIMING.staggerDuration;
        boss.vulnerable = true;
        boss.windupTimer = 0;
        boss.interrupted = true;
        boss.ringProgress = 0;
        state.stats.interrupts += 1;
        floatText(state, boss.x, boss.y - 70, 'INTERRUPTED!', 48);
        spawnParticle(state, boss.x, boss.y - 20, 'spark', 45, 20);
        state.hitstop = TIMING.hitstopHeavyMs;
        state.screenShake = 0.25;
      }
      break;
    }
    case 'shield': {
      state.hero.state = 'shield';
      state.hero.stateTimer = 0.35;
      state.hero.shieldActive = 1.0;
      break;
    }
    case 'dodge': {
      const dir = q.dodgeDir ? norm(q.dodgeDir) : state.hero.dodgeDir;
      state.hero.dodgeDir = dir;
      state.hero.state = 'dodge';
      state.hero.stateTimer = 0.38;
      state.hero.iFrames = 0.55;
      state.hero.x += dir.x * 86;
      state.hero.y += dir.y * 50;
      state.hero.x = Math.min(ARENA.w - ARENA.pad, Math.max(ARENA.pad, state.hero.x));
      state.hero.y = Math.min(ARENA.groundY, Math.max(ARENA.groundY - 120, state.hero.y));
      break;
    }
    case 'heal': {
      if (state.hero.healCharges > 0) {
        state.hero.healCharges -= 1;
        const heal = COMBAT.heroHealAmount;
        state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + heal);
        state.stats.healsUsed += 1;
        floatText(state, state.hero.x, state.hero.y - 55, `+${heal}`, 130);
        spawnParticle(state, state.hero.x, state.hero.y, 'heal', 130, 12);
      }
      break;
    }
  }
}

export function queueAction(
  state: SimState,
  kind: QueuedActionKind,
  dodgeDir: Vec2 | null = null,
): boolean {
  if (!state.paused || state.phase !== 'playing') return false;
  state.queued = { kind, dodgeDir };
  return true;
}

export function stepSimulation(state: SimState, dt: number, input: SimInput): void {
  if (input.restart && (state.phase === 'victory' || state.phase === 'defeat')) {
    resetCombat(state);
    state.phase = 'playing';
    state.introTimer = 0;
    return;
  }

  if (state.phase === 'splash' && input.startPlay) {
    state.phase = 'intro';
    state.introTimer = TIMING.introBanner;
    return;
  }

  if (state.phase === 'intro') {
    state.introTimer -= dt;
    if (state.introTimer <= 0) state.phase = 'playing';
    return;
  }

  if (state.phase !== 'playing') return;

  if (input.togglePause) {
    if (state.paused && state.queued) {
      state.paused = false;
      state.pendingExecuteQueue = true;
    } else {
      state.paused = !state.paused;
    }
  }

  if (state.paused) {
    if (input.dodgeAim) state.dodgeAim = input.dodgeAim;
    if (input.interrupt) queueAction(state, 'interrupt');
    if (input.shield) queueAction(state, 'shield');
    if (input.dodge) queueAction(state, 'dodge', state.dodgeAim ?? state.hero.dodgeDir);
    if (input.heal) queueAction(state, 'heal');
    return;
  }

  if (state.pendingExecuteQueue) {
    executeQueued(state);
  }

  if (state.hitstop > 0) {
    state.hitstop -= dt;
    return;
  }

  state.elapsed += dt;
  state.screenShake = Math.max(0, state.screenShake - dt * 2.5);

  tryStartScheduledWindup(state);

  const hero = state.hero;
  if (hero.iFrames > 0) hero.iFrames -= dt;
  if (hero.shieldActive > 0) hero.shieldActive -= dt;
  if (hero.attackCooldown > 0) hero.attackCooldown -= dt;

  if (input.moveTarget) hero.moveTarget = input.moveTarget;

  if (input.attack && hero.attackCooldown <= 0 && hero.state !== 'dodge') {
    hero.state = 'attack';
    hero.stateTimer = 0.22;
    hero.attackCooldown = 0.38;
    const target = nearestEnemy(state, hero);
    if (target) {
      hero.facing = target.x >= hero.x ? 1 : -1;
      if (dist(hero, target) > 62) {
        hero.moveTarget = vec(target.x, target.y + (target.kind === 'boss' ? 40 : 10));
      }
    }
  }

  if (input.dodge && hero.state !== 'dodge') {
    hero.state = 'dodge';
    hero.stateTimer = 0.34;
    hero.iFrames = 0.45;
    const dir = input.dodgeAim ? norm(input.dodgeAim) : hero.dodgeDir;
    hero.dodgeDir = dir;
    hero.x += dir.x * 70;
    hero.y += dir.y * 40;
  }

  if (input.shield) {
    hero.shieldActive = 0.75;
    hero.state = 'shield';
    hero.stateTimer = 0.25;
  }

  if (input.interrupt && state.boss.state === 'windup') {
    state.queued = { kind: 'interrupt', dodgeDir: null };
    executeQueued(state);
  }

  if (input.heal && hero.healCharges > 0) {
    hero.healCharges -= 1;
    const heal = COMBAT.heroHealAmount;
    hero.hp = Math.min(hero.maxHp, hero.hp + heal);
    state.stats.healsUsed += 1;
    floatText(state, hero.x, hero.y - 55, `+${heal}`, 130);
    spawnParticle(state, hero.x, hero.y, 'heal', 130, 10);
  }

  if (hero.stateTimer > 0) {
    hero.stateTimer -= dt;
    if (hero.state === 'attack' && hero.stateTimer <= 0.08) {
      applyMeleeDamage(state, hero, 18, 68, 1);
      spawnParticle(state, hero.x + hero.facing * 28, hero.y - 10, 'slash', 190, 6);
    }
    if (hero.stateTimer <= 0 && hero.state !== 'move') hero.state = 'idle';
  }

  const moveSpeed = 210;
  if (hero.moveTarget && hero.state !== 'dodge' && hero.state !== 'interrupt') {
    const d = dist(hero, hero.moveTarget);
    if (d > 6) {
      hero.state = 'move';
      const dir = norm({ x: hero.moveTarget.x - hero.x, y: hero.moveTarget.y - hero.y });
      hero.x += dir.x * moveSpeed * dt;
      hero.y += dir.y * moveSpeed * dt;
      hero.facing = dir.x >= 0 ? 1 : -1;
    } else {
      hero.moveTarget = null;
    }
  }

  for (const comp of state.companions) {
    if (!comp.alive) continue;
    const off = formationOffset(comp.role);
    comp.x = lerp(comp.x, hero.x + off.x, Math.min(1, dt * 4));
    comp.y = lerp(comp.y, hero.y + off.y, Math.min(1, dt * 4));
    comp.animPhase += dt * 3;
    comp.attackCooldown -= dt;
    if (comp.attackCooldown <= 0) {
      comp.attackCooldown = comp.role === 'front' ? 1.45 : comp.role === 'flank' ? 1.05 : 1.85;
      const tgt = nearestEnemy(state, comp);
      if (tgt && dist(comp, tgt) < 220) {
        const power = comp.role === 'front' ? 5.5 : comp.role === 'flank' ? 3.5 : 2.5;
        applyMeleeDamage(state, tgt, power, 200, 1);
        if (comp.role === 'back' && hero.hp < hero.maxHp) {
          hero.hp = Math.min(hero.maxHp, hero.hp + 1);
        }
      }
    }
    if (comp.hp <= 0) {
      comp.hp = 0;
      comp.alive = false;
    }
  }

  for (const imp of state.imps) {
    if (!imp.alive) continue;
    imp.hopPhase += dt * 6;
    imp.lungeCooldown -= dt;
    const toHero = norm({ x: hero.x - imp.x, y: hero.y - imp.y });
    imp.x += toHero.x * 95 * dt;
    imp.y += toHero.y * 95 * dt;
    if (imp.lungeCooldown <= 0 && dist(imp, hero) < 36) {
      imp.lungeCooldown = 1.2;
      damageHero(state, 6);
    }
    if (imp.hp <= 0) {
      imp.hp = 0;
      imp.alive = false;
    }
  }

  const boss = state.boss;
  if (boss.alive) {
    boss.stompPhase += dt * 4;
    if (boss.state === 'stagger') {
      boss.staggerTimer -= dt;
      if (boss.staggerTimer <= 0) {
        boss.vulnerable = false;
        boss.state = 'chase';
        scheduleNextWindup(state);
      }
    }
    if (boss.state === 'chase') {
      const toHero = norm({ x: hero.x - boss.x, y: hero.y + 20 - boss.y });
      boss.x += toHero.x * 42 * dt;
      boss.y += toHero.y * 42 * dt;
    } else if (boss.state === 'windup') {
      boss.windupTimer -= dt;
      boss.ringProgress = 1 - boss.windupTimer / boss.windupTotal;
      if (boss.windupTimer <= 0) {
        boss.state = 'detonate';
        state.magmaBurstTimer = 0.12;
      }
    } else if (boss.state === 'detonate') {
      state.magmaBurstTimer -= dt;
      if (state.magmaBurstTimer <= 0) {
        resolveMagmaBurst(state);
        if (boss.interrupted) {
          boss.state = 'stagger';
        } else {
          boss.state = 'chase';
          scheduleNextWindup(state);
        }
      }
    }
    if (boss.hp <= 0) {
      boss.hp = 0;
      boss.alive = false;
      boss.state = 'dead';
    }
  }

  state.particles = state.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 180 * dt;
    return p.life > 0;
  });

  state.floatTexts = state.floatTexts.filter((f) => {
    f.life -= dt;
    f.y -= 28 * dt;
    return f.life > 0;
  });

  const impsDead = state.imps.every((i) => !i.alive);
  if (impsDead && !boss.alive) {
    state.phase = 'victory';
  }
}

/** Test helpers */
export function simWindupProgress(state: SimState): number {
  return state.boss.ringProgress;
}

export function simForceWindup(state: SimState): void {
  startBossWindup(state);
}

/** Advance playing combat with no player input (for pacing tests). */
export function simAdvancePlaying(state: SimState, seconds: number): void {
  state.phase = 'playing';
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i++) {
    stepSimulation(state, 1 / 60, emptyInput());
    if (state.phase !== 'playing') break;
  }
}

export function simTickToDetonation(state: SimState): void {
  if (state.boss.state !== 'windup') startBossWindup(state);
  state.boss.windupTimer = 0.001;
  for (let i = 0; i < 24; i++) {
    stepSimulation(state, 0.02, emptyInput());
    if (state.boss.state !== 'windup' && state.boss.state !== 'detonate') break;
  }
}