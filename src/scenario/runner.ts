import { createInitialState, stepSimulation } from '../sim.ts';
import type { SimState } from '../types.ts';
import {
  beginScenarioRecording,
  endScenarioRecording,
  pushScenarioEvent,
} from '../scenarioEvents.ts';
import {
  botFromTimeline,
  freshInput,
  type ScenarioBot,
} from './bots.ts';
import { collectMetricsFromEvents, createReversalTracker } from './metrics.ts';
import type { ScenarioDefinition, ScenarioResult } from './types.ts';

const DT = 1 / 60;

interface WatchSnapshot {
  bossState: string;
  impPhases: string[];
  stances: string[];
  alive: Map<string, boolean>;
  reactions: Map<string, string>;
}

function snapshotWatch(state: SimState): WatchSnapshot {
  return {
    bossState: state.boss.state,
    impPhases: state.imps.map((i) => i.aiPhase),
    stances: state.companions.map((c) => c.stance),
    alive: new Map([
      [state.hero.id, state.hero.alive],
      [state.boss.id, state.boss.alive],
      ...state.imps.map((i) => [i.id, i.alive] as const),
      ...state.companions.map((c) => [c.id, c.alive && !c.ko] as const),
    ]),
    reactions: new Map([
      [state.hero.id, state.hero.hitReaction],
      ...state.companions.map((c) => [c.id, c.hitReaction] as const),
      ...state.imps.map((i) => [i.id, i.hitReaction] as const),
    ]),
  };
}

function diffWatch(state: SimState, prev: WatchSnapshot | null, next: WatchSnapshot): void {
  if (!prev) return;
  if (next.bossState !== prev.bossState) {
    pushScenarioEvent(state, {
      kind: 'boss_phase',
      phase: state.boss.state,
      prev: prev.bossState as SimState['boss']['state'],
    });
  }
  for (let i = 0; i < state.imps.length; i++) {
    const imp = state.imps[i]!;
    if (next.impPhases[i] !== prev.impPhases[i]) {
      pushScenarioEvent(state, {
        kind: 'imp_phase',
        impId: imp.id,
        phase: imp.aiPhase,
        prev: prev.impPhases[i],
      });
    }
  }
  for (let i = 0; i < state.companions.length; i++) {
    const c = state.companions[i]!;
    if (next.stances[i] !== prev.stances[i]) {
      pushScenarioEvent(state, {
        kind: 'stance_change',
        companionId: c.id,
        stance: c.stance,
        prev: prev.stances[i] as typeof c.stance,
      });
    }
  }
  for (const [id, alive] of next.alive) {
    if (prev.alive.get(id) && !alive) {
      if (!state.scenarioEvents.some((e) => e.kind === 'death' && e.target === id)) {
        pushScenarioEvent(state, { kind: 'death', target: id });
      }
    }
  }
  for (const [id, react] of next.reactions) {
    const was = prev.reactions.get(id);
    if (react === 'knockdown' && was !== 'knockdown') {
      pushScenarioEvent(state, { kind: 'knockdown', target: id });
    }
  }
}

function trackStuck(
  state: SimState,
  inputMove: { x: number; y: number },
  stuckAcc: Map<string, number>,
): number {
  let max = 0;
  const movers: { id: string; want: boolean; moved: number }[] = [
    {
      id: state.hero.id,
      want: inputMove.x !== 0 || inputMove.y !== 0,
      moved: state.hero.lastMoveDist,
    },
    ...state.companions
      .filter((c) => c.alive && !c.ko)
      .map((c) => ({
        id: c.id,
        want: c.lastMoveDist > 0.01 || c.meleePhase === 'seek',
        moved: c.lastMoveDist,
      })),
    ...state.imps
      .filter((i) => i.alive)
      .map((i) => ({
        id: i.id,
        want: i.aiPhase === 'approach' || i.aiPhase === 'retreat' || i.aiPhase === 'lunge',
        moved: i.lastMoveDist,
      })),
  ];
  for (const m of movers) {
    const prev = stuckAcc.get(m.id) ?? 0;
    const next = m.want && m.moved < 0.05 ? prev + DT : 0;
    stuckAcc.set(m.id, next);
    if (next > max) max = next;
  }
  return max;
}

