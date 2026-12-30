import { describe, expect, it } from 'vitest';
import {
  BOSS_COMPANION_BLOCK_FOCUS_DURATION,
  BOSS_COMPANION_BLOCK_TIME,
  updateBossCompanionBlockFocus,
} from '../src/bossCompanionBlock.ts';
import type { ActorBody } from '../src/combat.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import type { Boss, Companion } from '../src/types.ts';

function companionActor(c: Companion): ActorBody {
  return { id: c.id, x: c.x, y: c.y, r: c.bodyR };
}

function bossShell(overrides: Partial<Boss> = {}): Boss {
  const s = createInitialState();
  return { ...s.boss, ...overrides };
}

describe('v0.2.24 boss companion block focus', () => {
  it('switches focus after sustained companion block, not on brief contact', () => {
    const s = createInitialState();
    const boss = s.boss;
    const comp = s.companions[0]!;
    comp.x = boss.x + 36;
    comp.y = boss.y;
    const actors = [companionActor(comp)];

    updateBossCompanionBlockFocus(boss, s.companions, actors, 5, 0.2, 0, comp.x + 80, comp.y);
    expect(boss.chaseFocusCompanionId).toBeNull();

    let elapsed = 5;
    for (let i = 0; i < 5; i++) {
      elapsed += 0.11;
      updateBossCompanionBlockFocus(boss, s.companions, actors, elapsed, 0.11, 0, comp.x + 80, comp.y);
    }
    expect(boss.chaseFocusCompanionId).toBe(comp.id);
    expect(boss.chaseFocusUntil).toBeCloseTo(elapsed + BOSS_COMPANION_BLOCK_FOCUS_DURATION, 1);
  });

  it('does not switch when stopped by obstacles only (no companion actors)', () => {
    const s = createInitialState();
    const boss = s.boss;
    for (let t = 0; t < BOSS_COMPANION_BLOCK_TIME + 0.4; t += 0.1) {
      updateBossCompanionBlockFocus(boss, s.companions, [], t, 0.1, 0.02, boss.x + 120, boss.y);
    }
    expect(boss.chaseFocusCompanionId).toBeNull();
  });

  it('does not flicker between blockers once focused', () => {
    const s = createInitialState();
    const boss = s.boss;
    boss.x = 460;
    boss.y = 320;
    const a = s.companions[0]!;
    const b = s.companions[1]!;
    b.x = boss.x + 34;
    b.y = boss.y;
    boss.chaseFocusCompanionId = a.id;
    boss.chaseFocusUntil = 90;
    let elapsed = 10;
    for (let i = 0; i < 6; i++) {
      elapsed += 0.1;
      updateBossCompanionBlockFocus(
        boss,
        s.companions,
        [companionActor(b)],
        elapsed,
        0.1,
        0,
        boss.x + 90,
        boss.y,
      );
    }
    expect(boss.chaseFocusCompanionId).toBe(a.id);
  });

  it('returns to hero chase after focus timeout and enough movement', () => {
    const s = createInitialState();
    const boss = s.boss;
    const comp = s.companions[0]!;
    boss.chaseFocusCompanionId = comp.id;
    boss.chaseFocusUntil = 10;
    updateBossCompanionBlockFocus(
      boss,
      s.companions,
      [companionActor(comp)],
      10.5,
      1 / 60,
      0.35,
      comp.x,
      comp.y,
    );
    expect(boss.chaseFocusCompanionId).toBeNull();
  });

  it('requires BOSS_COMPANION_BLOCK_TIME before switching', () => {
    expect(BOSS_COMPANION_BLOCK_TIME).toBe(0.5);
  });
});

describe('v0.2.24 boss block focus integration', () => {
  it('live chase eventually focuses a blocking companion (seed 1)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = 420;
    s.hero.y = 360;
    s.boss.x = s.hero.x + 100;
    s.boss.y = s.hero.y;
    s.elapsed = 2;
    let sawFocus = false;
    for (let i = 0; i < 10 * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (s.boss.chaseFocusCompanionId) sawFocus = true;
    }
    expect(sawFocus).toBe(true);
  });
});