import { heroChopWeaponChain } from '../poseGeometry.ts';
import type { Facing4, SimState } from '../types.ts';
import { BODY_HURTBOXES, type BodyHurtbox } from '../types.ts';

export interface CombatFrameDump {
  tick: number;
  t: number;
  hero: { x: number; y: number; facing: Facing4; swingActive: boolean; swingFrame: number };
  blade: { hand: { x: number; y: number }; tip: { x: number; y: number } } | null;
  boss: { x: number; y: number; alive: boolean };
  imps: { id: string; x: number; y: number; alive: boolean }[];
  companions: { id: string; x: number; y: number; alive: boolean }[];
  hurtboxes: {
    hero: ReturnType<typeof bodyBox>;
    boss: ReturnType<typeof bodyBox>;
    imps: { id: string; box: ReturnType<typeof bodyBox> }[];
  };
}

function bodyBox(feetX: number, feetY: number, spec: BodyHurtbox) {
  return {
    x: feetX + spec.ox - spec.w / 2,
    y: feetY + spec.oy - spec.h / 2,
    w: spec.w,
    h: spec.h,
  };
}

export function dumpCombatFrame(state: SimState): CombatFrameDump {
  const h = state.hero;
  const blade = h.swingActive
    ? (() => {
        const chain = heroChopWeaponChain(
          h.x,
          h.y,
          h.facing,
          h.swingFrame,
          h.swingChopFull,
        );
        return {
          hand: { x: chain.hand.x, y: chain.hand.y },
          tip: { x: chain.tip.x, y: chain.tip.y },
        };
      })()
    : null;
  return {
    tick: state.scenarioTick,
    t: state.elapsed,
    hero: {
      x: h.x,
      y: h.y,
      facing: h.facing,
      swingActive: h.swingActive,
      swingFrame: h.swingFrame,
    },
    blade,
    boss: { x: state.boss.x, y: state.boss.y, alive: state.boss.alive },
    imps: state.imps.map((i) => ({ id: i.id, x: i.x, y: i.y, alive: i.alive })),
    companions: state.companions.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      alive: c.alive && !c.ko,
    })),
    hurtboxes: {
      hero: bodyBox(h.x, h.y, BODY_HURTBOXES.hero),
      boss: bodyBox(state.boss.x, state.boss.y, BODY_HURTBOXES.boss),
      imps: state.imps.map((i) => ({
        id: i.id,
        box: bodyBox(i.x, i.y, BODY_HURTBOXES.imp),
      })),
    },
  };
}