import { describe, expect, it } from 'vitest';
import { BOSS_CLOSE_PRESSURE } from '../src/bossDanger.ts';
import { WALK_SPEED } from '../src/combat.ts';
import {
  armHeroPostChopSlow,
  HERO_POST_CHOP_SLOW_MULT,
  heroWalkSpeedMultiplier,
  tickHeroPostChopSlow,
} from '../src/heroPostChopSlow.ts';
import {
  isBossCloseStompState,
  resolveBossCloseStompHits,
  tryStartBossCloseStomp,
} from '../src/bossCloseStomp.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { COMBAT } from '../src/types.ts';

describe('v0.2.25 boss close pressure', () => {
  it('starts stomp after hero lingers in close range', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.bossAttackReadyAt = 0;
    s.boss.nextStompAt = 0;
    const touch = COMBAT.bodyBoss + COMBAT.bodyHero;
    s.hero.x = s.boss.x + touch;
    s.hero.y = s.boss.y;
    s.boss.closeRangeHeroTimer = BOSS_CLOSE_PRESSURE.stompTriggerLingerSec;
    expect(tryStartBossCloseStomp(s)).toBe(true);
    expect(s.boss.state).toBe('stompWindup');
  });

  it('stomp hits hero in radius but not through pillar cover', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'stompStrike';
    s.boss.stompStrikeResolved = false;
    for (const imp of s.imps) imp.alive = false;
    s.hero.x = s.boss.x + 20;
    s.hero.y = s.boss.y;
  const hp0 = s.hero.hp;
    const hits = resolveBossCloseStompHits(s);
    expect(hits).toBe(1);
    expect(s.hero.hp).toBe(hp0 - BOSS_CLOSE_PRESSURE.stompHeroDamage);

    const covered = createInitialState();
    covered.phase = 'playing';
    covered.boss.state = 'stompStrike';
    covered.boss.stompStrikeResolved = false;
    for (const imp of covered.imps) imp.alive = false;
    const o = { x: covered.boss.x + 10, y: covered.boss.y - 40, w: 24, h: 120 };
    covered.obstacles = [o];
    covered.hero.x = covered.boss.x + 50;
    covered.hero.y = covered.boss.y;
    const hitsCovered = resolveBossCloseStompHits(covered);
    expect(hitsCovered).toBe(0);
  });

  it('hero can escape stomp radius from touch during wind-up at post-chop slow', () => {
    const s = createInitialState();
    s.phase = 'playing';
    for (const imp of s.imps) imp.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.boss.state = 'stompWindup';
    s.boss.stompPhaseTotal = BOSS_CLOSE_PRESSURE.stompWindupSec;
    s.boss.stompTimer = s.boss.stompPhaseTotal;
    const touch = COMBAT.bodyBoss + COMBAT.bodyHero;
    s.hero.x = s.boss.x + touch;
    s.hero.y = s.boss.y;
    armHeroPostChopSlow(s.hero);
    const frames = Math.ceil(BOSS_CLOSE_PRESSURE.stompWindupSec * 60);
    for (let i = 0; i < frames; i++) {
      tickHeroPostChopSlow(s.hero, 1 / 60);
      const mult = heroWalkSpeedMultiplier(s.hero);
      s.hero.x += WALK_SPEED * mult;
    }
    const dist = Math.hypot(s.hero.x - s.boss.x, s.hero.y - s.boss.y);
    expect(dist).toBeGreaterThan(BOSS_CLOSE_PRESSURE.stompRadius + 4);
  });

  it('steps stomp through strike without leaving chase permanently', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'stompWindup';
    s.boss.stompPhaseTotal = BOSS_CLOSE_PRESSURE.stompWindupSec;
    s.boss.stompTimer = s.boss.stompPhaseTotal;
    for (const imp of s.imps) imp.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    const total =
      BOSS_CLOSE_PRESSURE.stompWindupSec +
      BOSS_CLOSE_PRESSURE.stompStrikeSec +
      BOSS_CLOSE_PRESSURE.stompRecoverSec +
      0.05;
    for (let i = 0; i < total * 60; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(isBossCloseStompState(s.boss.state)).toBe(false);
    expect(s.boss.state).toBe('chase');
  });
});