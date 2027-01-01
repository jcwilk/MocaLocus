import { followButtonVisible, holdButtonVisible } from './companionOrders.ts';
import {
  createInitialState,
  emptyInput,
  queueAction,
  setPartyCompanionStance,
  stepSimulation,
  type SimInput,
} from './sim.ts';
import { InputManager } from './input.ts';
import { renderFrame } from './render.ts';
import { computeHudLayout, playingInteractiveRegions } from './ui.ts';
import {
  arenaCameraFromHero,
  createArenaCamera,
  stepArenaCamera,
  type ArenaCamera,
} from './viewport.ts';
import * as audio from './audio.ts';
import { setActiveLevelForState, type LevelId } from './levels.ts';
import { buildScenarioUrl, parseScenarioUrl, parseSeedUrl } from './scenarioUrl.ts';
import { applyArtifactScene, freezeArtifactVisualFrame } from './demoSnapshot.ts';
import type { CompanionStance, QueuedActionKind, SimState } from './types.ts';

const FIXED_DT = 1 / 60;

function mountCanvas(): HTMLCanvasElement {
  const root = document.querySelector('#app');
  const canvas = document.createElement('canvas');
  canvas.id = 'game';
  root?.appendChild(canvas);
  return canvas;
}

function resizeCanvas(canvas: HTMLCanvasElement, input: InputManager): number {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = Math.floor(window.innerWidth);
  const h = Math.floor(window.innerHeight);
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  input.setSize(w, h);
  return dpr;
}

