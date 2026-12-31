import { describe, expect, it } from 'vitest';
import { chopMoveSpeedMultiplier, WALK_SPEED } from '../src/combat.ts';
import { heroChopConnectsToImp, impChopInFront } from '../src/heroCloseMelee.ts';
import {
  bladeHitsDrawnBody,
  heroChopWeaponChain,
  chopPeakStrikeFrame,
} from '../src/poseGeometry.ts';
import { dumpCombatFrame } from '../src/scenario/frameDump.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import type { Facing4 } from '../src/types.ts';

describe('hero chop body v0.2.32', () => {
  it('never locks move input during a chop', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.swingActive).toBe(true);
    expect(s.hero.moveInputLock).toBe(false);
  });

  it('moves at half walk speed while chopping', () => {
    expect(chopMoveSpeedMultiplier(true)).toBe(0.5);
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 400;
    s.hero.y = 320;
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) c.alive = false;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    const x0 = s.hero.x;
    stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    expect(s.hero.swingActive).toBe(true);
    expect(s.hero.x - x0).toBeCloseTo(WALK_SPEED * 0.5, 5);
  });

  it('faces move axis on attack press, then locks facing during chop', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.facing = 'down';
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, {
      ...emptyInput(),
      attack: true,
      moveAxis: { x: 1, y: 0 },
    });
    expect(s.hero.facing).toBe('right');
    for (let i = 0; i < 12 && s.hero.swingActive; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: -1, y: 0 } });
      expect(s.hero.facing).toBe('right');
    }
  });

  it('does not connect to an imp clearly behind facing', () => {
    const s = createInitialState();
    s.hero.x = 400;
    s.hero.y = 300;
    s.hero.facing = 'right';
    const rear = s.imps[0]!;
    for (const imp of s.imps) imp.alive = imp === rear;
    rear.x = s.hero.x - 40;
    rear.y = s.hero.y;
    expect(impChopInFront('right', s.hero, rear)).toBe(false);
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

  it('connects in front for each facing at strike', () => {
    const facings: Facing4[] = ['right', 'left', 'up', 'down'];
    for (const facing of facings) {
      const hx = 400;
      const hy = 300;
      const strike = chopPeakStrikeFrame(facing);
      let impX = hx;
      let impY = hy;
      let hit = false;
      for (let d = 8; d <= 44 && !hit; d++) {
        let tx = hx;
        let ty = hy;
        if (facing === 'right') tx += d;
        if (facing === 'left') tx -= d;
        if (facing === 'up') ty -= d;
        if (facing === 'down') ty += d;
        if (bladeHitsDrawnBody(hx, hy, facing, strike, tx, ty, 'imp')) {
          impX = tx;
          impY = ty;
          hit = true;
        }
      }
      expect(hit).toBe(true);
      const sh = createInitialState();
      sh.hero.x = hx;
      sh.hero.y = hy;
      sh.hero.facing = facing;
      const imp = sh.imps[0]!;
      imp.x = impX;
      imp.y = impY;
      expect(heroChopConnectsToImp(hx, hy, facing, strike, sh.hero, imp)).toBe(true);
    }
  });

  it('dumpCombatFrame blade matches heroChopWeaponChain with body tilt', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.recharge = s.hero.rechargeMax;
    s.boss.x = 900;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    while (s.hero.swingFrame < 7) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    const chain = heroChopWeaponChain(
      s.hero.x,
      s.hero.y,
      s.hero.facing,
      s.hero.swingFrame,
      s.hero.swingChopFull,
    );
    const dump = dumpCombatFrame(s);
    expect(dump.blade).not.toBeNull();
    expect(dump.blade!.tip.x).toBeCloseTo(chain.tip.x, 4);
    expect(dump.blade!.tip.y).toBeCloseTo(chain.tip.y, 4);
  });
});
