import type { FormationRole } from './types.ts';

/** DR-271: visual-only shades of the hero blue. Each companion keeps its formation color. */
export const HERO_BLUE = '#3d6bb5';
export const SMALL_ENEMY_PURPLE = '#7a4a9a';

export const ALLY_COLORS: Record<FormationRole, { body: string; accent: string }> = {
  front: { body: '#72b0ed', accent: '#4b83c4' }, // light blue
  flank: { body: '#278bbd', accent: '#1d6892' }, // teal blue
  back: { body: '#3049a6', accent: '#223477' }, // dark indigo blue
};