function main(): void {
  const canvas = mountCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const inputMgr = new InputManager();
  inputMgr.attach(canvas);
  inputMgr.getOrderButtons = () => ({
    hold: holdButtonVisible(state),
    follow: followButtonVisible(state),
  });

  const initialScenario = parseScenarioUrl(window.location.search);
  const urlLevel = initialScenario ?? 'arena';
  const urlSeed = parseSeedUrl(window.location.search);
  let state: SimState = createInitialState(urlLevel, urlSeed ?? undefined);
  if (initialScenario) {
    stepSimulation(state, FIXED_DT, {
      ...emptyInput(),
      startPlay: true,
      startLevel: initialScenario,
      startSeed: urlSeed,
    });
  }
  /** Corridors always show their seed in the URL; a freshly generated seed replaces the current entry. */
  function syncSeedUrl(mode: 'replace' | 'push' = 'replace'): void {
    if ((state.levelId ?? 'arena') !== 'corridors' || state.levelSeed == null) return;
    const next = buildScenarioUrl(window.location, 'corridors', state.levelSeed);
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;
    if (mode === 'push') window.history.pushState(null, '', next);
    else window.history.replaceState(null, '', next);
  }
  if (initialScenario === 'corridors') syncSeedUrl('replace');
  let arenaCamera: ArenaCamera = arenaCameraFromHero(state.hero);
  inputMgr.setGameStateAccessors(() => state.paused, () => state.phase);
  inputMgr.setCompanionAccessor(() => state.companions);
  let freezeSimulation = false;
  const params = new URLSearchParams(window.location.search);
  if (params.has('hitboxes')) {
    state.debugHitboxes = true;
  }
  const snapshot = params.get('snapshot');
  if (snapshot) {
    applyArtifactScene(state, snapshot);
    const frameParam = params.get('frame');
    if (frameParam != null) {
      const fi = Number.parseInt(frameParam, 10);
      if (!Number.isNaN(fi)) freezeArtifactVisualFrame(state, snapshot, fi);
    }
    freezeSimulation = true;
  }
  inputMgr.setArenaCamera(arenaCamera);
  let accum = 0;
  let last = performance.now();
  let layout = computeHudLayout(window.innerWidth, window.innerHeight, state.paused);
  let dpr = resizeCanvas(canvas, inputMgr);

  const unlock = (): void => {
    audio.unlockAudio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  window.addEventListener('resize', () => {
    dpr = resizeCanvas(canvas, inputMgr);
    layout = computeHudLayout(window.innerWidth, window.innerHeight, state.paused);
  });

  function applySimInput(sim: SimInput): void {
    if (inputMgr.uiHitQueue.includes('__mute__')) {
      inputMgr.uiHitQueue = inputMgr.uiHitQueue.filter((h) => h !== '__mute__');
      audio.toggleMute();
    }
    const wasSplash = state.phase === 'splash';
    const seedBefore = state.levelSeed;
    const phaseBefore = state.phase;
    stepSimulation(state, FIXED_DT, sim);
    if (
      (phaseBefore === 'victory' || phaseBefore === 'defeat') &&
      state.phase === 'playing' &&
      state.levelSeed !== seedBefore
    ) {
      syncSeedUrl('replace');
    }
    if (wasSplash && state.phase !== 'splash') {
      arenaCamera = createArenaCamera(state.hero.x, state.hero.y);
      inputMgr.setArenaCamera(arenaCamera);
      const id: LevelId = state.levelId ?? 'arena';
      const next = buildScenarioUrl(window.location, id, state.levelSeed);
      const current = window.location.pathname + window.location.search + window.location.hash;
      if (next !== current) window.history.pushState(null, '', next);
    }
  }

  function togglePause(): void {
    audio.sfxPause();
    applySimInput({ ...emptyInput(), togglePause: true });
  }

  function step(dt: number): void {
    accum += dt;
    inputMgr.setHeroPosition(state.hero.x, state.hero.y);
    if (freezeSimulation) {
      layout = computeHudLayout(window.innerWidth, window.innerHeight, state.paused);
      return;
    }
    while (accum >= FIXED_DT) {
      const frame = inputMgr.consumeFrame();
      layout = frame.layout;
      const sim = frame.sim;
      const prevSwing = state.hero.swingActive;
      const prevBossState = state.boss.state;
      applySimInput(sim);
      if (state.hero.swingActive && !prevSwing) audio.sfxSwing();
      if (state.stats.interrupts > 0 && state.boss.interrupted) audio.sfxInterrupt();
      if (state.boss.state === 'sweepStrike' && prevBossState !== 'sweepStrike') {
        audio.sfxBossSweep();
      }
      accum -= FIXED_DT;
    }
  }

  function loop(now: number): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    layout = computeHudLayout(window.innerWidth, window.innerHeight, state.paused);
    setActiveLevelForState(state);
    arenaCamera = stepArenaCamera(arenaCamera, state.hero.x, state.hero.y, layout, dt);
    inputMgr.setArenaCamera(arenaCamera);
    step(dt);
    const g = ctx!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderFrame(g, state, layout, arenaCamera, now / 1000, inputMgr.getStickVisual());
    requestAnimationFrame(loop);
  }

  window.__RWU__ = {
    get phase() {
      return state.phase;
    },
    get paused() {
      return state.paused;
    },
    get elapsed() {
      return state.elapsed;
    },
    get hero() {
      return state.hero;
    },
    get companions() {
      return state.companions;
    },
    get companionTelemetry() {
      return state.companions.map((c) => ({
        id: c.id,
        stance: c.stance,
        queuedStance: c.queuedStance,
        actionBusy: c.actionBusy,
        hp: c.hp,
        maxHp: c.maxHp,
        alive: c.alive,
        ko: c.ko,
        targetId: c.targetId,
      }));
    },
    get pauseStanceRegions() {
      return layout.pausedStances;
    },
    get boss() {
      return state.boss;
    },
    get imps() {
      return state.imps;
    },
    get queuedAction() {
      return state.queued;
    },
    get stats() {
      return state.stats;
    },
    get uiRegions() {
      return playingInteractiveRegions(layout);
    },
    get state() {
      return state;
    },
    get layout() {
      return layout;
    },
    step,
    togglePause,
    queue(kind: QueuedActionKind) {
      queueAction(state, kind);
    },
    setCompanionStance(stance: CompanionStance) {
      setPartyCompanionStance(state, stance);
    },
    restart() {
      state = createInitialState(
        state.levelId ?? urlLevel,
        state.levelId === 'corridors' ? undefined : state.levelSeed,
      );
      state.phase = 'playing';
      syncSeedUrl('replace');
      arenaCamera = createArenaCamera(state.hero.x, state.hero.y);
      inputMgr.setArenaCamera(arenaCamera);
    },
  };

  window.addEventListener('popstate', () => {
    const id = parseScenarioUrl(window.location.search);
    const debug = state.debugHitboxes;
    const seed = parseSeedUrl(window.location.search);
    state = createInitialState(id ?? 'arena', seed ?? undefined);
    state.debugHitboxes = debug;
    if (id) {
      stepSimulation(state, FIXED_DT, { ...emptyInput(), startPlay: true, startLevel: id, startSeed: seed });
    }
    if (id === 'corridors') syncSeedUrl('replace');
    accum = 0;
    inputMgr.uiHitQueue.length = 0;
    arenaCamera = createArenaCamera(state.hero.x, state.hero.y);
    inputMgr.setArenaCamera(arenaCamera);
  });

  requestAnimationFrame(loop);
}

main();