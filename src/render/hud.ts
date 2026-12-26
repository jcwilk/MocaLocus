import type { Character, Companion, Entity, Quest } from '../game/types.ts';
import { MUTATIONS } from '../game/mutations.ts';
import { damageFromItem } from '../game/items.ts';
import { maxHpFromStats, maxManaFromStats } from '../game/character.ts';

export interface HudContext {
  width: number;
  height: number;
  player: Character;
  party: Companion[];
  activeIndex: number;
  entities: Entity[];
  quests: Quest[];
  runTimer: number;
  runLoot: number;
  paused: boolean;
  showCharacter: boolean;
  mouseX: number;
  mouseY: number;
}

export function drawParchmentPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = 'rgba(28,18,12,0.88)';
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 2;
  roundPanel(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(201,162,39,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
}

function roundPanel(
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

export function drawInnHud(ctx: CanvasRenderingContext2D, h: HudContext & { hint: string }): void {
  drawParchmentPanel(ctx, 16, 16, 220, 72);
  ctx.fillStyle = '#f4d58d';
  ctx.font = '600 14px Cinzel, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Gold: ${h.player.gold.toLocaleString()}`, 28, 42);
  ctx.fillText(`Social Class: ${h.player.socialClass}`, 28, 62);

  drawParchmentPanel(ctx, h.width - 180, 16, 160, 40);
  ctx.textAlign = 'center';
  ctx.fillText('Save [F5]  Menu [Esc]', h.width - 100, 42);

  if (h.hint) {
    drawParchmentPanel(ctx, h.width / 2 - 140, h.height - 48, 280, 36);
    ctx.fillStyle = '#f4e4bc';
    ctx.font = '14px "Source Serif 4", serif';
    ctx.fillText(h.hint, h.width / 2, h.height - 24);
  }
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const pad = 16;
  // Party portraits
  drawParchmentPanel(ctx, pad, h.height - 110, 280, 94);
  const active = h.party[h.activeIndex];
  h.party.forEach((c, i) => {
    const px = pad + 12 + i * 68;
    const py = h.height - 100;
    ctx.fillStyle = i === h.activeIndex ? '#c9a227' : '#5a4a38';
    ctx.beginPath();
    ctx.arc(px + 22, py + 22, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4e4bc';
    ctx.font = 'bold 14px Cinzel';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), px + 22, py + 27);
    const ehp = h.entities.find((e) => e.id === c.id);
    const hp = ehp?.hp ?? maxHpFromStats(c);
    const mhp = ehp?.maxHp ?? maxHpFromStats(c);
    drawBar(ctx, px, py + 48, 56, 6, hp / mhp, '#c44');
    ctx.font = '10px "Source Serif 4"';
    ctx.fillStyle = '#ccc';
    ctx.fillText(c.stance, px + 28, py + 68);
  });

  // Action bar
  const barW = 420;
  const bx = h.width / 2 - barW / 2;
  drawParchmentPanel(ctx, bx, h.height - 88, barW, 72);
  if (active) {
    const e = h.entities.find((en) => en.id === active.id);
    const hp = e?.hp ?? maxHpFromStats(active);
    const mhp = e?.maxHp ?? maxHpFromStats(active);
    const mana = e?.mana ?? maxManaFromStats(active);
    const mmana = e?.maxMana ?? maxManaFromStats(active);
    drawBar(ctx, bx + 12, h.height - 78, barW - 24, 10, hp / mhp, '#d44');
    ctx.fillStyle = '#f4e4bc';
    ctx.font = '11px Cinzel';
    ctx.textAlign = 'left';
    ctx.fillText('HP', bx + 14, h.height - 80);
    drawBar(ctx, bx + 12, h.height - 62, barW - 24, 8, mana / mmana, '#48a');
    ctx.fillText('Mana', bx + 14, h.height - 54);
    const skills = ['LMB', 'RMB', 'Q Regen', 'E', 'R Slam'];
    skills.forEach((sk, i) => {
      const sx = bx + 14 + i * 78;
      ctx.strokeStyle = '#c9a227';
      ctx.strokeRect(sx, h.height - 48, 36, 36);
      ctx.fillStyle = '#2a2038';
      ctx.fillRect(sx + 1, h.height - 47, 34, 34);
      ctx.fillStyle = '#9ef';
      ctx.font = '9px Cinzel';
      ctx.textAlign = 'center';
      ctx.fillText(sk.split(' ')[0]!, sx + 18, h.height - 30);
    });
  }
  ctx.fillStyle = '#aaa';
  ctx.font = '11px "Source Serif 4"';
  ctx.textAlign = 'center';
  ctx.fillText('WASD Move | Mouse Aim | Shift Dash | Space Pause', h.width / 2, h.height - 8);

  // Top right minimap & quest
  drawParchmentPanel(ctx, h.width - 200, 16, 184, 120);
  ctx.fillStyle = '#f4d58d';
  ctx.font = '12px Cinzel';
  ctx.textAlign = 'left';
  const q = h.quests.find((q) => q.active);
  ctx.fillText(q ? `Quest: ${q.title}` : 'Quest: —', h.width - 188, 42);
  const mins = Math.floor(h.runTimer / 60);
  const secs = Math.floor(h.runTimer % 60)
    .toString()
    .padStart(2, '0');
  ctx.fillText(`Timer: ${mins}:${secs}`, h.width - 188, 64);
  ctx.fillText(`Loot: ${h.runLoot}`, h.width - 188, 86);
  ctx.strokeStyle = '#6a5a48';
  ctx.beginPath();
  ctx.arc(h.width - 50, 95, 28, 0, Math.PI * 2);
  ctx.stroke();

  if (h.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, h.width, h.height);
    ctx.fillStyle = '#f4d58d';
    ctx.font = 'bold 32px Cinzel';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', h.width / 2, h.height / 2);
  }
}

