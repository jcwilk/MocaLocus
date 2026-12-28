/** @vitest-environment jsdom */
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { InputManager } from '../src/input.ts';
import { createInitialState } from '../src/sim.ts';

describe('InputManager keyboard + touch', () => {
  let canvas: HTMLCanvasElement;
  let input: InputManager;

  beforeEach(() => {
    canvas = document.createElement('canvas');
    canvas.width = 412;
    canvas.height = 915;
    Object.defineProperty(canvas, 'getBoundingClientRect', {
      value: () => ({
        left: 0,
        top: 0,
        width: 412,
        height: 915,
        right: 412,
        bottom: 915,
      }),
    });
    canvas.setPointerCapture = () => {};
    canvas.releasePointerCapture = () => {};
    input = new InputManager();
    input.attach(canvas);
    input.setSize(412, 915);
    const s = createInitialState();
    s.phase = 'playing';
    input.setGameStateAccessors(() => false, () => 'playing');
    input.setHeroPosition(s.hero.x, s.hero.y);
    input.setArenaCamera({ cx: s.hero.x, cy: s.hero.y });
  });

  afterEach(() => {
    input.detach();
  });

  it('maps WASD to move axis on consumeFrame', () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
    const { sim } = input.consumeFrame();
    expect(sim.moveAxis).toEqual({ x: 1, y: 0 });
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }));
  });

  it('fires attack on Space edge while playing', () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    const { sim } = input.consumeFrame();
    expect(sim.attack).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
  });

  it('fires attack when Attack button is touched (multi-touch safe pointer id)', () => {
    const idle = input.consumeFrame();
    expect(idle.sim.attack).toBe(false);

    const layout = idle.layout;
    const btn = layout.touchControls.attackBtn;
    const cx = btn.x + btn.w / 2;
    const cy = btn.y + btn.h / 2;
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: cx,
        clientY: cy,
        pointerId: 2,
        bubbles: true,
      }),
    );
    const { sim } = input.consumeFrame();
    expect(sim.attack).toBe(true);
    canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, bubbles: true }));
  });

  it('allows simultaneous stick drag and Attack press with different pointer ids', () => {
    const tc = input.consumeFrame().layout.touchControls;
    const stickX = tc.stickCenterX + tc.stickOuterRadius * 0.6;
    const stickY = tc.stickCenterY;
    const attackX = tc.attackBtn.x + tc.attackBtn.w / 2;
    const attackY = tc.attackBtn.y + tc.attackBtn.h / 2;

    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: stickX,
        clientY: stickY,
        pointerId: 10,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: attackX,
        clientY: attackY,
        pointerId: 11,
        bubbles: true,
      }),
    );

    const { sim } = input.consumeFrame();
    expect(sim.moveAxis.x).toBe(1);
    expect(sim.attack).toBe(true);

    canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 10, bubbles: true }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, bubbles: true }));
  });
});