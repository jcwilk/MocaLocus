import type { SimState } from '../types.ts';
import type { RunMetrics } from './metrics.ts';
import type { ScenarioEvent } from '../scenarioEvents.ts';
import type { InputCue, ScenarioBot } from './bots.ts';

export type ScenarioExpect = (ctx: ScenarioResult) => void | string;

export interface ScenarioDefinition {
  name: string;
  duration: number;
  setup: (state: SimState) => void;
  timeline?: InputCue[];
  bots?: ScenarioBot[];
  stopWhen?: (state: SimState) => boolean;
  expect: ScenarioExpect;
}

export interface ScenarioResult {
  state: SimState;
  events: ScenarioEvent[];
  metrics: RunMetrics;
  pass: boolean;
  message: string;
}