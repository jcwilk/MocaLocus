import { describe, expect, it } from 'vitest';
import {
  DEED_STRIKES,
  DAMAGE_NUMBER_TOTAL,
  axisVelocity,
  classifyHitReaction,
  heroIsMoving,
  HERO_TAP_RADIUS,
  isWithinHeroTapRadius,
  pointerTapIntent,
  facingFromAxes,
  quantizePointerDirection,
  stepDamageNumber,
  swingDamage,
  swingHitChance,
  swingAllowsCrit,
  trySlideMove,
} from '../src/combat.ts';
import { COMBAT } from '../src/types.ts';
import {
  clampWalkSpotToArena,
  createInitialState,
  emptyInput,
  queueAction,
  simTryHeroMove,
  stepSimulation,
} from '../src/sim.ts';

describe('60 Hz movement', () => {
  it('applies instant walk speed 2 px/frame per axis', () => {
    expect(axisVelocity({ x: 1, y: 0 })).toEqual({ vx: 2, vy: 0 });
    expect(axisVelocity({ x: 0, y: -1 })).toEqual({ vx: 0, vy: -2 });
    expect(axisVelocity({ x: 0, y: 0 })).toEqual({ vx: 0, vy: 0 });
  });

  it('uses unnormalized diagonals (~1.41× cardinal speed)', () => {
    const v = axisVelocity({ x: 1, y: 1 });
    expect(v.vx).toBe(2);
    expect(v.vy).toBe(2);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(2.828, 2);
  });

  it('stops immediately when input releases', () => {
    const s = createInitialState();
    s.phase = 'playing';
    stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    expect(s.hero.x).toBeGreaterThan(480);
    const xAfterMove = s.hero.x;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.x).toBe(xAfterMove);
    expect(s.hero.vx).toBe(0);
  });
});

describe('4-way facing', () => {
  it('prioritizes horizontal facing on diagonals', () => {
    expect(facingFromAxes(2, 2, 'up')).toBe('right');
    expect(facingFromAxes(-2, 2, 'down')).toBe('left');
    expect(facingFromAxes(0, 2, 'right')).toBe('down');
  });
});

describe('wall sliding', () => {
  it('stops cleanly when movement would overlap another body', () => {
    const bounds = { minX: 0, maxX: 300, minY: 0, maxY: 300 };
    const foe = { id: 'foe', x: 188, y: 150, r: 12 };
    const blocked = trySlideMove(196, 150, -8, 0, 10, [], [foe], bounds, 'hero');
    const free = trySlideMove(196, 150, -8, 0, 10, [], [], bounds, 'hero');
    expect(blocked).toEqual({ x: 196, y: 150 });
    expect(free).toEqual({ x: 188, y: 150 });
  });

  it('slides with axis-separated fallback during diagonal arena movement', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 250;
    s.hero.y = 330;
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) c.alive = false;
    const before = { x: s.hero.x, y: s.hero.y };
    stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: -1, y: -1 } });
    expect(s.hero.x < before.x || s.hero.y < before.y).toBe(true);
  });

  it('resolves hero movement through sim slide helper', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 480;
    s.hero.y = 320;
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    for (const c of s.companions) c.alive = false;
    const before = s.hero.x;
    const moved = simTryHeroMove(s, -2, 0);
    expect(moved.x).toBe(before - 2);
  });
});

describe('attack movement lock & recharge', () => {
  it('zeros velocity and locks movement for full DEED_STRIKES swing', () => {
    const s = createInitialState();
    s.phase = 'playing';
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.swingActive).toBe(true);
    expect(s.hero.vx).toBe(0);
    expect(s.hero.moveInputLock).toBe(true);
    const x0 = s.hero.x;
    for (let i = 0; i < DEED_STRIKES.total - 1; i++) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    }
    expect(s.hero.x).toBe(x0);
    expect(s.hero.swingActive).toBe(false);
    expect(s.hero.moveInputLock).toBe(false);
    expect(s.hero.recharge).toBe(0);
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.recharge).toBe(1);
  });

  it('refills recharge at 1 per frame over agility-based duration', () => {
    expect(COMBAT.heroRechargeFrames).toBe(63);
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.recharge = 0;
    for (let i = 0; i < COMBAT.heroRechargeFrames; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(s.hero.recharge).toBe(s.hero.rechargeMax);
  });

  it('penalizes early swings on damage and crit eligibility', () => {
    const max = 63;
    expect(swingDamage(32, 0, max)).toBe(0);
    expect(swingDamage(32, 31, max)).toBeCloseTo(7.87, 1);
    expect(swingHitChance(31, max)).toBe(0.5);
    expect(swingAllowsCrit(31, max)).toBe(false);
    expect(swingAllowsCrit(63, max)).toBe(true);
  });
});

