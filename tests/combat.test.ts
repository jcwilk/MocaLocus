import { describe, expect, it } from 'vitest';
import {
  bossChaseInterval,
  bossInterruptWindowOpen,
  bossWindupDuration,
  chopMoveSpeedMultiplier,
  CHOP_STRIKE_FRAME,
  DEED_STRIKES,
  DAMAGE_NUMBER_TOTAL,
  axisVelocity,
  classifyHitReaction,
  damageWithArmorBreak,
  facingFromAxes,
  isChopActiveFrame,
  quantizePointerDirection,
  stepDamageNumber,
  swingDamage,
  swingHitChance,
  swingAllowsCrit,
  swingHitReaction,
  swingPushPower,
  trySlideMove,
  WALK_SPEED,
} from '../src/combat.ts';
import { IMP_LUNGE } from '../src/animation.ts';
import { BOSS_ENCOUNTER, COMBAT } from '../src/types.ts';
import {
  clampWalkSpotToArena,
  createInitialState,
  emptyInput,
  queueAction,
  simTryHeroMove,
  stepSimulation,
} from '../src/sim.ts';
import { LEGACY_ARENA_OBSTACLES } from './fixtures/legacyArenaObstacles.ts';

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
  it('keeps prior facing when it matches a diagonal component, else dominant axis', () => {
    expect(facingFromAxes(2, 2, 'right')).toBe('right');
    expect(facingFromAxes(2, 2, 'down')).toBe('down');
    expect(facingFromAxes(-2, 2, 'down')).toBe('down');
    expect(facingFromAxes(-2, -2, 'left')).toBe('left');
    expect(facingFromAxes(3, 1, 'up')).toBe('right');
    expect(facingFromAxes(0, 2, 'right')).toBe('down');
  });
});

describe('body hurtboxes', () => {
  it('registers hits when weapon box overlaps hurtbox, not only anchor point', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.x = 400;
    s.hero.y = 360;
    s.hero.facing = 'right';
    s.hero.recharge = s.hero.rechargeMax;
    const imp = s.imps[0]!;
    imp.x = s.hero.x + 20;
    imp.y = s.hero.y;
    imp.damageNumber = null;
    const hp0 = imp.hp;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = CHOP_STRIKE_FRAME;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(imp.hp).toBeLessThan(hp0);
  });

  it('boss hurtbox accepts edge hits away from feet anchor', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.facing = 'right';
    s.hero.recharge = s.hero.rechargeMax;
    s.hero.x = s.boss.x - 40;
    s.hero.y = s.boss.y - 8;
    s.boss.damageNumber = null;
    const hp0 = s.boss.hp;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = CHOP_STRIKE_FRAME;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.boss.hp).toBeLessThan(hp0);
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
  it('runs the full 15-frame chop with half-speed movement allowed', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.boss.x = 800;
    for (const imp of s.imps) imp.alive = false;
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.swingActive).toBe(true);
    expect(s.hero.moveInputLock).toBe(false);
    const x0 = s.hero.x;
    while (s.hero.swingActive) {
      stepSimulation(s, 1 / 60, { ...emptyInput(), moveAxis: { x: 1, y: 0 } });
    }
    expect(s.hero.x).toBeGreaterThan(x0);
    expect(s.hero.recharge).toBe(0);
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.recharge).toBe(1);
  });

  it('refills recharge over SoM duration 50 + (100 - agility) / 2 frames', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.recharge = 0;
    const max = s.hero.rechargeMax;
    expect(max).toBe(75);
    for (let i = 0; i < max; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    expect(s.hero.recharge).toBe(s.hero.rechargeMax);
  });

  it('uncharged jabs deal 25% damage and never crit; full chops crit-eligible', () => {
    const max = COMBAT.heroRechargeFrames;
    expect(swingDamage(32, 0, max)).toBe(8);
    expect(swingDamage(32, max - 1, max)).toBe(8);
    expect(swingDamage(32, max, max)).toBe(32);
    expect(swingHitChance(0, max)).toBe(1);
    expect(swingAllowsCrit(max - 1, max)).toBe(false);
    expect(swingAllowsCrit(max, max)).toBe(true);
  });
});

