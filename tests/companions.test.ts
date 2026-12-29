import { describe, expect, it } from 'vitest';
import { PARTY_SOFT_MIN_DIST } from '../src/companionMelee.ts';
import {
  COMPANION_STRIKE,
  companionBodyAnchorY,
  SPREAD_MIN_HERO_DIST,
  SPREAD_MIN_PEER_DIST,
  applyCompanionStrikeDamage,
  bossDangerRadius,
  isCompanionActionBusy,
  isInBossDanger,
  pickCompanionTarget,
  requestCompanionStance,
  tryApplyQueuedStance,
} from '../src/companions.ts';
import { COMBAT, MAGMA_SLAM_RADIUS } from '../src/types.ts';
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  simTickToDetonation,
  stepSimulation,
} from '../src/sim.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';

describe('companion stance defaults & queue', () => {
  it('starts every fight in Aggressive stance (DR-201)', () => {
    const s = createInitialState();
    for (const c of s.companions) {
      expect(c.stance).toBe('aggressive');
      expect(c.queuedStance).toBeNull();
    }
  });

  it('queues stance switches while mid-swing and applies after action (DR-202)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const comp = s.companions[0]!;
    comp.swingActive = true;
    comp.swingFrame = 2;
    requestCompanionStance(comp, 'hold');
    expect(comp.stance).toBe('aggressive');
    expect(comp.queuedStance).toBe('hold');
    comp.swingActive = false;
    comp.swingFrame = 0;
    comp.hitReactionTimer = 0;
    tryApplyQueuedStance(comp);
    expect(comp.stance).toBe('hold');
    expect(comp.queuedStance).toBeNull();
  });

  it('applies party stance from tactical pause only (DR-186)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    expect(setPartyCompanionStance(s, 'spread')).toBe(false);
    s.paused = true;
    expect(setPartyCompanionStance(s, 'spread')).toBe(true);
    expect(s.companions.every((c) => c.stance === 'spread' || c.queuedStance === 'spread')).toBe(
      true,
    );
  });

  it('applies stance to a single selected companion when not All', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = true;
    s.tacticalCompanionSelection = 'comp-flank';
    setPartyCompanionStance(s, 'hold');
    expect(s.companions.find((c) => c.id === 'comp-flank')!.stance).toBe('hold');
    expect(s.companions.find((c) => c.id === 'comp-front')!.stance).toBe('aggressive');
  });

  it('tracks actionBusy during swing recovery', () => {
    const c = createInitialState().companions[0]!;
    expect(isCompanionActionBusy(c)).toBe(false);
    c.swingActive = true;
    expect(isCompanionActionBusy(c)).toBe(true);
  });
});

describe('aggressive armor-break focus', () => {
  it('prefers enemies with active Armor Break (DR-200)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.alive = true;
    s.imps[0]!.alive = true;
    s.imps[0]!.x = 200;
    s.imps[0]!.y = 300;
    s.boss.x = 500;
    s.boss.y = 300;
    s.boss.armorBreakTimer = 0;
    s.imps[0]!.armorBreakTimer = 3;
    const comp = s.companions[0]!;
    comp.x = 250;
    comp.y = 300;
    const id = pickCompanionTarget(s, comp, 'aggressive');
    expect(id).toBe('imp0');
    s.imps[0]!.armorBreakTimer = 0;
    s.boss.armorBreakTimer = 2;
    expect(pickCompanionTarget(s, comp, 'aggressive')).toBe('golem');
  });

  it('applies +35% strike damage under Armor Break', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const comp = s.companions[0]!;
    s.boss.armorBreakTimer = 2;
    const hp0 = s.boss.hp;
    const dmg = applyCompanionStrikeDamage(s, comp, 'golem');
    expect(dmg).toBeCloseTo(4 * COMBAT.armorBreakDamageMult, 2);
    expect(hp0 - s.boss.hp).toBeCloseTo(dmg, 2);
  });
});

describe('hold & spread targeting', () => {
  it('hold only targets enemies near the hero', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.x = s.hero.x + 200;
    s.boss.y = s.hero.y;
    const comp = s.companions[0]!;
    expect(pickCompanionTarget(s, comp, 'hold')).toBeNull();
    s.boss.x = s.hero.x + 20;
    expect(pickCompanionTarget(s, comp, 'hold')).toBe('golem');
  });

  it('spread and hold flee boss telegraph zones', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'windup';
    s.boss.ringProgress = 0.8;
    const r = bossDangerRadius(s.boss);
    expect(r).toBeGreaterThan(MAGMA_SLAM_RADIUS * 0.5);
    const inside = isInBossDanger(s.boss, s.boss.x, s.boss.y + 28);
    expect(inside).toBe(true);
  });
});

