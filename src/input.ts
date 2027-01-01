import type { GamePhase } from './types.ts';
import {
  computeHudLayout,
  hitTest,
  actionIdFromHit,
  stanceIdFromHit,
  companionSelectIdFromHit,
  type HudLayout,
} from './ui.ts';
import { companionIdAtWorldPoint } from './companions.ts';
import type { Companion, CompanionStance } from './types.ts';
import { emptyInput, type SimInput } from './sim.ts';
import {
  arenaCameraFromHero,
  computeArenaViewport,
  screenToWorld,
  type ArenaCamera,
} from './viewport.ts';
import {
  markTouchInputObserved,
  pointInRect,
  thumbstickDeflection,
  thumbstickToMoveAxis,
  type TouchControlsLayout,
} from './touchControls.ts';

export interface InputFrame {
  sim: SimInput;
  layout: HudLayout;
}

type PointerRole = 'stick' | 'attack' | 'dodge';

export class InputManager {
  private width = 1280;
  private height = 720;
  private keys = new Set<string>();
  private edges = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private arenaCamera: ArenaCamera = arenaCameraFromHero({ x: 480, y: 364 });
  private heroXY = { x: 480, y: 364 };
  private pointerRoles = new Map<number, PointerRole>();
  private stickVector = { dx: 0, dy: 0, active: false };
  private pendingTouchAttack = false;
  private pendingOrder: 'hold' | 'follow' | null = null;
  getOrderButtons: (() => { hold: boolean; follow: boolean }) | null = null;
  private dodgeArena: { x: number; y: number } | null = null;
  private getPaused = (): boolean => false;
  private getPhase = (): GamePhase => 'splash';
  private getCompanions = (): Companion[] => [];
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

  setHeroPosition(x: number, y: number): void {
    this.heroXY = { x, y };
  }

  setGameStateAccessors(getPaused: () => boolean, getPhase: () => GamePhase): void {
    this.getPaused = getPaused;
    this.getPhase = getPhase;
  }

  setCompanionAccessor(getCompanions: () => Companion[]): void {
    this.getCompanions = getCompanions;
  }

  setArenaCamera(camera: ArenaCamera): void {
    this.arenaCamera = camera;
  }

  private layoutForPointer(): HudLayout {
    return computeHudLayout(this.width, this.height, this.getPaused());
  }

