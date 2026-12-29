import { clampBossFeetForVisual } from './bossVisual.ts';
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

  const strikeFrame = 9;

  switch (id) {
    case 'chop-right':
      hero.facing = 'right';
      hero.swingActive = true;
      hero.swingFrame = strikeFrame;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-left':
      hero.facing = 'left';
      hero.swingActive = true;
      hero.swingFrame = strikeFrame;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-up':
      hero.facing = 'up';
      hero.swingActive = true;
      hero.swingFrame = strikeFrame;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-down':
      hero.facing = 'down';
      hero.swingActive = true;
      hero.swingFrame = strikeFrame;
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
    default:
      break;
  }
}