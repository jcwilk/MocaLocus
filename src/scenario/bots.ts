import type { SimInput } from '../sim.ts';
import { emptyInput } from '../sim.ts';
import type { SimState } from '../types.ts';
import { isFullRechargeSwing } from '../combat.ts';

export type ScenarioBot = (state: SimState, input: SimInput) => void;

/** Move toward boss; attack when gauge is full and roughly in melee range. */
export const botApproachBossChop: ScenarioBot = (state, input) => {
  const boss = state.boss;
  if (!boss.alive) return;
  const h = state.hero;
  const dx = boss.x - h.x;
  const dy = boss.y - h.y;
  const dist = Math.hypot(dx, dy);
  const full = isFullRechargeSwing(h.recharge, h.rechargeMax);
  const axis = { x: 0 as -1 | 0 | 1, y: 0 as -1 | 0 | 1 };
  if (dist > 28) {
    axis.x = dx > 6 ? 1 : dx < -6 ? -1 : 0;
    axis.y = dy > 6 ? 1 : dy < -6 ? -1 : 0;
  }
  input.moveAxis = axis;
  if (full && dist < 42 && !h.swingActive) input.attack = true;
};

/** Back away while boss is in slam windup or detonate. */
export const botKiteBossWindup: ScenarioBot = (state, input) => {
  const boss = state.boss;
  const h = state.hero;
  const threatening =
    boss.state === 'windup' ||
    boss.state === 'detonate' ||
    boss.state === 'sweepWindup' ||
    boss.state === 'sweepStrike';
  if (!threatening) {
    input.moveAxis = { x: 0, y: 0 };
    return;
  }
  const dx = h.x - boss.x;
  const dy = h.y - boss.y;
  input.moveAxis = {
    x: dx > 4 ? 1 : dx < -4 ? -1 : 0,
    y: dy > 4 ? 1 : dy < -4 ? -1 : 0,
  };
};

export const botStandStill: ScenarioBot = () => {};

export function mergeBots(...bots: ScenarioBot[]): ScenarioBot {
  return (state, input) => {
    for (const b of bots) b(state, input);
  };
}

export function botFromTimeline(
  base: SimInput,
  timeline: InputCue[],
  t: number,
): SimInput {
  const out = { ...base, moveAxis: { ...base.moveAxis } };
  for (const cue of timeline) {
    if (t + 1e-6 < cue.at) continue;
    if (cue.move) out.moveAxis = { ...cue.move };
    if (cue.attack) out.attack = true;
    if (cue.heal) out.heal = true;
    if (cue.togglePause) out.togglePause = true;
    if (cue.dodge) out.dodge = true;
    if (cue.shield) out.shield = true;
    if (cue.interrupt) out.interrupt = true;
    if (cue.setCompanionStance) out.setCompanionStance = cue.setCompanionStance;
    if (cue.walkSpotSet) out.walkSpotSet = { ...cue.walkSpotSet };
    if (cue.clearWalkSpot) out.clearWalkSpot = true;
  }
  return out;
}

export interface InputCue {
  at: number;
  move?: { x: -1 | 0 | 1; y: -1 | 0 | 1 };
  attack?: boolean;
  heal?: boolean;
  togglePause?: boolean;
  dodge?: boolean;
  shield?: boolean;
  interrupt?: boolean;
  setCompanionStance?: import('../types.ts').CompanionStance;
  walkSpotSet?: { x: number; y: number };
  clearWalkSpot?: boolean;
}

export function freshInput(): SimInput {
  return emptyInput();
}