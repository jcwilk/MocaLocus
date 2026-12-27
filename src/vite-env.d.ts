/// <reference types="vite/client" />

import type { SimState } from './types.ts';
import type { HudLayout, Rect } from './ui.ts';

export interface RwuHandle {
  phase: SimState['phase'];
  paused: boolean;
  elapsed: number;
  hero: SimState['hero'];
  companions: SimState['companions'];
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
  restart: () => void;
}

declare global {
  interface Window {
    __RWU__?: RwuHandle;
  }
}

export {};