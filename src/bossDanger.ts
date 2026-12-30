import type { Boss } from './types.ts';

/** v0.2.25 tuned boss threat (cadence, hero damage, low-HP ramp). Wind-up phase lengths stay in BOSS_ENCOUNTER. */
export const BOSS_DANGER = {
  magmaSlamHeroDamage: 42,
  quickSweepHeroDamage: 28,
  /** Seconds between slams after each detonate (escalating index); companion slam stays COMPANION_DAMAGE.magmaSlam. */
  slamGapSeconds: [9, 8, 7, 6] as const,
  quickSweepCadenceMin: 2.0,
  quickSweepCadenceMax: 3.2,
  quickSweepCadenceCloseMin: 0.75,
  quickSweepCadenceCloseMax: 1.15,
  chaseStepBase: 1.1,
  chaseSpeedMaxMultiplier: 1.25,
  attackGapMinMultiplier: 0.7,
  /** Boss HP fraction where enrage reaches full strength. */
  enrageAtHpFraction: 0.25,
} as const;

/**
 * Close-range boss pressure: frequent sweeps, stomp punish, minimum spacing between attack warnings.
 * Stomp radius is capped so a slowed hero can leave from touching distance during wind-up.
 */
export const BOSS_CLOSE_PRESSURE = {
  sweepReach: 54,
  stompTriggerLingerSec: 0.9,
  stompCooldownSec: 2.25,
  stompWindupSec: 0.6,
  stompStrikeSec: 0.12,
  stompRecoverSec: 0.4,
  stompHeroDamage: 45,
  stompCompanionDamage: 12,
  stompRadius: 68,
  attackGapSec: 0.5,
} as const;

/** 0 at full HP → 1 at or below enrage threshold. */
export function bossEnrageT(hp: number, maxHp: number): number {
  if (maxHp <= 0) return 1;
  const frac = hp / maxHp;
  if (frac >= 1) return 0;
  const floor = BOSS_DANGER.enrageAtHpFraction;
  if (frac <= floor) return 1;
  return (1 - frac) / (1 - floor);
}

export function bossChaseSpeedMultiplier(hp: number, maxHp: number): number {
  const t = bossEnrageT(hp, maxHp);
  return 1 + t * (BOSS_DANGER.chaseSpeedMaxMultiplier - 1);
}

export function bossAttackGapMultiplier(hp: number, maxHp: number): number {
  const t = bossEnrageT(hp, maxHp);
  return 1 - t * (1 - BOSS_DANGER.attackGapMinMultiplier);
}

export function bossSlamGapSeconds(boss: Pick<Boss, 'hp' | 'maxHp' | 'windupIndex'>): number {
  const idx = Math.max(0, boss.windupIndex - 1);
  const list = BOSS_DANGER.slamGapSeconds;
  const base = list[Math.min(idx, list.length - 1)]!;
  return base * bossAttackGapMultiplier(boss.hp, boss.maxHp);
}

export function bossChaseStepSpeed(boss: Pick<Boss, 'hp' | 'maxHp'>): number {
  return BOSS_DANGER.chaseStepBase * bossChaseSpeedMultiplier(boss.hp, boss.maxHp);
}

export function bossScaledQuickSweepCadence(
  boss: Pick<Boss, 'hp' | 'maxHp'>,
  seed: number,
  partyInCloseRange: boolean,
): number {
  const min = partyInCloseRange
    ? BOSS_DANGER.quickSweepCadenceCloseMin
    : BOSS_DANGER.quickSweepCadenceMin;
  const max = partyInCloseRange
    ? BOSS_DANGER.quickSweepCadenceCloseMax
    : BOSS_DANGER.quickSweepCadenceMax;
  const span = max - min;
  const roll = min + (seed % 10) * (span / 10);
  return roll * bossAttackGapMultiplier(boss.hp, boss.maxHp);
}