export function runScenario(def: ScenarioDefinition): ScenarioResult {
  const state = createInitialState();
  state.phase = 'playing';
  state.introTimer = 0;
  state.paused = false;
  def.setup(state);
  beginScenarioRecording(state);

  const reversalHero = createReversalTracker();
  const reversalImps = state.imps.map(() => createReversalTracker());
  const reversalCompanions = state.companions.map(() => createReversalTracker());
  const stuckAcc = new Map<string, number>();
  const allyFirstHit: Record<string, number | null> = {};
  for (const c of state.companions) allyFirstHit[c.id] = null;

  const bots: ScenarioBot[] = def.bots ?? [];
  const timeline = def.timeline ?? [];
  let watch: WatchSnapshot | null = null;
  let maxStuck = 0;
  const maxFrames = Math.ceil(def.duration * 60);

  for (let f = 0; f < maxFrames; f++) {
    if (def.stopWhen?.(state)) break;
    if (state.phase !== 'playing') break;

    let input = freshInput();
    input.startPlay = f === 0;
    input = botFromTimeline(input, timeline, state.elapsed);
    for (const bot of bots) bot(state, input);
    const prevHero = { x: state.hero.x, y: state.hero.y };
    const prevImps = state.imps.map((i) => ({ x: i.x, y: i.y }));
    const prevComps = state.companions.map((c) => ({ x: c.x, y: c.y }));
    stepSimulation(state, DT, input);

    reversalHero.note(state.hero.x - prevHero.x, state.hero.y - prevHero.y, state.scenarioTick);
    state.imps.forEach((imp, i) => {
      const p = prevImps[i]!;
      reversalImps[i]!.note(imp.x - p.x, imp.y - p.y, state.scenarioTick);
    });
    state.companions.forEach((c, i) => {
      if (!c.alive || c.ko) return;
      const p = prevComps[i]!;
      reversalCompanions[i]!.note(c.x - p.x, c.y - p.y, state.scenarioTick);
    });

    maxStuck = Math.max(
      maxStuck,
      trackStuck(state, input.moveAxis, stuckAcc),
    );

    for (const e of state.scenarioEvents) {
      if (e.kind !== 'hit_landed') continue;
      if (state.companions.some((c) => c.id === e.attacker) && allyFirstHit[e.attacker] == null) {
        allyFirstHit[e.attacker] = e.t;
      }
    }

    const nextWatch = snapshotWatch(state);
    diffWatch(state, watch, nextWatch);
    watch = nextWatch;

    if (state.phase !== 'playing') break;
  }

  const events = [...state.scenarioEvents];
  endScenarioRecording(state);

  const reversals: Record<string, number> = {
    hero: reversalHero.total(),
    ...Object.fromEntries(state.imps.map((imp, i) => [imp.id, reversalImps[i]!.total()])),
    ...Object.fromEntries(
      state.companions.map((c, i) => [c.id, reversalCompanions[i]!.total()]),
    ),
  };

  const metrics = collectMetricsFromEvents(state, events, {
    reversals,
    maxStuckSeconds: maxStuck,
    allyTimeToFirstHit: allyFirstHit,
  });

  let pass = true;
  let message = 'ok';
  const expectMsg = def.expect({ state, events, metrics, pass: true, message: 'ok' });
  if (typeof expectMsg === 'string') {
    pass = false;
    message = expectMsg;
  }

  return { state, events, metrics, pass, message };
}

export function formatScenarioLine(def: ScenarioDefinition, result: ScenarioResult): string {
  const m = result.metrics;
  const hits = Object.entries(m.hitsByAttacker)
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  const revHero = m.reversals.hero ?? 0;
  const stuck = m.maxStuckSeconds.toFixed(2);
  const status = result.pass ? 'PASS' : 'FAIL';
  return `${status} ${def.name} t=${m.simSeconds.toFixed(1)}s outcome=${m.outcome} heroDmg=${m.heroDamageTaken.toFixed(0)} bossDmg=${m.bossDamageTaken.toFixed(0)} hits={${hits}} revHero=${revHero} stuckMax=${stuck}s ${result.message}`;
}