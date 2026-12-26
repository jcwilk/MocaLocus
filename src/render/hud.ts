import type { Character, Companion, Entity, Quest } from '../game/types.ts';
import { MUTATIONS } from '../game/mutations.ts';
import { damageFromItem } from '../game/items.ts';
import { maxHpFromStats, maxManaFromStats } from '../game/character.ts';
import type { GameAssets } from './assets.ts';
import { drawSmallPauseMark } from './painter.ts';

export interface HudContext {
  width: number;
  height: number;
  player: Character;
  party: (Companion | Character)[];
  activeIndex: number;
  entities: Entity[];
  quests: Quest[];
  runTimer: number;
  runLoot: number;
  paused: boolean;
  showCharacter: boolean;
  mouseX: number;
  mouseY: number;
  assets: GameAssets | null;
  queuedAttack?: boolean;
  queuedAim?: { x: number; y: number } | null;
  /** Screen position for portraitless dialogue (DR-101), when active */
  dialogueAnchor?: { x: number; y: number } | null;
}

const WOOD = '#2c1d14';
const WOOD_EDGE = '#3e281b';
const PARCHMENT = '#f3e6cb';
const PARCHMENT_DARK = '#e8d5b0';
const GOLD = '#c89b3c';
/** Readable ink on parchment panels */
const INK = '#2c1d14';
const INK_MUTED = '#5a3d28';

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
}

function fitButtonText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
): string {
  ctx.font = font;
  return truncateText(ctx, text, maxWidth);
}

export function drawWoodGoldFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 6,
): void {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, WOOD_EDGE);
  g.addColorStop(0.5, WOOD);
  g.addColorStop(1, '#1a1008');
  ctx.fillStyle = g;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
}

export function drawParchmentInset(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, PARCHMENT);
  g.addColorStop(1, PARCHMENT_DARK);
  ctx.fillStyle = g;
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 4);
  ctx.fill();
}

function roundRectPath(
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

function drawPortraitCircle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  r: number,
  fallback: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1008';
  ctx.fill();
  ctx.clip();
  if (img) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  else {
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = PARCHMENT;
    ctx.font = `bold ${r}px Cinzel, Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallback, cx, cy);
  }
  ctx.restore();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawStatBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  fill: string,
  label: string,
): void {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRectPath(ctx, x, y, w, h, 2);
  ctx.fill();
  const pct = Math.max(0, Math.min(1, t));
  ctx.fillStyle = fill;
  roundRectPath(ctx, x, y, w * pct, h, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.5)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, h, 2);
  ctx.stroke();
  if (label) {
    ctx.fillStyle = INK_MUTED;
    ctx.font = '9px Georgia, Palatino, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, x + 2, y - 2);
  }
}

export function drawParchmentPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  drawWoodGoldFrame(ctx, x, y, w, h);
  drawParchmentInset(ctx, x, y, w, h);
}

export function drawInnHud(ctx: CanvasRenderingContext2D, h: HudContext & { hint: string }): void {
  drawWoodGoldFrame(ctx, 12, 12, 248, 78);
  drawParchmentInset(ctx, 12, 12, 248, 78);
  const a = h.assets;
  drawPortraitCircle(ctx, a?.portraitHero ?? null, 52, 50, 28, 'R');
  ctx.fillStyle = INK;
  ctx.font = '600 13px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Gold: ${h.player.gold.toLocaleString()}`, 88, 42);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '12px Georgia, Palatino, serif';
  ctx.fillText(`Social Class: ${h.player.socialClass}`, 88, 62);

  const menuW = 140;
  drawWoodGoldFrame(ctx, h.width - menuW - 12, 12, menuW, 36);
  drawParchmentInset(ctx, h.width - menuW - 12, 12, menuW, 36);
  ctx.fillStyle = INK;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Save F5 · Menu Esc', h.width - menuW / 2 - 12, 34);

  const foot = 'WASD Move · E Interact · C Character';
  ctx.font = '11px Georgia, Palatino, serif';
  const footW = ctx.measureText(foot).width + 28;
  drawWoodGoldFrame(ctx, h.width / 2 - footW / 2, h.height - 32, footW, 26);
  drawParchmentInset(ctx, h.width / 2 - footW / 2, h.height - 32, footW, 26);
  ctx.fillStyle = INK_MUTED;
  ctx.textAlign = 'center';
  ctx.fillText(foot, h.width / 2, h.height - 14);

  if (h.hint) {
    ctx.font = '12px Georgia, Palatino, serif';
    const hintW = Math.min(520, ctx.measureText(h.hint).width + 32);
    drawWoodGoldFrame(ctx, h.width / 2 - hintW / 2, h.height - 62, hintW, 26);
    drawParchmentInset(ctx, h.width / 2 - hintW / 2, h.height - 62, hintW, 26);
    ctx.fillStyle = INK;
    ctx.fillText(truncateText(ctx, h.hint, hintW - 24), h.width / 2, h.height - 44);
  }
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext): void {
  if (h.paused) drawCombatHudPausedBottom(ctx, h);
  else drawCombatHudMinimal(ctx, h);

  const q = h.quests.find((qu) => qu.active);
  const questLine = q ? `Quest: ${q.title}` : 'Quest: —';
  const mins = Math.floor(h.runTimer / 60);
  const secs = Math.floor(h.runTimer % 60)
    .toString()
    .padStart(2, '0');
  const subLine = `${mins}:${secs} · Loot ${h.runLoot}`;
  ctx.font = '11px Cinzel, Georgia, serif';
  const ribbonW =
    Math.max(ctx.measureText(questLine).width, ctx.measureText(subLine).width) + 28;
  const rx = h.width - ribbonW - 12;
  const ribbonH = 50;
  drawWoodGoldFrame(ctx, rx, 10, ribbonW, ribbonH);
  drawParchmentInset(ctx, rx, 10, ribbonW, ribbonH);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(truncateText(ctx, questLine, ribbonW - 20), rx + 10, 28);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '10px Georgia, Palatino, serif';
  ctx.fillText(subLine, rx + 10, 46);

  if (!h.paused) {
    ctx.fillStyle = INK_MUTED;
    ctx.font = '9px Georgia, Palatino, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('WASD · Mouse Aim · Space Pause', h.width / 2, h.height - 6);
  }
}

