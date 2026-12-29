import { describe, expect, it } from 'vitest';
import { companionIdAtWorldPoint } from '../src/companions.ts';
import { bodyHurtboxRect } from '../src/combat.ts';
import { BODY_HURTBOXES, type Companion } from '../src/types.ts';

function comp(id: string, x: number, y: number): Companion {
  return {
    id,
    role: id === 'comp-back' ? 'back' : id === 'comp-flank' ? 'flank' : 'front',
    x,
    y,
    hp: 50,
    maxHp: 50,
    alive: true,
    ko: false,
    bodyR: 10,
    damageNumber: null,
    hitReaction: 'none',
    hitReactionTimer: 0,
    hitFlash: 0,
    hurtTintFrames: 0,
    armorBreakTimer: 0,
    armorBreakFlash: 0,
    stance: 'aggressive',
    queuedStance: null,
    actionBusy: false,
    targetId: null,
    swingFrame: 0,
    swingActive: false,
    holdAnchorX: x,
    holdAnchorY: y,
    attackCooldown: 0,
    animPhase: 0,
    facing: 'down',
  };
}

describe('tactical pause companion pick (landscape overlap)', () => {
  it('chooses companion whose body center is nearest tap when hurtboxes overlap', () => {
    const back = comp('comp-back', 400, 360);
    const flank = comp('comp-flank', 404, 362);
    const boxBack = bodyHurtboxRect(back.x, back.y, BODY_HURTBOXES.companion);
    const tapX = boxBack.x + boxBack.w / 2 + 1;
    const tapY = boxBack.y + boxBack.h / 2;
    expect(companionIdAtWorldPoint([back, flank], tapX, tapY)).toBe('comp-back');
  });
});