describe('hit feel & armor break helpers', () => {
  it('maps full chops to knockback and uncharged jabs to light flinch push', () => {
    const max = COMBAT.heroRechargeFrames;
    expect(swingHitReaction(max, max)).toBe('knockback');
    expect(swingHitReaction(0, max)).toBe('flinch');
    expect(swingPushPower(max, max)).toBe(COMBAT.heavyKnockbackPx);
    expect(swingPushPower(0, max)).toBe(COMBAT.lightFlinchPx);
  });

  it('applies +35% damage while Armor Break is active', () => {
    expect(damageWithArmorBreak(10, 0)).toBe(10);
    expect(damageWithArmorBreak(10, 2)).toBeCloseTo(13.5, 5);
  });

  it('keeps weapon hitbox active for all 15 SoM chop frames', () => {
    expect(isChopActiveFrame(0)).toBe(true);
    expect(isChopActiveFrame(DEED_STRIKES.activeEnd - 1)).toBe(true);
    expect(isChopActiveFrame(DEED_STRIKES.total)).toBe(false);
    expect(chopMoveSpeedMultiplier(true)).toBe(0.5);
    expect(chopMoveSpeedMultiplier(false)).toBe(1);
  });
});

describe('uncharged interrupts & armor break simulation', () => {
  function strikeImp(s: ReturnType<typeof createInitialState>, recharge: number): void {
    s.hero.facing = 'right';
    s.hero.recharge = recharge;
    s.hero.rechargeMax = COMBAT.heroRechargeFrames;
    s.imps[0]!.x = s.hero.x + 20;
    s.imps[0]!.y = s.hero.y;
    s.imps[0]!.damageNumber = null;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = CHOP_STRIKE_FRAME;
    stepSimulation(s, 1 / 60, emptyInput());
  }

  it('uncharged jab cancels standard imp charge wind-ups', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    imp.aiPhase = 'charge';
    imp.charging = true;
    imp.chargeTimer = 1;
    strikeImp(s, 0);
    expect(imp.charging).toBe(false);
    expect(imp.chargeTimer).toBe(0);
  });

  it('full chop inflicts Armor Break for 4s without applying on uncharged jabs', () => {
    const s = createInitialState();
    s.phase = 'playing';
    strikeImp(s, s.hero.rechargeMax);
    expect(s.imps[0]!.armorBreakTimer).toBeCloseTo(COMBAT.armorBreakDuration, 2);
    const s2 = createInitialState();
    s2.phase = 'playing';
    strikeImp(s2, 0);
    expect(s2.imps[0]!.armorBreakTimer).toBe(0);
  });

  it('companion hits gain Armor Break bonus damage', () => {
    const s = createInitialState();
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
    s.phase = 'playing';
    const comp = s.companions[0]!;
    comp.x = 400;
    comp.y = 360;
    comp.facing = 'right';
    s.boss.alive = true;
    s.boss.x = comp.x + 44;
    s.boss.y = comp.y;
    s.boss.state = 'stagger';
    s.boss.staggerTimer = 3;
    s.boss.armorBreakTimer = 2;
    s.boss.damageNumber = null;
    s.companions[0]!.attackCooldown = 0;
    const hp0 = s.boss.hp;
    // v0.2.50: allies shoot bolts (6 damage) after a short cast, so wait for the bolt to land.
    for (let i = 0; i < 120 && s.boss.hp === hp0; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    const dealt = hp0 - s.boss.hp;
    expect(dealt).toBeCloseTo(6 * COMBAT.armorBreakDamageMult, 2);
  });

  it('enemy uncharged hit resets hero recharge progress', () => {
    const s = createInitialState();
    s.phase = 'playing';
    s.hero.recharge = 80;
    s.imps[0]!.x = s.hero.x + 4;
    s.imps[0]!.y = s.hero.y;
    const imp = s.imps[0]!;
    imp.aiPhase = 'lunge';
    imp.charging = true;
    imp.animKind = 'lunge';
    imp.animFrame = 10;
    imp.lungeDirX = 1;
    imp.lungeDirY = 0;
    imp.lungeHitIds = new Set();
    imp.lungeCooldown = 0;
    imp.x = s.hero.x - 8;
    imp.y = s.hero.y;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.recharge).toBe(0);
  });

  it('boss uncharged jab interrupts only in the brief window on the wind-up bar', () => {
    expect(bossInterruptWindowOpen(0.5)).toBe(false);
    expect(bossInterruptWindowOpen(0.85)).toBe(true);
    const s = createInitialState();
    s.phase = 'playing';
    simForceWindup(s);
    s.boss.ringProgress = 0.5;
    s.hero.facing = 'right';
    s.hero.y = s.boss.y;
    s.hero.x = s.boss.x - 30;
    s.hero.recharge = 0;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = DEED_STRIKES.windupEnd;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.boss.state).toBe('windup');

    s.boss.state = 'windup';
    s.boss.ringProgress = 0.9;
    s.hero.y = s.boss.y;
    s.hero.x = s.boss.x - 30;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = DEED_STRIKES.windupEnd;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.boss.state).toBe('chase');
    expect(s.boss.vulnerable).toBe(false);
    expect(s.stats.interrupts).toBe(1);
  });
});