function drawCombatHudMinimal(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const a = h.assets;
  const pad = 10;
  const active = h.party[h.activeIndex] ?? h.party[0];
  if (!active) return;

  drawWoodGoldFrame(ctx, pad, pad, 168, 52);
  drawParchmentInset(ctx, pad, pad, 168, 52);
  const img =
    active.id === 'player' || active.species === 'rainbow_goblin'
      ? (a?.portraitHero ?? null)
      : (a?.portraitCompanion ?? null);
  drawPortraitCircle(ctx, img, pad + 28, pad + 28, 22, '•');
  const ent = h.entities.find((e) => e.id === active.id);
  const hp = ent?.hp ?? maxHpFromStats(active);
  const mhp = ent?.maxHp ?? maxHpFromStats(active);
  const mana = ent?.mana ?? maxManaFromStats(active);
  const mmana = ent?.maxMana ?? maxManaFromStats(active);
  drawStatBar(ctx, pad + 58, pad + 14, 96, 6, hp / mhp, '#c0392b', 'HP');
  drawStatBar(ctx, pad + 58, pad + 26, 96, 5, mana / mmana, '#2a9d8f', 'Mn');
  ctx.fillStyle = INK;
  ctx.font = '10px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(active.name.split(' ')[0] ?? 'Hero', pad + 58, pad + 44);
}

/** DR-96 / DR-100 / DR-104: paused — party status + queued action along the bottom only. */
function drawCombatHudPausedBottom(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const a = h.assets;
  const margin = 12;
  const queueFont = '12px Cinzel, Georgia, serif';
  const qLabel = h.queuedAttack
    ? 'Queued attack at aim — Space to resume'
    : 'LMB to queue next action — Space to resume';
  ctx.font = queueFont;
  const queueH = 48;
  const qw = Math.min(h.width - 48, ctx.measureText(qLabel).width + 72);
  const qbx = h.width / 2 - qw / 2;
  const qby = h.height - margin - queueH;

  const partyH = 76;
  const partyW = Math.min(h.width - 48, 680);
  const pbx = (h.width - partyW) / 2;
  const pby = qby - 8 - partyH;

  drawWoodGoldFrame(ctx, pbx, pby, partyW, partyH);
  drawParchmentInset(ctx, pbx, pby, partyW, partyH);
  ctx.fillStyle = INK;
  ctx.font = '10px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Party status · [1-3] stance', pbx + 12, pby + 18);

  const colW = partyW / 3;
  h.party.slice(0, 3).forEach((c, i) => {
    const colX = pbx + colW * i + 12;
    const cy = pby + 46;
    const img =
      c.id === 'player' || c.species === 'rainbow_goblin'
        ? (a?.portraitHero ?? null)
        : (a?.portraitCompanion ?? null);
    drawPortraitCircle(ctx, img, colX + 18, cy, 18, String(i + 1));
    const ent = h.entities.find((e) => e.id === c.id);
    const hp = ent?.hp ?? maxHpFromStats(c);
    const mhp = ent?.maxHp ?? maxHpFromStats(c);
    const mana = ent?.mana ?? maxManaFromStats(c);
    const mmana = ent?.maxMana ?? maxManaFromStats(c);
    const barW = Math.min(112, colW - 52);
    const barX = colX + 40;
    drawStatBar(ctx, barX, cy - 10, barW, 4, hp / mhp, '#c0392b', '');
    drawStatBar(ctx, barX, cy - 4, barW, 3, mana / mmana, '#2a9d8f', '');
    const stance = 'stance' in c ? c.stance : 'attack';
    ctx.fillStyle = INK;
    ctx.font = '10px Georgia, Palatino, serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      truncateText(ctx, `${c.name.split(' ')[0]} · ${stance}`, barW + 4),
      barX,
      cy + 12,
    );
    ctx.fillStyle = i === h.activeIndex ? INK : INK_MUTED;
    ctx.font = '8px Cinzel, Georgia, serif';
    ctx.fillText(i === h.activeIndex ? 'CONTROLLING' : `[${i + 1}]`, barX, cy + 24);
  });

  drawWoodGoldFrame(ctx, qbx, qby, qw, queueH);
  drawParchmentInset(ctx, qbx, qby, qw, queueH);
  ctx.fillStyle = INK;
  ctx.font = queueFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(qLabel, h.width / 2, qby + queueH / 2);
  drawSmallPauseMark(ctx, qbx + qw - 20, qby + queueH / 2);
  ctx.textBaseline = 'alphabetic';
}

