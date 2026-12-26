import { Game } from './game/Game.ts';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing #app');

const canvas = document.createElement('canvas');
canvas.id = 'game';
app.appendChild(canvas);

const game = new Game(canvas);

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.tick(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Expose for screenshot automation
declare global {
  interface Window {
    __MOCALOCUS__: Game;
  }
}
window.__MOCALOCUS__ = game;