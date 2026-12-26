import type { Character, Companion, Entity, Quest } from '../game/types.ts';
import { MUTATIONS } from '../game/mutations.ts';
import { damageFromItem, GEM_POOL, PART_POOL } from '../game/items.ts';
import { maxHpFromStats, maxManaFromStats } from '../game/character.ts';
import type { GameAssets } from './assets.ts';
import type { Gem, ItemPart } from '../game/types.ts';
import { drawClickableButton, type UiRegion } from '../game/uiRegions.ts';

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
  queuedLabel?: string;
  dialogueAnchor?: { x: number; y: number } | null;
  socketSwapperOpen?: boolean;
  socketSelectedPart?: number | null;
  socketSelectedGem?: number | null;
  inventoryParts?: ItemPart[];
  inventoryGems?: Gem[];
}

const WOOD = '#2c1d14';
const WOOD_EDGE = '#3e281b';
const PARCHMENT = '#f4e8ce';
const PARCHMENT_HUB = '#f4e8ce';
const PARCHMENT_DARK = '#e8d5b0';
const GOLD = '#c89b3c';
const ESPRESSO = '#16120e';
const INK = '#2c1d14';
const INK_MUTED = '#5a3d28';

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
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
}

export function drawDarkOrnateFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = ESPRESSO;
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const b = 14;
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.85)';
  ctx.lineWidth = 2;
  for (const [cx, cy, sx, sy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ] as [number, number, number, number][]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * b);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * b, cy);
    ctx.stroke();
  }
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
    ctx.font = `bold ${Math.max(10, r)}px Cinzel, Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallback, cx, cy);
  }
  ctx.restore();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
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
): void {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRectPath(ctx, x, y, w, h, 2);
  ctx.fill();
  const pct = Math.max(0, Math.min(1, t));
  ctx.fillStyle = fill;
  roundRectPath(ctx, x, y, w * pct, h, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.45)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, h, 2);
  ctx.stroke();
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

export type HubPartyBarLayout = {
  partyX: number;
  partyY: number;
  partyW: number;
  partyH: number;
  pausePillX: number;
  pausePillY: number;
  queueX: number;
  queueY: number;
  queueW: number;
  queueH: number;
};

/** Shared warm parchment party strip (DR-114, DR-115, DR-129). */
export function drawHubPartyBar(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  opts: {
    showPausePill?: boolean;
    showQueue?: boolean;
    stripBottom?: number;
  } = {},
): HubPartyBarLayout {
  const a = h.assets;
  const margin = 12;
  const stripBottom = opts.stripBottom ?? margin;
  const partyH = 78;
  const partyW = Math.min(h.width - margin * 2, 920);
  const pbx = (h.width - partyW) / 2;
  const pby = h.height - stripBottom - partyH;

  ctx.fillStyle = PARCHMENT_HUB;
  roundRectPath(ctx, pbx, pby, partyW, partyH, 6);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90, 61, 40, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pbx + 4, pby + 4, partyW - 8, partyH - 8);

  const members = [h.player, ...h.party.filter((c) => c.id !== 'player')].slice(0, 4);
  const slotW = partyW / Math.max(members.length, 1);
  members.forEach((c, i) => {
    const slotX = pbx + slotW * i + 16;
    const cy = pby + partyH / 2 + 4;
    const img =
      c.id === 'player' || c.species === 'rainbow_goblin'
        ? (a?.portraitHero ?? null)
        : (a?.portraitCompanion ?? null);
    drawPortraitCircle(ctx, img, slotX + 22, cy - 6, 22, c.name[0] ?? '?');
    const ent = h.entities.find((e) => e.id === c.id);
    const hp = Math.round(ent?.hp ?? maxHpFromStats(c));
    const mhp = Math.round(ent?.maxHp ?? maxHpFromStats(c));
    const mana = Math.round(ent?.mana ?? maxManaFromStats(c));
    const mmana = Math.round(ent?.maxMana ?? maxManaFromStats(c));
    const textX = slotX + 52;
    const barW = Math.min(140, slotW - 70);
    ctx.fillStyle = INK;
    ctx.font = '600 12px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(truncateText(ctx, c.name.split(' ')[0] ?? 'Hero', barW), textX, pby + 22);
    if (i === h.activeIndex) {
      ctx.fillStyle = '#7a5a20';
      ctx.font = '8px Cinzel, Georgia, serif';
      ctx.fillText('CONTROLLING', textX, pby + 34);
    }
    drawStatBar(ctx, textX, pby + 42, barW, 7, hp / mhp, '#c0392b');
    drawStatBar(ctx, textX, pby + 54, barW, 6, mana / mmana, '#2a9d8f');
    ctx.fillStyle = INK_MUTED;
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillText(`${hp}/${mhp}`, textX + barW + 6, pby + 49);
    ctx.fillText(`${mana}/${mmana}`, textX + barW + 6, pby + 60);
    regions.push({
      id: `party_member_${c.id}`,
      x: slotX,
      y: pby + 6,
      w: slotW - 12,
      h: partyH - 12,
    });
  });

  let pausePillX = pbx - 118;
  let pausePillY = pby + partyH / 2 - 16;
  if (opts.showPausePill) {
    const pw = 108;
    const ph = 32;
    pausePillX = pbx - pw - 10;
    pausePillY = pby + partyH / 2 - ph / 2;
    ctx.fillStyle = 'rgba(22, 18, 14, 0.92)';
    roundRectPath(ctx, pausePillX, pausePillY, pw, ph, ph / 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e4c068';
    ctx.fillRect(pausePillX + 14, pausePillY + 9, 4, 14);
    ctx.fillRect(pausePillX + 22, pausePillY + 9, 4, 14);
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'bold 11px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', pausePillX + 32, pausePillY + ph / 2);
  }

  let queueX = pbx;
  let queueY = pby + partyH + 10;
  let queueW = partyW;
  let queueH = 0;
  if (opts.showQueue) {
    const qLabel =
      h.queuedLabel ??
      (h.queuedAttack ? 'Queued: Basic attack' : 'Click to queue your next action');
    ctx.font = 'bold 14px Cinzel, Georgia, serif';
    queueH = 46;
    queueW = Math.min(h.width - margin * 2, Math.max(partyW, ctx.measureText(qLabel).width + 80));
    queueX = (h.width - queueW) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(255, 220, 140, 0.55)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#f8edd4';
    roundRectPath(ctx, queueX, queueY, queueW, queueH, 8);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#d4a84b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 14px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, qLabel, queueW - 32), h.width / 2, queueY + queueH / 2);
  }

  return {
    partyX: pbx,
    partyY: pby,
    partyW,
    partyH,
    pausePillX,
    pausePillY,
    queueX,
    queueY,
    queueW,
    queueH,
  };
}

export function drawInnHud(
  ctx: CanvasRenderingContext2D,
  h: HudContext & { hint: string },
  regions: UiRegion[],
): void {
  drawWoodGoldFrame(ctx, 12, 12, 248, 78);
  drawParchmentInset(ctx, 12, 12, 248, 78);
  const a = h.assets;
  drawPortraitCircle(ctx, a?.portraitHero ?? null, 52, 50, 28, 'R');
  ctx.fillStyle = INK;
  ctx.font = '600 13px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Gold: ${h.player.gold.toLocaleString()}`, 88, 42);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '12px "Source Serif 4", Georgia, serif';
  ctx.fillText(`Social: ${h.player.socialClass}`, 88, 62);

  const menuW = 140;
  drawWoodGoldFrame(ctx, h.width - menuW - 12, 12, menuW, 36);
  drawParchmentInset(ctx, h.width - menuW - 12, 12, menuW, 36);
  ctx.fillStyle = INK;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Save F5 · Menu Esc', h.width - menuW / 2 - 12, 34);

  if (h.hint) {
    ctx.font = '12px "Source Serif 4", Georgia, serif';
    const hintW = Math.min(520, ctx.measureText(h.hint).width + 32);
    drawWoodGoldFrame(ctx, h.width / 2 - hintW / 2, 88, hintW, 26);
    drawParchmentInset(ctx, h.width / 2 - hintW / 2, 88, hintW, 26);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, h.hint, hintW - 24), h.width / 2, 106);
  }

  drawHubPartyBar(ctx, h, regions, { stripBottom: 12 });
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext, regions: UiRegion[]): void {
  if (h.paused) {
    drawHubPartyBar(ctx, h, regions, {
      showPausePill: true,
      showQueue: true,
      stripBottom: 12 + 46 + 10,
    });
  }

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
  drawWoodGoldFrame(ctx, rx, 10, ribbonW, 50);
  drawParchmentInset(ctx, rx, 10, ribbonW, 50);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, questLine, ribbonW - 20), rx + 10, 28);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '10px "Source Serif 4", Georgia, serif';
  ctx.fillText(subLine, rx + 10, 46);
}