export function drawCharacterPanel(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const w = Math.min(920, h.width - 40);
  const ht = Math.min(540, h.height - 40);
  const x = (h.width - w) / 2;
  const y = (h.height - ht) / 2;
  const a = h.assets;

  drawWoodGoldFrame(ctx, x, y, w, ht, 10);
  drawParchmentInset(ctx, x, y, w, ht);

  ctx.fillStyle = INK;
  ctx.font = 'bold 26px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Character', h.width / 2, y + 34);

  const leftW = w * 0.48;
  const lx = x + 20;
  const ly = y + 52;
  drawPortraitCircle(ctx, a?.portraitHero ?? null, lx + 48, ly + 48, 44, 'H');
  if (a?.spriteHero) ctx.drawImage(a.spriteHero, lx + 110, ly, 80, 80);

  const p = h.player;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = '16px Georgia, Palatino, serif';
  ctx.fillText(p.name || 'Rainbow Goblin', lx, ly + 108);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.fillText(`Social Class: ${p.socialClass}`, lx, ly + 126);

  const statLines: [string, number][] = [
    ['Health', maxHpFromStats(p)],
    ['Mana', maxManaFromStats(p)],
    ['Strength', p.stats.strength],
    ['Magic', p.stats.magic],
    ['Charm', p.stats.charm],
  ];
  statLines.forEach(([label, val], i) => {
    ctx.fillStyle = INK_MUTED;
    ctx.font = '13px Georgia, Palatino, serif';
    ctx.fillText(`${label}:`, lx, ly + 154 + i * 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(String(Math.round(val)), lx + leftW - 40, ly + 154 + i * 18);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = INK;
  ctx.font = 'bold 14px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Mutations (${p.mutationIds.length}) — No limit`, lx, ly + 260);
  ctx.strokeStyle = GOLD;
  ctx.strokeRect(lx, ly + 270, leftW - 30, 160);
  p.mutationIds.forEach((mid, i) => {
    const m = MUTATIONS[mid];
    if (!m) return;
    const iconCol =
      mid.includes('fire') ? '#e76f51' : mid.includes('crystal') ? '#7b5cff' : '#6bbf59';
    ctx.fillStyle = iconCol;
    ctx.beginPath();
    ctx.arc(lx + 12, ly + 284 + i * 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '12px Georgia, Palatino, serif';
    ctx.fillText(
      `${m.name}: Active ${m.activeName} / Passive ${m.passiveName}`,
      lx + 22,
      ly + 288 + i * 22,
    );
  });

  const rx = x + leftW + 8;
  const ry = y + 52;
  ctx.fillStyle = INK;
  ctx.font = 'bold 17px Cinzel, Georgia, serif';
  ctx.fillText('Magic Item', rx, ry);
  ctx.fillStyle = INK;
  ctx.font = '15px Georgia, Palatino, serif';
  ctx.fillText(p.magicItem.name, rx, ry + 24);
  ctx.strokeStyle = '#457b9d';
  ctx.strokeRect(rx, ry + 30, 52, 16);
  ctx.fillStyle = INK;
  ctx.font = '10px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.magicItem.rarity.toUpperCase(), rx + 26, ry + 42);
  ctx.textAlign = 'left';

  const slotY = ry + 160;
  ctx.fillStyle = INK_MUTED;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.fillText('Part Slots', rx, slotY);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(rx + i * 52, slotY + 8, 44, 44);
    if (p.magicItem.partSlots[i]) {
      ctx.fillStyle = '#b366ff';
      ctx.fillRect(rx + i * 52 + 8, slotY + 16, 28, 28);
    }
  }
  ctx.fillText('Gem Slots', rx + 180, slotY);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(rx + 180 + i * 40, slotY + 8, 34, 44);
    const gem = p.magicItem.gemSlots[i];
    if (gem) {
      ctx.fillStyle = gem.color;
      ctx.beginPath();
      ctx.moveTo(rx + 180 + i * 40 + 17, slotY + 14);
      ctx.lineTo(rx + 180 + i * 40 + 28, slotY + 30);
      ctx.lineTo(rx + 180 + i * 40 + 17, slotY + 46);
      ctx.lineTo(rx + 180 + i * 40 + 6, slotY + 30);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = INK;
  ctx.font = '12px Georgia, Palatino, serif';
  ctx.fillText('Parts & Gems (Drag to swap)', rx, slotY + 68);
  ctx.fillStyle = INK_MUTED;
  ctx.fillText('Freely swappable anytime', rx, slotY + 84);
  ctx.fillStyle = INK;
  ctx.fillText(`Damage: ${damageFromItem(p.magicItem).toFixed(0)}`, rx, slotY + 100);

  drawWoodGoldFrame(ctx, x + w - 130, y + ht - 38, 118, 28);
  drawParchmentInset(ctx, x + w - 130, y + ht - 38, 118, 28);
  ctx.fillStyle = INK;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Close [Esc]', x + w - 71, y + ht - 24);
  ctx.textBaseline = 'alphabetic';
}

function clampRect(
  x: number,
  y: number,
  rw: number,
  rh: number,
  canvasW: number,
  canvasH: number,
  margin: number,
): { x: number; y: number } {
  return {
    x: Math.max(margin, Math.min(x, canvasW - rw - margin)),
    y: Math.max(margin, Math.min(y, canvasH - rh - margin)),
  };
}

/** DR-89 / DR-101: parchment dialogue near speaker; no portraits. */
export function drawConflictOverlay(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const w = h.width;
  const ht = h.height;
  const margin = 24;
  const panelW = 720;
  const panelH = 248;
  const anchor = h.dialogueAnchor;
  let px = (w - panelW) / 2;
  let py = ht - panelH - margin;
  if (anchor) {
    px = anchor.x - panelW / 2;
    py = anchor.y + 56;
    if (py + panelH > ht - margin) py = anchor.y - panelH - 56;
  }
  ({ x: px, y: py } = clampRect(px, py, panelW, panelH, w, ht, margin));
  const panelCx = px + panelW / 2;
  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 8);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = 'bold 20px Cinzel, Georgia, serif';
  ctx.fillText('Personal Conflict: The Stolen Recipe', panelCx, py + 30);

  ctx.textAlign = 'left';
  ctx.fillStyle = INK_MUTED;
  ctx.font = '14px Georgia, Palatino, serif';
  const quote =
    '"You stole my recipe!" — "Prove it!"  How do you want to settle this?';
  ctx.fillText(quote, px + 24, py + 54);

  const opts: { n: string; text: string; fight?: boolean }[] = [
    { n: '1', text: 'Fight', fight: true },
    { n: '2', text: 'Talk it out [Persuasion 12]' },
    { n: '3', text: 'Talk [Mutation: Fire-Touched]' },
    { n: '4', text: 'Bribe [50 Gold]' },
    { n: '5', text: 'Talk [Relationship: Friend]' },
  ];
  const btnX = px + 24;
  const btnW = panelW - 48;
  const btnH = 30;
  let btnY = py + 68;
  const gap = 6;
  for (const o of opts) {
    if (o.fight) {
      ctx.fillStyle = 'rgba(192, 57, 43, 0.12)';
      ctx.strokeStyle = '#a93226';
    } else {
      ctx.fillStyle = 'rgba(243, 230, 203, 0.92)';
      ctx.strokeStyle = GOLD;
    }
    ctx.lineWidth = o.fight ? 2 : 1.5;
    roundRectPath(ctx, btnX, btnY, btnW, btnH, 5);
    ctx.fill();
    ctx.stroke();
    const label = `${o.n}. ${o.text}`;
    const font = o.fight
      ? 'bold 14px Georgia, Palatino, serif'
      : '13px Georgia, Palatino, serif';
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = font;
    ctx.fillText(fitButtonText(ctx, label, btnW - 24, font), btnX + 12, btnY + btnH / 2);
    btnY += btnH + gap;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK_MUTED;
  ctx.font = '11px Georgia, Palatino, serif';
  ctx.fillText('Press 1–5 to choose', panelCx, py + panelH - 12);
}