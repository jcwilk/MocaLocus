import type { Imp } from './types.ts';
import type { VictimDrawMods } from './victimHitVisual.ts';
import type { WandProjectile } from './livingWand.ts';
import { WAND_WINDUP, WAND_FOLLOW_THROUGH } from './livingWand.ts';
import { enemyLook } from './enemyLooks.ts';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

export interface WandPose {
  /** Degrees; negative leans back (anticipation), positive leans forward (release). */
  leanDeg: number;
  /** 0..1 glow strength during the wind-up. */
  glow: number;
  /** Arm swing in degrees: negative raised back, positive thrown forward. */
  armDeg: number;
  step: number;
  headLag: number;
}

/** DR-281 with the 12 principles: anticipation lean-back and glow, then a forward release with follow-through. */
export function livingWandPose(imp: Imp): WandPose {
  const p: WandPose = { leanDeg: 0, glow: 0, armDeg: 20, step: 0, headLag: 0 };
  if (imp.wandPhase === 'windup') {
    const t = smooth(1 - Math.max(0, imp.wandTimer ?? 0) / WAND_WINDUP);
    p.leanDeg = -22 * t;
    p.glow = t;
    p.armDeg = 20 - 130 * t;
    p.headLag = 3 * t;
    p.step = -1.5 * t;
  } else if ((imp.wandFollow ?? 0) > 0) {
    const t = clamp(1 - (imp.wandFollow ?? 0) / WAND_FOLLOW_THROUGH);
    const swing = smooth(Math.min(1, t / 0.35));
    const settle = smooth((t - 0.45) / 0.55);
    const over = Math.sin(clamp(t / 0.7) * Math.PI);
    p.leanDeg = -22 + 46 * swing - 24 * settle;
    p.armDeg = -110 + 175 * swing - 45 * settle;
    p.headLag = -4 * over;
    p.glow = 1 - swing;
    p.step = 2 * swing - 2 * settle;
  } else if (imp.lastMoveDist >= 0.08) {
    const c = imp.hopPhase * 2;
    p.step = 2.4 * Math.sin(c);
    p.leanDeg = 4 + 2 * Math.sin(c * 2);
    p.armDeg = 20 + 14 * Math.sin(c - 0.6);
  }
  return p;
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Minimalist living wand: slim upright body, round head, two arms and two legs. Drawn at the feet. */
export function drawLivingWand(
  ctx: CanvasRenderingContext2D,
  unit: number,
  imp: Imp,
  p: WandPose,
  tint: string | null,
  v: VictimDrawMods,
): void {
  const look = enemyLook(imp);
  const body = tint ?? look.body;
  const dark = tint ?? look.dark;
  const head = tint ?? look.head;
  ctx.save();
  if (v.alpha < 1) ctx.globalAlpha *= v.alpha;
  ctx.scale(unit * look.wide, unit * look.tall);
  ctx.rotate((v.bodyRotDeg * Math.PI) / 180);
  ctx.scale(v.scaleX, v.scaleY);
  const flip = imp.facing === 'left' ? -1 : 1;
  const side = imp.facing === 'left' || imp.facing === 'right';

  // Legs stay planted while the body leans.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2.5, -8);
  ctx.lineTo(-4 - p.step, -0.5);
  ctx.moveTo(2.5, -8);
  ctx.lineTo(4 + p.step, -0.5);
  ctx.stroke();

  if (p.glow > 0.01 && !tint) {
    const g = ctx.createRadialGradient(0, -18, 2, 0, -18, 22);
    g.addColorStop(0, 'rgba(255, 236, 150, ' + (0.75 * p.glow).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255, 236, 150, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -18, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(0, -8);
  ctx.rotate(((side ? flip : 1) * p.leanDeg * Math.PI) / 180 * (side ? 1 : 0.35));
  ctx.translate(0, 8);

  const arm = (sx: number, sy: number, deg: number, dir: number) => {
    const a = (deg * Math.PI) / 180;
    const ex = sx + dir * Math.cos(a) * 9;
    const ey = sy - Math.sin(a) * 9;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    return { x: ex, y: ey };
  };

  if (side) {
    ctx.scale(flip, 1);
    arm(-1, -17, p.armDeg * 0.6 - 10, -1);
    // Slim wand-like body.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-3.6, -24, 7.2, 17, 3.4);
    ctx.fill();
    const hand = arm(1.5, -18, p.armDeg, 1);
    // The held shot sits in the throwing hand and grows during the wind-up.
    if (p.glow > 0.05 && !tint) {
      oval(ctx, hand.x + 1, hand.y - 1, 1.5 + 2.5 * p.glow, 1.5 + 2.5 * p.glow, '#ffe58a');
    }
    oval(ctx, 0.4 + p.headLag * 0.3, -28, 4.6, 4.4, head);
    oval(ctx, 2.2 + p.headLag * 0.3, -28.6, 1.1, 1.1, '#f5edcf');
  } else {
    const down = imp.facing === 'down';
    arm(-3.5, -18, p.armDeg * 0.5, -1);
    if (!down) oval(ctx, 0, -28 + p.headLag * 0.2, 4.6, 4.4, head);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-3.8, -24, 7.6, 17, 3.6);
    ctx.fill();
    const hand = arm(3.5, -18, p.armDeg, 1);
    if (p.glow > 0.05 && !tint) oval(ctx, hand.x + 1, hand.y - 1, 1.5 + 2.5 * p.glow, 1.5 + 2.5 * p.glow, '#ffe58a');
    if (down) {
      oval(ctx, 0, -28 + p.headLag * 0.2, 4.6, 4.4, head);
      oval(ctx, -1.7, -28.4, 1.1, 1.1, '#f5edcf');
      oval(ctx, 1.7, -28.4, 1.1, 1.1, '#f5edcf');
    }
  }
  ctx.restore();
}

export function drawWandProjectile(
  ctx: CanvasRenderingContext2D,
  p: WandProjectile,
  toScreen: (x: number, y: number) => { x: number; y: number },
  scale: number,
): void {
  const ground = toScreen(p.x, p.y);
  ctx.save();
  if (p.ammo === 'rock') {
    const u = Math.min(1, p.t / p.flight);
    const lift = Math.sin(u * Math.PI) * 46 * scale;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 5 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    if (u > 0.8) {
      // Landing marker at the locked target spot.
      const mark = toScreen(p.tx, p.ty);
      ctx.strokeStyle = 'rgba(90, 60, 40, 0.55)';
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.ellipse(mark.x, mark.y, 14 * scale, 7 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a6a5a';
    ctx.beginPath();
    ctx.arc(ground.x, ground.y - lift, 5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a89880';
    ctx.beginPath();
    ctx.arc(ground.x - 1.5 * scale, ground.y - lift - 1.5 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.ammo === 'spit') {
    const sp = Math.hypot(p.vx, p.vy) || 1;
    const tx = ground.x - (p.vx / sp) * 14 * scale;
    const ty = ground.y - (p.vy / sp) * 14 * scale;
    ctx.strokeStyle = '#b8e04a';
    ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(ground.x, ground.y);
    ctx.stroke();
    ctx.fillStyle = '#e2f59a';
    ctx.beginPath();
    ctx.arc(ground.x, ground.y, 3 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(ground.x, ground.y, 1, ground.x, ground.y, 12 * scale);
    g.addColorStop(0, 'rgba(190, 150, 255, 0.9)');
    g.addColorStop(1, 'rgba(150, 100, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ground.x, ground.y, 12 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9c4ff';
    ctx.beginPath();
    ctx.arc(ground.x, ground.y, 5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
