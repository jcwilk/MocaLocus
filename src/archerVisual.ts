import type { Imp } from './types.ts';
import type { VictimDrawMods } from './victimHitVisual.ts';
import type { ArcherArrow } from './archer.ts';
import { ARCHER_DRAW, ARCHER_FOLLOW_THROUGH } from './archer.ts';
import { enemyLook } from './enemyLooks.ts';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

export interface ArcherPose {
  leanDeg: number;
  /** 0..1 how far the string is pulled back. */
  pull: number;
  /** 0..1 release snap of the bow arm. */
  release: number;
  step: number;
}

/** Draw: bow arm extends, string hand pulls back (anticipation). Release: string snaps forward, bow arm follows through. */
export function archerPose(imp: Imp): ArcherPose {
  const p: ArcherPose = { leanDeg: 0, pull: 0, release: 0, step: 0 };
  if (imp.archerPhase === 'draw') {
    const t = smooth(1 - Math.max(0, imp.archerTimer ?? 0) / ARCHER_DRAW);
    p.pull = t;
    p.leanDeg = -6 * t;
  } else if ((imp.archerFollow ?? 0) > 0) {
    const t = clamp(1 - (imp.archerFollow ?? 0) / ARCHER_FOLLOW_THROUGH);
    p.release = 1 - smooth(t);
    p.leanDeg = 5 * (1 - smooth(t));
  } else if (imp.lastMoveDist >= 0.08) {
    const c = imp.hopPhase * 2;
    p.step = 2.2 * Math.sin(c);
    p.leanDeg = 3;
  }
  return p;
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Minimalist bow archer: upright humanoid (head, torso, arms, legs) holding a bow. Drawn at the feet. */
export function drawArcher(
  ctx: CanvasRenderingContext2D,
  unit: number,
  imp: Imp,
  p: ArcherPose,
  tint: string | null,
  v: VictimDrawMods,
): void {
  const look = enemyLook(imp);
  const body = tint ?? look.body;
  const dark = tint ?? look.dark;
  const head = tint ?? look.head;
  const bowR = look.weapon === 'shortbow' ? 7 : look.weapon === 'recurve' ? 10 : 9;
  ctx.save();
  if (v.alpha < 1) ctx.globalAlpha *= v.alpha;
  ctx.scale(unit * look.wide, unit * look.tall);
  ctx.rotate((v.bodyRotDeg * Math.PI) / 180);
  ctx.scale(v.scaleX, v.scaleY);
  const flip = imp.facing === 'left' ? -1 : 1;

  // Legs.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -9);
  ctx.lineTo(-3.5 - p.step, 0);
  ctx.moveTo(3, -9);
  ctx.lineTo(3.5 + p.step, 0);
  ctx.stroke();

  ctx.rotate((p.leanDeg * Math.PI) / 180 / 1 * (flip === -1 ? -1 : 1) * 0.5);
  // Torso.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-4.5, -23, 9, 15, 3);
  ctx.fill();

  // Bow arm: extended toward the facing side.
  const bx = flip * 11;
  const by = -16 + p.release * 1.5;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(flip * 3, -19);
  ctx.lineTo(bx, by);
  ctx.stroke();
  // Bow.
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(bx, by, bowR, flip > 0 ? -Math.PI / 2 : Math.PI / 2, flip > 0 ? Math.PI / 2 : (3 * Math.PI) / 2);
  if (look.weapon === 'recurve') {
    ctx.beginPath();
    ctx.moveTo(bx, by - bowR);
    ctx.lineTo(bx - flip * 3, by - bowR - 2);
    ctx.moveTo(bx, by + bowR);
    ctx.lineTo(bx - flip * 3, by + bowR + 2);
    ctx.stroke();
  }
  ctx.stroke();
  // String: pulled back toward the body while drawing.
  const pullX = bx - flip * (1 + p.pull * 7);
  ctx.strokeStyle = '#efe6cf';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(bx, by - bowR);
  ctx.lineTo(pullX, by);
  ctx.lineTo(bx, by + bowR);
  ctx.stroke();
  // Draw arm.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-flip * 3, -19);
  ctx.lineTo(pullX, by + 1);
  ctx.stroke();
  if (imp.archerPhase === 'draw' && p.pull > 0.2) {
    ctx.strokeStyle = '#d8c9a0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pullX, by);
    ctx.lineTo(bx + flip * 6, by);
    ctx.stroke();
  }

  oval(ctx, flip * 0.5, -27, 4.4 * look.headScale, 4.4 * look.headScale, head);
  if (look.feature === 2) {
    // Hood.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(flip * 0.5 - flip * 0.8, -27.4, 5.2 * look.headScale, Math.PI * 0.8, Math.PI * 2.1);
    ctx.fill();
  }
  ctx.restore();
}

export function drawArcherArrow(
  ctx: CanvasRenderingContext2D,
  a: ArcherArrow,
  toScreen: (x: number, y: number) => { x: number; y: number },
  scale: number,
): void {
  const p = toScreen(a.x, a.y);
  const ang = Math.atan2(a.vy, a.vx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ang);
  ctx.strokeStyle = '#e8dcc0';
  ctx.lineWidth = Math.max(1, 1.8 * scale);
  ctx.beginPath();
  ctx.moveTo(-9 * scale, 0);
  ctx.lineTo(6 * scale, 0);
  ctx.stroke();
  ctx.fillStyle = '#c9c9c9';
  ctx.beginPath();
  ctx.moveTo(9 * scale, 0);
  ctx.lineTo(5 * scale, -2.2 * scale);
  ctx.lineTo(5 * scale, 2.2 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
