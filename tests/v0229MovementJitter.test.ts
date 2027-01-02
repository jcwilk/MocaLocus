import { describe, expect, it } from 'vitest';
import {
  clearMoveHeading,
  resolveMoveHeading,
  tryContactMove,
} from '../src/contactMove.ts';
import {
  enforcePartySoftSeparation,
  pickCompanionTargetResolved,
  softenCompanionMovement,
} from '../src/companionMelee.ts';
import { passThroughIdsForMover } from '../src/movementPolicy.ts';
import { applySpreadSweepDodgeSlide } from '../src/companionSpreadSweepDodge.ts';
import { beginImpChargeFromBlockedRetreat, initImpAiFields } from '../src/impAI.ts';
import type { ActorBody } from '../src/combat.ts';
import { applyImpContactMove } from '../src/tickContactMove.ts';
import { createInitialState, emptyInput, stepSimulation } from '../src/sim.ts';
import { ARENA } from '../src/types.ts';

const WALK_BOUNDS = { minX: 40, maxX: 920, minY: 100, maxY: ARENA.groundY };

describe('v0.2.29 movement jitter', () => {
  it('allies pass through allies (no separation push)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const a = s.companions[0]!;
    const b = s.companions[1]!;
    a.x = 200;
    a.y = 320;
    b.x = 210;
    b.y = 320;
    const ax = a.x;
    const bx = b.x;
    enforcePartySoftSeparation(s);
    softenCompanionMovement(s, a, { dx: 3, dy: 0, facing: a.facing, startSwing: false });
    expect(a.x).toBeCloseTo(ax, 1);
    expect(b.x).toBeCloseTo(bx, 1);
    const pass = passThroughIdsForMover(s, a.id);
    expect(pass.has(b.id)).toBe(true);
    expect(pass.has(s.hero.id)).toBe(true);
  });

  it('imps pass through other imps', () => {
    const s = createInitialState();
    const a = s.imps[0]!;
    const b = s.imps[1]!;
    a.x = 300;
    b.x = 308;
    a.y = b.y = 340;
    const pass = passThroughIdsForMover(s, a.id);
    expect(pass.has(b.id)).toBe(true);
    const bodies: ActorBody[] = [{ id: b.id, x: b.x, y: b.y, r: b.bodyR }];
    const out = tryContactMove(
      a.x,
      a.y,
      4,
      0,
      a.bodyR,
      [],
      bodies,
      WALK_BOUNDS,
      a.id,
      pass,
    );
    expect(out.x).toBeGreaterThan(a.x);
  });

  it('companion focuses blocker imp on path (choice 3)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const comp = s.companions[0]!;
    comp.stance = 'aggressive';
    const imp = s.imps[0]!;
    comp.x = 200;
    comp.y = 340;
    comp.standGoalX = 400;
    comp.standGoalY = 340;
    imp.x = 300;
    imp.y = 340;
    imp.alive = true;
    s.boss.hp = 0;
    s.boss.alive = false;
    const tgt = pickCompanionTargetResolved(s, comp, 'aggressive');
    expect(tgt).toBe(imp.id);
    expect(comp.blockerFocusId).toBe(imp.id);
  });

  it('contact move clips into hero without push-back', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    const hero = s.hero;
    hero.x = 400;
    hero.y = 360;
    imp.x = hero.x - imp.bodyR - hero.bodyR + 1;
    imp.y = hero.y;
    const pass = passThroughIdsForMover(s, imp.id);
    const bodies: ActorBody[] = [{ id: hero.id, x: hero.x, y: hero.y, r: hero.bodyR }];
    const out = tryContactMove(imp.x, imp.y, -3, 0, imp.bodyR, [], bodies, WALK_BOUNDS, imp.id, pass);
    expect(out.x).toBeLessThanOrEqual(imp.x);
  });

  it('imp movement does not overshoot a nearby goal', () => {
    const s = createInitialState();
    const imp = s.imps[0]!;
    imp.x = 100;
    imp.y = 300;
    applyImpContactMove(s, imp, 0.4, 0, WALK_BOUNDS);
    expect(imp.x).toBeLessThanOrEqual(100.4 + 0.02);
  });

  it('dodge slide skips lateral nudge when arrived at dodge goal', () => {
    const s = createInitialState();
    const comp = s.companions[0]!;
    comp.sweepDodgePhase = 'moving';
    comp.sweepDodgeGoalX = comp.x;
    comp.sweepDodgeGoalY = comp.y;
    comp.sweepDodgeThreatDir = 'right';
    const px = comp.x;
    applySpreadSweepDodgeSlide(
      comp,
      { dx: 0, dy: 0, facing: comp.facing, startSwing: false },
      [],
      [],
      WALK_BOUNDS,
    );
    expect(comp.x).toBe(px);
  });

  it('hold stance decrements recoverTime after chop', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const comp = s.companions[0]!;
    comp.stance = 'hold';
    comp.recoverTime = 0.5;
    for (let i = 0; i < 10; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    // v0.2.50: allies no longer chop, so the melee recoverTime is no longer ticked.
    expect(comp.recoverTime).toBe(0.5);
  });

  it('releases heading when blocked or arrived', () => {
    const h = { moveHeadingX: 1, moveHeadingY: 0, moveHeadingTicks: 5 };
    resolveMoveHeading(h, 0, 1, { blocked: true, arrived: false, goalChanged: false, intentLen: 1 });
    expect(h.moveHeadingTicks).toBe(0);
    clearMoveHeading(h);
    const r = resolveMoveHeading(h, 1, 0, { blocked: false, arrived: true, goalChanged: false, intentLen: 1 });
    expect(r.dx).toBe(0);
  });

  it('blocked retreat at edge begins charge', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    initImpAiFields(imp, 0);
    s.hero.x = 500;
    s.hero.y = 360;
    imp.x = 42;
    imp.y = 360;
    imp.aiPhase = 'retreat';
    imp.retreatTimeLeft = 2;
    imp.retreatStuckFrames = 4;
    const target = { id: s.hero.id, x: s.hero.x, y: s.hero.y, isHero: true };
    beginImpChargeFromBlockedRetreat(s, imp, target);
    expect(imp.aiPhase).toBe('charge');
    expect(imp.charging).toBe(true);
  });

  it('hero can always walk away from a boss or small enemy he overlaps', () => {
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const s = createInitialState();
      s.phase = 'playing';
      s.introTimer = 0;
      s.nextWindupAt = 1e6;
      s.nextQuickSweepAt = 1e6;
      s.boss.state = 'stagger';
      s.boss.staggerTimer = 60;
      s.hero.x = s.boss.x + 3;
      s.hero.y = s.boss.y + 3;
      s.imps[0]!.x = s.hero.x;
      s.imps[0]!.y = s.hero.y;
      const x0 = s.hero.x;
      const y0 = s.hero.y;
      for (let i = 0; i < 20; i++) {
        stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: ax, y: ay } });
      }
      expect((s.hero.x - x0) * ax + (s.hero.y - y0) * ay).toBeGreaterThan(8);
    }
  });
});