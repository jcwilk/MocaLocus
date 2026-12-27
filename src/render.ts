import { ARENA, MAGMA_SLAM_RADIUS, type SimState } from './types.ts';
import { type HudLayout } from './ui.ts';

export interface RenderMetrics {
  scale: number;
  offsetX: number;
  offsetY: number;
  arena: { x: number; y: number; w: number; h: number };
}

export function worldToScreen(
  wx: number,
  wy: number,
  m: RenderMetrics,
): { x: number; y: number } {
  const nx = wx / ARENA.w;
  const ny = wy / ARENA.h;
  return {
    x: m.arena.x + nx * m.arena.w,
    y: m.arena.y + ny * m.arena.h * 0.92 + m.arena.h * 0.04,
  };
}

export function computeRenderMetrics(layout: HudLayout): RenderMetrics {
  const a = layout.arena;
  const scale = a.w / ARENA.w;
  return { scale, offsetX: a.x, offsetY: a.y, arena: a };
}

function skyGradient(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `hsl(${38 + Math.sin(t * 0.2) * 4}, 85%, 72%)`);
  g.addColorStop(0.55, `hsl(32, 70%, 58%)`);
  g.addColorStop(1, `hsl(28, 55%, 38%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawParallaxIslands(ctx: CanvasRenderingContext2D, m: RenderMetrics, t: number): void {
  const islands = [
    { x: 120, y: 90, r: 48, drift: 0.08 },
    { x: 720, y: 70, r: 64, drift: -0.06 },
    { x: 480, y: 120, r: 38, drift: 0.05 },
  ];
  for (const isl of islands) {
    const ox = Math.sin(t * isl.drift) * 12;
    const p = worldToScreen(isl.x + ox, isl.y, m);
    ctx.fillStyle = 'rgba(56, 110, 72, 0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, isl.r * m.scale, isl.r * 0.45 * m.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGround(ctx: CanvasRenderingContext2D, m: RenderMetrics): void {
  const left = worldToScreen(ARENA.pad, ARENA.groundY, m);
  const right = worldToScreen(ARENA.w - ARENA.pad, ARENA.groundY, m);
  const plateau = ctx.createLinearGradient(0, left.y - 80 * m.scale, 0, left.y + 40 * m.scale);
  plateau.addColorStop(0, '#5f9f5a');
  plateau.addColorStop(0.5, '#3d7a3d');
  plateau.addColorStop(1, '#2a5228');
  ctx.fillStyle = plateau;
  ctx.beginPath();
  ctx.moveTo(left.x - 20 * m.scale, left.y + 30 * m.scale);
  ctx.quadraticCurveTo(
    (left.x + right.x) / 2,
    left.y - 100 * m.scale,
    right.x + 20 * m.scale,
    left.y + 30 * m.scale,
  );
  ctx.lineTo(right.x + 40 * m.scale, m.arena.y + m.arena.h);
  ctx.lineTo(left.x - 40 * m.scale, m.arena.y + m.arena.h);
  ctx.closePath();
  ctx.fill();

  for (const cx of [0.18, 0.82]) {
    const c = worldToScreen(ARENA.w * cx, ARENA.groundY - 20, m);
    ctx.fillStyle = '#6bc4d6';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 30 * m.scale);
    ctx.lineTo(c.x + 12 * m.scale, c.y);
    ctx.lineTo(c.x - 12 * m.scale, c.y);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  for (const tx of [0.08, 0.92]) {
    const mush = worldToScreen(ARENA.w * tx, ARENA.groundY - 10, m);
    ctx.fillStyle = '#7b4fcf';
    ctx.beginPath();
    ctx.ellipse(mush.x, mush.y - 45 * m.scale, 28 * m.scale, 18 * m.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0b43c';
    ctx.fillRect(mush.x - 8 * m.scale, mush.y - 20 * m.scale, 16 * m.scale, 35 * m.scale);
  }
}

function drawHero(ctx: CanvasRenderingContext2D, state: SimState, m: RenderMetrics, t: number): void {
  const h = state.hero;
  if (!h.alive) return;
  const p = worldToScreen(h.x, h.y, m);
  const breathe = 1 + Math.sin(t * 4) * 0.04;
  const s = m.scale * breathe;
  if (h.state === 'dodge') ctx.globalAlpha = 0.55;

  ctx.fillStyle = '#4ae06d';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 14 * s, 18 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `hsl(${h.facing > 0 ? 280 : 320}, 90%, 65%)`;
  ctx.fillRect(p.x - 4 * s, p.y - 32 * s, 8 * s, 14 * s);
  ctx.fillStyle = '#ffe566';
  ctx.fillRect(p.x + h.facing * 10 * s, p.y - 8 * s, 22 * s, 4 * s);

  if (h.shieldActive > 0) {
    ctx.strokeStyle = 'rgba(255, 210, 80, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 6 * s, 28 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (h.state === 'attack') {
    ctx.strokeStyle = 'rgba(180, 240, 255, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x + h.facing * 18 * s, p.y - 12 * s, 26 * s, -0.8, 0.6);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
}

function drawCompanion(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  m: RenderMetrics,
  t: number,
  paused: boolean,
): void {
  for (const c of state.companions) {
    if (!c.alive) continue;
    const p = worldToScreen(c.x, c.y, m);
    const bob = Math.sin(c.animPhase + t) * 3 * m.scale;
    let color = '#8fa8c8';
    if (c.role === 'front') color = '#b87333';
    if (c.role === 'flank') color = '#6a8cff';
    if (c.role === 'back') color = '#5db88a';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + bob, 12 * m.scale, 15 * m.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    if (paused) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(p.x - 14 * m.scale, p.y - 22 * m.scale, 28 * m.scale, 36 * m.scale);
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = `${9 * m.scale}px sans-serif`;
      ctx.fillText(c.role[0]!.toUpperCase() + c.role.slice(1), p.x - 18 * m.scale, p.y - 26 * m.scale);
    }
  }
  if (paused) {
    const h = worldToScreen(state.hero.x, state.hero.y, m);
    ctx.strokeStyle = 'rgba(255, 220, 120, 0.25)';
    ctx.lineWidth = 1.5;
    for (const c of state.companions) {
      if (!c.alive) continue;
      const p = worldToScreen(c.x, c.y, m);
      ctx.beginPath();
      ctx.moveTo(h.x, h.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }
}

function drawImp(ctx: CanvasRenderingContext2D, m: RenderMetrics, x: number, y: number, phase: number): void {
  const p = worldToScreen(x, y, m);
  const hop = Math.abs(Math.sin(phase)) * 10 * m.scale;
  ctx.fillStyle = '#7b3fd4';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - hop, 11 * m.scale, 14 * m.scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff6bcb';
  ctx.fillRect(p.x - 8 * m.scale, p.y - hop - 18 * m.scale, 16 * m.scale, 6 * m.scale);
}

function drawBoss(ctx: CanvasRenderingContext2D, state: SimState, m: RenderMetrics, t: number): void {
  const b = state.boss;
  if (!b.alive) return;
  const p = worldToScreen(b.x, b.y, m);
  const stomp = Math.sin(b.stompPhase) * 4 * m.scale;

  ctx.fillStyle = '#4a4a52';
  ctx.fillRect(p.x - 28 * m.scale, p.y - 55 * m.scale + stomp, 56 * m.scale, 70 * m.scale);
  ctx.fillStyle = '#ff6a2a';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(p.x - 20 * m.scale + i * 12 * m.scale, p.y - 20 * m.scale, 4 * m.scale, 18 * m.scale);
  }

  if (b.state === 'windup' || b.state === 'detonate') {
    const raise = b.state === 'windup' ? Math.sin(t * 8) * 4 : 0;
    ctx.fillStyle = '#888';
    ctx.fillRect(p.x - 34 * m.scale, p.y - 90 * m.scale - raise * m.scale, 22 * m.scale, 40 * m.scale);
    ctx.fillRect(p.x + 12 * m.scale, p.y - 90 * m.scale - raise * m.scale, 22 * m.scale, 40 * m.scale);
    ctx.fillStyle = 'rgba(255, 200, 60, 0.9)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 95 * m.scale - raise * m.scale, 14 * m.scale, 0, Math.PI * 2);
    ctx.fill();
    const ringP = worldToScreen(b.x, b.y + 28, m);
    const r = MAGMA_SLAM_RADIUS * m.scale * Math.max(0.05, b.ringProgress);
    const outer = MAGMA_SLAM_RADIUS * m.scale;
    ctx.fillStyle = `rgba(255, 90, 20, ${0.15 + b.ringProgress * 0.35})`;
    ctx.beginPath();
    ctx.arc(ringP.x, ringP.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 180, 40, ${0.5 + Math.sin(t * 10) * 0.25})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ringP.x, ringP.y, outer, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (b.vulnerable || b.state === 'stagger') {
    ctx.strokeStyle = 'rgba(255, 240, 120, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 20 * m.scale, p.y - 40 * m.scale);
    ctx.lineTo(p.x + 12 * m.scale, p.y - 20 * m.scale);
    ctx.stroke();
  }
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

function drawHudChrome(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  layout: HudLayout,
): void {
  const { w, h } = layout.canvas;
  ctx.fillStyle = 'rgba(12, 10, 20, 0.72)';
  ctx.fillRect(layout.dock.x, layout.dock.y, layout.dock.w, layout.dock.h);

  const hp = state.hero.hp / state.hero.maxHp;
  ctx.fillStyle = '#222';
  ctx.fillRect(layout.heroHp.x, layout.heroHp.y, layout.heroHp.w, layout.heroHp.h);
  ctx.fillStyle = '#5ce67a';
  ctx.fillRect(layout.heroHp.x, layout.heroHp.y, layout.heroHp.w * hp, layout.heroHp.h);

  state.companions.forEach((c, i) => {
    const pip = layout.companionPips[i]!;
    ctx.fillStyle = '#333';
    ctx.fillRect(pip.x, pip.y, pip.w, pip.h);
    if (c.alive) {
      ctx.fillStyle = '#7acfff';
      ctx.fillRect(pip.x, pip.y, pip.w * (c.hp / c.maxHp), pip.h);
    }
  });

  if (state.boss.alive) {
    ctx.fillStyle = '#2a2030';
    ctx.fillRect(layout.bossHp.x, layout.bossHp.y, layout.bossHp.w, layout.bossHp.h);
    ctx.fillStyle = '#ff5a28';
    ctx.fillRect(
      layout.bossHp.x,
      layout.bossHp.y,
      layout.bossHp.w * (state.boss.hp / state.boss.maxHp),
      layout.bossHp.h,
    );
    if (state.boss.state === 'windup' && !state.paused) {
      ctx.fillStyle = '#3a2818';
      ctx.fillRect(layout.windupBar.x, layout.windupBar.y, layout.windupBar.w, layout.windupBar.h);
      ctx.fillStyle = '#ffb43c';
      ctx.fillRect(
        layout.windupBar.x,
        layout.windupBar.y,
        layout.windupBar.w * state.boss.ringProgress,
        layout.windupBar.h,
      );
    }
  }

  const pauseLabel = state.paused ? 'RESUME' : 'PAUSE';
  roundBtn(ctx, layout.pauseBtn, pauseLabel, state.paused ? '#ffe07a' : '#c8b4ff');
  roundBtn(ctx, layout.muteBtn, '♪', '#a8a0c8');

  const labels = ['ATK', 'DGE', 'INT', 'SHD', 'BOB'];
  layout.actions.forEach((rect, i) => {
    const id = ['attack', 'dodge', 'interrupt', 'shield', 'heal'][i]!;
    const queued = state.paused && state.queued?.kind === id;
    roundBtn(ctx, rect, labels[i]!, queued ? '#ffd45a' : '#d8d0ff');
  });

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.version, layout.versionLabel.x + layout.versionLabel.w, layout.versionLabel.y + 12);

  if (state.paused && state.boss.state === 'windup') {
    const remain = Math.max(0, state.boss.windupTimer);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px "Source Serif 4", serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `MAGMA SLAM · ${remain.toFixed(1)}s — INTERRUPT, SHIELD, OR DODGE`,
      w / 2,
      layout.bossHp.y + layout.bossHp.h + 36,
    );
    if (state.queued) {
      ctx.fillStyle = '#ffd86a';
      ctx.fillText(`QUEUED: ${state.queued.kind.toUpperCase()} — TAP RESUME`, w / 2, h - layout.dock.h - 18);
    }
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

function summaryLines(state: SimState): string {
  const s = state.stats;
  return [
    `Time: ${state.elapsed.toFixed(1)}s`,
    `Wind-Ups Read: ${s.windUpsRead}`,
    `Interrupts / Dodges / Blocks: ${s.interrupts} / ${s.dodges} / ${s.blocks}`,
    `Damage Taken: ${s.damageTaken}`,
  ].join('\n');
}

function roundBtn(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }, label: string, fill: string): void {
  const r = Math.min(rect.w, rect.h) * 0.22;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(rect.x + r, rect.y);
  ctx.arcTo(rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + rect.h, r);
  ctx.arcTo(rect.x + rect.w, rect.y + rect.h, rect.x, rect.y + rect.h, r);
  ctx.arcTo(rect.x, rect.y + rect.h, rect.x, rect.y, r);
  ctx.arcTo(rect.x, rect.y, rect.x + rect.w, rect.y, r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1a1428';
  ctx.font = `bold ${Math.max(10, rect.h * 0.22)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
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
  ctx.fillStyle = 'rgba(10, 8, 18, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff5e6';
  ctx.font = 'bold 26px "Cinzel", serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, h * 0.32);
  ctx.font = '16px "Source Serif 4", serif';
  for (const [i, line] of body.split('\n').entries()) {
    ctx.fillText(line, w / 2, h * 0.4 + i * 22);
  }
  if (btn) roundBtn(ctx, btn, btnLabel, '#9ef5b2');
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
  const m = computeRenderMetrics(layout);
  drawParallaxIslands(ctx, m, time);
  drawGround(ctx, m);
  drawCompanion(ctx, state, m, time, state.paused);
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
    ctx.fillStyle = 'rgba(40, 20, 60, 0.28)';
    ctx.fillRect(layout.arena.x, layout.arena.y, layout.arena.w, layout.arena.h);
  }
}