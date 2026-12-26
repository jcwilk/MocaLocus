import type { Vec2 } from '../game/types.ts';

export type InnZone =
  | 'portal'
  | 'species_machine'
  | 'merchant_gear'
  | 'merchant_parts'
  | 'quest_board'
  | 'arena'
  | 'recruit'
  | 'bar'
  | 'dance'
  | 'rest';

export interface InnInteractable {
  zone: InnZone;
  pos: Vec2;
  radius: number;
  label: string;
}

/** Positions tuned for the painted inn hub (1280×720). */
export const INN_INTERACTABLES: InnInteractable[] = [
  { zone: 'portal', pos: { x: 3.8, y: 5.2 }, radius: 1.4, label: 'Portal' },
  { zone: 'species_machine', pos: { x: 6.8, y: 4.8 }, radius: 1.2, label: 'Species Machine' },
  { zone: 'merchant_gear', pos: { x: 11.2, y: 6.2 }, radius: 1.3, label: 'Merchants' },
  { zone: 'merchant_parts', pos: { x: 10.2, y: 7.5 }, radius: 1.2, label: 'Parts' },
  { zone: 'quest_board', pos: { x: 13.2, y: 5.4 }, radius: 1.4, label: 'Quest Board' },
  { zone: 'arena', pos: { x: 3.2, y: 11.2 }, radius: 1.8, label: 'Sparring Ring' },
  { zone: 'recruit', pos: { x: 15.2, y: 10.8 }, radius: 2, label: 'Companions' },
  { zone: 'bar', pos: { x: 16.2, y: 7.2 }, radius: 1.2, label: 'Bar' },
  { zone: 'dance', pos: { x: 9.2, y: 9.5 }, radius: 1.6, label: 'Dance Floor' },
  { zone: 'rest', pos: { x: 16.5, y: 12.8 }, radius: 1.1, label: 'Rest' },
];

export function innTileColor(gx: number, gy: number): { fill: string; accent?: string } {
  const check = (gx + gy) % 2 === 0;
  if (gx >= 7 && gx <= 11 && gy >= 7 && gy <= 11) {
    return { fill: check ? '#5a3a8a' : '#4a2a7a', accent: '#8a6ac4' };
  }
  return { fill: check ? '#4a3528' : '#3d2a20' };
}