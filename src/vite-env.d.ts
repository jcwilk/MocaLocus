/// <reference types="vite/client" />

import type { SimState } from './types.ts';
import type { HudLayout, Rect } from './ui.ts';

export interface CompanionTelemetry {
  id: string;
  stance: import('./types.ts').CompanionStance;
  queuedStance: import('./types.ts').CompanionStance | null;
  actionBusy: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  ko: boolean;
  targetId: string | null;
}

export interface RwuHandle {
  phase: SimState['phase'];
  paused: boolean;
  elapsed: number;
  hero: SimState['hero'];
  companions: SimState['companions'];
  companionTelemetry: CompanionTelemetry[];
  pauseStanceRegions: Rect[];
  boss: SimState['boss'];
  imps: SimState['imps'];
  queuedAction: SimState['queued'];
  stats: SimState['stats'];
  uiRegions: Rect[];
  state: SimState;
  layout: HudLayout;
  step: (dt: number) => void;
  togglePause: () => void;
  queue: (kind: import('./types.ts').QueuedActionKind) => void;
  setCompanionStance: (stance: import('./types.ts').CompanionStance) => void;
  restart: () => void;
}

declare global {
  interface Window {
    __RWU__?: RwuHandle;
  }
}

export {};