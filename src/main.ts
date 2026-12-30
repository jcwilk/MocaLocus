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

  let state: SimState = createInitialState();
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
    stepSimulation(state, FIXED_DT, sim);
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
      state = createInitialState();
      state.phase = 'playing';
      arenaCamera = createArenaCamera(state.hero.x, state.hero.y);
      inputMgr.setArenaCamera(arenaCamera);
    },
  };

  requestAnimationFrame(loop);
}

main();