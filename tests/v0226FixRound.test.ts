import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import {
  facingUnitVector,
  impCorpseDrawActive,
  impKnockbackBlocksAiMovement,
  beginVictimKnockback,
  beginVictimLightHit,
  beginVictimStrongHit,
  victimDrawMods,
  KNOCKBACK_TRAVEL_FRAMES,
} from '../src/victimHitVisual.ts';
import { resolveClubComboStrikeHits } from '../src/bossClubCombo.ts';
import { listActorLayerTiesForTest } from '../src/render.ts';
import * as audio from '../src/audio.ts';

describe('v0.2.26 fix round', () => {
  it('1: victim lean uses hitFromFacing as away direction (all four axes)', () => {
    expect(facingUnitVector('right')).toEqual({ x: 1, y: 0 });
    const imp = createInitialState().imps[0]!;
    beginVictimLightHit(imp, 'right');
    imp.victimVisualFrame = 1;
    expect(victimDrawMods(imp).torsoOx).toBeGreaterThan(0);
    beginVictimLightHit(imp, 'left');
    imp.victimVisualFrame = 1;
    expect(victimDrawMods(imp).torsoOx).toBeLessThan(0);
    beginVictimLightHit(imp, 'up');
    imp.victimVisualFrame = 1;
    expect(victimDrawMods(imp).torsoOy).toBeLessThan(0);
    beginVictimLightHit(imp, 'down');
    imp.victimVisualFrame = 1;
    expect(victimDrawMods(imp).torsoOy).toBeGreaterThan(0);
  });

  it('2: full knockback blocks imp AI movement until travel frames complete', () => {
    const imp = createInitialState().imps[0]!;
    beginVictimKnockback(imp, 'right', 18);
    expect(impKnockbackBlocksAiMovement(imp)).toBe(true);
    imp.knockbackTravelFrame = KNOCKBACK_TRAVEL_FRAMES;
    expect(impKnockbackBlocksAiMovement(imp)).toBe(false);
    beginVictimLightHit(imp, 'right');
    expect(impKnockbackBlocksAiMovement(imp)).toBe(false);
  });

  it('3: dead imp stays in render actor layer until death anim completes', () => {
    const s = createInitialState();
    const imp = s.imps[0]!;
    imp.alive = false;
    imp.deathAnimFrame = 0;
    expect(impCorpseDrawActive(imp)).toBe(true);
    expect(listActorLayerTiesForTest(s)).toContain(`c-${imp.id}`);
    imp.deathAnimFrame = 26;
    expect(listActorLayerTiesForTest(s)).not.toContain(`c-${imp.id}`);
  });

  it('7: living boss gets non-zero victim draw mods on chop flinch', () => {
    const boss = createInitialState().boss;
    beginVictimLightHit(boss, 'left');
    boss.victimVisualFrame = 2;
    const weak = victimDrawMods(boss, { bossHalf: true });
    expect(Math.abs(weak.torsoOx) + Math.abs(weak.torsoOy)).toBeGreaterThan(0);
    beginVictimKnockback(boss, 'right', 12);
    boss.victimVisualFrame = 4;
    const full = victimDrawMods(boss, { bossHalf: false });
    expect(Math.abs(full.bodyRotDeg)).toBeGreaterThan(Math.abs(weak.bodyRotDeg));
  });

  it('9: companion strong hit clears with visual timer', () => {
    const comp = createInitialState().companions[0]!;
    beginVictimStrongHit(comp, 'up');
    expect(comp.victimHitStrong).toBe(true);
    expect(comp.hitReactionTimer).toBeGreaterThan(0);
    for (let i = 0; i < 25; i++) {
      comp.hitReactionTimer = Math.max(0, comp.hitReactionTimer - 1 / 60);
    }
    expect(comp.hitReactionTimer).toBe(0);
  });

  describe('10: hit sounds on club and companion', () => {
    beforeEach(() => {
      vi.spyOn(audio, 'sfxHit').mockImplementation(() => {});
    });

    it('plays on club hero and companion hits', () => {
      const s = createInitialState();
      s.phase = 'playing';
      s.boss.alive = true;
      s.boss.state = 'clubStrike1';
      s.boss.clubComboFacing = 'right';
      s.boss.clubComboPhaseT = 0.98;
      s.boss.clubComboStrike1Resolved = false;
      s.boss.clubComboHitIds = new Set();
      s.boss.clubComboSweepAnglePrev = 80;
      s.boss.x = 400;
      s.boss.y = 320;
      s.hero.x = s.boss.x + 54;
      s.hero.y = s.boss.y;
      s.hero.hp = 100;
      s.companions[0]!.alive = true;
      s.companions[0]!.ko = false;
      s.companions[0]!.x = s.boss.x + 52;
      s.companions[0]!.y = s.boss.y;
      resolveClubComboStrikeHits(s, 1);
      expect(audio.sfxHit).toHaveBeenCalled();
      expect((audio.sfxHit as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(2);
    });
  });
});