export function drawQuestBoardTimber(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const boardW = 860;
  const boardH = 420;
  const bx = (w - boardW) / 2;
  const by = (ht - boardH) / 2;
  const timber = '#2a1810';
  ctx.fillStyle = timber;
  roundRectPath(ctx, bx, by, boardW, boardH, 10);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  const corner = 22;
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.9)';
  ctx.lineWidth = 3;
  for (const [cx, cy, sx, sy] of [
    [bx, by, 1, 1],
    [bx + boardW, by, -1, 1],
    [bx, by + boardH, 1, -1],
    [bx + boardW, by + boardH, -1, -1],
  ] as [number, number, number, number][]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * corner);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * corner, cy);
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.font = 'bold 28px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Quest Board', w / 2, by + 42);

  const cards = h.quests.slice(0, 3);
  const cardW = (boardW - 80) / 3;
  cards.forEach((quest, i) => {
    const cx = bx + 28 + i * (cardW + 12);
    const cy = by + 58;
    const ch = boardH - 88;
    drawParchmentInset(ctx, cx - 4, cy - 4, cardW + 8, ch + 8);
    const kindLabel =
      quest.kind === 'personal_conflict' ? 'Personal Conflict' : 'Exploration';
    const kindColor =
      quest.kind === 'personal_conflict' ? '#8b3a2a' : '#2a5a6b';
    ctx.fillStyle = kindColor;
    roundRectPath(ctx, cx + 8, cy + 8, 118, 20, 4);
    ctx.fill();
    ctx.fillStyle = PARCHMENT;
    ctx.font = '9px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(kindLabel, cx + 67, cy + 22);
    ctx.fillStyle = INK_MUTED;
    ctx.font = '10px Cinzel, Georgia, serif';
    ctx.fillText('Region: Surreal Wilds · Inn District', cx + cardW / 2, cy + 40);
    ctx.fillStyle = INK;
    ctx.font = 'bold 14px Cinzel, Georgia, serif';
    ctx.fillText(truncateText(ctx, quest.title, cardW - 20), cx + cardW / 2, cy + 62);
    ctx.font = '12px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK_MUTED;
    const hook =
      quest.description ||
      (quest.kind === 'exploration'
        ? 'Chart the luminous clearings beyond the portal.'
        : 'Settle a kitchen feud before it boils over.');
    const lines = hook.match(/.{1,42}(\s|$)/g) ?? [hook];
    lines.slice(0, 3).forEach((line, li) => {
      ctx.fillText(line.trim(), cx + 12, cy + 84 + li * 16);
    });
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText('🪙 Gold  ·  💎 Gem  ·  ⭐ Fame', cx + 12, cy + ch - 48);
    const btnW = 96;
    const btnH = 30;
    const btnX = cx + (cardW - btnW) / 2;
    const btnY = cy + ch - 36;
    const active = quest.active;
    if (active) {
      ctx.fillStyle = INK_MUTED;
      ctx.textAlign = 'center';
      ctx.font = '12px Cinzel, Georgia, serif';
      ctx.fillText('Active', cx + cardW / 2, btnY + 18);
    } else {
      drawClickableButton(ctx, btnX, btnY, btnW, btnH, 'Accept', `quest_accept_${i}`, 'gold', regions);
    }
  });
  drawClickableButton(ctx, bx + boardW - 100, by + 12, 88, 28, 'Close', 'overlay_close', 'dark', regions);
}

