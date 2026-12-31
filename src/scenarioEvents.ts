import type { BossState, CompanionStance, Facing4, SimState } from './types.ts';

export type ScenarioEvent =
  | {
      t: number;
      tick: number;
      kind: 'hit_landed';
      attacker: string;
      target: string;
      damage: number;
      fullGauge: boolean;
      crit?: boolean;
    }
  | {
      t: number;
      tick: number;
      kind: 'damage_taken';
      target: string;
      damage: number;
      source?: string;
    }
  | {
      t: number;
      tick: number;
      kind: 'heal_applied';
      target: string;
      amount: number;
      fromQueue?: boolean;
    }
  | {
      t: number;
      tick: number;
      kind: 'heal_interrupted';
      target: string;
      reason: string;
    }
  | {
      t: number;
      tick: number;
      kind: 'boss_phase';
      phase: BossState;
      prev?: BossState;
    }
  | {
      t: number;
      tick: number;
      kind: 'imp_phase';
      impId: string;
      phase: string;
      prev?: string;
    }
  | {
      t: number;
      tick: number;
      kind: 'stance_change';
      companionId: string;
      stance: CompanionStance;
      prev?: CompanionStance;
    }
  | {
      t: number;
      tick: number;
      kind: 'knockdown';
      target: string;
    }
  | {
      t: number;
      tick: number;
      kind: 'death';
      target: string;
    }
  | {
      t: number;
      tick: number;
      kind: 'outcome';
      phase: 'victory' | 'defeat';
    };

export function beginScenarioRecording(state: SimState): void {
  state.scenarioRecording = true;
  state.scenarioEvents = [];
  state.scenarioTick = 0;
}

export function endScenarioRecording(state: SimState): void {
  state.scenarioRecording = false;
}

export type ScenarioEventInput =
  | Omit<Extract<ScenarioEvent, { kind: 'hit_landed' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'damage_taken' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'heal_applied' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'heal_interrupted' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'boss_phase' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'imp_phase' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'stance_change' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'knockdown' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'death' }>, 't' | 'tick'>
  | Omit<Extract<ScenarioEvent, { kind: 'outcome' }>, 't' | 'tick'>;

export function pushScenarioEvent(state: SimState, event: ScenarioEventInput): void {
  if (!state.scenarioRecording) return;
  state.scenarioEvents.push({
    ...event,
    t: state.elapsed,
    tick: state.scenarioTick,
  } as ScenarioEvent);
}

export function facingFromVec(vx: number, vy: number, prev: Facing4): Facing4 {
  if (vx === 0 && vy === 0) return prev;
  if (Math.abs(vx) >= Math.abs(vy)) return vx < 0 ? 'left' : 'right';
  return vy < 0 ? 'up' : 'down';
}