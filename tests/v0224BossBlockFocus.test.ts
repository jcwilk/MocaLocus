import { describe, expect, it } from 'vitest';
import {
  BOSS_COMPANION_BLOCK_FOCUS_DURATION,
  BOSS_COMPANION_BLOCK_TIME,
  BOSS_COMPANION_BLOCK_TOUCH_MARGIN,
  companionTouchingBoss,
  onBossCompanionFocusAttackEnd,
  onBossCompanionFocusAttackStart,
  tickBossCompanionFocus,
  updateBossCompanionBlockFocus,
} from '../src/bossCompanionBlock.ts';
import type { ActorBody } from '../src/combat.ts';
import { COMBAT } from '../src/types.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import type { Companion } from '../src/types.ts';

function companionActor(c: Companion): ActorBody {
  return { id: c.id, x: c.x, y: c.y, r: c.bodyR };
}

describe('v0.2.24 boss companion block focus', () => {
  it('switches focus after sustained touch block, not on brief contact', () => {
    const s = createInitialState();
    const boss = s.boss;
    const comp = s.companions[0]!;
    comp.x = boss.x + 32;
    comp.y = boss.y;
    expect(companionTouchingBoss(boss, comp)).toBe(true);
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

  it('does not focus on a companion far down the path when only walls block', () => {
    const s = createInitialState();
    const boss = s.boss;
    boss.x = 400;
    boss.y = 300;
    const comp = s.companions[0]!;
    comp.x = boss.x + 170;
    comp.y = boss.y;
    expect(companionTouchingBoss(boss, comp)).toBe(false);
    const maxTouch =
      boss.bodyR + comp.bodyR + BOSS_COMPANION_BLOCK_TOUCH_MARGIN;
    expect(Math.hypot(comp.x - boss.x, comp.y - boss.y)).toBeGreaterThan(maxTouch + 50);

    for (let t = 0; t < BOSS_COMPANION_BLOCK_TIME + 0.5; t += 0.1) {
      updateBossCompanionBlockFocus(
        boss,
        s.companions,
        [],
        t,
        0.1,
        0.02,
        boss.x + 120,
        boss.y,
      );
    }
    expect(boss.chaseFocusCompanionId).toBeNull();
  });

  it('clears focus after slam completes when focus window expired mid-attack', () => {
    const s = createInitialState();
    const boss = s.boss;
    const comp = s.companions[0]!;
    boss.chaseFocusCompanionId = comp.id;
    boss.chaseFocusUntil = 10;
    boss.chaseFocusAttackOpen = false;
    boss.state = 'windup';

    tickBossCompanionFocus(boss, s.companions, 10.6);
    expect(boss.chaseFocusCompanionId).toBe(comp.id);
    expect(boss.chaseFocusExpireAfterAttack).toBe(true);

    onBossCompanionFocusAttackStart(boss);
    onBossCompanionFocusAttackEnd(boss, 11);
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
      tickBossCompanionFocus(boss, s.companions, elapsed);
    }
    expect(boss.chaseFocusCompanionId).toBe(a.id);
  });

  it('clears focus in chase when wall-clock window ends', () => {
    const s = createInitialState();
    const boss = s.boss;
    boss.state = 'chase';
    const comp = s.companions[0]!;
    boss.chaseFocusCompanionId = comp.id;
    boss.chaseFocusUntil = 10;
    tickBossCompanionFocus(boss, s.companions, 10.5);
    expect(boss.chaseFocusCompanionId).toBeNull();
  });

  it('requires BOSS_COMPANION_BLOCK_TIME before switching', () => {
    expect(BOSS_COMPANION_BLOCK_TIME).toBe(0.5);
    expect(COMBAT.bodyBoss).toBe(22);
  });
});

describe('v0.2.24 boss block focus integration', () => {
  it('live chase can focus a touching blocker (seed 1)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = 420;
    s.hero.y = 360;
    s.boss.x = s.hero.x + 55;
    s.boss.y = s.hero.y;
    s.companions[0]!.x = s.boss.x + 30;
    s.companions[0]!.y = s.boss.y;
    s.elapsed = 2;
    let sawFocus = false;
    for (let i = 0; i < 10 * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (s.boss.chaseFocusCompanionId) sawFocus = true;
    }
    // v0.2.50 / DR-286: ranged allies step back instead of body-blocking the boss, so the live
    // chase no longer produces a blocker focus. The focus rule itself is unchanged (unit tests above).
    expect(sawFocus).toBe(false);
    expect(s.companions.some((c) => c.alive && !c.ko)).toBe(true);
  });
});