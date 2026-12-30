import { COMBAT, type SimState } from './types.ts';
import { BOSS_CLOSE_PRESSURE } from './bossDanger.ts';

export function entityInBossCloseRange(
  bossX: number,
  bossY: number,
  bossBodyR: number,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  const maxDist = BOSS_CLOSE_PRESSURE.sweepReach + bossBodyR + bodyR;
  return Math.hypot(feetX - bossX, feetY - bossY) <= maxDist;
}

export function heroStackedOnBoss(state: SimState): boolean {
  const h = state.hero;
  const b = state.boss;
  if (!h.alive || !b.alive) return false;
  return Math.hypot(h.x - b.x, h.y - b.y) <= b.bodyR + COMBAT.bodyHero + 6;
}

export function heroInBossSweepReach(state: SimState): boolean {
  const b = state.boss;
  const h = state.hero;
  return (
    h.alive &&
    entityInBossCloseRange(b.x, b.y, b.bodyR, h.x, h.y, COMBAT.bodyHero)
  );
}

export function simPartyInCloseRange(state: SimState): boolean {
  const b = state.boss;
  if (
    state.hero.alive &&
    entityInBossCloseRange(b.x, b.y, b.bodyR, state.hero.x, state.hero.y, COMBAT.bodyHero)
  ) {
    return true;
  }
  for (const c of state.companions) {
    if (c.ko || !c.alive) continue;
    if (entityInBossCloseRange(b.x, b.y, b.bodyR, c.x, c.y, c.bodyR)) {
      return true;
    }
  }
  return false;
}