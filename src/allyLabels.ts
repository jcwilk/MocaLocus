import { partyNotices } from './notice.ts';
import type { SimState } from './types.ts';

/** DR-272: visual-only labels. */
export const ALLY_LABEL_HOLD = 2.5;
export const ALLY_LABEL_FADE = 0.5;
export const ALLY_LABEL_COOLDOWN = 20;

export interface AllyLabelState {
  inCombat: boolean;
  age: number;
  lastShown: number | null;
  shows: number;
}

export function corridorCombatActive(state: SimState): boolean {
  for (const imp of state.imps) {
    if (!imp.alive || imp.dormant) continue;
    if (imp.groupRole) {
      const group = state.leaderGroups?.find((g) => g.id === imp.groupId);
      if (group && !group.awake) continue;
    }
    if (partyNotices(imp.x, imp.y, state)) return true;
  }
  const boss = state.boss;
  return boss.alive && boss.state !== 'idle' && partyNotices(boss.x, boss.y, state);
}

export function updateAllyLabels(state: SimState, dt: number): void {
  const first = !state.allyLabels;
  const l: AllyLabelState = state.allyLabels ?? { inCombat: false, age: ALLY_LABEL_HOLD + ALLY_LABEL_FADE, lastShown: null, shows: 0 };
  state.allyLabels = l;
  if (!first) l.age += dt;

  if ((state.levelId ?? 'arena') !== 'corridors') {
    if (first) {
      l.inCombat = true;
      l.age = 0;
      l.lastShown = state.elapsed;
      l.shows = 1;
    }
    return;
  }

  const combat = corridorCombatActive(state);
  if (combat && !l.inCombat) {
    if (l.lastShown === null || state.elapsed - l.lastShown >= ALLY_LABEL_COOLDOWN - 1e-9) {
      l.age = 0;
      l.lastShown = state.elapsed;
      l.shows += 1;
    }
  }
  l.inCombat = combat;
}

export function allyLabelAlpha(state: SimState): number {
  const l = state.allyLabels;
  if (!l || state.phase !== 'playing') return 0;
  if (l.age <= ALLY_LABEL_HOLD + 1e-9) return l.shows > 0 ? 1 : 0;
  const left = ALLY_LABEL_HOLD + ALLY_LABEL_FADE - l.age;
  return Math.max(0, Math.min(1, left / ALLY_LABEL_FADE));
}
