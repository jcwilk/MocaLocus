import { ARENA, type Vec2 } from './types.ts';
import { actionIdFromHit, computeHudLayout, hitTest, type HudLayout } from './ui.ts';
import { emptyInput, type SimInput } from './sim.ts';

export interface PointerState {
  active: boolean;
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  mode: 'none' | 'stick' | 'tap';
}

export interface InputFrame {
  sim: SimInput;
  layout: HudLayout;
  stick: Vec2 | null;
  arenaTap: Vec2 | null;
}

export class InputManager {
  private width = 1280;
  private height = 720;
  private keys = new Set<string>();
  private edges = new Set<string>();
  private pointer: PointerState | null = null;
  private stickVec: Vec2 | null = null;
  private pendingArena: Vec2 | null = null;
  private canvas: HTMLCanvasElement | null = null;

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

  private onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (!this.keys.has(k)) this.edges.add(k);
    this.keys.add(k);
    if ([' ', 'p', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) {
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
    const ny = ARENA.groundY - 30 + ((p.y - a.y) / a.h) * (ARENA.h * 0.55);
    return { x: nx, y: ny };
  }

  private onPointerDown = (e: PointerEvent): void => {
    const p = this.toCanvas(e.clientX, e.clientY);
    const layout = computeHudLayout(this.width, this.height);
    const hit = hitTest(layout, p.x, p.y);
    if (hit) {
      this.pointer = { active: true, id: e.pointerId, startX: p.x, startY: p.y, x: p.x, y: p.y, mode: 'tap' };
      this.handleUiHit(hit);
      return;
    }
    const arena = this.arenaFromScreen(p, layout);
    if (arena) {
      this.pointer = { active: true, id: e.pointerId, startX: p.x, startY: p.y, x: p.x, y: p.y, mode: 'stick' };
      this.canvas?.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointer || this.pointer.id !== e.pointerId) return;
    const p = this.toCanvas(e.clientX, e.clientY);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    if (this.pointer.mode === 'stick') {
      const dx = p.x - this.pointer.startX;
      const dy = p.y - this.pointer.startY;
      const len = Math.hypot(dx, dy);
      if (len > 10) {
        const max = 72;
        const scale = Math.min(1, len / max);
        this.stickVec = { x: (dx / len) * scale, y: (dy / len) * scale };
        const layout = computeHudLayout(this.width, this.height);
        this.pendingArena = this.arenaFromScreen(
          { x: this.pointer.startX + dx, y: this.pointer.startY + dy },
          layout,
        );
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointer || this.pointer.id !== e.pointerId) return;
    if (this.pointer.mode === 'tap') {
      /* ui handled on down */
    } else {
      const layout = computeHudLayout(this.width, this.height);
      const p = this.toCanvas(e.clientX, e.clientY);
      const moved = Math.hypot(p.x - this.pointer.startX, p.y - this.pointer.startY);
      if (moved < 12) {
        const arena = this.arenaFromScreen(p, layout);
        if (arena) this.pendingArena = arena;
      }
    }
    this.pointer = null;
    this.stickVec = null;
  };

  uiHitQueue: string[] = [];

  private handleUiHit(hit: string): void {
    this.uiHitQueue.push(hit);
  }

  consumeFrame(paused: boolean): InputFrame {
    const layout = computeHudLayout(this.width, this.height);
    const sim = emptyInput();
    const uiHits = this.uiHitQueue.splice(0);

    for (const hit of uiHits) {
      if (hit === 'splash-play') sim.startPlay = true;
      if (hit === 'play-again') sim.restart = true;
      if (hit === 'pause') sim.togglePause = true;
      if (hit === 'mute') this.uiHitQueue.push('__mute__');
      const action = actionIdFromHit(hit);
      if (action === 'attack') sim.attack = true;
      if (action === 'dodge') sim.dodge = true;
      if (action === 'interrupt') sim.interrupt = true;
      if (action === 'shield') sim.shield = true;
      if (action === 'heal') sim.heal = true;
    }

    const edge = (k: string) => this.edges.has(k);
    if (edge('r')) sim.restart = true;
    if (edge(' ') || edge('p')) sim.togglePause = true;
    if (this.keys.has('1') || this.keys.has('j')) sim.attack = true;
    if (edge('2') || edge('shift')) sim.dodge = true;
    if (edge('3') || edge('k')) sim.interrupt = true;
    if (edge('4') || edge('l')) sim.shield = true;
    if (edge('5') || edge('h')) sim.heal = true;
    if (edge('enter')) sim.startPlay = true;
    this.edges.clear();

    const move = { x: 0, y: 0 };
    if (this.keys.has('w') || this.keys.has('arrowup')) move.y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) move.y += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) move.x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) move.x += 1;
    if (move.x || move.y) {
      const len = Math.hypot(move.x, move.y) || 1;
      sim.moveTarget = {
        x: ARENA.w * 0.5 + (move.x / len) * 140,
        y: ARENA.groundY - 40 + (move.y / len) * 90,
      };
    }

    if (this.stickVec) {
      sim.moveTarget = this.pendingArena;
    } else if (this.pendingArena && !paused) {
      sim.moveTarget = this.pendingArena;
      this.pendingArena = null;
    }

    if (paused && this.pendingArena) {
      sim.dodgeAim = {
        x: this.pendingArena.x - ARENA.w * 0.5,
        y: this.pendingArena.y - (ARENA.groundY - 30),
      };
    }

    return { sim, layout, stick: this.stickVec, arenaTap: this.pendingArena };
  }
}