describe('boss escalating wind-ups', () => {
  it('speeds up successive magma slams and spaces them for showcase pacing', () => {
    expect(bossWindupDuration(0)).toBe(3.5);
    expect(bossWindupDuration(1)).toBe(2.75);
    expect(bossWindupDuration(2)).toBe(2.1);
    expect(bossWindupDuration(3)).toBe(1.65);
    expect(bossChaseInterval(0)).toBeGreaterThan(bossChaseInterval(2));
    expect(BOSS_ENCOUNTER.windupDurations.length).toBeGreaterThanOrEqual(3);
  });
});

describe('hit reactions & damage numbers', () => {
  it('classifies knockdown vs flinch by 25% max HP threshold', () => {
    expect(classifyHitReaction(24, 100)).toBe('flinch');
    expect(classifyHitReaction(26, 100)).toBe('knockdown');
  });

  it('settles bouncing damage numbers over total frame budget', () => {
    let dn = { text: '12', frame: 0, phase: 'bounce' as const, isCrit: false, armorBreakTint: false };
    let steps = 0;
    while (dn && steps < 200) {
      dn = stepDamageNumber(dn)!;
      steps++;
    }
    expect(steps).toBe(DAMAGE_NUMBER_TOTAL);
    expect(
      stepDamageNumber({
        text: '1',
        frame: DAMAGE_NUMBER_TOTAL - 1,
        phase: 'rest',
        isCrit: false,
        armorBreakTint: false,
      }),
    ).toBeNull();
  });

  it('registers chop hits while a damage number is active (immediate hp + merged floater)', () => {
    const s = createInitialState();
    s.phase = 'playing';
    const imp = s.imps[0]!;
    imp.x = s.hero.x + 20;
    imp.y = s.hero.y;
    imp.damageNumber = null;
    s.hero.facing = 'right';
    s.hero.recharge = s.hero.rechargeMax;
    imp.damageNumber = {
      text: '5',
      frame: 0,
      phase: 'bounce',
      isCrit: false,
      armorBreakTint: false,
    };
    const hp0 = imp.hp;
    s.hero.swingActive = true;
    s.hero.swingHitIds = new Set();
    s.hero.swingFrame = CHOP_STRIKE_FRAME;
    stepSimulation(s, 1 / 60, emptyInput());
    expect(s.hero.swingHitIds.has(imp.id)).toBe(true);
    expect(imp.hp).toBeLessThan(hp0);
    expect(Number(imp.damageNumber?.text)).toBeGreaterThan(5);
  });
});

describe('movement input helpers', () => {
  it('quantizes pointer direction to 8-way d-pad axes', () => {
    expect(quantizePointerDirection(100, 0)).toEqual({ x: 1, y: 0 });
    expect(quantizePointerDirection(80, 80)).toEqual({ x: 1, y: 1 });
    expect(quantizePointerDirection(-50, 80)).toEqual({ x: -1, y: 1 });
    expect(quantizePointerDirection(0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('walk-to-spot movement', () => {
  it('walks toward a spot and stops on arrival', () => {
    const s = createInitialState();
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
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

  it('keyboard attack triggers singular quick-chop swing', () => {
    const s = createInitialState();
    s.phase = 'playing';
    stepSimulation(s, 1 / 60, { ...emptyInput(), attack: true });
    expect(s.hero.swingActive).toBe(true);
    expect(s.hero.walkSpotTarget).toBeNull();
  });

  it('clears walk target when blocked by an obstacle', () => {
    const s = createInitialState();
    s.obstacles = [...LEGACY_ARENA_OBSTACLES];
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