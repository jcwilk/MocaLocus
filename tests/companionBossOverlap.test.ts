import { describe, expect, it } from 'vitest';
import {
  companionOverlapsBossBody,
  SPREAD_MIN_HERO_DIST,
  SPREAD_MIN_PEER_DIST,
} from '../src/companions.ts';
import { createInitialState, emptyInput, setPartyCompanionStance, stepSimulation } from '../src/sim.ts';

describe('spread companions vs boss body', () => {
  it('keeps companions out of the boss drawn body during spread boss fight', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = true;
    setPartyCompanionStance(s, 'spread');
    s.paused = false;
    s.hero.x = 420;
    s.hero.y = 360;
    s.boss.alive = true;
    s.boss.x = s.hero.x + 110;
    s.boss.y = s.hero.y;
    s.boss.state = 'stagger';
    s.boss.staggerTimer = 12;
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) {
      c.x = s.hero.x + 8;
      c.y = s.hero.y + 8;
    }
    let overlapFrames = 0;
    let samples = 0;
    for (let i = 0; i < 540; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (i % 6 !== 0) continue;
      samples++;
      for (const c of s.companions) {
        if (c.ko || !c.alive) continue;
        if (companionOverlapsBossBody(c, s.boss)) overlapFrames++;
      }
    }
    expect(samples).toBeGreaterThan(40);
    expect(overlapFrames / samples).toBeLessThan(0.08);
  });

  it('still respects spread minimum spacing samples', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = true;
    setPartyCompanionStance(s, 'spread');
    s.paused = false;
    s.hero.x = 420;
    s.hero.y = 360;
    s.boss.alive = true;
    s.boss.x = s.hero.x + 110;
    s.boss.y = s.hero.y;
    s.boss.state = 'stagger';
    s.boss.staggerTimer = 12;
    for (const imp of s.imps) imp.alive = false;
    let violations = 0;
    let spacingChecks = 0;
    for (let i = 0; i < 360; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
      if (i % 12 !== 0) continue;
      const live = s.companions.filter((c) => !c.ko && c.alive);
      const spaced = (c: (typeof live)[0]) =>
        !c.swingActive && c.meleePhase === 'wait' && c.recoverTime <= 0;
      for (const c of live) {
        if (!spaced(c)) continue;
        spacingChecks++;
        if (Math.hypot(c.x - s.hero.x, c.y - s.hero.y) < SPREAD_MIN_HERO_DIST - 6) violations++;
      }
      for (let a = 0; a < live.length; a++) {
        for (let b = a + 1; b < live.length; b++) {
          if (!spaced(live[a]!) || !spaced(live[b]!)) continue;
          spacingChecks++;
          const d = Math.hypot(live[a]!.x - live[b]!.x, live[a]!.y - live[b]!.y);
          if (d < SPREAD_MIN_PEER_DIST - 6) violations++;
        }
      }
    }
    expect(spacingChecks).toBeGreaterThan(20);
    expect(violations / spacingChecks).toBeLessThan(0.22);
  });
});