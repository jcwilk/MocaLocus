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

export const INN_INTERACTABLES: InnInteractable[] = [
  { zone: 'portal', pos: { x: 2, y: 4 }, radius: 1.2, label: '[E] Enter Surreal Magical Wilds' },
  { zone: 'quest_board', pos: { x: 14, y: 3 }, radius: 1.5, label: '[E] Quest Board' },
  { zone: 'species_machine', pos: { x: 8, y: 2 }, radius: 1.2, label: '[E] Species-Change Machine' },
  { zone: 'merchant_gear', pos: { x: 12, y: 8 }, radius: 1.2, label: '[E] Merchant — Gear & Consumables' },
  { zone: 'merchant_parts', pos: { x: 10, y: 10 }, radius: 1.2, label: '[E] Merchant — Parts & Gems' },
  { zone: 'arena', pos: { x: 3, y: 12 }, radius: 1.8, label: '[E] Arena & Training Hall' },
  { zone: 'recruit', pos: { x: 15, y: 12 }, radius: 2, label: '[E] Talk to Adventurers' },
  { zone: 'bar', pos: { x: 16, y: 7 }, radius: 1.2, label: '[E] Bar' },
  { zone: 'dance', pos: { x: 9, y: 9 }, radius: 1.5, label: 'Dance Floor' },
  { zone: 'rest', pos: { x: 17, y: 14 }, radius: 1, label: '[E] Rest (heal)' },
];

export function innTileColor(gx: number, gy: number): { fill: string; accent?: string } {
  const check = (gx + gy) % 2 === 0;
  if (gx >= 7 && gx <= 11 && gy >= 7 && gy <= 11) {
    return { fill: check ? '#5a3a8a' : '#4a2a7a', accent: '#8a6ac4' };
  }
  return { fill: check ? '#4a3528' : '#3d2a20' };
}