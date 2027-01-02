import type { Imp } from './types.ts';
import type { VictimDrawMods } from './victimHitVisual.ts';
import type { SmallEnemyPose } from './smallEnemyVisual.ts';
import { enemyLook } from './enemyLooks.ts';

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * DR-292: pack followers and leaders are humanoid soldiers (upright torso, head, arms, legs,
 * helmet, and a spear, sword or axe, sometimes a shield). Leaders are larger with a helmet crest.
 * Animation reuses the small-enemy pose timing (wind-up, strike, follow-through).
 */
export function drawSoldier(
  ctx: CanvasRenderingContext2D,
  unit: number,
  imp: Imp,
  p: SmallEnemyPose,
  tint: string | null,
  v: VictimDrawMods,
): void {
  const look = enemyLook(imp);
  const leader = imp.groupRole === 'leader';
  const body = tint ?? look.body;
  const dark = tint ?? look.dark;
  const skin = tint ?? look.head;
  const metal = tint ?? '#cfc6b4';
  ctx.save();
  if (v.alpha < 1) ctx.globalAlpha *= v.alpha;
  const size = (leader ? 1.35 : 1) * unit;
  ctx.scale(size, size);
  ctx.rotate((v.bodyRotDeg * Math.PI) / 180);
  ctx.scale(v.scaleX, v.scaleY);
  const flip = imp.facing === 'left' ? -1 : 1;
  const w = look.wide;
  const h = look.tall;
  const step = p.step;

  // Legs.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3 * w, -9 * h);
  ctx.lineTo(-4 * w - step * 0.6, 0);
  ctx.moveTo(3 * w, -9 * h);
  ctx.lineTo(4 * w + step * 0.6, 0);
  ctx.stroke();

  ctx.translate(0, -9 * h);
  ctx.rotate((flip * (p.leanDeg - 18) * 0.5 * Math.PI) / 180);
  ctx.translate(0, 9 * h);

  // Upright torso.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-5.5 * w, -24 * h, 11 * w, 16 * h, 3);
  ctx.fill();

  // Weapon arm swing from the pose claw angle.
  const swing = ((p.clawDeg - 38) * Math.PI) / 180;
  const hx = flip * 8 * w;
  const hy = -17 * h + Math.sin(swing) * 4;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(flip * 4 * w, -21 * h);
  ctx.lineTo(hx, hy);
  ctx.stroke();

  const weaponLen = 20 * h;
  const wa = -Math.PI / 2 + flip * swing * 0.8;
  const tx = hx + Math.cos(wa) * weaponLen * (flip > 0 ? 1 : 1);
  const ty = hy + Math.sin(wa) * weaponLen;
  ctx.strokeStyle = '#8a6a44';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(hx - Math.cos(wa) * 5, hy - Math.sin(wa) * 5);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  if (look.weapon === 'spear') {
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(wa) * 5, ty + Math.sin(wa) * 5);
    ctx.lineTo(tx + Math.cos(wa + 2.5) * 2.5, ty + Math.sin(wa + 2.5) * 2.5);
    ctx.lineTo(tx + Math.cos(wa - 2.5) * 2.5, ty + Math.sin(wa - 2.5) * 2.5);
    ctx.closePath();
    ctx.fill();
  } else if (look.weapon === 'sword') {
    ctx.strokeStyle = metal;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  } else {
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + flip * 5, ty + 2);
    ctx.lineTo(tx + flip * 4, ty + 6);
    ctx.lineTo(tx - flip * 1, ty + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Off arm, sometimes holding a shield.
  const ox = -flip * 7 * w;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-flip * 4 * w, -21 * h);
  ctx.lineTo(ox, -15 * h);
  ctx.stroke();
  if (look.feature !== 0 || leader) {
    ctx.fillStyle = tint ?? '#d8c9a8';
    ctx.beginPath();
    ctx.ellipse(ox - flip * 1.5, -15 * h, 3.2, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Head and helmet.
  const hr = 4.6 * look.headScale;
  const headY = -28 * h;
  oval(ctx, flip * 0.4, headY, hr, hr, skin);
  ctx.fillStyle = tint ?? '#b9b1a2';
  ctx.beginPath();
  ctx.arc(flip * 0.4, headY - 0.6, hr + 0.8, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(flip * 0.4 - hr - 0.8, headY - 1.2, (hr + 0.8) * 2, 1.6);
  if (leader || look.feature === 2) {
    ctx.fillStyle = tint ?? look.body;
    ctx.beginPath();
    ctx.moveTo(flip * 0.4 - 1.2, headY - hr - 0.6);
    ctx.lineTo(flip * 0.4 + 1.2, headY - hr - 0.6);
    ctx.lineTo(flip * 0.4 - flip * 2.5, headY - hr - (leader ? 6 : 4));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
