import { describe, expect, it } from 'vitest';
import { createInitialState, emptyInput, setPartyCompanionStance, stepSimulation } from '../src/sim.ts';
import { heroChopConnectsToImp } from '../src/heroCloseMelee.ts';
import { chopPeakStrikeFrame } from '../src/poseGeometry.ts';
import { ARENA } from '../src/types.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';

function countCyclesWithApproachBudget(
  s: ReturnType<typeof createInitialState>,
  seconds: number,
): { cycles: number[]; maxApproachSec: number[] } {
  const cycles = s.imps.map(() => 0);
  const maxApproach = s.imps.map(() => 0);
  const phaseBefore = s.imps.map((i) => i.aiPhase);
  const retreatStart = s.imps.map(() => null as null | { x: number; y: number });
  const approachSince = s.imps.map(() => -1);

  const parkBoss = () => {
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.boss.hp = s.boss.maxHp;
    s.boss.x = 900;
    s.boss.y = 110;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
  };

  const tickImps = (countApproach: boolean) => {
    for (let i = 0; i < s.imps.length; i++) {
      const imp = s.imps[i]!;
      if (countApproach) {
        if (imp.aiPhase === 'approach') {
          if (approachSince[i]! < 0) approachSince[i] = s.elapsed;
        } else if (approachSince[i]! >= 0) {
          const dur = s.elapsed - approachSince[i]!;
          if (dur > maxApproach[i]!) maxApproach[i] = dur;
          approachSince[i] = -1;
        }
      }
      // A retreat blocked by an edge turns straight into an attack (DR-254), which is a full cycle too.
      if (phaseBefore[i] === 'retreat' && imp.aiPhase === 'charge') cycles[i]! += 1;
      if (phaseBefore[i] === 'retreat' && imp.aiPhase === 'recharge') {
        const rs = retreatStart[i];
        if (rs && Math.hypot(imp.x - rs.x, imp.y - rs.y) >= 6) cycles[i]! += 1;
      }
      if (imp.aiPhase === 'retreat' && phaseBefore[i] !== 'retreat') {
        retreatStart[i] = { x: imp.x, y: imp.y };
      }
      phaseBefore[i] = imp.aiPhase;
    }
  };

  for (let t = 0; t < seconds * 60; t++) {
    parkBoss();
    stepSimulation(s, 1 / 60, emptyInput());
    tickImps(true);
  }
  for (let i = 0; i < s.imps.length; i++) {
    const imp = s.imps[i]!;
    if (approachSince[i]! >= 0) {
      const dur = s.elapsed - approachSince[i]!;
      if (dur > maxApproach[i]!) maxApproach[i] = dur;
    }
    if (!imp.alive) continue;
  }
  return { cycles, maxApproachSec: maxApproach };
}

function qaTopLeftHoldSetup() {
  const s = createInitialState();
  s.obstacles = [...LEGACY_ARENA_OBSTACLES];
  s.phase = 'playing';
  s.paused = false;
  s.elapsed = 0;
  s.introTimer = 0;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.boss.hp = s.boss.maxHp;
  s.boss.x = 900;
  s.boss.y = 110;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
  setPartyCompanionStance(s, 'hold');
  s.hero.x = 54;
  s.hero.y = 114;
  s.hero.vx = 0;
  s.hero.vy = 0;
  const holds: [number, number][] = [
    [400, 380],
    [440, 380],
    [480, 380],
  ];
  s.companions.forEach((c, i) => {
    c.ko = false;
    c.alive = true;
    c.hp = c.maxHp;
    c.stance = 'hold';
    c.x = holds[i]![0]!;
    c.y = holds[i]![1]!;
    c.holdAnchorX = c.x;
    c.holdAnchorY = c.y;
  });
  for (const imp of s.imps) {
    imp.alive = true;
    imp.hp = imp.maxHp;
    imp.aiPhase = 'approach';
    imp.approachStuckFrames = 0;
  }
  return s;
}

