import { describe, expect, it } from 'vitest';
import { BOSS_CLOSE_PRESSURE } from '../src/bossDanger.ts';
import { tryStartBossClubCombo } from '../src/bossClubCombo.ts';
import { createInitialState } from '../src/sim.ts';
import { COMBAT } from '../src/types.ts';

/** v0.2.25 close-pressure file — club combo replaced stomp in v0.2.28. */
describe('v0.2.25 boss close pressure (club successor)', () => {
  it('starts club combo after hero lingers in close range', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.state = 'chase';
    for (const imp of s.imps) imp.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.bossAttackReadyAt = 0;
    s.boss.nextClubComboAt = 0;
    s.hero.x = s.boss.x + COMBAT.bodyBoss + COMBAT.bodyHero;
    s.hero.y = s.boss.y;
    s.boss.closeRangeHeroTimer = BOSS_CLOSE_PRESSURE.clubTriggerLingerSec;
    expect(tryStartBossClubCombo(s)).toBe(true);
    expect(s.boss.state).toBe('clubWindup1');
  });
});