function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  color: string,
): void {
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, t)), h);
}

export function drawCharacterPanel(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const w = Math.min(900, h.width - 48);
  const ht = Math.min(520, h.height - 48);
  const x = (h.width - w) / 2;
  const y = (h.height - ht) / 2;
  drawParchmentPanel(ctx, x, y, w, ht);
  ctx.fillStyle = '#f4d58d';
  ctx.font = 'bold 24px Cinzel';
  ctx.textAlign = 'center';
  ctx.fillText('Character', h.width / 2, y + 36);

  const p = h.player;
  ctx.textAlign = 'left';
  ctx.font = '14px "Source Serif 4"';
  ctx.fillStyle = '#f4e4bc';
  ctx.fillText(`${p.name} — ${p.species.replace('_', ' ')}`, x + 24, y + 64);
  ctx.fillText(`Social Class: ${p.socialClass}`, x + 24, y + 84);
  const stats = Object.entries(p.stats).slice(0, 5);
  stats.forEach(([k, v], i) => {
    ctx.fillText(`${k[0]!.toUpperCase()}${k.slice(1)}: ${v}`, x + 24, y + 110 + i * 20);
  });

  ctx.fillStyle = '#f4d58d';
  ctx.font = 'bold 16px Cinzel';
  ctx.fillText(`Mutations (${p.mutationIds.length}) — No limit`, x + 24, y + 220);
  p.mutationIds.forEach((mid, i) => {
    const m = MUTATIONS[mid];
    if (!m) return;
    ctx.fillStyle = '#ddd';
    ctx.font = '13px "Source Serif 4"';
    ctx.fillText(`${m.name}: Active (${m.activeName}) · Passive (${m.passiveName})`, x + 32, y + 248 + i * 22);
  });

  const right = x + w / 2 + 12;
  ctx.fillStyle = '#f4d58d';
  ctx.font = 'bold 18px Cinzel';
  ctx.fillText(p.magicItem.name, right, y + 64);
  ctx.fillStyle = '#6af';
  ctx.font = 'italic 12px Cinzel';
  ctx.fillText(p.magicItem.rarity.toUpperCase(), right, y + 82);
  ctx.fillStyle = '#ccc';
  ctx.font = '13px "Source Serif 4"';
  ctx.fillText(`Damage: ${damageFromItem(p.magicItem).toFixed(0)}`, right, y + 104);
  ctx.fillText('Parts & Gems (swap in inventory at inn)', right, y + 130);
  ctx.fillText('Close [C] or [Esc]', x + w - 120, y + ht - 16);
}