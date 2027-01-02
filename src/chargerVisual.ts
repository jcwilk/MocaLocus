import type { Imp } from './types.ts';
import type { VictimDrawMods } from './victimHitVisual.ts';
import { CHARGER_CUE, CHARGER_SLASH_VISIBLE, type ChargerSlash } from './charger.ts';
import { enemyLook } from './enemyLooks.ts';

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export interface ChargerPose {
  /** Body crouch in px (anticipation). */
  crouch: number;
  /** Lean in degrees; negative = back, positive = forward. */
  leanDeg: number;
  /** Blade arm spread, degrees. */
  bladeDeg: number;
  step: number;
}

/** DR-290: short crouch/lean anticipation before the charge; blades swept forward while charging. */
export function chargerPose(imp: Imp): ChargerPose {
  const p: ChargerPose = { crouch: 0, leanDeg: 0, bladeDeg: 0, step: 0 };
  if (imp.chargerPhase === 'cue') {
    const t = clamp(1 - Math.max(0, imp.chargerTimer ?? 0) / CHARGER_CUE);
    p.crouch = 5 * t;
    p.leanDeg = -16 * t;
    p.bladeDeg = -30 * t;
  } else if (imp.chargerPhase === 'charge') {
    p.leanDeg = 18;
    p.crouch = 2;
    const n = imp.chargerSlashDone ?? 0;
    p.bladeDeg = 35 + (n % 2 === 0 ? 20 : -20);
    p.step = 3 * Math.sin(imp.hopPhase * 4);
  } else if (imp.chargerPhase === 'recover') {
    p.leanDeg = 6;
    p.crouch = 1.5;
  } else if (imp.lastMoveDist >= 0.08) {
    p.step = 2.2 * Math.sin(imp.hopPhase * 2);
  }
  return p;
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Minimalist Charger: stocky rust-orange body, head, arms, legs and two blades. Drawn at the feet. */
export function drawCharger(
  ctx: CanvasRenderingContext2D,
  unit: number,
  imp: Imp,
  p: ChargerPose,
  tint: string | null,
  v: VictimDrawMods,
): void {
  const look = enemyLook(imp);
  const body = tint ?? look.body;
  const dark = tint ?? look.dark;
  const head = tint ?? look.head;
  const blade = tint ?? '#f1e6d0';
  ctx.save();
  if (v.alpha < 1) ctx.globalAlpha *= v.alpha;
  ctx.scale(unit * look.wide, unit * look.tall);
  ctx.rotate((v.bodyRotDeg * Math.PI) / 180);
  ctx.scale(v.scaleX, v.scaleY);
  const flip = imp.facing === 'left' ? -1 : 1;

  ctx.strokeStyle = dark;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4.5, -7 + p.crouch * 0.5);
  ctx.lineTo(-6 - p.step, -0.5);
  ctx.moveTo(4.5, -7 + p.crouch * 0.5);
  ctx.lineTo(6 + p.step, -0.5);
  ctx.stroke();

  ctx.translate(0, -7 + p.crouch);
  ctx.rotate((flip * p.leanDeg * Math.PI) / 180);
  ctx.translate(0, 7 - p.crouch);

  // Stocky wide torso.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-8.5, -22 + p.crouch * 0.3, 17, 16, 5);
  ctx.fill();

  const arm = (sx: number, dir: number) => {
    const a = ((-20 + p.bladeDeg) * Math.PI) / 180;
    const ex = sx + dir * (6 + 3 * Math.cos(a));
    const ey = -15 + Math.sin(a) * 6 + (p.leanDeg > 10 ? 3 : 0);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, -17);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    // Blade.
    ctx.strokeStyle = blade;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex + dir * 7, ey - 6 + p.bladeDeg * 0.08);
    ctx.stroke();
  };
  arm(-8, -1);
  arm(8, 1);

  oval(ctx, flip * 0.6, -26 + p.crouch * 0.3, 5.2, 4.8, head);
  oval(ctx, flip * 0.6 - 1.8, -26.5 + p.crouch * 0.3, 1.1, 1.1, '#fff4d6');
  oval(ctx, flip * 0.6 + 1.8, -26.5 + p.crouch * 0.3, 1.1, 1.1, '#fff4d6');
  ctx.restore();
}

/** Brief slash arc for one fan slash. */
export function drawChargerSlash(
  ctx: CanvasRenderingContext2D,
  s: ChargerSlash,
  toScreen: (x: number, y: number) => { x: number; y: number },
  scale: number,
): void {
  const p = toScreen(s.x, s.y);
  const a = Math.max(0, Math.min(1, s.t / CHARGER_SLASH_VISIBLE));
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 226, 170, ' + (0.85 * a).toFixed(3) + ')';
  ctx.lineWidth = Math.max(1.5, 3 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 34 * scale, s.angle - 0.42, s.angle + 0.42);
  ctx.stroke();
  ctx.restore();
}
