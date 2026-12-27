import { ARENA, MAGMA_SLAM_RADIUS, type SimState } from './types.ts';
import {
  ACTION_IDS,
  ACTION_LABELS,
  resolveTacticalBannerRect,
  type HudLayout,
} from './ui.ts';

export interface RenderMetrics {
  scale: number;
  arena: { x: number; y: number; w: number; h: number };
  viewLeft: number;
  viewTop: number;
  viewW: number;
  viewH: number;
}

export function computeRenderMetrics(layout: HudLayout, state: SimState): RenderMetrics {
  const a = layout.arena;
  const { w: cw, h: ch } = layout.canvas;
  const isPortrait = ch > cw;
  const zoom = isPortrait ? 2.2 : cw >= 1100 ? 1.12 : 1.32;

  const focalX = state.hero.x * 0.45 + state.boss.x * 0.55;
  const focalY = state.hero.y * 0.58 + state.boss.y * 0.42;
  const viewW = ARENA.w / zoom;
  const viewH = (ARENA.h * 0.68) / zoom;

  const cx = Math.min(
    ARENA.w - ARENA.pad - viewW * 0.5,
    Math.max(ARENA.pad + viewW * 0.5, focalX),
  );
  const cy = Math.min(ARENA.groundY - 24, Math.max(viewH * 0.42, focalY));

  return {
    scale: a.w / viewW,
    arena: a,
    viewLeft: cx - viewW * 0.5,
    viewTop: cy - viewH * 0.52,
    viewW,
    viewH,
  };
}

export function worldToScreen(wx: number, wy: number, m: RenderMetrics): { x: number; y: number } {
  const nx = (wx - m.viewLeft) / m.viewW;
  const ny = (wy - m.viewTop) / m.viewH;
  return {
    x: m.arena.x + nx * m.arena.w,
    y: m.arena.y + ny * m.arena.h,
  };
}

function s(m: RenderMetrics, v: number): number {
  return v * m.scale;
}

