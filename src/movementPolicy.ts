import type { ActorBody } from './combat.ts';
import type { Companion, Hero, Imp, SimState } from './types.ts';

/** Id set for SoM-style pass-through (no blocking, no nudging). */
export function passThroughIdsForMover(state: SimState, selfId: string): Set<string> {
  const pass = new Set<string>();
  const isHero = selfId === state.hero.id;
  const isCompanion = state.companions.some((c) => c.id === selfId && c.alive && !c.ko);
  const isImp = state.imps.some((i) => i.id === selfId && i.alive);

  if (isHero || isCompanion) {
    for (const c of state.companions) {
      if (c.alive && !c.ko) pass.add(c.id);
    }
    if (state.hero.alive) pass.add(state.hero.id);
  }
  if (isImp) {
    for (const imp of state.imps) {
      if (imp.alive) pass.add(imp.id);
    }
  }
  return pass;
}

export function actorsBlockingCompanion(state: SimState, selfId: string): ActorBody[] {
  const out: ActorBody[] = [];
  if (state.boss.alive) {
    out.push({ id: state.boss.id, x: state.boss.x, y: state.boss.y, r: state.boss.bodyR });
  }
  for (const imp of state.imps) {
    if (imp.alive && imp.id !== selfId) {
      out.push({ id: imp.id, x: imp.x, y: imp.y, r: imp.bodyR });
    }
  }
  return out;
}

export function actorsBlockingImp(state: SimState, _selfId: string): ActorBody[] {
  const out: ActorBody[] = [];
  if (state.hero.alive) {
    out.push({ id: state.hero.id, x: state.hero.x, y: state.hero.y, r: state.hero.bodyR });
  }
  if (state.boss.alive) {
    out.push({ id: state.boss.id, x: state.boss.x, y: state.boss.y, r: state.boss.bodyR });
  }
  for (const c of state.companions) {
    if (c.alive && !c.ko) {
      out.push({ id: c.id, x: c.x, y: c.y, r: c.bodyR });
    }
  }
  return out;
}

export function actorsBlockingHero(state: SimState): ActorBody[] {
  const out: ActorBody[] = [];
  if (state.boss.alive) {
    out.push({ id: state.boss.id, x: state.boss.x, y: state.boss.y, r: state.boss.bodyR });
  }
  for (const imp of state.imps) {
    if (imp.alive) out.push({ id: imp.id, x: imp.x, y: imp.y, r: imp.bodyR });
  }
  return out;
}

export function headingEntity(
  entity: Hero | Companion | Imp,
): { moveHeadingX: number; moveHeadingY: number; moveHeadingTicks: number } {
  return entity;
}