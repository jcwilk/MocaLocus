import type { Boss, GamePhase, Hero } from './types.ts';
import {
  computeHudLayout,
  hitTest,
  actionIdFromHit,
  type HudLayout,
} from './ui.ts';
import {
  isWithinHeroTapRadius,
  pointerTapIntent,
  type HeroTapMotionState,
} from './combat.ts';
import { clampWalkSpotToArena, emptyInput, type SimInput } from './sim.ts';
import { computeArenaViewport, screenToWorld } from './viewport.ts';

export interface InputFrame {
  sim: SimInput;
  layout: HudLayout;
}

export class InputManager {
  private width = 1280;
  private height = 720;
  private keys = new Set<string>();
  private edges = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private pointerActive = false;
  private pointerArena: { x: number; y: number } | null = null;
  private heroArenaRef: HeroTapMotionState = {
    x: 480,
    y: 364,
    vx: 0,
    vy: 0,
    walkSpotTarget: null,
  };
  private pendingPointerAttack = false;
  private pendingClearWalk = false;
  private getPaused = (): boolean => false;
  private getPhase = (): GamePhase => 'splash';
  private getViewportEntities = (): {
    hero: Pick<Hero, 'x' | 'y'>;
    boss: Pick<Boss, 'x' | 'y'>;
  } => ({
    hero: { x: 480, y: 364 },
    boss: { x: 480, y: 280 },
  });
  uiHitQueue: string[] = [];

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas?.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas?.removeEventListener('pointermove', this.onPointerMove);
    this.canvas?.removeEventListener('pointerup', this.onPointerUp);
    this.canvas?.removeEventListener('pointercancel', this.onPointerUp);
  }

  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
  }

  setHeroArenaRef(hero: HeroTapMotionState): void {
    this.heroArenaRef = hero;
  }

  setGameStateAccessors(
    getPaused: () => boolean,
    getPhase: () => GamePhase,
    getViewportEntities: () => {
      hero: Pick<Hero, 'x' | 'y'>;
      boss: Pick<Boss, 'x' | 'y'>;
    },
  ): void {
    this.getPaused = getPaused;
    this.getPhase = getPhase;
    this.getViewportEntities = getViewportEntities;
  }

  private arenaViewport(layout: HudLayout) {
    return computeArenaViewport(layout, this.getViewportEntities());
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (!this.keys.has(k)) this.edges.add(k);
    this.keys.add(k);
    if ([' ', 'p', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'escape'].includes(k)) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private toCanvas(clientX: number, clientY: number): { x: number; y: number } {
    const canvas = this.canvas!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * this.width,
      y: ((clientY - rect.top) / rect.height) * this.height,
    };
  }

  private layoutForPointer(): HudLayout {
    return computeHudLayout(this.width, this.height, this.getPaused());
  }

  private pendingWalkSpot: { x: number; y: number } | null = null;

  private applyPointerTapIntent(world: { x: number; y: number }): void {
    const intent = pointerTapIntent(this.heroArenaRef, world, clampWalkSpotToArena);
    switch (intent.kind) {
      case 'attack':
        this.pendingPointerAttack = true;
        break;
      case 'stop':
        this.pendingClearWalk = true;
        break;
      case 'walk':
        this.pendingWalkSpot = intent.target;
        break;
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = this.layoutForPointer();
    const paused = this.getPaused();
    const hit = hitTest(layout, p.x, p.y, paused);
    if (hit) {
      this.uiHitQueue.push(hit);
      return;
    }
    const arena = screenToWorld(p.x, p.y, this.arenaViewport(layout));
    if (!arena) return;

    this.pointerActive = true;
    this.pointerArena = arena;
    this.canvas?.setPointerCapture(e.pointerId);
    this.applyPointerTapIntent(arena);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = this.layoutForPointer();
    const arena = screenToWorld(p.x, p.y, this.arenaViewport(layout));
    if (!arena) return;
    this.pointerArena = arena;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.pointerActive) {
      try {
        this.canvas?.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    this.pointerActive = false;
    this.pointerArena = null;
  };

  consumeFrame(): InputFrame {
    const paused = this.getPaused();
    const phase = this.getPhase();
    const layout = computeHudLayout(this.width, this.height, paused);
    const sim = emptyInput();
    const uiHits = this.uiHitQueue.splice(0);

    for (const hit of uiHits) {
      if (hit === 'splash-play') sim.startPlay = true;
      if (hit === 'play-again') sim.restart = true;
      if (hit === 'pause') sim.togglePause = true;
      if (hit === 'mute') this.uiHitQueue.push('__mute__');
      const action = actionIdFromHit(hit);
      if (action === 'interrupt') sim.interrupt = true;
      if (action === 'dodge') sim.dodge = true;
      if (action === 'shield') sim.shield = true;
      if (action === 'heal') sim.heal = true;
    }

    const edge = (k: string) => this.edges.has(k);
    if (edge('r')) sim.restart = true;
    if (edge('p') || edge('escape')) sim.togglePause = true;
    if (edge('enter')) sim.startPlay = true;
    if (edge('j') || edge('z')) sim.attack = true;
    if (edge(' ')) {
      if (phase === 'splash' || phase === 'intro') sim.startPlay = true;
      else if (phase === 'playing') sim.attack = true;
    }
    if (paused) {
      if (edge('1')) sim.interrupt = true;
      if (edge('2')) sim.shield = true;
      if (edge('3')) sim.dodge = true;
      if (edge('4')) sim.heal = true;
    }
    this.edges.clear();

    const move = { x: 0 as -1 | 0 | 1, y: 0 as -1 | 0 | 1 };
    if (this.keys.has('w') || this.keys.has('arrowup')) move.y = -1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) move.y = 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) move.x = -1;
    if (this.keys.has('d') || this.keys.has('arrowright')) move.x = 1;
    sim.moveAxis = move;

    if (this.pendingPointerAttack) {
      sim.attack = true;
      this.pendingPointerAttack = false;
    }
    if (this.pendingClearWalk) {
      sim.clearWalkSpot = true;
      this.pendingClearWalk = false;
    }
    if (this.pendingWalkSpot) {
      sim.walkSpotSet = this.pendingWalkSpot;
      this.pendingWalkSpot = null;
    }

    if (
      this.pointerActive &&
      this.pointerArena &&
      !isWithinHeroTapRadius(this.pointerArena, this.heroArenaRef)
    ) {
      sim.walkSpotSet = clampWalkSpotToArena(this.pointerArena);
    }

    if (paused && this.pointerArena) {
      sim.dodgeAim = {
        x: this.pointerArena.x - this.heroArenaRef.x,
        y: this.pointerArena.y - this.heroArenaRef.y,
      };
    }

    return { sim, layout };
  }
}

export {
  pointerTapIntent,
  isWithinHeroTapRadius,
  heroIsMoving,
} from './combat.ts';