function skyGradient(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const g = ctx.createLinearGradient(0, 0, w, h * 0.7);
  g.addColorStop(0, `hsl(${42 + Math.sin(t * 0.15) * 5}, 78%, 78%)`);
  g.addColorStop(0.45, `hsl(32, 65%, 62%)`);
  g.addColorStop(0.78, `hsl(278, 35%, 58%)`);
  g.addColorStop(1, `hsl(265, 40%, 42%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4; i++) {
    const cx = ((i * 197 + t * 12) % 1) * w;
    const cy = 40 + i * 38;
    const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, 120);
    g2.addColorStop(0, 'rgba(255, 248, 220, 0.2)');
    g2.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawClouds(ctx: CanvasRenderingContext2D, w: number, _h: number, t: number): void {
  ctx.fillStyle = 'rgba(255, 250, 240, 0.35)';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 0.21 + t * 0.012) % 1.2) * w - w * 0.1;
    const y = 30 + (i % 3) * 28;
    ctx.beginPath();
    ctx.ellipse(x, y, 54, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 38, y + 6, 40, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawIslands(ctx: CanvasRenderingContext2D, m: RenderMetrics, t: number): void {
  const specs = [
    { x: 110, y: 72, rw: 58, drift: 0.06 },
    { x: 760, y: 58, rw: 72, drift: -0.05 },
    { x: 430, y: 98, rw: 44, drift: 0.04 },
  ];
  for (const isl of specs) {
    const ox = Math.sin(t * isl.drift) * 14;
    const top = worldToScreen(isl.x + ox, isl.y, m);
    const rw = s(m, isl.rw);
    const rh = rw * 0.42;
    ctx.fillStyle = 'rgba(45, 38, 55, 0.7)';
    ctx.beginPath();
    ctx.ellipse(top.x, top.y + rh * 0.8, rw, rh * 0.55, 0, 0, Math.PI);
    ctx.fill();
    const grass = ctx.createLinearGradient(top.x, top.y - rh, top.x, top.y + rh);
    grass.addColorStop(0, '#6cb86a');
    grass.addColorStop(1, '#3d7d42');
    ctx.fillStyle = grass;
    ctx.beginPath();
    ctx.ellipse(top.x, top.y, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGround(ctx: CanvasRenderingContext2D, m: RenderMetrics, t: number): void {
  const l = worldToScreen(ARENA.pad - 20, ARENA.groundY + 8, m);
  const r = worldToScreen(ARENA.w - ARENA.pad + 20, ARENA.groundY + 8, m);
  const mid = (l.x + r.x) / 2;
  const plateau = ctx.createLinearGradient(mid, l.y - s(m, 90), mid, l.y + s(m, 50));
  plateau.addColorStop(0, '#5fbf5a');
  plateau.addColorStop(0.35, '#42964a');
  plateau.addColorStop(0.85, '#2e5a32');
  plateau.addColorStop(1, '#1e3e22');
  ctx.fillStyle = plateau;
  ctx.beginPath();
  ctx.moveTo(l.x, l.y + s(m, 24));
  ctx.quadraticCurveTo(mid, l.y - s(m, 110), r.x, l.y + s(m, 24));
  ctx.lineTo(r.x + s(m, 50), m.arena.y + m.arena.h + s(m, 40));
  ctx.lineTo(l.x - s(m, 50), m.arena.y + m.arena.h + s(m, 40));
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 14; i++) {
    const gx = l.x + ((r.x - l.x) * i) / 13;
    ctx.strokeStyle = `rgba(34, 68, 34, ${0.25 + (i % 3) * 0.08})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, l.y);
    ctx.quadraticCurveTo(gx + 4, l.y - s(m, 8 + (i % 4)), gx + 8, l.y);
    ctx.stroke();
  }

  for (const frac of [0.14, 0.86]) {
    const c = worldToScreen(ARENA.w * frac, ARENA.groundY - 18, m);
    drawCrystal(ctx, c.x, c.y, s(m, 1), t);
    drawMushroom(ctx, worldToScreen(ARENA.w * (frac < 0.5 ? 0.04 : 0.96), ARENA.groundY, m), s(m, 1));
  }
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sc: number,
  t: number,
): void {
  const pulse = 0.85 + Math.sin(t * 4) * 0.15;
  const pts = [
    [0, -28],
    [12, 0],
    [0, 18],
    [-14, 2],
  ];
  ctx.fillStyle = `rgba(100, 200, 255, ${0.35 * pulse})`;
  ctx.beginPath();
  for (const [px, py] of pts) {
    const sx = x + px * sc;
    const sy = y + py * sc;
    if (px === 0 && py === -28) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 245, 255, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawMushroom(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, sc: number): void {
  ctx.fillStyle = '#7a3cc8';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 42 * sc, 30 * sc, 20 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 220, 140, 0.5)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(p.x - 16 * sc + i * 8 * sc, p.y - 44 * sc, 3 * sc, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#d4a85a';
  ctx.fillRect(p.x - 10 * sc, p.y - 22 * sc, 20 * sc, 36 * sc);
}

function isoTelegraph(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  cx: number,
  cy: number,
  progress: number,
  t: number,
  detonateFlash: boolean,
): void {
  const p = worldToScreen(cx, cy + 26, m);
  const rx = MAGMA_SLAM_RADIUS * m.scale;
  const ry = rx * 0.48;
  const innerRx = rx * Math.max(0.06, progress);
  const innerRy = ry * Math.max(0.06, progress);

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = `rgba(255, 70, 10, ${0.12 + progress * 0.35})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, innerRx, innerRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(255, ${detonateFlash ? 240 : 150 + Math.sin(t * 12) * 60}, 40, ${0.65 + progress * 0.3})`;
  ctx.lineWidth = 3 + progress * 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHero(ctx: CanvasRenderingContext2D, state: SimState, m: RenderMetrics, t: number): void {
  const h = state.hero;
  if (!h.alive) return;
  const p = worldToScreen(h.x, h.y, m);
  const sc = s(m, 1);
  const stride = h.state === 'move' ? Math.sin(t * 14) * 4 * sc : Math.sin(t * 3) * 2 * sc;
  const face = h.facing;

  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14 * sc, 16 * sc, 5 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  if (h.state === 'dodge') {
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.22;
      drawHeroBody(ctx, p.x - face * i * 12 * sc, p.y - i * 3 * sc, sc, face, stride, h.state, t);
      ctx.globalAlpha = 1;
    }
  }

  drawHeroBody(ctx, p.x, p.y, sc, face, stride, h.state, t);

  if (h.shieldActive > 0) {
    ctx.strokeStyle = 'rgba(255, 210, 80, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const vx = p.x + Math.cos(a) * 30 * sc;
      const vy = p.y - 8 * sc + Math.sin(a) * 22 * sc;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 220, 120, 0.15)';
    ctx.fill();
  }

  if (h.state === 'attack') {
    ctx.strokeStyle = 'rgba(200, 255, 255, 0.95)';
    ctx.lineWidth = 4 * sc;
    ctx.beginPath();
    ctx.arc(p.x + face * 20 * sc, p.y - 12 * sc, 28 * sc, -0.9, 0.5);
    ctx.stroke();
  }
}

function drawHeroBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sc: number,
  face: number,
  stride: number,
  state: string,
  t: number,
): void {
  ctx.fillStyle = '#3a4a38';
  ctx.fillRect(x - 7 * sc + stride * 0.3, y - 2 * sc, 5 * sc, 10 * sc);
  ctx.fillRect(x + 2 * sc - stride * 0.3, y - 2 * sc, 5 * sc, 10 * sc);
  ctx.fillStyle = '#3d9a52';
  ctx.fillRect(x - 11 * sc, y - 18 * sc, 22 * sc, 20 * sc);
  const crest = ['#ff5a8a', '#ffd44d', '#5ad4ff', '#b56aff'];
  crest.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x + (i - 1.5) * 4 * sc, y - 30 * sc);
    ctx.lineTo(x + (i - 1) * 5 * sc, y - 38 * sc - Math.sin(t * 6 + i) * 2 * sc);
    ctx.lineTo(x + (i - 0.5) * 4 * sc, y - 30 * sc);
    ctx.fill();
  });
  ctx.fillStyle = '#8fd4ff';
  ctx.fillRect(x - 14 * sc * face, y - 14 * sc, 8 * sc, 14 * sc);
  ctx.fillStyle = '#eee';
  ctx.fillRect(x + 6 * sc * face, y - 12 * sc, 18 * sc * face, 3 * sc);
  if (state === 'shield') ctx.fillStyle = 'rgba(255,220,120,0.5)';
}