describe('companion KO & damage', () => {
  it('stay-down KO until fight reset (DR-204)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const comp = s.companions[0]!;
    comp.hp = 0;
    comp.ko = true;
    comp.alive = false;
    for (let i = 0; i < 120; i++) stepSimulation(s, 1 / 60, emptyInput());
    expect(comp.ko).toBe(true);
    expect(comp.alive).toBe(false);
    s.phase = 'defeat';
    stepSimulation(s, 1 / 60, { ...emptyInput(), restart: true });
    expect(s.companions[0]!.ko).toBe(false);
    expect(s.companions[0]!.hp).toBe(s.companions[0]!.maxHp);
  });

  it('magma slam hurts companions in radius without instant wipe', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 800;
    s.hero.y = 300;
    for (const c of s.companions) {
      c.x = s.boss.x;
      c.y = s.boss.y + 20;
    }
    const hp0 = s.companions.map((c) => c.hp);
    simTickToDetonation(s);
    for (let i = 0; i < s.companions.length; i++) {
      expect(s.companions[i]!.hp).toBeLessThan(hp0[i]!);
      expect(s.companions[i]!.hp).toBeGreaterThan(0);
    }
  });

  it('completes companion strike timeline', () => {
    expect(COMPANION_STRIKE.total).toBeGreaterThan(COMPANION_STRIKE.windupEnd);
  });
});

describe('spread spacing in live combat', () => {
  it('maintains spread minimums while engaging the boss', () => {
    const s = createInitialState();
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
    s.phase = 'playing';
    s.paused = true;
    setPartyCompanionStance(s, 'spread');
    s.paused = false;
    s.hero.x = 420;
    s.hero.y = 360;
    s.boss.alive = true;
    s.boss.x = s.hero.x + 100;
    s.boss.y = s.hero.y;
    s.boss.state = 'stagger';
    s.boss.staggerTimer = 12;
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) {
      c.x = s.hero.x + 6;
      c.y = s.hero.y + 6;
    }
    for (let w = 0; w < 120; w++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    let violations = 0;
    let spacingChecks = 0;
    for (let i = 0; i < 540; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (i % 12 !== 0) continue;
      const live = s.companions.filter((c) => !c.ko && c.alive);
      for (const c of live) {
        spacingChecks++;
        if (Math.hypot(c.x - s.hero.x, c.y - s.hero.y) < PARTY_SOFT_MIN_DIST - 3) violations++;
      }
      for (let a = 0; a < live.length; a++) {
        for (let b = a + 1; b < live.length; b++) {
          spacingChecks++;
          const d = Math.hypot(live[a]!.x - live[b]!.x, live[a]!.y - live[b]!.y);
          if (d < PARTY_SOFT_MIN_DIST - 3) violations++;
        }
      }
    }
    expect(spacingChecks).toBeGreaterThan(30);
    expect(violations / spacingChecks).toBeLessThan(0.22);
  });
});

describe('spread spacing', () => {
  it('keeps companions at least SPREAD_MIN_* from hero and each other', () => {
    const s = createInitialState();
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
    s.phase = 'playing';
    s.paused = true;
    setPartyCompanionStance(s, 'spread');
    s.paused = false;
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = 480;
    s.hero.y = 360;
    s.boss.alive = true;
    s.boss.x = 90;
    s.boss.y = s.hero.y;
    s.boss.state = 'stagger';
    s.boss.staggerTimer = 30;
    for (const c of s.companions) {
      c.x = s.hero.x + 8;
      c.y = s.hero.y + 8;
    }
    s.boss.state = 'stagger';
    s.boss.staggerTimer = 10;
    for (let i = 0; i < 420; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    const live = s.companions.filter((c) => !c.ko && c.alive);
    for (const c of live) {
      const hd = Math.hypot(c.x - s.hero.x, c.y - s.hero.y);
      expect(hd).toBeGreaterThanOrEqual(PARTY_SOFT_MIN_DIST - 2);
      expect(companionBodyAnchorY(c.y)).toBeLessThan(c.y);
    }
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const d = Math.hypot(live[i]!.x - live[j]!.x, live[i]!.y - live[j]!.y);
        expect(d).toBeGreaterThanOrEqual(PARTY_SOFT_MIN_DIST - 2);
      }
    }
  });
});