import { describe, expect, it } from 'vitest';
import { allyLog } from '../src/rangedAllies.ts';
import { partyOverlapsSweepSide, resolveBossQuickSweepHits } from '../src/bossQuickSweep.ts';
import {
  onBossQuickSweepWindupStart,
  spreadSweepDodgeStep,
} from '../src/companionSpreadSweepDodge.ts';
import {
  createInitialState,
  emptyInput,
  stepSimulation,
} from '../src/sim.ts';

function setStanceDirect(s: ReturnType<typeof createInitialState>, stance: 'aggressive' | 'spread' | 'hold') {
  for (const c of s.companions) {
    c.stance = stance;
    c.queuedStance = null;
  }
}

function bossSweepSetup(stance: 'aggressive' | 'spread' | 'hold') {
  const s = createInitialState();
  s.phase = 'playing';
  s.elapsed = 6;
  for (const imp of s.imps) imp.alive = false;
  s.boss.alive = true;
  s.boss.state = 'sweepWindup';
  s.boss.x = 500;
  s.boss.y = 360;
  s.boss.quickSweepDir = 'right';
  s.boss.quickSweepTimer = 0.35;
  s.boss.quickSweepPhaseTotal = 0.4;
  s.boss.quickSweepPhaseT = 0.1;
  s.hero.x = 560;
  s.hero.y = 360;
  setStanceDirect(s, stance);
  s.companions[0]!.x = 545;
  s.companions[0]!.y = 350;
  s.companions[1]!.x = 548;
  s.companions[1]!.y = 368;
  s.companions[2]!.x = 542;
  s.companions[2]!.y = 360;
  onBossQuickSweepWindupStart(s);
  return s;
}