function drawCompanionArt(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  m: RenderMetrics,
  t: number,
  paused: boolean,
): void {
  for (const c of state.companions) {
    if (!c.alive) continue;
    const p = worldToScreen(c.x, c.y, m);
    const sc = s(m, 1);
    const bob = Math.sin(c.animPhase + t) * 3 * sc;
    const py = p.y + bob;

    if (c.role === 'front') {
      ctx.fillStyle = '#8a5a32';
      ctx.fillRect(p.x - 12 * sc, py - 20 * sc, 24 * sc, 22 * sc);
      ctx.fillStyle = '#c48a40';
      ctx.beginPath();
      ctx.moveTo(p.x - 14 * sc, py - 18 * sc);
      ctx.lineTo(p.x + 16 * sc, py - 22 * sc);
      ctx.lineTo(p.x + 10 * sc, py - 8 * sc);
      ctx.fill();
      ctx.fillStyle = '#bbb';
      ctx.fillRect(p.x - 10 * sc, py - 32 * sc, 20 * sc, 12 * sc);
      const swing = Math.sin(c.animPhase * 2) * 0.5;
      ctx.save();
      ctx.translate(p.x + 12 * sc, py - 10 * sc);
      ctx.rotate(swing);
      ctx.fillStyle = '#555';
      ctx.fillRect(0, -18 * sc, 6 * sc, 22 * sc);
      ctx.restore();
    } else if (c.role === 'flank') {
      ctx.fillStyle = '#2a6b62';
      ctx.fillRect(p.x - 8 * sc, py - 24 * sc, 16 * sc, 28 * sc);
      ctx.fillStyle = '#ddd';
      ctx.beginPath();
      ctx.moveTo(p.x - 10 * sc, py - 34 * sc);
      ctx.lineTo(p.x + 8 * sc, py - 30 * sc);
      ctx.lineTo(p.x, py - 22 * sc);
      ctx.fill();
      ctx.strokeStyle = '#9ef';
      ctx.lineWidth = 2;
      const bx = p.x + 14 * sc + Math.sin(t * 8) * 4 * sc;
      ctx.beginPath();
      ctx.moveTo(p.x + 8 * sc, py - 16 * sc);
      ctx.lineTo(bx, py - 20 * sc);
      ctx.stroke();
    } else {
      const floatY = Math.sin(t * 2 + c.animPhase) * 6 * sc;
      ctx.fillStyle = 'rgba(90, 150, 110, 0.85)';
      ctx.beginPath();
      ctx.ellipse(p.x, py - floatY, 14 * sc, 18 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c890';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 10 * sc, py - 20 * sc - floatY);
      ctx.lineTo(p.x - 4 * sc, py - 38 * sc - floatY);
      ctx.lineTo(p.x + 6 * sc, py - 24 * sc - floatY);
      ctx.stroke();
    }

    if (paused) {
      ctx.strokeStyle = 'rgba(255, 230, 150, 0.4)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(p.x - 14 * sc, py - 32 * sc, 28 * sc, 38 * sc);
      ctx.setLineDash([]);
    }
  }
}

function drawImp(ctx: CanvasRenderingContext2D, m: RenderMetrics, x: number, y: number, phase: number): void {
  const p = worldToScreen(x, y, m);
  const sc = s(m, 1);
  const hop = Math.abs(Math.sin(phase)) * 12 * sc;
  const py = p.y - hop;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 10 * sc, 10 * sc, 3 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6a2fa8';
  ctx.beginPath();
  ctx.ellipse(p.x, py, 11 * sc, 13 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff55cc';
  ctx.beginPath();
  ctx.moveTo(p.x - 10 * sc, py - 14 * sc);
  ctx.lineTo(p.x - 4 * sc, py - 26 * sc);
  ctx.lineTo(p.x, py - 14 * sc);
  ctx.fill();
  ctx.fillStyle = '#ffee44';
  ctx.beginPath();
  ctx.arc(p.x - 4 * sc, py - 8 * sc, 2.5 * sc, 0, Math.PI * 2);
  ctx.arc(p.x + 4 * sc, py - 8 * sc, 2.5 * sc, 0, Math.PI * 2);
  ctx.fill();
}

function drawBoss(ctx: CanvasRenderingContext2D, state: SimState, m: RenderMetrics, t: number): void {
  const b = state.boss;
  if (!b.alive) return;
  const p = worldToScreen(b.x, b.y, m);
  const sc = s(m, 1);
  const stomp = Math.sin(b.stompPhase) * 5 * sc;

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 34 * sc, 38 * sc, 10 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#4e4e58';
  ctx.beginPath();
  ctx.roundRect(p.x - 34 * sc, p.y - 58 * sc + stomp, 68 * sc, 76 * sc, 8 * sc);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = `rgba(255, ${90 + i * 20}, 30, ${0.6 + Math.sin(t * 5 + i) * 0.2})`;
    ctx.fillRect(p.x - 22 * sc + i * 14 * sc, p.y - 28 * sc, 5 * sc, 22 * sc);
  }
  ctx.fillStyle = '#ff7722';
  ctx.beginPath();
  ctx.arc(p.x - 12 * sc, p.y - 42 * sc, 5 * sc, 0, Math.PI * 2);
  ctx.arc(p.x + 12 * sc, p.y - 42 * sc, 5 * sc, 0, Math.PI * 2);
  ctx.fill();

  const wind = b.state === 'windup' || b.state === 'detonate';
  const armLift = wind ? -28 * sc - Math.sin(t * 6) * 4 * sc : -8 * sc;
  drawGolemArm(ctx, p.x - 38 * sc, p.y - 40 * sc + stomp + armLift, sc, -1, t, wind);
  drawGolemArm(ctx, p.x + 38 * sc, p.y - 40 * sc + stomp + armLift, sc, 1, t, wind);

  if (wind) {
    ctx.strokeStyle = 'rgba(255, 180, 40, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 20 * sc, p.y - 70 * sc + armLift);
    ctx.lineTo(p.x + Math.sin(t * 20) * 10 * sc, p.y - 95 * sc + armLift);
    ctx.lineTo(p.x + 20 * sc, p.y - 70 * sc + armLift);
    ctx.stroke();
    const orb = worldToScreen(b.x, b.y - 70, m);
    ctx.fillStyle = 'rgba(255, 140, 40, 0.9)';
    ctx.beginPath();
    ctx.arc(orb.x, orb.y + armLift * 0.2, 12 * sc + Math.sin(t * 8) * 3 * sc, 0, Math.PI * 2);
    ctx.fill();
    isoTelegraph(ctx, m, b.x, b.y, b.ringProgress, t, b.state === 'detonate');
  }

  if (b.vulnerable || b.state === 'stagger') {
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + i * 2.1;
      ctx.fillStyle = '#ffe566';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 28 * sc, p.y - 50 * sc + Math.sin(a) * 12 * sc, 4 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGolemArm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sc: number,
  dir: number,
  _t: number,
  raised: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(raised ? -0.85 * dir : 0.15 * dir);
  ctx.fillStyle = '#666';
  ctx.fillRect(-8 * sc, -36 * sc, 16 * sc, 36 * sc);
  ctx.fillStyle = '#555';
  ctx.beginPath();
  ctx.arc(0, -40 * sc, 14 * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 120, 40, 0.5)';
  ctx.beginPath();
  ctx.arc(0, -40 * sc, 8 * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, state: SimState, m: RenderMetrics): void {
  for (const p of state.particles) {
    const alpha = p.life / p.maxLife;
    const pos = worldToScreen(p.x, p.y, m);
    ctx.fillStyle = `hsla(${p.hue}, 90%, 60%, ${alpha})`;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, p.size * m.scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloats(ctx: CanvasRenderingContext2D, state: SimState, m: RenderMetrics): void {
  ctx.textAlign = 'center';
  for (const f of state.floatTexts) {
    const p = worldToScreen(f.x, f.y, m);
    ctx.font = `bold ${14 * f.scale * m.scale}px "Source Serif 4", serif`;
    ctx.fillStyle = `hsl(${f.hue}, 90%, 62%)`;
    ctx.fillText(f.text, p.x, p.y);
  }
}

function pill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
): void {
  const rad = h * 0.35;
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawHudChrome(ctx: CanvasRenderingContext2D, state: SimState, layout: HudLayout): void {
  const { w, h } = layout.canvas;
  pill(ctx, layout.dock.x, layout.dock.y, layout.dock.w, layout.dock.h, 'rgba(18, 16, 28, 0.88)', 'rgba(200, 160, 80, 0.55)');

  const hp = state.hero.hp / state.hero.maxHp;
  pill(ctx, layout.heroHp.x, layout.heroHp.y, layout.heroHp.w, layout.heroHp.h, 'rgba(22, 20, 32, 0.92)', 'rgba(200, 160, 80, 0.5)');
  ctx.fillStyle = '#5cb87a';
  ctx.fillRect(layout.heroHp.x + 3, layout.heroHp.y + 3, (layout.heroHp.w - 6) * hp, layout.heroHp.h - 6);

  state.companions.forEach((c, i) => {
    const pip = layout.companionPips[i]!;
    pill(ctx, pip.x, pip.y, pip.w, pip.h, 'rgba(22, 20, 32, 0.9)', 'rgba(160, 140, 200, 0.45)');
    if (c.alive) {
      ctx.fillStyle = '#6a9ec8';
      ctx.fillRect(pip.x + 2, pip.y + 2, (pip.w - 4) * (c.hp / c.maxHp), pip.h - 4);
    }
  });

  if (state.boss.alive) {
    pill(ctx, layout.bossHp.x, layout.bossHp.y, layout.bossHp.w, layout.bossHp.h, 'rgba(22, 18, 28, 0.92)', 'rgba(200, 160, 80, 0.55)');
    ctx.fillStyle = 'rgba(240, 230, 210, 0.85)';
    ctx.font = 'bold 9px "Source Serif 4", serif';
    ctx.textAlign = 'left';
    ctx.fillText('STONE GOLEM', layout.bossHp.x + 6, layout.bossHp.y - 3);
    ctx.fillStyle = '#e85a28';
    ctx.fillRect(
      layout.bossHp.x + 3,
      layout.bossHp.y + 3,
      (layout.bossHp.w - 6) * (state.boss.hp / state.boss.maxHp),
      layout.bossHp.h - 6,
    );
    if (state.boss.state === 'windup') {
      pill(ctx, layout.windupBar.x, layout.windupBar.y, layout.windupBar.w, layout.windupBar.h, 'rgba(30, 22, 18, 0.9)', 'rgba(255, 180, 60, 0.4)');
      ctx.fillStyle = '#ffb040';
      ctx.fillRect(
        layout.windupBar.x + 2,
        layout.windupBar.y + 2,
        (layout.windupBar.w - 4) * state.boss.ringProgress,
        layout.windupBar.h - 4,
      );
    }
  }

  storyBtn(ctx, layout.pauseBtn, state.paused ? 'Resume' : 'Pause', state.paused);
  storyBtn(ctx, layout.muteBtn, '♪', false, true);

  layout.actions.forEach((rect, i) => {
    const id = ACTION_IDS[i]!;
    const queued = state.paused && state.queued?.kind === id;
    storyBtn(ctx, rect, ACTION_LABELS[id], queued, false, true);
  });

  ctx.fillStyle = 'rgba(220, 200, 170, 0.65)';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.version, layout.versionLabel.x + layout.versionLabel.w, layout.versionLabel.y + 10);

  if (state.paused && state.boss.state === 'windup') {
    const remain = Math.max(0, state.boss.windupTimer);
    const line = `MAGMA SLAM · ${remain.toFixed(1)}s — INTERRUPT, SHIELD, OR DODGE`;
    const font = `bold ${Math.min(14, layout.tacticalBanner.h * 0.38)}px "Source Serif 4", serif`;
    ctx.font = font;
    const measured = ctx.measureText(line).width;
    const tb = resolveTacticalBannerRect(layout.tacticalBanner, layout.canvas.w, measured);
    pill(ctx, tb.x, tb.y, tb.w, tb.h, 'rgba(12, 10, 20, 0.88)', 'rgba(210, 170, 70, 0.75)');
    ctx.fillStyle = '#fff5e0';
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line, tb.x + tb.w / 2, tb.y + tb.h / 2 - (state.queued ? 6 : 0));
    if (state.queued) {
      ctx.fillStyle = '#ffd86a';
      ctx.font = '11px sans-serif';
      ctx.fillText(`QUEUED: ${state.queued.kind.toUpperCase()} — TAP RESUME`, tb.x + tb.w / 2, tb.y + tb.h - 8);
    }
    ctx.textBaseline = 'alphabetic';
  }

  if (state.phase === 'splash') {
    overlayCard(ctx, w, h, 'MocaLocus', 'READ THE WIND-UP', layout.splashPlay, 'PLAY');
  } else if (state.phase === 'intro') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 28px "Cinzel", serif';
    ctx.textAlign = 'center';
    ctx.fillText('READ THE WIND-UP', w / 2, h * 0.38);
  } else if (state.phase === 'victory' || state.phase === 'defeat') {
    const win = state.phase === 'victory';
    overlayCard(
      ctx,
      w,
      h,
      win ? 'Calibration Complete' : 'Defeated',
      summaryLines(state),
      layout.summaryPlayAgain,
      win ? 'Play Again' : 'Try Again',
    );
  }
}

function storyBtn(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  label: string,
  highlight: boolean,
  small = false,
  compact = false,
): void {
  pill(
    ctx,
    rect.x,
    rect.y,
    rect.w,
    rect.h,
    highlight ? 'rgba(60, 48, 20, 0.95)' : 'rgba(26, 22, 38, 0.94)',
    highlight ? 'rgba(255, 210, 90, 0.9)' : 'rgba(200, 160, 80, 0.65)',
  );
  ctx.fillStyle = highlight ? '#ffe9a8' : '#ebe6f8';
  const fs = compact
    ? Math.max(8, Math.min(11, rect.w * 0.16))
    : Math.max(10, Math.min(13, rect.h * 0.28));
  ctx.font = `${small && label.length > 3 ? '600' : 'bold'} ${fs}px "Source Serif 4", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.textBaseline = 'alphabetic';
}

function summaryLines(state: SimState): string {
  const s = state.stats;
  return [
    `Time: ${state.elapsed.toFixed(1)}s`,
    `Wind-Ups Read: ${s.windUpsRead}`,
    `Interrupts / Dodges / Blocks: ${s.interrupts} / ${s.dodges} / ${s.blocks}`,
    `Damage Taken: ${s.damageTaken}`,
  ].join('\n');
}

function overlayCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  body: string,
  btn: { x: number; y: number; w: number; h: number } | null,
  btnLabel: string,
): void {
  ctx.fillStyle = 'rgba(10, 8, 18, 0.75)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff5e6';
  ctx.font = 'bold 26px "Cinzel", serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, h * 0.32);
  ctx.font = '16px "Source Serif 4", serif';
  for (const [i, line] of body.split('\n').entries()) {
    ctx.fillText(line, w / 2, h * 0.4 + i * 22);
  }
  if (btn) storyBtn(ctx, btn, btnLabel, true);
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  layout: HudLayout,
  time: number,
): void {
  const { w, h } = layout.canvas;
  const shake = state.screenShake * 8;
  const sx = (Math.random() - 0.5) * shake;
  const sy = (Math.random() - 0.5) * shake;
  ctx.save();
  ctx.translate(sx, sy);

  skyGradient(ctx, w, h, time);
  drawClouds(ctx, w, h, time);
  const m = computeRenderMetrics(layout, state);
  drawIslands(ctx, m, time);
  drawGround(ctx, m, time);
  drawCompanionArt(ctx, state, m, time, state.paused);
  for (const imp of state.imps) {
    if (imp.alive) drawImp(ctx, m, imp.x, imp.y, imp.hopPhase);
  }
  drawBoss(ctx, state, m, time);
  drawHero(ctx, state, m, time);
  drawParticles(ctx, state, m);
  drawFloats(ctx, state, m);

  if (state.dodgeAim && state.paused) {
    const hpos = worldToScreen(state.hero.x, state.hero.y, m);
    const aim = state.dodgeAim;
    const len = Math.hypot(aim.x, aim.y) || 1;
    ctx.strokeStyle = 'rgba(255, 220, 100, 0.85)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(hpos.x, hpos.y);
    ctx.lineTo(hpos.x + (aim.x / len) * 80 * m.scale, hpos.y + (aim.y / len) * 50 * m.scale);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
  drawHudChrome(ctx, state, layout);

  if (state.paused && state.phase === 'playing') {
    ctx.fillStyle = 'rgba(40, 20, 60, 0.22)';
    ctx.fillRect(layout.arena.x, layout.arena.y, layout.arena.w, layout.arena.h);
  }
}