import { ARENA, MAGMA_SLAM_RADIUS, type SimState } from './types.ts';
import { damageNumberOffset } from './combat.ts';
import {
  PAUSED_ACTION_IDS,
  PAUSED_ACTION_LABELS,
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

export function computeRenderMetrics(layout: HudLayout, _state: SimState): RenderMetrics {
  const a = layout.arena;
  const viewW = ARENA.w;
  const viewH = ARENA.h;
  return {
    scale: a.w / viewW,
    arena: a,
    viewLeft: 0,
    viewTop: 0,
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

function drawOvalShadow(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  wx: number,
  wy: number,
  rx: number,
): void {
  const p = worldToScreen(wx, wy + 6, m);
  ctx.save();
  ctx.fillStyle = 'rgba(20, 30, 12, 0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, s(m, rx), s(m, rx * 0.42), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMeadow(ctx: CanvasRenderingContext2D, m: RenderMetrics): void {
  const { x, y, w, h } = m.arena;
  const sky = ctx.createLinearGradient(x, y, x, y + h * 0.45);
  sky.addColorStop(0, '#87b8e8');
  sky.addColorStop(1, '#c8e8f8');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  const ground = ctx.createLinearGradient(x, y + h * 0.3, x, y + h);
  ground.addColorStop(0, '#5a9a48');
  ground.addColorStop(0.35, '#4d8c3e');
  ground.addColorStop(1, '#3a6b2a');
  ctx.fillStyle = ground;
  ctx.fillRect(x, y + h * 0.28, w, h * 0.72);

  ctx.strokeStyle = 'rgba(90, 60, 30, 0.55)';
  ctx.lineWidth = Math.max(2, s(m, 6));
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

  for (let i = 0; i < 18; i++) {
    const gx = x + ((i * 53) % (w - 20)) + 10;
    const gy = y + h * 0.35 + ((i * 29) % (h * 0.55));
    ctx.fillStyle = `rgba(70, 120, 50, ${0.15 + (i % 3) * 0.05})`;
    ctx.fillRect(gx, gy, 3, 8);
  }

}

function drawEntityDamage(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  wx: number,
  wy: number,
  dn: SimState['hero']['damageNumber'],
): void {
  if (!dn) return;
  const offY = damageNumberOffset(dn.frame);
  const p = worldToScreen(wx, wy + offY - 36, m);
  const alpha =
    dn.phase === 'rest'
      ? Math.max(0, 1 - (dn.frame - 62) / 36)
      : 1;
  ctx.save();
  ctx.font = `bold ${Math.round(14 + (dn.isCrit ? 4 : 0))}px "Source Serif 4", serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = dn.isCrit
    ? `rgba(255, 210, 80, ${alpha})`
    : `rgba(255, 248, 230, ${alpha})`;
  ctx.strokeStyle = `rgba(40, 20, 10, ${alpha * 0.8})`;
  ctx.lineWidth = 3;
  ctx.strokeText(dn.text, p.x, p.y);
  ctx.fillText(dn.text, p.x, p.y);
  ctx.restore();
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  state: SimState,
  t: number,
): void {
  const h = state.hero;
  drawOvalShadow(ctx, m, h.x, h.y, 16);
  const p = worldToScreen(h.x, h.y - 18, m);
  const swing = h.swingActive ? h.swingFrame / 22 : 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (h.facing === 'left') ctx.scale(-1, 1);
  const bodyW = s(m, 20);
  const bodyH = s(m, 28);
  ctx.fillStyle = '#3d6bb5';
  ctx.fillRect(-bodyW / 2, -bodyH / 2, bodyW, bodyH);
  ctx.fillStyle = '#e8c8a0';
  ctx.beginPath();
  ctx.arc(0, -bodyH / 2 - s(m, 8), s(m, 9), 0, Math.PI * 2);
  ctx.fill();
  if (h.swingActive) {
    ctx.strokeStyle = '#d0d8e8';
    ctx.lineWidth = s(m, 4);
    ctx.beginPath();
    ctx.moveTo(bodyW / 2, -4);
    ctx.lineTo(bodyW / 2 + s(m, 22 + swing * 12), -s(m, 8 + swing * 10));
    ctx.stroke();
  }
  if (h.shieldActive > 0) {
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, s(m, 22), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (h.rechargeReadyFlash > 0 && Math.floor(t * 20) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255, 255, 180, 0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-bodyW / 2 - 3, -bodyH / 2 - 3, bodyW + 6, bodyH + 6);
  }
  ctx.restore();
  drawEntityDamage(ctx, m, h.x, h.y, h.damageNumber);
}

function drawImp(ctx: CanvasRenderingContext2D, m: RenderMetrics, imp: SimState['imps'][0]): void {
  if (!imp.alive) return;
  drawOvalShadow(ctx, m, imp.x, imp.y, 11);
  const p = worldToScreen(imp.x, imp.y - 12, m);
  const hop = Math.sin(imp.hopPhase) * s(m, 3);
  ctx.fillStyle = '#7a4a9a';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + hop, s(m, 11), s(m, 14), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c490e0';
  ctx.beginPath();
  ctx.arc(p.x, p.y + hop - s(m, 12), s(m, 7), 0, Math.PI * 2);
  ctx.fill();
  drawEntityDamage(ctx, m, imp.x, imp.y, imp.damageNumber);
}

function drawBoss(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState, t: number): void {
  const b = state.boss;
  if (!b.alive) return;
  drawOvalShadow(ctx, m, b.x, b.y, 28);
  const p = worldToScreen(b.x, b.y - 38, m);
  const pulse = b.state === 'windup' ? 0.08 * Math.sin(t * 14) : 0;
  ctx.fillStyle = '#5a5a62';
  ctx.fillRect(p.x - s(m, 34 + pulse * 20), p.y, s(m, 68), s(m, 52));
  ctx.fillStyle = '#7a3530';
  ctx.fillRect(p.x - s(m, 12), p.y - s(m, 28), s(m, 24), s(m, 22));
  if (b.state === 'windup') {
    const ringP = worldToScreen(b.x, b.y + 20, m);
    const rad = s(m, MAGMA_SLAM_RADIUS * (0.35 + b.ringProgress * 0.65));
    ctx.strokeStyle = `rgba(255, 90, 30, ${0.35 + b.ringProgress * 0.5})`;
    ctx.lineWidth = 3 + b.ringProgress * 4;
    ctx.beginPath();
    ctx.ellipse(ringP.x, ringP.y, rad, rad * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 60, 20, ${0.08 + b.ringProgress * 0.15})`;
    ctx.fill();
  }
  if (b.vulnerable) {
    ctx.strokeStyle = 'rgba(255, 220, 100, 0.7)';
    ctx.strokeRect(p.x - s(m, 36), p.y - s(m, 32), s(m, 72), s(m, 58));
  }
  drawEntityDamage(ctx, m, b.x, b.y, b.damageNumber);
}

function drawCompanion(ctx: CanvasRenderingContext2D, m: RenderMetrics, c: SimState['companions'][0]): void {
  if (!c.alive) return;
  drawOvalShadow(ctx, m, c.x, c.y, 10);
  const p = worldToScreen(c.x, c.y - 14, m);
  const colors = { front: '#3a8a5a', flank: '#8a6a3a', back: '#4a6a8a' };
  ctx.fillStyle = colors[c.role];
  ctx.fillRect(p.x - s(m, 9), p.y - s(m, 12), s(m, 18), s(m, 22));
}

function drawHud(ctx: CanvasRenderingContext2D, state: SimState, layout: HudLayout, t: number): void {
  const { w: cw } = layout.canvas;
  ctx.fillStyle = 'rgba(12, 8, 6, 0.55)';
  ctx.fillRect(layout.dock.x, layout.dock.y, layout.dock.w, layout.dock.h);

  const hp = state.hero.hp / state.hero.maxHp;
  ctx.fillStyle = '#2a1810';
  ctx.fillRect(layout.heroHp.x, layout.heroHp.y, layout.heroHp.w, layout.heroHp.h);
  ctx.fillStyle = hp > 0.35 ? '#58a848' : '#c84838';
  ctx.fillRect(layout.heroHp.x, layout.heroHp.y, layout.heroHp.w * hp, layout.heroHp.h);

  const rg = state.hero.recharge / state.hero.rechargeMax;
  ctx.fillStyle = '#1a1420';
  ctx.fillRect(layout.rechargeGauge.x, layout.rechargeGauge.y, layout.rechargeGauge.w, layout.rechargeGauge.h);
  ctx.fillStyle = rg >= 1 ? '#e8d060' : '#6a8ac8';
  ctx.fillRect(layout.rechargeGauge.x, layout.rechargeGauge.y, layout.rechargeGauge.w * rg, layout.rechargeGauge.h);
  if (rg >= 1 && Math.floor(t * 12) % 2 === 0) {
    ctx.strokeStyle = '#fff8c0';
    ctx.strokeRect(layout.rechargeGauge.x, layout.rechargeGauge.y, layout.rechargeGauge.w, layout.rechargeGauge.h);
  }

  if (state.boss.alive) {
    const bh = state.boss.hp / state.boss.maxHp;
    ctx.fillStyle = '#2a1010';
    ctx.fillRect(layout.bossHp.x, layout.bossHp.y, layout.bossHp.w, layout.bossHp.h);
    ctx.fillStyle = '#aa4028';
    ctx.fillRect(layout.bossHp.x, layout.bossHp.y, layout.bossHp.w * bh, layout.bossHp.h);
    if (state.boss.state === 'windup') {
      ctx.fillStyle = '#3a2018';
      ctx.fillRect(layout.windupBar.x, layout.windupBar.y, layout.windupBar.w, layout.windupBar.h);
      ctx.fillStyle = `hsl(18, 95%, ${45 + state.boss.ringProgress * 20}%)`;
      ctx.fillRect(
        layout.windupBar.x,
        layout.windupBar.y,
        layout.windupBar.w * state.boss.ringProgress,
        layout.windupBar.h,
      );
    }
  }

  drawBtn(ctx, layout.pauseBtn, state.paused ? 'Resume' : 'Pause');
  drawBtn(ctx, layout.muteBtn, '♪');

  if (layout.showPausedActions) {
    for (const id of PAUSED_ACTION_IDS) {
      const rect = layout.pausedActions.find((r) => r.id === `action-${id}`);
      if (rect) drawBtn(ctx, rect, PAUSED_ACTION_LABELS[id]);
    }
    const tb = resolveTacticalBannerRect(layout.tacticalBanner, cw);
    ctx.fillStyle = 'rgba(40, 18, 8, 0.88)';
    roundRect(ctx, tb.x, tb.y, tb.w, tb.h, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd8a8';
    ctx.font = '600 11px "Source Serif 4", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tactical Pause — queue 1 action', tb.x + tb.w / 2, tb.y + tb.h / 2);
  }

  ctx.font = '10px "Source Serif 4", serif';
  ctx.fillStyle = 'rgba(200,180,160,0.65)';
  ctx.textAlign = 'right';
  ctx.fillText(state.version, layout.versionLabel.x + layout.versionLabel.w, layout.versionLabel.y + 10);

  for (let i = 0; i < state.companions.length; i++) {
    const pip = layout.companionPips[i];
    if (!pip) continue;
    ctx.fillStyle = state.companions[i]!.alive ? '#58a848' : '#444';
    ctx.fillRect(pip.x, pip.y, pip.w, pip.h);
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBtn(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }, label: string): void {
  ctx.fillStyle = 'rgba(50, 38, 28, 0.92)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 170, 120, 0.45)';
  ctx.stroke();
  ctx.fillStyle = '#f0e4d0';
  ctx.font = '600 11px "Cinzel", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = label.length > 6 ? 9 : 11;
  ctx.font = `600 ${fs}px "Cinzel", serif`;
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  layout: HudLayout,
  title: string,
  subtitle: string,
  btn: { x: number; y: number; w: number; h: number } | null,
  btnLabel: string,
): void {
  const { w, h } = layout.canvas;
  ctx.fillStyle = 'rgba(8, 6, 4, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f4e8d4';
  ctx.font = '700 28px "Cinzel", serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, h * 0.32);
  ctx.font = '400 15px "Source Serif 4", serif';
  ctx.fillStyle = '#c8b8a0';
  ctx.fillText(subtitle, w / 2, h * 0.4);
  if (btn) {
    drawBtn(ctx, btn, btnLabel);
  }
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  layout: HudLayout,
  t: number,
): void {
  const { w: cw, h: ch } = layout.canvas;
  ctx.clearRect(0, 0, cw, ch);
  const m = computeRenderMetrics(layout, state);

  ctx.save();
  if (state.screenShake > 0) {
    const sh = state.screenShake * 8;
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }

  drawMeadow(ctx, m);
  for (const ob of state.obstacles) {
    const tl = worldToScreen(ob.x, ob.y, m);
    ctx.fillStyle = '#5c5c66';
    ctx.fillRect(tl.x, tl.y, s(m, ob.w), s(m, ob.h));
    ctx.fillStyle = '#7e7e88';
    ctx.fillRect(tl.x, tl.y, s(m, ob.w), s(m, ob.h * 0.3));
  }

  for (const c of state.companions) drawCompanion(ctx, m, c);
  for (const imp of state.imps) drawImp(ctx, m, imp);
  drawBoss(ctx, m, state, t);
  drawHero(ctx, m, state, t);

  for (const p of state.particles) {
    const pt = worldToScreen(p.x, p.y, m);
    ctx.fillStyle = `hsla(${p.hue}, 80%, 60%, ${p.life / p.maxLife})`;
    ctx.fillRect(pt.x, pt.y, p.size, p.size);
  }

  ctx.restore();
  drawHud(ctx, state, layout, t);

  if (state.phase === 'splash') {
    drawOverlay(
      ctx,
      layout,
      'Read the Wind-Up',
      'Play or press Enter / Space',
      layout.splashPlay,
      'Play',
    );
  } else if (state.phase === 'victory') {
    drawOverlay(ctx, layout, 'Victory', 'Press R or tap Play Again', layout.summaryPlayAgain, 'Play Again');
  } else if (state.phase === 'defeat') {
    drawOverlay(ctx, layout, 'Defeated', 'Press R or tap Play Again', layout.summaryPlayAgain, 'Play Again');
  }
}