function mutationIconColor(mid: string): string {
  if (mid.includes('fire')) return '#e76f51';
  if (mid.includes('crystal')) return '#7b5cff';
  if (mid.includes('chocolate')) return '#8b5a2b';
  return '#6bbf59';
}

export function drawCharacterPanel(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = Math.min(960, h.width - 32);
  const ht = Math.min(560, h.height - 32);
  const x = (h.width - w) / 2;
  const y = (h.height - ht) / 2;
  const panelW = (w - 36) / 2;
  const leftX = x + 12;
  const rightX = leftX + panelW + 12;
  const innerY = y + 12;
  const innerH = ht - 24;

  drawDarkOrnateFrame(ctx, leftX, innerY, panelW, innerH);
  drawDarkOrnateFrame(ctx, rightX, innerY, panelW, innerH);

  const p = h.player;
  const a = h.assets;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 22px Cinzel, Georgia, serif';
  ctx.fillText('Character', leftX + 20, innerY + 32);
  drawPortraitCircle(ctx, a?.portraitHero ?? null, leftX + 52, innerY + 88, 36, 'H');
  ctx.font = '16px "Source Serif 4", Georgia, serif';
  ctx.fillText(p.name, leftX + 100, innerY + 76);
  ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.fillText(p.species.replace(/_/g, ' '), leftX + 100, innerY + 94);

  const stats: [string, number][] = [
    ['HP', maxHpFromStats(p)],
    ['MP', maxManaFromStats(p)],
    ['STR', p.stats.strength],
    ['MAG', p.stats.magic],
    ['CHA', p.stats.charm],
  ];
  stats.forEach(([label, val], i) => {
    ctx.fillStyle = 'rgba(244, 232, 206, 0.7)';
    ctx.font = '12px "Source Serif 4", Georgia, serif';
    ctx.fillText(`${label}:`, leftX + 20, innerY + 138 + i * 20);
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(val)), leftX + panelW - 24, innerY + 138 + i * 20);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 13px Cinzel, Georgia, serif';
  ctx.fillText('Chaos Mutations', leftX + 20, innerY + 248);
  p.mutationIds.forEach((mid, i) => {
    const m = MUTATIONS[mid];
    if (!m) return;
    const rowY = innerY + 262 + i * 26;
    ctx.fillStyle = mutationIconColor(mid);
    ctx.beginPath();
    ctx.arc(leftX + 28, rowY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.fillStyle = PARCHMENT;
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.fillText(`${m.name}`, leftX + 44, rowY + 4);
  });

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 15px Cinzel, Georgia, serif';
  ctx.fillText('Magic Item', rightX + 20, innerY + 32);
  ctx.font = '14px "Source Serif 4", Georgia, serif';
  ctx.fillText(p.magicItem.name, rightX + 20, innerY + 54);
  ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
  ctx.fillText(`Damage ${damageFromItem(p.magicItem).toFixed(0)} · ${p.magicItem.rarity}`, rightX + 20, innerY + 72);

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Part Sockets', rightX + 20, innerY + 100);
  for (let i = 0; i < p.magicItem.partSlots.length; i++) {
    const sx = rightX + 20 + i * 48;
    const sy = innerY + 108;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(sx, sy, 40, 40);
    const part = p.magicItem.partSlots[i];
    if (part) {
      ctx.fillStyle = '#b366ff';
      ctx.font = '18px serif';
      ctx.textAlign = 'center';
      ctx.fillText(part.icon, sx + 20, sy + 26);
    }
  }
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Gem Sockets', rightX + 20, innerY + 168);
  for (let i = 0; i < p.magicItem.gemSlots.length; i++) {
    const sx = rightX + 20 + i * 40;
    const sy = innerY + 176;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(sx, sy, 34, 40);
    const gem = p.magicItem.gemSlots[i];
    if (gem) {
      ctx.fillStyle = gem.color;
      ctx.beginPath();
      ctx.moveTo(sx + 17, sy + 6);
      ctx.lineTo(sx + 28, sy + 20);
      ctx.lineTo(sx + 17, sy + 34);
      ctx.lineTo(sx + 6, sy + 20);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawClickableButton(
    ctx,
    rightX + panelW - 148,
    innerY + innerH - 44,
    128,
    32,
    'Socket Swapper',
    'open_socket_swapper',
    'gold',
    regions,
  );
  drawClickableButton(
    ctx,
    x + w - 108,
    y + 8,
    96,
    28,
    'Close',
    'character_close',
    'dark',
    regions,
  );
}

export function drawSocketSwapper(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = Math.min(960, h.width - 32);
  const ht = Math.min(560, h.height - 32);
  const x = (h.width - w) / 2;
  const y = (h.height - ht) / 2;
  const panelW = (w - 36) / 2;
  const leftX = x + 12;
  const rightX = leftX + panelW + 12;
  const innerY = y + 12;
  const innerH = ht - 24;
  const p = h.player;
  const parts = h.inventoryParts ?? PART_POOL;
  const gems = h.inventoryGems ?? GEM_POOL;

  drawDarkOrnateFrame(ctx, leftX, innerY, panelW, innerH);
  drawDarkOrnateFrame(ctx, rightX, innerY, panelW, innerH);

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 20px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Magic Item', leftX + 20, innerY + 32);
  ctx.font = '14px "Source Serif 4", Georgia, serif';
  ctx.fillText(p.magicItem.name, leftX + 20, innerY + 54);

  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Part Sockets', leftX + 20, innerY + 84);
  p.magicItem.partSlots.forEach((part, i) => {
    const sx = leftX + 20 + i * 52;
    const sy = innerY + 92;
    const selected = h.socketSelectedPart === i;
    if (selected) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#e4c068';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 3, sy - 3, 46, 46);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx, sy, 40, 40);
    if (part) {
      ctx.fillStyle = '#c9a0ff';
      ctx.font = '18px serif';
      ctx.textAlign = 'center';
      ctx.fillText(part.icon, sx + 20, sy + 26);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,232,206,0.85)';
      ctx.font = '10px "Source Serif 4", Georgia, serif';
      ctx.fillText(part.name, sx, sy + 52);
    }
    regions.push({ id: `select_part_slot_${i}`, x: sx, y: sy, w: 40, h: 40 });
  });

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Gem Sockets', leftX + 20, innerY + 200);
  p.magicItem.gemSlots.forEach((gem, i) => {
    const sx = leftX + 20 + i * 44;
    const sy = innerY + 208;
    const selected = h.socketSelectedGem === i;
    if (selected) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#e4c068';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 3, sy - 3, 40, 46);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(sx, sy, 34, 40);
    if (gem) {
      ctx.fillStyle = gem.color;
      ctx.beginPath();
      ctx.moveTo(sx + 17, sy + 6);
      ctx.lineTo(sx + 28, sy + 20);
      ctx.lineTo(sx + 17, sy + 34);
      ctx.lineTo(sx + 6, sy + 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(244,232,206,0.85)';
      ctx.font = '9px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(gem.name, sx + 17, sy + 52);
    }
    regions.push({ id: `select_gem_slot_${i}`, x: sx, y: sy, w: 34, h: 40 });
  });

  const previewDmg = damageFromItem(p.magicItem);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '12px "Source Serif 4", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Preview — Damage: ${previewDmg.toFixed(0)}`, leftX + 20, innerY + innerH - 56);

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 18px Cinzel, Georgia, serif';
  ctx.fillText('Spare Parts & Gems', rightX + 20, innerY + 32);
  parts.slice(0, 4).forEach((part, i) => {
    const gx = rightX + 20 + (i % 2) * 100;
    const gy = innerY + 48 + Math.floor(i / 2) * 56;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(gx, gy, 44, 44);
    ctx.fillStyle = '#c9a0ff';
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.fillText(part.icon, gx + 22, gy + 28);
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = PARCHMENT;
    ctx.fillText(part.name, gx + 22, gy + 58);
    regions.push({ id: `inv_part_${part.id}`, x: gx, y: gy, w: 44, h: 44 });
  });
  gems.slice(0, 6).forEach((gem, i) => {
    const gx = rightX + 20 + (i % 3) * 48;
    const gy = innerY + 168 + Math.floor(i / 3) * 52;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(gx, gy, 36, 40);
    ctx.fillStyle = gem.color;
    ctx.beginPath();
    ctx.moveTo(gx + 18, gy + 6);
    ctx.lineTo(gx + 30, gy + 20);
    ctx.lineTo(gx + 18, gy + 34);
    ctx.lineTo(gx + 6, gy + 20);
    ctx.closePath();
    ctx.fill();
    regions.push({ id: `inv_gem_${gem.id}`, x: gx, y: gy, w: 36, h: 40 });
  });

  drawClickableButton(
    ctx,
    rightX + 20,
    innerY + innerH - 44,
    110,
    32,
    'Swap In',
    'socket_swap_in',
    'bright',
    regions,
  );
  drawClickableButton(
    ctx,
    rightX + 140,
    innerY + innerH - 44,
    96,
    32,
    'Close',
    'socket_close',
    'dark',
    regions,
  );
}

/** Personal conflict: wide parchment beneath scene; quote left, options right (DR-120–127). */
export function drawConflictOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const panelW = Math.min(1040, w - 48);
  const panelH = 200;
  const px = (w - panelW) / 2;
  const py = ht - panelH - 24;

  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 8);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  const leftW = panelW * 0.52;
  ctx.fillStyle = INK;
  ctx.font = 'bold 18px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Personal Conflict — The Stolen Recipe', px + 24, py + 32);
  ctx.fillStyle = INK_MUTED;
  ctx.font = 'italic 15px "Source Serif 4", Georgia, serif';
  ctx.fillText('"You stole my recipe!"', px + 24, py + 62);
  ctx.fillText('"Prove it!" Ember snarls, flour on her apron.', px + 24, py + 84);
  ctx.font = '13px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK;
  ctx.fillText('How will you settle this?', px + 24, py + 118);

  const opts: { id: string; text: string; key: string; fight?: boolean }[] = [
    { id: 'conflict_fight', key: '1', text: 'Fight — duel now', fight: true },
    { id: 'conflict_talk', key: '2', text: 'Talk it out (Charm 12)' },
    { id: 'conflict_mutation', key: '3', text: 'Talk (Fire-Touched)' },
    { id: 'conflict_bribe', key: '4', text: 'Bribe (50 gold)' },
    { id: 'conflict_friend', key: '5', text: 'Talk (Friend)' },
  ];
  const colX = px + leftW + 8;
  const btnW = panelW - leftW - 32;
  let btnY = py + 28;
  const btnH = 28;
  for (const o of opts) {
    drawClickableButton(
      ctx,
      colX,
      btnY,
      btnW,
      btnH,
      o.text,
      o.id,
      o.fight ? 'danger' : 'gold',
      regions,
    );
    btnY += btnH + 6;
  }
}