  private arenaViewport(layout: HudLayout) {
    return computeArenaViewport(layout, this.arenaCamera);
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

  private updateStickFromPointer(p: { x: number; y: number }, tc: TouchControlsLayout): void {
    this.stickVector = thumbstickDeflection(
      p.x,
      p.y,
      tc.stickCenterX,
      tc.stickCenterY,
      tc.stickOuterRadius,
    );
  }

  private clearStick(): void {
    this.stickVector = { dx: 0, dy: 0, active: false };
  }

  private tryBeginTouchControl(
    e: PointerEvent,
    p: { x: number; y: number },
    layout: HudLayout,
  ): boolean {
    const tc = layout.touchControls;
    if (this.getPhase() !== 'playing' || this.getPaused()) return false;
    const orders = this.getOrderButtons?.() ?? { hold: true, follow: true };
    if (orders.hold && pointInRect(p.x, p.y, tc.holdBtn)) {
      this.pendingOrder = 'hold';
      this.pointerRoles.set(e.pointerId, 'attack');
      return true;
    }
    if (orders.follow && pointInRect(p.x, p.y, tc.followBtn)) {
      this.pendingOrder = 'follow';
      this.pointerRoles.set(e.pointerId, 'attack');
      return true;
    }
    if (!tc.visible) return false;

    if (tc.touchVisible && pointInRect(p.x, p.y, tc.attackBtn)) {
      this.pendingTouchAttack = true;
      this.pointerRoles.set(e.pointerId, 'attack');
      return true;
    }
    if (tc.touchVisible && pointInRect(p.x, p.y, tc.stickHit)) {
      this.pointerRoles.set(e.pointerId, 'stick');
      this.updateStickFromPointer(p, tc);
      try {
        this.canvas?.setPointerCapture(e.pointerId);
      } catch {
        /* jsdom / test env */
      }
      return true;
    }
    return false;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') markTouchInputObserved();
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = this.layoutForPointer();
    const paused = this.getPaused();
    const hit = hitTest(layout, p.x, p.y, paused);
    if (hit) {
      this.uiHitQueue.push(hit);
      return;
    }

    if (this.tryBeginTouchControl(e, p, layout)) return;

    if (paused && this.getPhase() === 'playing') {
      const arena = screenToWorld(p.x, p.y, this.arenaViewport(layout));
      if (arena) {
        const compId = companionIdAtWorldPoint(this.getCompanions(), arena.x, arena.y);
        if (compId) {
          this.uiHitQueue.push(`comp-sel-${compId}`);
          return;
        }
        this.pointerRoles.set(e.pointerId, 'dodge');
        this.dodgeArena = arena;
        try {
          this.canvas?.setPointerCapture(e.pointerId);
        } catch {
          /* jsdom / test env */
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const role = this.pointerRoles.get(e.pointerId);
    if (!role) return;
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = this.layoutForPointer();

    if (role === 'stick') {
      this.updateStickFromPointer(p, layout.touchControls);
      return;
    }
    if (role === 'dodge') {
      const arena = screenToWorld(p.x, p.y, this.arenaViewport(layout));
      if (arena) this.dodgeArena = arena;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const role = this.pointerRoles.get(e.pointerId);
    if (role) {
      try {
        this.canvas?.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      this.pointerRoles.delete(e.pointerId);
      if (role === 'stick' && ![...this.pointerRoles.values()].includes('stick')) {
        this.clearStick();
      }
      if (role === 'dodge' && ![...this.pointerRoles.values()].includes('dodge')) {
        this.dodgeArena = null;
      }
    }
  };

  consumeFrame(): InputFrame {
    const paused = this.getPaused();
    const phase = this.getPhase();
    const layout = computeHudLayout(this.width, this.height, paused);
    const sim = emptyInput();
    const uiHits = this.uiHitQueue.splice(0);

    for (const hit of uiHits) {
      if (hit === 'splash-play') {
        sim.startPlay = true;
        sim.startLevel = 'arena';
      }
      if (hit === 'splash-corridors') {
        sim.startPlay = true;
        sim.startLevel = 'corridors';
      }
      if (hit === 'play-again') sim.restart = true;
      if (hit === 'pause') sim.togglePause = true;
      if (hit === 'mute') this.uiHitQueue.push('__mute__');
      if (hit === 'touch-attack' && phase === 'playing') this.pendingTouchAttack = true;
      const action = actionIdFromHit(hit);
      if (action === 'interrupt') sim.interrupt = true;
      if (action === 'dodge') sim.dodge = true;
      if (action === 'shield') sim.shield = true;
      if (action === 'heal') sim.heal = true;
      const stance = stanceIdFromHit(hit);
      if (stance) sim.setCompanionStance = stance as CompanionStance;
      const compSel = companionSelectIdFromHit(hit);
      if (compSel) sim.selectCompanion = compSel === 'all' ? 'all' : compSel;
    }

    const edge = (k: string) => this.edges.has(k);
    // v0.2.40: H holds, F follows (hitbox debug view stays on the ?hitboxes URL flag).
    if (edge('h') && phase === 'playing' && !paused) sim.orderHold = true;
    if (edge('f') && phase === 'playing' && !paused) sim.orderFollow = true;
    if (edge('r')) sim.restart = true;
    if (edge('p') || edge('escape')) sim.togglePause = true;
    if (edge('enter')) sim.startPlay = true;
    if (edge('j') || edge('z')) sim.attack = true;
    if (edge(' ')) {
      if (phase === 'splash' || phase === 'intro') sim.startPlay = true;
      else if (phase === 'playing') sim.attack = true;
    }
    if (paused) {
      if (edge('1')) sim.setCompanionStance = 'aggressive';
      if (edge('2')) sim.setCompanionStance = 'spread';
      if (edge('3')) sim.setCompanionStance = 'hold';
      if (edge('4')) sim.heal = true;
      if (edge('b')) sim.interrupt = true;
      if (edge('f')) sim.shield = true;
      if (edge('g')) sim.dodge = true;
    }
    this.edges.clear();

    const move = { x: 0 as -1 | 0 | 1, y: 0 as -1 | 0 | 1 };
    if (this.keys.has('w') || this.keys.has('arrowup')) move.y = -1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) move.y = 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) move.x = -1;
    if (this.keys.has('d') || this.keys.has('arrowright')) move.x = 1;

    const keyboardMoving = move.x !== 0 || move.y !== 0;
    if (!keyboardMoving && this.stickVector.active && layout.touchControls.visible) {
      const stickAxis = thumbstickToMoveAxis(this.stickVector.dx, this.stickVector.dy);
      sim.moveAxis = stickAxis;
    } else {
      sim.moveAxis = move;
    }

    if (this.pendingTouchAttack) {
      sim.attack = true;
      this.pendingTouchAttack = false;
    }
    if (this.pendingOrder === 'hold') sim.orderHold = true;
    if (this.pendingOrder === 'follow') sim.orderFollow = true;
    this.pendingOrder = null;

    if (paused && this.dodgeArena) {
      sim.dodgeAim = {
        x: this.dodgeArena.x - this.heroXY.x,
        y: this.dodgeArena.y - this.heroXY.y,
      };
    }

    return { sim, layout };
  }

  /** Knob offset for rendering (CSS px); null when stick inactive. */
  getStickVisual(): { dx: number; dy: number } | null {
    if (!this.stickVector.active) return null;
    return { dx: this.stickVector.dx, dy: this.stickVector.dy };
  }
}