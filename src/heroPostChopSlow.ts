/** Lowest walk multiplier immediately after a chop finishes. */
export const HERO_POST_CHOP_SLOW_MULT = 0.7;
/** Seconds to ease from {@link HERO_POST_CHOP_SLOW_MULT} back to 1.0 after swing end. */
export const HERO_POST_CHOP_SLOW_DURATION_SEC = 0.5;

/** When true, companions use the same post-chop walk curve after each swing end. */
export const POST_CHOP_SLOW_APPLY_TO_COMPANIONS = true;

let companionSlowTestOverride: boolean | null = null;

/** Vitest only: force companion slow on/off for A/B sim metrics. */
export function __testSetCompanionPostChopSlowOverride(active: boolean | null): void {
  companionSlowTestOverride = active;
}

export function companionPostChopSlowEnabled(): boolean {
  return companionSlowTestOverride ?? POST_CHOP_SLOW_APPLY_TO_COMPANIONS;
}

export type PostChopSlowActor = { postChopSlowTimeLeft: number };

export function armPostChopSlow(actor: PostChopSlowActor): void {
  actor.postChopSlowTimeLeft = HERO_POST_CHOP_SLOW_DURATION_SEC;
}

export function armHeroPostChopSlow(hero: PostChopSlowActor): void {
  armPostChopSlow(hero);
}

export function tickPostChopSlow(actor: PostChopSlowActor, dt: number): void {
  if (actor.postChopSlowTimeLeft <= 0) return;
  actor.postChopSlowTimeLeft = Math.max(0, actor.postChopSlowTimeLeft - dt);
}

export function tickHeroPostChopSlow(hero: PostChopSlowActor, dt: number): void {
  tickPostChopSlow(hero, dt);
}

/** 1.0 = full speed; never returns below {@link HERO_POST_CHOP_SLOW_MULT} while active. */
export function postChopWalkSpeedMultiplier(actor: PostChopSlowActor): number {
  const left = actor.postChopSlowTimeLeft;
  if (left <= 0) return 1;
  const phase = left / HERO_POST_CHOP_SLOW_DURATION_SEC;
  return HERO_POST_CHOP_SLOW_MULT + (1 - HERO_POST_CHOP_SLOW_MULT) * (1 - phase);
}

export function heroWalkSpeedMultiplier(hero: PostChopSlowActor): number {
  return postChopWalkSpeedMultiplier(hero);
}

export function companionWalkSpeedMultiplier(comp: PostChopSlowActor): number {
  if (!companionPostChopSlowEnabled()) return 1;
  return postChopWalkSpeedMultiplier(comp);
}

export function scaleCompanionMeleeStep<T extends { dx: number; dy: number }>(
  comp: PostChopSlowActor,
  step: T,
): T {
  const m = companionWalkSpeedMultiplier(comp);
  if (m === 1) return step;
  return { ...step, dx: step.dx * m, dy: step.dy * m };
}

let impSlowTestOverride: boolean | null = null;

/** Vitest / chase metrics: disable imp post-lunge slow to compare against older builds. */
export function __testSetImpPostAttackSlowOverride(active: boolean | null): void {
  impSlowTestOverride = active;
}

export function impPostAttackSlowEnabled(): boolean {
  return impSlowTestOverride ?? true;
}

/** Imp walk speed mult after a lunge ends; never applies during charge/lunge travel. */
export function impWalkSpeedMultiplier(
  imp: PostChopSlowActor & { aiPhase?: string },
): number {
  if (!impPostAttackSlowEnabled()) return 1;
  if (imp.aiPhase === 'lunge' || imp.aiPhase === 'charge') return 1;
  return postChopWalkSpeedMultiplier(imp);
}