import type { GameSnapshot, SaveSlot } from './types.ts';

const SAVE_KEY = 'mocalocus_save_v1';
const AUTO_KEY = 'mocalocus_autosave_v1';
const SLOTS = 3;

export function loadSlots(): SaveSlot[] {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SaveSlot[];
      if (Array.isArray(parsed) && parsed.length === SLOTS) return parsed;
    }
  } catch {
    /* fresh */
  }
  return Array.from({ length: SLOTS }, (_, i) => ({
    id: i,
    label: `Slot ${i + 1}`,
    timestamp: 0,
    data: null,
  }));
}

export function writeSlots(slots: SaveSlot[]): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(slots));
}

export function saveToSlot(slotId: number, data: GameSnapshot): void {
  const slots = loadSlots();
  const slot = slots[slotId];
  if (!slot) return;
  slot.data = data;
  slot.timestamp = Date.now();
  slot.label = data.player.name;
  writeSlots(slots);
}

export function autosave(data: GameSnapshot): void {
  localStorage.setItem(AUTO_KEY, JSON.stringify({ timestamp: Date.now(), data }));
}

export function loadAutosave(): GameSnapshot | null {
  try {
    const raw = localStorage.getItem(AUTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: GameSnapshot };
    return parsed.data;
  } catch {
    return null;
  }
}