describe('v0.2.20 report218 regressions (QA browser-aligned)', () => {
  it('top-left hold layout: imps cycle without wall-stall (QA hero 54,114)', () => {
    const s = qaTopLeftHoldSetup();
    const { cycles, maxApproachSec } = countCyclesWithApproachBudget(s, 23);
    for (let i = 0; i < s.imps.length; i++) {
      if (!s.imps[i]!.alive) continue;
      expect(cycles[i], `imp${i} cycles`).toBeGreaterThanOrEqual(6);
      expect(maxApproachSec[i], `imp${i} approach`).toBeLessThan(3.5);
    }
  });

  it('recharging imp holds ground and charges when hero is in lunge range after 0.7s', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0]!;
    s.hero.x = 300;
    s.hero.y = ARENA.groundY - 90;
    imp.x = s.hero.x + 28;
    imp.y = s.hero.y;
    imp.aiPhase = 'recharge';
    imp.rechargeTimer = 1.1;
    imp.rechargePhaseTotal = 1.1;
    imp.lungeCooldown = 0;
    const x0 = imp.x;
    let charged = false;
    for (let i = 0; i < 55; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (imp.aiPhase === 'charge') charged = true;
    }
    expect(Math.abs(imp.x - x0)).toBeLessThan(8);
    expect(charged).toBe(true);
  });

  it('does not auto-turn toward non-overlapping imp behind when another imp is in front', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = false;
    s.hero.x = 400;
    s.hero.y = 300;
    s.hero.facing = 'right';
    const front = s.imps[0]!;
    const rear = s.imps[1]!;
    for (const imp of s.imps) imp.alive = imp === front || imp === rear;
    front.x = s.hero.x + 32;
    front.y = s.hero.y;
    rear.x = s.hero.x - 25;
    rear.y = s.hero.y;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.facing).toBe('right');
    expect(
      heroChopConnectsToImp(
        s.hero.x,
        s.hero.y,
        'right',
        chopPeakStrikeFrame('right'),
        s.hero,
        rear,
      ),
    ).toBe(false);
  });

  it('keeps boss-facing when overlapping imp is behind during boss melee', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.hp = 400;
    s.boss.x = s.hero.x + 36;
    s.boss.y = s.hero.y;
    s.hero.facing = 'right';
    const imp = s.imps[0]!;
    for (const i of s.imps) i.alive = i === imp;
    imp.x = s.hero.x - 4;
    imp.y = s.hero.y;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.facing).toBe('right');
    expect(
      heroChopConnectsToImp(
        s.hero.x,
        s.hero.y,
        'right',
        chopPeakStrikeFrame('right'),
        s.hero,
        imp,
      ),
    ).toBe(true);
  });

  it('fast chop chase: imp survives longer and can lunge before death', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.boss.x = 40;
    s.boss.y = 40;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0]!;
    s.hero.x = 420;
    s.hero.y = 320;
    imp.x = s.hero.x + 34;
    imp.y = s.hero.y + 6;
    imp.hp = 55;
    imp.maxHp = 55;
    s.hero.recharge = s.hero.rechargeMax;
    let lunges = 0;
    let prev = imp.aiPhase;
    let framesAlive = 0;
    for (let frame = 0; frame < 60 * 30 && imp.alive; frame++) {
      framesAlive += 1;
      const dx = imp.x - s.hero.x;
      const dy = imp.y - s.hero.y;
      const input = emptyInput();
      input.moveAxis = {
        x: Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : 0,
        y: Math.abs(dy) > 2 ? (dy > 0 ? 1 : -1) : 0,
      };
      const d = Math.hypot(dx, dy);
      if (
        d < 34 &&
        !s.hero.swingActive &&
        s.hero.recharge >= s.hero.rechargeMax * 0.95 &&
        s.hero.state !== 'dodge'
      ) {
        input.attack = true;
      }
      stepSimulation(s, 1 / 60, input);
      if (imp.aiPhase === 'lunge' && prev !== 'lunge') lunges += 1;
      prev = imp.aiPhase;
    }
    expect(lunges).toBeGreaterThanOrEqual(1);
    expect(framesAlive).toBeGreaterThan(60 * 2);
  });
});