describe('hit reactions & damage numbers', () => {
  it('classifies knockdown vs flinch by 25% max HP threshold', () => {
    expect(classifyHitReaction(24, 100)).toBe('flinch');
    expect(classifyHitReaction(26, 100)).toBe('knockdown');
  });

  it('settles bouncing damage numbers over total frame budget', () => {
    let dn = { text: '12', frame: 0, phase: 'bounce' as const, isCrit: false };
    let steps = 0;
    while (dn && steps < 200) {
      dn = stepDamageNumber(dn)!;
      steps++;
    }
    expect(steps).toBe(DAMAGE_NUMBER_TOTAL);
    expect(stepDamageNumber({ text: '1', frame: DAMAGE_NUMBER_TOTAL - 1, phase: 'rest', isCrit: false })).toBeNull();
  });

  it('waits to apply hits while damage number is settling', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.imps[0]!.x = s.hero.x + 28;
    s.imps[0]!.y = s.hero.y;
    s.hero.facing = 'right';
    s.hero.recharge = s.hero.rechargeMax;
    s.imps[0]!.damageNumber = { text: '5', frame: 0, phase: 'bounce', isCrit: false };
    const hp0 = s.imps[0]!.hp;
    s.hero.swingActive = true;
    s.hero.swingFrame = DEED_STRIKES.windupEnd;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.imps[0]!.hp).toBe(hp0);
  });
});

describe('pointer input helpers', () => {
  it('quantizes pointer direction to 8-way d-pad axes', () => {
    expect(quantizePointerDirection(100, 0)).toEqual({ x: 1, y: 0 });
    expect(quantizePointerDirection(80, 80)).toEqual({ x: 1, y: 1 });
    expect(quantizePointerDirection(-50, 80)).toEqual({ x: -1, y: 1 });
    expect(quantizePointerDirection(0, 0)).toEqual({ x: 0, y: 0 });
  });

  const heroAt = { x: 480, y: 360, vx: 0, vy: 0, walkSpotTarget: null };

  it('uses a tight radius around the protagonist for tap-on-hero', () => {
    expect(isWithinHeroTapRadius({ x: 480, y: 360 }, heroAt)).toBe(true);
    expect(isWithinHeroTapRadius({ x: 480 + HERO_TAP_RADIUS, y: 360 }, heroAt)).toBe(true);
    expect(isWithinHeroTapRadius({ x: 480 + HERO_TAP_RADIUS + 4, y: 360 }, heroAt)).toBe(false);
  });

  it('taps on stationary hero trigger attack intent', () => {
    const intent = pointerTapIntent(heroAt, { x: 480, y: 360 }, clampWalkSpotToArena);
    expect(intent).toEqual({ kind: 'attack' });
  });

  it('taps on moving hero stop without attack intent', () => {
    const walking = {
      ...heroAt,
      walkSpotTarget: { x: 600, y: 360 },
      vx: 2,
      vy: 0,
    };
    expect(heroIsMoving(walking)).toBe(true);
    expect(pointerTapIntent(walking, { x: 480, y: 360 }, clampWalkSpotToArena)).toEqual({
      kind: 'stop',
    });
  });

  it('taps outside hero radius set walk target', () => {
    const intent = pointerTapIntent(heroAt, { x: 600, y: 300 }, clampWalkSpotToArena);
    expect(intent.kind).toBe('walk');
    if (intent.kind === 'walk') {
      expect(intent.target.x).toBe(600);
      expect(intent.target.y).toBe(300);
    }
  });
});

describe('walk-to-spot movement', () => {
  it('walks toward a spot and stops on arrival', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 400;
    s.hero.y = 360;
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    const target = { x: 408, y: 360 };
    stepSimulation(s, 1 / 60, { ...emptyInput(), walkSpotSet: target });
    expect(s.hero.walkSpotTarget).not.toBeNull();
    for (let i = 0; i < 8; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(s.hero.walkSpotTarget).toBeNull();
    expect(s.hero.vx).toBe(0);
    expect(s.hero.vy).toBe(0);
  });

  it('cancels walk-to-spot when keyboard movement is held', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.walkSpotTarget = { x: 600, y: 360 };
    stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    expect(s.hero.walkSpotTarget).toBeNull();
  });

  it('stops walk-to-spot when tapped on hero while moving', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.walkSpotTarget = { x: 600, y: 360 };
    s.hero.vx = 2;
    s.hero.state = 'move';
    stepSimulation(s, 1 / 60, { ...emptyInput(), clearWalkSpot: true });
    expect(s.hero.walkSpotTarget).toBeNull();
    expect(s.hero.swingActive).toBe(false);
    expect(s.hero.vx).toBe(0);
    expect(s.hero.state).toBe('idle');
  });

  it('tap-on-stationary-hero attack triggers singular quick-chop swing', () => {
    const s = createInitialState();
    s.phase = 'playing';
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.swingActive).toBe(true);
    expect(s.hero.walkSpotTarget).toBeNull();
  });

  it('clears walk target when blocked by an obstacle', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 206;
    s.hero.y = 322;
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    s.hero.walkSpotTarget = { x: 170, y: 322 };
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.walkSpotTarget).toBeNull();
  });
});

describe('tactical pause queue', () => {
  it('executes queued break on resume', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.paused = true;
    simForceWindup(s);
    queueAction(s, 'interrupt');
    stepSimulation(s, 1 / 60, { ...emptyInput(), togglePause: true });
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.stats.interrupts).toBe(1);
    expect(s.boss.interrupted).toBe(true);
    expect(s.boss.state).toBe('stagger');
  });
});

function simForceWindup(state: ReturnType<typeof createInitialState>): void {
  state.boss.state = 'windup';
  state.boss.windupTimer = 3.5;
  state.boss.windupTotal = 3.5;
  state.boss.ringProgress = 0;
}