import { setPartyCompanionStance, stepSimulation, emptyInput } from './sim.ts';
import type { SimState } from './types.ts';

/** Frozen poses for PR screenshots (`?snapshot=<id>`). */
export function applyDemoSnapshot(state: SimState, id: string): void {
  state.phase = 'playing';
  state.paused = true;
  state.debugHitboxes = id.includes('hitboxes');
  const hero = state.hero;
  hero.x = 480;
  hero.y = 360;

  switch (id) {
    case 'chop-right':
      hero.facing = 'right';
      hero.swingActive = true;
      hero.swingFrame = 7;
      break;
    case 'chop-left':
      hero.facing = 'left';
      hero.swingActive = true;
      hero.swingFrame = 7;
      break;
    case 'chop-up':
      hero.facing = 'up';
      hero.swingActive = true;
      hero.swingFrame = 7;
      break;
    case 'chop-down':
      hero.facing = 'down';
      hero.swingActive = true;
      hero.swingFrame = 7;
      break;
    case 'walk':
      hero.state = 'move';
      hero.facing = 'right';
      hero.walkCycleFrame = 12;
      hero.swingActive = false;
      break;
    case 'boss-claw':
      state.boss.x = hero.x;
      state.boss.y = 260;
      state.boss.state = 'windup';
      state.boss.windupTimer = 0.55;
      state.boss.windupTotal = 1.1;
      state.boss.ringProgress = 0.45;
      state.boss.sweepVisible = false;
      for (const imp of state.imps) imp.alive = false;
      break;
    case 'spread': {
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.boss.x = 820;
      for (const imp of state.imps) imp.alive = false;
      for (const c of state.companions) {
        c.x = hero.x + 6;
        c.y = hero.y + 6;
      }
      state.paused = false;
      for (let i = 0; i < 300; i++) stepSimulation(state, 1 / 60, emptyInput());
      state.paused = true;
      break;
    }
    default:
      break;
  }
}