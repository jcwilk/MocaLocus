import type { Facing4, Imp } from './types.ts';
import { enemyLook } from './enemyLooks.ts';
import type { VictimDrawMods } from './victimHitVisual.ts';

/** DR-270: visual only. Hit detection keeps its existing geometry. */
export const SMALL_ENEMY_BODY = 'hunched-round' as const;
export const ALLY_BODY = 'upright-humanoid' as const;

export interface SmallEnemyPose {
  body: typeof SMALL_ENEMY_BODY;
  phase: 'idle' | 'walk' | 'windup' | 'strike' | 'follow-through';
  facing: Facing4;
  /** Degrees; positive leans forward. */
  leanDeg: number;
  scaleX: number;
  scaleY: number;
  bob: number;
  /** Offset of the two stubby feet along the facing direction. */
  step: number;
  /** Claw angle in degrees: 0 forward, negative raised, positive down. */
  clawDeg: number;
  offClawDeg: number;
  headLag: number;
  size: number;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function smallEnemyPose(imp: Imp): SmallEnemyPose {
  const p: SmallEnemyPose = {
    body: SMALL_ENEMY_BODY,
    phase: 'idle',
    facing: imp.facing,
    leanDeg: 18,
    scaleX: 1,
    scaleY: 1,
    bob: 0,
    step: 0,
    clawDeg: 38,
    offClawDeg: 28,
    headLag: 0,
    size: imp.groupRole === 'leader' ? 1.4 : 1,
  };
  const squash = (amount: number) => {
    p.scaleY = 1 - amount;
    p.scaleX = 1 / p.scaleY;
  };

  const lunging = imp.aiPhase === 'lunge' || (imp.charging && imp.animKind === 'lunge');
  if (imp.aiPhase === 'charge' || (lunging && imp.animFrame < 5)) {
    const t =
      imp.aiPhase === 'charge'
        ? smooth(imp.chargeTotal > 0 ? 1 - Math.max(0, imp.chargeTimer) / imp.chargeTotal : 1)
        : 1;
    p.phase = 'windup';
    p.leanDeg = mix(18, -20, t);
    squash(0.14 * t);
    p.step = -1.5 * t;
    p.clawDeg = mix(38, -125, t);
    p.offClawDeg = mix(28, -110, smooth(t * 1.15 - 0.15));
    p.headLag = -1.5 * t;
  } else if (lunging) {
    const f = imp.animFrame - 5;
    if (f < 4) {
      // Fast downward arc, still driven by the existing lunge frames.
      const t = smooth((f + 1) / 4);
      p.phase = 'strike';
      p.leanDeg = mix(-20, 29, t);
      squash(mix(0.14, -0.13, t));
      p.step = mix(-1.5, 2.5, t);
      p.clawDeg = mix(-125, 35, t);
      p.offClawDeg = mix(-110, 25, smooth(f / 4));
      p.headLag = mix(-1.5, 1, t);
    } else {
      // Claws continue past the strike, then body and head settle.
      const t = clamp((f - 4) / 16);
      const settle = smooth((t - 0.3) / 0.7);
      const over = Math.sin(clamp(t / 0.6) * Math.PI);
      p.phase = 'follow-through';
      p.leanDeg = mix(32, 18, settle) + 5 * over;
      squash(0.12 * (1 - t) * Math.cos(t * Math.PI * 1.5));
      p.step = mix(2.5, 0, settle);
      p.clawDeg = mix(45, 38, settle) + 40 * over;
      p.offClawDeg = mix(38, 28, settle) + 35 * Math.sin(clamp((t - 0.05) / 0.65) * Math.PI);
      p.headLag = 2.2 * over;
    }
  } else if (imp.aiPhase === 'retreat' && imp.postChopSlowTimeLeft > 0 && 2.5 - imp.retreatTimeLeft < 0.22) {
    // Contact can end the lunge early; finish the chop visually as the enemy backs away.
    const t = clamp((2.5 - imp.retreatTimeLeft) / 0.22);
    p.phase = 'follow-through';
    const over = Math.sin(t * Math.PI);
    p.leanDeg = mix(32, 18, smooth(t)) + 3 * over;
    squash(0.12 * (1 - smooth(t)));
    p.step = 2.0 * Math.sin(imp.hopPhase * 2);
    p.clawDeg = mix(55, 38, smooth(t)) + 30 * over;
    p.offClawDeg = mix(45, 28, smooth(t)) + 28 * over;
    p.headLag = 1.8 * over;
  } else if (imp.lastMoveDist >= 0.08) {
    const c = imp.hopPhase * 2;
    const stride = Math.sin(c);
    const lift = Math.abs(stride);
    p.phase = 'walk';
    p.leanDeg = 18 + 4 * Math.sin(c * 2 - 0.6);
    squash(0.09 * Math.cos(c * 2));
    p.bob = -1.4 * lift;
    p.step = 2.6 * stride;
    p.clawDeg = 38 + 18 * Math.sin(c - 0.8);
    p.offClawDeg = 28 - 18 * Math.sin(c - 1.2);
    p.headLag = -0.8 * Math.sin(c * 2 - 1);
  } else {
    const breath = Math.sin(imp.calmBreathPhase);
    squash(0.025 * breath);
    p.clawDeg = 38 + 3 * Math.sin(imp.calmBreathPhase - 0.7);
  }
  return p;
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, rot = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw at the current origin, which is the enemy's feet. */
export function drawSmallEnemy(
  ctx: CanvasRenderingContext2D,
  unit: number,
  imp: Imp,
  p: SmallEnemyPose,
  tint: string | null,
  v: VictimDrawMods,
): void {
  const look = enemyLook(imp);
  const body = tint ?? look.body;
  const dark = tint ?? look.dark;
  const leader = imp.groupRole === 'leader';
  const headColor = tint ?? (leader ? '#e8d8ff' : look.head);
  const blob = look.shape === 'blob';
  const beast = look.shape === 'beast';
  const clawColor = tint ?? '#eadcf2';
  ctx.save();
  if (v.alpha < 1) ctx.globalAlpha *= v.alpha;
  ctx.scale(unit * p.size * look.wide, unit * p.size * look.tall);
  ctx.rotate((v.bodyRotDeg * Math.PI) / 180);
  ctx.scale(v.scaleX, v.scaleY);
  ctx.translate(v.torsoOx, v.torsoOy);

  const arm = (sx: number, sy: number, ex: number, ey: number, cx: number, cy: number) => {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    let dx = ex - sx;
    let dy = ey - sy;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    ctx.strokeStyle = clawColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(ex - dy * side, ey + dx * side);
      ctx.lineTo(ex + dx * 2.8 - dy * side * 2, ey + dy * 2.8 + dx * side * 2);
    }
    ctx.stroke();
  };

  const sideView = p.facing === 'left' || p.facing === 'right';
  if (sideView) {
    if (p.facing === 'left') ctx.scale(-1, 1);
    oval(ctx, -7 - p.step, -2.3 - Math.max(0, -p.step) * 0.25, 3.8, 2.6, dark);
    oval(ctx, 5 + p.step, -2.3 - Math.max(0, p.step) * 0.25, 3.8, 2.6, dark);

    ctx.translate(-1 + (p.leanDeg - 18) * 0.04, p.bob);
    const tilt = (p.leanDeg * Math.PI) / 180;

    const clawEnd = (deg: number, sx: number, sy: number, len: number) => {
      const a = (deg * Math.PI) / 180;
      return { x: sx + Math.cos(a) * len, y: sy + Math.sin(a) * len };
    };
    const far = clawEnd(p.offClawDeg, 4, -12, 10);
    arm(4, -12, far.x, far.y, 8, -14 + p.headLag * 0.3);

    // Back hump is high; the rounded body slopes down toward the front.
    if (beast) {
      // Tail and a spiky back.
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.quadraticCurveTo(-19, -12, -18, -19 - look.feature);
      ctx.stroke();
    }
    if (blob) oval(ctx, -1, -11, 11.5, 10.6, body, tilt * 0.5);
    else oval(ctx, -2, -11.5, 12.2, 9.3, body, tilt);
    if (beast) {
      ctx.fillStyle = dark;
      for (let k = 0; k < 3; k++) {
        const sx = -8 + k * 5;
        ctx.beginPath();
        ctx.moveTo(sx - 2, -18);
        ctx.lineTo(sx, -24 - look.feature);
        ctx.lineTo(sx + 2, -18);
        ctx.closePath();
        ctx.fill();
      }
    }
    const hx = 10.5 + (p.leanDeg - 18) * 0.055 + p.headLag;
    const hy = -8.5 + (p.leanDeg - 18) * 0.06;
    oval(ctx, hx, hy, 4.6 * look.headScale, 4.1 * look.headScale, headColor);
    if (beast || look.feature === 1) {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(hx - 2, hy - 3);
      ctx.lineTo(hx - 1, hy - 8);
      ctx.lineTo(hx + 1.5, hy - 3.5);
      ctx.closePath();
      ctx.fill();
    }
    oval(ctx, hx + 2, hy - 0.8, 1.35, 1.35, '#f5edcf');

    const near = clawEnd(p.clawDeg, 2, -10, 11);
    arm(2, -10, near.x, near.y, (2 + near.x) / 2 + 1, Math.min(-10, near.y) - 2);
  } else {
    const down = p.facing === 'down';
    oval(ctx, -6.5, -2.3 + p.step * 0.35, 3.6, 2.6, dark);
    oval(ctx, 6.5, -2.3 - p.step * 0.35, 3.6, 2.6, dark);
    ctx.translate(0, p.bob);
    const lean = p.leanDeg - 18;
    const sy = 1 - lean * 0.003;
    const headY = down ? -7.2 + lean * 0.05 : -17.5 + lean * 0.03;

    const drawArms = () => {
      for (const side of [-1, 1]) {
        const deg = side < 0 ? p.offClawDeg : p.clawDeg;
        const a = (deg * Math.PI) / 180;
        const sx = side * 9;
        const sy0 = -11;
        const reach = Math.cos(a);
        const ex = side * (12 + 2 * Math.sin(a + 1.2));
        const ey = sy0 + 8 * Math.sin(a) + (down ? 2 : -2) * Math.max(0, reach);
        arm(sx, sy0, ex, ey, side * 15, (sy0 + ey) / 2 - 1);
      }
    };
    if (!down) {
      drawArms();
      oval(ctx, 0, headY, 4.6, 4.1, headColor);
    }
    if (blob) oval(ctx, 0, -11 + (down ? lean * 0.04 : -lean * 0.04), 11.5, 10.8 * sy, body);
    else oval(ctx, 0, -11.5 + (down ? lean * 0.04 : -lean * 0.04), 12.2, 9.6 * sy, body);
    if (beast) {
      ctx.fillStyle = dark;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 5 - 2, -19);
        ctx.lineTo(k * 5, -25 - look.feature);
        ctx.lineTo(k * 5 + 2, -19);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (down) {
      oval(ctx, 0, headY, 5, 4.1, headColor);
      oval(ctx, -1.8, headY - 0.3, 1.2, 1.2, '#f5edcf');
      oval(ctx, 1.8, headY - 0.3, 1.2, 1.2, '#f5edcf');
      drawArms();
    }
  }
  ctx.restore();
}
