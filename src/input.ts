import { ARENA, type Vec2 } from './types.ts';
import {
  computeHudLayout,
  hitTest,
  actionIdFromHit,
  type HudLayout,
} from './ui.ts';
import { createDoubleTapDetector, quantizePointerDirection } from './combat.ts';
import { emptyInput, type SimInput } from './sim.ts';

export interface InputFrame {
  sim: SimInput;
  layout: HudLayout;
  pointerSteer: Vec2 | null;
}

export class InputManager {
  private width = 1280;
  private height = 720;
  private keys = new Set<string>();
  private edges = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private pointerActive = false;
  private pointerArena: Vec2 | null = null;
  private heroArenaRef: Vec2 = { x: ARENA.w / 2, y: ARENA.groundY - 36 };
  private doubleTap = createDoubleTapDetector();
  uiHitQueue: string[] = [];

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('dblclick', this.onDoubleClick);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas?.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas?.removeEventListener('pointermove', this.onPointerMove);
    this.canvas?.removeEventListener('pointerup', this.onPointerUp);
    this.canvas?.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas?.removeEventListener('dblclick', this.onDoubleClick);
  }

  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
  }

  setHeroArenaRef(pos: Vec2): void {
    this.heroArenaRef = pos;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (!this.keys.has(k)) this.edges.add(k);
    this.keys.add(k);
    if ([' ', 'p', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private toCanvas(clientX: number, clientY: number): Vec2 {
    const canvas = this.canvas!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * this.width,
      y: ((clientY - rect.top) / rect.height) * this.height,
    };
  }

  private arenaFromScreen(p: Vec2, layout: HudLayout): Vec2 | null {
    const a = layout.arena;
    if (p.x < a.x || p.y < a.y || p.x > a.x + a.w || p.y > a.y + a.h) return null;
    const nx = ((p.x - a.x) / a.w) * ARENA.w;
    const ny = ARENA.pad + ((p.y - a.y) / a.h) * (ARENA.groundY - ARENA.pad);
    return { x: nx, y: ny };
  }

  private onPointerDown = (e: PointerEvent): void => {
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = computeHudLayout(this.width, this.height);
    const hit = hitTest(layout, p.x, p.y, false);
    if (hit) {
      this.handleUiHit(hit);
      return;
    }
    const arena = this.arenaFromScreen(p, layout);
    if (arena) {
      this.pointerActive = true;
      this.pointerArena = arena;
      this.canvas?.setPointerCapture(e.pointerId);
      if (this.doubleTap.registerTap(e.timeStamp)) {
        this.uiHitQueue.push('__attack__');
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = computeHudLayout(this.width, this.height);
    this.pointerArena = this.arenaFromScreen(p, layout);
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

  private onDoubleClick = (e: MouseEvent): void => {
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = computeHudLayout(this.width, this.height);
    if (hitTest(layout, p.x, p.y, false)) return;
    const arena = this.arenaFromScreen(p, layout);
    if (arena) this.uiHitQueue.push('__attack__');
  };

  private handleUiHit(hit: string): void {
    this.uiHitQueue.push(hit);
  }

  consumeFrame(paused: boolean): InputFrame {
    const layout = computeHudLayout(this.width, this.height, paused);
    const sim = emptyInput();
    const uiHits = this.uiHitQueue.splice(0);

    for (const hit of uiHits) {
      if (hit === 'splash-play') sim.startPlay = true;
      if (hit === 'play-again') sim.restart = true;
      if (hit === 'pause') sim.togglePause = true;
      if (hit === 'mute') this.uiHitQueue.push('__mute__');
      if (hit === '__attack__') sim.attack = true;
      const action = actionIdFromHit(hit);
      if (action === 'interrupt') sim.interrupt = true;
      if (action === 'dodge') sim.dodge = true;
      if (action === 'shield') sim.shield = true;
      if (action === 'heal') sim.heal = true;
    }

    const edge = (k: string) => this.edges.has(k);
    if (edge('r')) sim.restart = true;
    if (edge(' ') || edge('p')) sim.togglePause = true;
    if (edge('enter')) sim.startPlay = true;
    if (edge('j') || edge('z') || edge('enter')) sim.attack = true;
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

    if (this.pointerActive && this.pointerArena) {
      const dx = this.pointerArena.x - this.heroArenaRef.x;
      const dy = this.pointerArena.y - this.heroArenaRef.y;
      sim.moveAxis = quantizePointerDirection(dx, dy);
    }

    if (paused && this.pointerArena) {
      sim.dodgeAim = {
        x: this.pointerArena.x - this.heroArenaRef.x,
        y: this.pointerArena.y - this.heroArenaRef.y,
      };
    }

    return { sim, layout, pointerSteer: this.pointerArena };
  }
}

export { quantizePointerDirection, createDoubleTapDetector };