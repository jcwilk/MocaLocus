import { CHOP_STRIKE_FRAME } from './combat.ts';
import { clampBossFeetForVisual } from './bossVisual.ts';
import { HURT_TINT_FRAMES } from './hitFeel.ts';
import { setPartyCompanionStance, stepSimulation, emptyInput } from './sim.ts';
import type { SimState } from './types.ts';

/** Live artifact scenes (`?snapshot=`). Sim unpaused; `main.ts` freezes stepping while frozen. */
export function applyArtifactScene(state: SimState, id: string): void {
  state.phase = 'playing';
  state.paused = false;
  const hero = state.hero;
  hero.x = 480;
  hero.y = 360;
  state.screenShake = 0;
  for (const imp of state.imps) imp.alive = false;

  switch (id) {
    case 'chop-right':
      hero.facing = 'right';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-left':
      hero.facing = 'left';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-up':
      hero.facing = 'up';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-down':
      hero.facing = 'down';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'walk':
      hero.swingActive = false;
      hero.state = 'move';
      hero.facing = 'right';
      hero.walkCycleFrame = 16;
      hero.vx = 2;
      hero.vy = 0;
      break;
    case 'boss-claw':
      state.boss.alive = true;
      state.boss.x = hero.x + 40;
      state.boss.y = 318;
      state.boss.state = 'windup';
      state.boss.windupTimer = 0.62;
      state.boss.windupTotal = 1.1;
      state.boss.ringProgress = 0.48;
      state.boss.sweepVisible = false;
      clampBossFeetForVisual(state.boss);
      break;
    case 'spread':
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.boss.x = 860;
      state.boss.state = 'stagger';
      state.boss.staggerTimer = 8;
      for (const c of state.companions) {
        c.x = hero.x + 4;
        c.y = hero.y + 4;
        c.stance = 'spread';
        c.queuedStance = null;
      }
      state.paused = false;
      for (let i = 0; i < 420; i++) stepSimulation(state, 1 / 60, emptyInput());
      break;
    case 'midfight': {
      state.boss.alive = true;
      state.boss.x = hero.x + 120;
      state.boss.y = hero.y - 8;
      state.boss.state = 'chase';
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 55;
      imp.y = hero.y + 12;
      hero.facing = 'right';
      hero.state = 'move';
      break;
    }
    case 'spread-midfight': {
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.paused = false;
      state.boss.alive = true;
      state.boss.x = hero.x + 95;
      state.boss.y = hero.y;
      state.boss.state = 'stagger';
      state.boss.staggerTimer = 10;
      for (const c of state.companions) {
        c.x = hero.x + 5;
        c.y = hero.y + 5;
      }
      for (let i = 0; i < 360; i++) stepSimulation(state, 1 / 60, emptyInput());
      break;
    }
    case 'hurt-imp': {
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 20;
      imp.y = hero.y;
      imp.hurtTintFrames = HURT_TINT_FRAMES;
      imp.hitReaction = 'flinch';
      imp.hitReactionTimer = 0.12;
      imp.damageNumber = { text: '8', frame: 4, phase: 'bounce', isCrit: false, armorBreakTint: false };
      break;
    }
    case 'hurt-boss': {
      state.boss.alive = true;
      state.boss.x = hero.x + 50;
      state.boss.y = hero.y - 20;
      state.boss.state = 'windup';
      state.boss.ringProgress = 0.3;
      state.boss.hurtTintFrames = HURT_TINT_FRAMES;
      state.boss.damageNumber = { text: '6', frame: 2, phase: 'bounce', isCrit: false, armorBreakTint: false };
      clampBossFeetForVisual(state.boss);
      break;
    }
    case 'swing-weak': {
      hero.facing = 'right';
      hero.swingActive = false;
      hero.recharge = 12;
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 20;
      imp.y = hero.y;
      imp.damageNumber = { text: '8', frame: 6, phase: 'bounce', isCrit: false, armorBreakTint: false };
      break;
    }
    case 'swing-full': {
      hero.facing = 'right';
      hero.recharge = hero.rechargeMax;
      hero.swingActive = false;
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 20;
      imp.y = hero.y;
      imp.damageNumber = { text: '32', frame: 6, phase: 'bounce', isCrit: false, armorBreakTint: false };
      break;
    }
    case 'stance-bunched':
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.paused = false;
      for (const [i, c] of state.companions.entries()) {
        c.x = hero.x + 6 + i * 3;
        c.y = hero.y + 8 + i * 2;
        c.stance = 'spread';
      }
      break;
    default:
      break;
  }
}