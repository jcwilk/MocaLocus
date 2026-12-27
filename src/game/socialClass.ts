import type { Character, SocialClass } from './types.ts';

export const SOCIAL_CLASS_ORDER: SocialClass[] = [
  'Wanderer',
  'Apprentice',
  'Journeyman',
  'Master',
  'Legend',
];

const THRESHOLDS: Record<SocialClass, number> = {
  Wanderer: 0,
  Apprentice: 28,
  Journeyman: 72,
  Master: 140,
  Legend: 240,
};

export function socialThreshold(cls: SocialClass): number {
  return THRESHOLDS[cls];
}

export function nextSocialClass(cls: SocialClass): SocialClass | null {
  const i = SOCIAL_CLASS_ORDER.indexOf(cls);
  return i < 0 || i >= SOCIAL_CLASS_ORDER.length - 1 ? null : SOCIAL_CLASS_ORDER[i + 1]!;
}

export function progressTowardNext(player: Character): { current: number; need: number; pct: number } {
  const next = nextSocialClass(player.socialClass);
  if (!next) return { current: player.socialProgress, need: 0, pct: 1 };
  const base = THRESHOLDS[player.socialClass];
  const need = THRESHOLDS[next] - base;
  const current = Math.max(0, player.socialProgress - base);
  return { current, need, pct: need > 0 ? Math.min(1, current / need) : 1 };
}

/** Apply social progress; returns new rank if promoted. */
export function addSocialProgress(player: Character, amount: number): SocialClass | null {
  if (amount <= 0) return null;
  player.socialProgress += amount;
  let promoted: SocialClass | null = null;
  for (;;) {
    const next = nextSocialClass(player.socialClass);
    if (!next || player.socialProgress < THRESHOLDS[next]) break;
    player.socialClass = next;
    promoted = next;
  }
  return promoted;
}

export function canAccessPortalMall(player: Character): boolean {
  const rank = SOCIAL_CLASS_ORDER.indexOf(player.socialClass);
  return rank >= SOCIAL_CLASS_ORDER.indexOf('Apprentice') || player.portalMallPass === true;
}

export const PORTAL_MALL_PASS_COST = 120;

export const GUILD_PROMOTION_FEE: Partial<Record<SocialClass, number>> = {
  Apprentice: 200,
  Journeyman: 450,
  Master: 900,
};

export function buyGuildPromotion(player: Character): boolean {
  const next = nextSocialClass(player.socialClass);
  if (!next) return false;
  const fee = GUILD_PROMOTION_FEE[next];
  if (fee == null || player.gold < fee) return false;
  const need = THRESHOLDS[next];
  if (player.socialProgress >= need) return false;
  player.gold -= fee;
  player.socialProgress = need;
  player.socialClass = next;
  return true;
}