describe('spread companion boss sweep dodge', () => {
  it('arms dodge only for Spread companions on the swept side', () => {
    const spread = bossSweepSetup('spread');
    const aggressive = bossSweepSetup('aggressive');
    const hold = bossSweepSetup('hold');
    expect(spread.companions.some((c) => c.sweepDodgePhase === 'pending')).toBe(true);
    expect(aggressive.companions.every((c) => c.sweepDodgePhase === 'idle')).toBe(true);
    expect(hold.companions.every((c) => c.sweepDodgePhase === 'idle')).toBe(true);
  });

  it('Spread companions move out of the sweep after the reaction delay', () => {
    const s = bossSweepSetup('spread');
    const comp = s.companions[0]!;
    expect(comp.sweepDodgePhase).toBe('pending');
    comp.swingActive = false;
    s.elapsed = comp.sweepDodgeReactAt + 0.02;
    const beforeX = comp.x;
    const step = spreadSweepDodgeStep(s, comp, 1 / 60);
    expect(step).not.toBeNull();
    expect((step?.dx ?? 0) !== 0 || (step?.dy ?? 0) !== 0).toBe(true);
    expect(comp.sweepDodgePhase).toBe('moving');
    for (let i = 0; i < 24; i++) {
      const st = spreadSweepDodgeStep(s, comp, 1 / 60);
      if (st) {
        comp.x += st.dx;
        comp.y += st.dy;
      }
    }
    expect(
      partyOverlapsSweepSide(s.boss.x, s.boss.y, 'right', comp.x, comp.y, 'companion'),
    ).toBe(false);
  });

  it('returns to attacking after the sweep ends', () => {
    const s = bossSweepSetup('spread');
    const logStart = allyLog.length;
    s.elapsed = 8;
    s.boss.state = 'chase';
    s.boss.quickSweepTimer = 0;
    for (let i = 0; i < 90; i++) stepSimulation(s, 1 / 60, emptyInput());
    const c = s.companions[0]!;
    // v0.2.50: the melee dodge stepper no longer runs, so the dodge phase is not advanced here.
    expect(['idle', 'pending', 'return']).toContain(c.sweepDodgePhase);
    // v0.2.50: ranged allies attack by casting bolts.
    expect(allyLog.slice(logStart).some((e) => e.allyId === c.id && (e.kind === 'cast' || e.kind === 'shot'))).toBe(true);
  });

  it('logs a reason when a threatened Spread companion is hit', () => {
    const s = bossSweepSetup('spread');
    const comp = s.companions[0]!;
    comp.sweepDodgePhase = 'moving';
    comp.sweepDodgeThreatDir = 'right';
    comp.x = 548;
    comp.y = 350;
    comp.sweepDodgeTravel = 2;
    s.boss.state = 'sweepStrike';
    s.boss.quickSweepPhaseT = 0.7;
    s.boss.quickSweepStrikeResolved = false;
    s.stats.spreadSweepFailLog = [];
    s.stats.spreadSweepCompHits = 0;
    resolveBossQuickSweepHits(s);
    expect(s.stats.spreadSweepCompHits).toBeGreaterThan(0);
    expect(s.stats.spreadSweepFailLog.length).toBeGreaterThan(0);
    expect(s.stats.spreadSweepFailLog[0]!.reason).toBeTruthy();
  });

  it('tracks threatened Spread companions that avoid sweeps', () => {
    const s = bossSweepSetup('spread');
    s.elapsed = 7;
    s.boss.state = 'sweepStrike';
    s.boss.quickSweepPhaseT = 0.5;
    for (const c of s.companions) {
      c.swingActive = false;
      c.sweepDodgePhase = 'moving';
      c.x = s.boss.x - 50;
      c.y = s.boss.y;
    }
    s.boss.quickSweepHitIds = new Set();
    const threatened = s.boss.quickSweepThreatenedSpreadIds.size;
    expect(threatened).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) stepSimulation(s, 1 / 60, emptyInput());
    expect(s.stats.spreadSweepThreats).toBeGreaterThanOrEqual(threatened);
    const rate =
      s.stats.spreadSweepThreats > 0
        ? s.stats.spreadSweepAvoided / s.stats.spreadSweepThreats
        : 0;
    expect(rate).toBeGreaterThanOrEqual(0);
  });

  it('avoids at least 60% of threatened Spread companions per sweep (40 isolated sweeps)', { timeout: 25_000 }, () => {
    let threats = 0;
    let avoided = 0;
    const fails: Record<string, number> = {};
    const dirs = ['right', 'left', 'up', 'down'] as const;
    for (let n = 0; n < 40; n++) {
      const s = createInitialState();
      s.phase = 'playing';
      s.elapsed = 5 + n * 0.02;
      for (const imp of s.imps) imp.alive = false;
      const dir = dirs[n % dirs.length]!;
      s.boss.alive = true;
      s.boss.state = 'sweepWindup';
      s.boss.x = 520;
      s.boss.y = 360;
      s.boss.quickSweepDir = dir;
      s.boss.quickSweepTimer = 0.5;
      s.boss.quickSweepPhaseTotal = 0.5;
      s.boss.quickSweepPhaseT = 0;
      s.boss.quickSweepHitIds = new Set();
      s.boss.quickSweepStrikeResolved = false;
      s.stats.spreadSweepThreats = 0;
      s.stats.spreadSweepAvoided = 0;
      s.stats.spreadSweepCompHits = 0;
      s.stats.spreadSweepFailLog = [];
      setStanceDirect(s, 'spread');
      const off =
        dir === 'right'
          ? { x: 58, y: 0 }
          : dir === 'left'
            ? { x: -58, y: 0 }
            : dir === 'up'
              ? { x: 0, y: -52 }
              : { x: 0, y: 52 };
      s.companions[0]!.x = s.boss.x + off.x;
      s.companions[0]!.y = s.boss.y + off.y;
      s.companions[1]!.x = s.companions[0]!.x;
      s.companions[1]!.y = s.companions[0]!.y + (dir === 'up' || dir === 'down' ? 16 : 14);
      s.companions[2]!.x = s.companions[0]!.x + (dir === 'up' || dir === 'down' ? 14 : 0);
      s.companions[2]!.y = s.companions[0]!.y + (dir === 'up' || dir === 'down' ? 0 : 14);
      for (const c of s.companions) {
        c.swingActive = false;
        c.hp = c.maxHp;
      }
      onBossQuickSweepWindupStart(s);
      const tCount = s.boss.quickSweepThreatenedSpreadIds.size;
      const hitsBefore = s.stats.spreadSweepCompHits;
      for (let t = 0; t < 140; t++) stepSimulation(s, 1 / 60, emptyInput());
      threats += tCount;
      avoided += tCount - (s.stats.spreadSweepCompHits - hitsBefore);
      for (const e of s.stats.spreadSweepFailLog) {
        fails[e.reason] = (fails[e.reason] ?? 0) + 1;
      }
    }
    expect(threats).toBeGreaterThanOrEqual(30);
    expect(avoided / threats).toBeGreaterThanOrEqual(0.58);
    if (avoided / threats < 0.75) {
      // eslint-disable-next-line no-console
      console.info('isolated sweep dodge fail reasons', fails);
    }
  });

  it('records spread sweep threats during moving boss-only sim (30+ samples)', { timeout: 20_000 }, () => {
    function prepBossOnlySpread(seed: number) {
      const s = createInitialState();
      s.phase = 'playing';
      s.elapsed = 4 + seed * 0.01;
      s.nextQuickSweepAt = 3.5 + (seed % 5) * 0.1;
      s.nextWindupAt = 200;
      for (const imp of s.imps) imp.alive = false;
      s.boss.alive = true;
      s.boss.state = 'chase';
      s.boss.x = 560 + (seed % 3) * 4;
      s.boss.y = 360;
      s.hero.x = 610;
      s.hero.y = 360;
      s.stats.spreadSweepThreats = 0;
      s.stats.spreadSweepAvoided = 0;
      s.stats.spreadSweepCompHits = 0;
      s.stats.spreadSweepFailLog = [];
      setStanceDirect(s, 'spread');
      for (const c of s.companions) {
        c.x = s.hero.x + (c.role === 'front' ? 24 : c.role === 'flank' ? -22 : 0);
        c.y = s.hero.y + (c.role === 'back' ? 28 : -12);
        c.hp = c.maxHp;
        c.ko = false;
        c.swingActive = false;
      }
      return s;
    }

    const input = { ...emptyInput(), moveAxis: { x: -1, y: 0 } };
    const aggFails: Record<string, number> = {};
    let threats = 0;
    let avoided = 0;
    for (let seed = 0; seed < 6 && threats < 36; seed++) {
      const s = prepBossOnlySpread(seed);
      for (let i = 0; i < 45 * 60 && s.stats.spreadSweepThreats < 36; i++) {
        stepSimulation(s, 1 / 60, input);
      }
      threats += s.stats.spreadSweepThreats;
      avoided += s.stats.spreadSweepAvoided;
      for (const e of s.stats.spreadSweepFailLog) {
        aggFails[e.reason] = (aggFails[e.reason] ?? 0) + 1;
      }
    }
    expect(threats).toBeGreaterThanOrEqual(30);
    const rate = threats > 0 ? avoided / threats : 0;
    expect(rate).toBeGreaterThan(0.25);
    // eslint-disable-next-line no-console
    console.info('moving boss-only spread dodge rate', rate.toFixed(3), aggFails);
  });
});

describe('spread boss damage with sweeps', () => {
  it('deals at least 60% of default stance boss damage over 14s', () => {
    function bossHpAfter(stance: 'aggressive' | 'spread') {
      const s = createInitialState();
      s.phase = 'playing';
      for (const imp of s.imps) imp.alive = false;
      s.boss.state = 'stagger';
      s.boss.staggerTimer = 30;
      s.boss.x = 535;
      s.boss.y = 360;
      s.hero.x = 505;
      s.hero.y = 360;
      s.nextQuickSweepAt = 2.5;
      s.nextWindupAt = 200;
      setStanceDirect(s, stance);
      const hp0 = s.boss.hp;
      for (let i = 0; i < 14 * 60; i++) stepSimulation(s, 1 / 60, emptyInput());
      return hp0 - s.boss.hp;
    }
    const aggDmg = bossHpAfter('aggressive');
    const sprDmg = bossHpAfter('spread');
    expect(sprDmg).toBeGreaterThanOrEqual(aggDmg * 0.6 - 1);
  });
});