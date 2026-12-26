import type { Character, Companion, Entity, Quest } from '../game/types.ts';
import type { WildsObjectiveKind } from '../scenes/wildsScene.ts';
import { objectiveLabel } from '../scenes/wildsScene.ts';
import type { GhostDimensionLoss } from '../game/runLoop.ts';
import { MUTATIONS } from '../game/mutations.ts';
import { damageFromItem, GEM_POOL, PART_POOL } from '../game/items.ts';
import { maxHpFromStats, maxManaFromStats } from '../game/character.ts';
import type { GameAssets } from './assets.ts';
import type { Gem, ItemPart, MagicItem } from '../game/types.ts';
import { drawClickableButton, touchHitRegion, type UiRegion } from '../game/uiRegions.ts';
import { GAME_VERSION } from '../game/viewport.ts';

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
  pendingSwapPartId?: string | null;
  pendingSwapGemId?: string | null;
  conflictOverlayOpen?: boolean;
  wildsRunNumber?: number;
  wildsSeed?: number;
  wildsObjectiveKind?: WildsObjectiveKind;
  wildsObjectiveDone?: boolean;
  hideCombatChrome?: boolean;
  ghostLoss?: GhostDimensionLoss | null;
  runSummary?: {
    runNumber: number;
    objectiveLabel: string;
    objectiveCompleted: boolean;
    goldKept: number;
    xpEarned: number;
    lootCount: number;
  } | null;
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
    showPauseControl?: boolean;
    showQueue?: boolean;
    stripBottom?: number;
  } = {},
): HubPartyBarLayout {
  const a = h.assets;
  const margin = 12;
  const stripBottom = opts.stripBottom ?? margin;
  const gridParty = h.width < 680;
  const partyH = gridParty ? 128 : 78;
  const partyW = Math.min(Math.max(h.width - margin * 2, 280), 920);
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
  const innerPadL = 10;
  const innerPadR = 10;
  const contentW = partyW - innerPadL - innerPadR;
  const cols = gridParty ? 2 : Math.max(members.length, 1);
  const rows = gridParty ? 2 : 1;
  const slotW = contentW / cols;
  const slotH = (partyH - 16) / rows;

  members.forEach((c, i) => {
    const col = gridParty ? i % 2 : i;
    const row = gridParty ? Math.floor(i / 2) : 0;
    const slotX = pbx + innerPadL + slotW * col;
    const slotRight = slotX + slotW - 6;
    const rowTop = pby + 8 + row * slotH;
    const cy = rowTop + slotH / 2;
    const portraitR = gridParty ? 20 : 22;
    const img =
      c.id === 'player' || c.species === 'rainbow_goblin'
        ? (a?.portraitHero ?? null)
        : (a?.portraitCompanion ?? null);
    drawPortraitCircle(ctx, img, slotX + 22, cy - 2, portraitR, c.name[0] ?? '?');
    const ent = h.entities.find((e) => e.id === c.id);
    const hp = Math.round(ent?.hp ?? maxHpFromStats(c));
    const mhp = Math.round(ent?.maxHp ?? maxHpFromStats(c));
    const mana = Math.round(ent?.mana ?? maxManaFromStats(c));
    const mmana = Math.round(ent?.maxMana ?? maxManaFromStats(c));
    const textX = slotX + 50;
    const statColW = 44;
    const barW = Math.max(48, slotRight - textX - statColW - 4);
    ctx.fillStyle = INK;
    ctx.font = gridParty ? '600 11px Cinzel, Georgia, serif' : '600 12px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const nameY = rowTop + (gridParty ? 18 : 22);
    ctx.fillText(truncateText(ctx, c.name.split(' ')[0] ?? 'Hero', barW + statColW), textX, nameY);
    if (i === h.activeIndex) {
      ctx.fillStyle = '#7a5a20';
      ctx.font = '8px Cinzel, Georgia, serif';
      ctx.fillText('CONTROLLING', textX, nameY + 11);
    }
    const barTop = rowTop + (gridParty ? 34 : 42);
    drawStatBar(ctx, textX, barTop, barW, 7, hp / mhp, '#c0392b');
    drawStatBar(ctx, textX, barTop + 12, barW, 6, mana / mmana, '#2a9d8f');
    ctx.fillStyle = INK_MUTED;
    ctx.font = '9px "Source Serif 4", Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${hp}/${mhp}`, slotRight, barTop + 5);
    ctx.fillText(`${mana}/${mmana}`, slotRight, barTop + 17);
    ctx.textAlign = 'left';
    regions.push(
      touchHitRegion(`party_member_${c.id}`, slotX, rowTop, slotW - 4, slotH - 2),
    );
  });

  const pauseTouchH = 44;
  let pausePillX = Math.max(margin, pbx);
  let pausePillY = Math.max(margin, pby - pauseTouchH - 6);
  if (opts.showPausePill) {
    const pw = Math.min(128, partyW - 16);
    const ph = pauseTouchH;
    pausePillX = Math.max(margin, pbx);
    pausePillY = Math.max(margin, pby - ph - 6);
    ctx.fillStyle = 'rgba(22, 18, 14, 0.92)';
    roundRectPath(ctx, pausePillX, pausePillY, pw, ph, 8);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e4c068';
    const iconX = pausePillX + 16;
    const iconY = pausePillY + ph / 2;
    ctx.fillRect(iconX, iconY - 7, 4, 14);
    ctx.fillRect(iconX + 8, iconY - 7, 4, 14);
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'bold 11px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', pausePillX + 40, pausePillY + ph / 2);
    regions.push(touchHitRegion('combat_pause_toggle', pausePillX, pausePillY, pw, ph));
  } else if (opts.showPauseControl) {
    const labelPause = h.width >= 720;
    const pw = labelPause ? Math.min(100, partyW - 16) : pauseTouchH;
    const ph = pauseTouchH;
    pausePillX = Math.max(margin, pbx);
    pausePillY = Math.max(margin, pby - ph - 6);
    ctx.fillStyle = 'rgba(22, 18, 14, 0.88)';
    roundRectPath(ctx, pausePillX, pausePillY, pw, ph, 8);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e4c068';
    const barX = labelPause ? pausePillX + 12 : pausePillX + 13;
    ctx.fillRect(barX, pausePillY + 12, 4, 20);
    ctx.fillRect(barX + 10, pausePillY + 12, 4, 20);
    if (labelPause) {
      ctx.fillStyle = PARCHMENT;
      ctx.font = 'bold 10px Cinzel, Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSE', barX + 22, pausePillY + ph / 2);
    }
    regions.push(touchHitRegion('combat_pause_toggle', pausePillX, pausePillY, pw, ph));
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
    regions.push(touchHitRegion('combat_queue_action', queueX, queueY, queueW, Math.max(queueH, 44)));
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

function drawVersionBadge(ctx: CanvasRenderingContext2D, h: { width: number; height: number }): void {
  const pad = h.width < 520 ? 8 : 12;
  ctx.font = '10px Cinzel, Georgia, serif';
  const tw = ctx.measureText(GAME_VERSION).width + 14;
  const x = h.width - tw - pad;
  const y = pad + 44;
  ctx.fillStyle = 'rgba(22, 18, 14, 0.82)';
  roundRectPath(ctx, x, y, tw, 22, 6);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PARCHMENT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(GAME_VERSION, x + tw / 2, y + 11);
}

export function drawInnHud(
  ctx: CanvasRenderingContext2D,
  h: HudContext & { hint: string },
  regions: UiRegion[],
): void {
  const pad = h.width < 520 ? 8 : 12;
  const topW = Math.min(248, h.width - pad * 2 - 150);
  drawWoodGoldFrame(ctx, pad, pad, topW, 78);
  drawParchmentInset(ctx, pad, pad, topW, 78);
  const a = h.assets;
  drawPortraitCircle(ctx, a?.portraitHero ?? null, pad + 40, pad + 38, 28, 'R');
  ctx.fillStyle = INK;
  ctx.font = '600 13px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Gold: ${h.player.gold.toLocaleString()}`, pad + 76, pad + 30);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '12px "Source Serif 4", Georgia, serif';
  ctx.fillText(`Social: ${h.player.socialClass}`, pad + 76, pad + 50);

  const menuW = Math.min(160, h.width * 0.38);
  drawWoodGoldFrame(ctx, h.width - menuW - pad, pad, menuW, 36);
  drawParchmentInset(ctx, h.width - menuW - pad, pad, menuW, 36);
  ctx.fillStyle = INK;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(h.width < 520 ? 'Tap · Esc menu' : 'Save F5 · Menu Esc', h.width - menuW / 2 - pad, pad + 22);

  drawVersionBadge(ctx, h);

  drawHubPartyBar(ctx, h, regions, { stripBottom: pad });
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext, regions: UiRegion[]): void {
  if (h.hideCombatChrome) return;
  const pad = h.width < 520 ? 8 : 12;
  const gridParty = h.width < 680;
  if (!h.conflictOverlayOpen) {
    const stripBottom = h.paused ? pad + 46 + 10 : pad;
    drawHubPartyBar(ctx, h, regions, {
      showPausePill: h.paused,
      showPauseControl: !h.paused,
      showQueue: h.paused,
      stripBottom: gridParty && h.paused ? stripBottom + 52 : stripBottom,
    });
  }
  drawVersionBadge(ctx, h);

  const objKind = h.wildsObjectiveKind;
  const questLine = objKind
    ? truncateText(
        ctx,
        `${h.wildsObjectiveDone ? '✓ ' : ''}${objectiveLabel(objKind)}`,
        h.width < 520 ? 180 : 260,
      )
    : (() => {
        const q = h.quests.find((qu) => qu.active);
        return q ? `Quest: ${q.title}` : 'Quest: —';
      })();
  const mins = Math.floor(h.runTimer / 60);
  const secs = Math.floor(h.runTimer % 60)
    .toString()
    .padStart(2, '0');
  const runNo = h.wildsRunNumber ?? 1;
  const subLine = `Run ${runNo} · ${mins}:${secs} · Loot ${h.runLoot}`;
  const seedLine =
    h.wildsSeed !== undefined ? `Seed ${(h.wildsSeed & 0xffff).toString(16).padStart(4, '0')}` : '';
  ctx.font = '11px Cinzel, Georgia, serif';
  const lines = [questLine, subLine, seedLine].filter(Boolean);
  let ribbonW = 28;
  for (const line of lines) {
    ribbonW = Math.max(ribbonW, ctx.measureText(line).width + 28);
  }
  ribbonW = Math.min(ribbonW, h.width - pad * 2 - 150);
  const ribbonH = seedLine ? 62 : 50;
  const menuReserve = Math.min(160, h.width * 0.38) + pad + 8;
  const rx = Math.max(pad + 4, h.width - ribbonW - menuReserve);
  const ry = 10;
  drawWoodGoldFrame(ctx, rx, ry, ribbonW, ribbonH);
  drawParchmentInset(ctx, rx, ry, ribbonW, ribbonH);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, questLine, ribbonW - 20), rx + 10, ry + 22);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '10px "Source Serif 4", Georgia, serif';
  ctx.fillText(subLine, rx + 10, ry + 40);
  if (seedLine) {
    ctx.globalAlpha = 0.72;
    ctx.fillText(seedLine, rx + 10, ry + 54);
    ctx.globalAlpha = 1;
  }
}

export function drawQuestBoardTimber(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const boardW = Math.min(860, w - 24);
  const boardH = Math.min(420, ht - 48);
  const bx = (w - boardW) / 2;
  const by = (ht - boardH) / 2;
  const stackCards = boardW < 520;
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
  ctx.fillStyle = '#f4dc9c';
  ctx.font = 'bold 28px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('QUEST BOARD', w / 2, by + 42);

  const cards = h.quests.slice(0, 3);
  const cardW = stackCards ? boardW - 56 : (boardW - 80) / 3;
  cards.forEach((quest, i) => {
    const cx = stackCards ? bx + 28 : bx + 28 + i * (cardW + 12);
    const cy = stackCards ? by + 58 + i * (boardH / 3 - 8) : by + 58;
    const ch = stackCards ? boardH / 3 - 24 : boardH - 88;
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
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    lines.slice(0, 3).forEach((line, li) => {
      ctx.fillText(line.trim(), cx + 12, cy + 84 + li * 16);
    });
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText('🪙 Gold  ·  💎 Gem  ·  ⭐ Fame', cx + 12, cy + ch - 48);
    const btnW = Math.max(96, 44);
    const btnH = Math.max(30, 44);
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

function partEffectShort(part: ItemPart): string {
  const bits: string[] = [];
  if (part.atkMod) bits.push(`+${part.atkMod} ATK`);
  if (part.magicMod) bits.push(`+${part.magicMod} MAG`);
  return bits.join(' ') || '—';
}

function previewMagicItem(h: HudContext): MagicItem {
  const item = h.player.magicItem;
  const partSlots = [...item.partSlots];
  const gemSlots = [...item.gemSlots];
  const parts = h.inventoryParts ?? PART_POOL;
  const gems = h.inventoryGems ?? GEM_POOL;
  if (h.socketSelectedPart !== null && h.socketSelectedPart !== undefined && h.pendingSwapPartId) {
    const next = parts.find((p) => p.id === h.pendingSwapPartId);
    if (next) partSlots[h.socketSelectedPart] = next;
  }
  if (h.socketSelectedGem !== null && h.socketSelectedGem !== undefined && h.pendingSwapGemId) {
    const next = gems.find((g) => g.id === h.pendingSwapGemId);
    if (next) gemSlots[h.socketSelectedGem] = next;
  }
  return { ...item, partSlots, gemSlots };
}

function drawSocketPreviewLine(ctx: CanvasRenderingContext2D, h: HudContext, x: number, y: number): void {
  const item = h.player.magicItem;
  const preview = previewMagicItem(h);
  const dmgBefore = damageFromItem(item);
  const dmgAfter = damageFromItem(preview);
  const delta = dmgAfter - dmgBefore;
  const deltaStr = delta === 0 ? '' : ` (${delta > 0 ? '+' : ''}${delta.toFixed(0)})`;

  let swapLabel = '';
  if (h.socketSelectedGem !== null && h.socketSelectedGem !== undefined && h.pendingSwapGemId) {
    const before = item.gemSlots[h.socketSelectedGem];
    const after = (h.inventoryGems ?? GEM_POOL).find((g) => g.id === h.pendingSwapGemId);
    if (after) {
      swapLabel = `${before?.name ?? 'Empty'} → ${after.name}`;
    }
  } else if (
    h.socketSelectedPart !== null &&
    h.socketSelectedPart !== undefined &&
    h.pendingSwapPartId
  ) {
    const before = item.partSlots[h.socketSelectedPart];
    const after = (h.inventoryParts ?? PART_POOL).find((p) => p.id === h.pendingSwapPartId);
    if (after) {
      swapLabel = `${before?.name ?? 'Empty'} → ${after.name}`;
    }
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '12px "Source Serif 4", Georgia, serif';
  if (swapLabel) {
    const prefix = `Preview: ${swapLabel} | Damage: ${dmgBefore.toFixed(0)} → ${dmgAfter.toFixed(0)}`;
    ctx.fillStyle = PARCHMENT;
    ctx.fillText(prefix, x, y);
    if (delta !== 0) {
      const preW = ctx.measureText(prefix).width;
      ctx.fillStyle = delta > 0 ? '#3dd68c' : '#e76f51';
      ctx.fillText(deltaStr.trim(), x + preW + 4, y);
    }
  } else {
    ctx.fillStyle = PARCHMENT;
    ctx.fillText(`Preview — Damage: ${dmgBefore.toFixed(0)} (select a spare part or gem)`, x, y);
  }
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
  const partRowH = 52;
  p.magicItem.partSlots.forEach((part, i) => {
    const sx = leftX + 20;
    const sy = innerY + 92 + i * partRowH;
    const selected = h.socketSelectedPart === i;
    if (selected) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#e4c068';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 3, sy - 3, panelW - 44, 46);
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
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(244,232,206,0.92)';
    ctx.font = '12px "Source Serif 4", Georgia, serif';
    if (part) {
      ctx.fillText(
        truncateText(ctx, `${part.name} — ${partEffectShort(part)}`, panelW - 88),
        sx + 52,
        sy + 25,
      );
    } else {
      ctx.fillStyle = 'rgba(244,232,206,0.55)';
      ctx.fillText('Empty socket', sx + 52, sy + 25);
    }
    regions.push({ id: `select_part_slot_${i}`, x: sx, y: sy, w: 40, h: 40 });
  });

  const gemSectionY = innerY + 92 + p.magicItem.partSlots.length * partRowH + 12;
  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Gem Sockets', leftX + 20, gemSectionY);
  const gemRowH = 48;
  p.magicItem.gemSlots.forEach((gem, i) => {
    const sx = leftX + 20;
    const sy = gemSectionY + 10 + i * gemRowH;
    const selected = h.socketSelectedGem === i;
    if (selected) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#e4c068';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 3, sy - 3, panelW - 44, 42);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(sx + 2, sy, 34, 38);
    if (gem) {
      ctx.fillStyle = gem.color;
      ctx.beginPath();
      ctx.moveTo(sx + 19, sy + 5);
      ctx.lineTo(sx + 30, sy + 19);
      ctx.lineTo(sx + 19, sy + 33);
      ctx.lineTo(sx + 8, sy + 19);
      ctx.closePath();
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,232,206,0.92)';
      ctx.font = '12px "Source Serif 4", Georgia, serif';
      ctx.fillText(
        truncateText(ctx, `${gem.name} — +${gem.value} ${gem.stat.toUpperCase()}`, panelW - 88),
        sx + 52,
        sy + 22,
      );
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,232,206,0.55)';
      ctx.font = '12px "Source Serif 4", Georgia, serif';
      ctx.fillText('Empty socket', sx + 52, sy + 22);
    }
    regions.push({ id: `select_gem_slot_${i}`, x: sx + 2, y: sy, w: 34, h: 38 });
  });

  drawSocketPreviewLine(ctx, h, leftX + 20, innerY + innerH - 56);

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 18px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Spare Parts & Gems', rightX + 20, innerY + 32);
  const partCellW = 120;
  const partCellH = 72;
  parts.slice(0, 4).forEach((part, i) => {
    const gx = rightX + 20 + (i % 2) * partCellW;
    const gy = innerY + 48 + Math.floor(i / 2) * partCellH;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(gx, gy, 44, 44);
    ctx.fillStyle = '#c9a0ff';
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.fillText(part.icon, gx + 22, gy + 28);
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, part.name, partCellW - 8), gx + 22, gy + 62);
    regions.push({ id: `inv_part_${part.id}`, x: gx, y: gy, w: 44, h: 44 });
  });
  const gemGridY = innerY + 48 + 2 * partCellH + 8;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Spare gems', rightX + 20, gemGridY);
  const gemCellW = 56;
  const gemCellH = 68;
  gems.slice(0, 6).forEach((gem, i) => {
    const gx = rightX + 20 + (i % 3) * gemCellW;
    const gy = gemGridY + 14 + Math.floor(i / 3) * gemCellH;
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
    ctx.font = '9px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, gem.name, gemCellW - 8), gx + 18, gy + 54);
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

export function drawGhostDimensionOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  ctx.fillStyle = 'rgba(12, 8, 28, 0.88)';
  ctx.fillRect(0, 0, w, ht);
  const g = ctx.createRadialGradient(w / 2, ht * 0.38, 20, w / 2, ht * 0.38, Math.max(w, ht) * 0.55);
  g.addColorStop(0, 'rgba(80, 120, 220, 0.35)');
  g.addColorStop(0.5, 'rgba(60, 40, 120, 0.25)');
  g.addColorStop(1, 'rgba(10, 8, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, ht);

  const panelW = Math.min(520, w - 24);
  const panelH = Math.min(ht - 32, h.width < 520 ? ht - 48 : 420);
  const px = (w - panelW) / 2;
  const py = Math.max(12, (ht - panelH) / 2);
  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 10);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  const loss = h.ghostLoss;
  ctx.fillStyle = '#6b8fd4';
  ctx.font = 'bold 22px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Ghost Dimension', w / 2, py + 36);
  ctx.fillStyle = INK;
  ctx.font = '15px "Source Serif 4", Georgia, serif';
  const body =
    'Your party fell in the Wilds. Spectral mist coils around lost coin and chaos-touched flesh.';
  wrapCentered(ctx, body, w / 2, py + 64, panelW - 40, 18);

  let y = py + 118;
  ctx.font = 'bold 13px Cinzel, Georgia, serif';
  ctx.fillStyle = '#8b3a2a';
  ctx.fillText('Lost this run', w / 2, y);
  y += 22;
  ctx.font = '13px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  ctx.fillText(`Run loot (${loss?.runLoot ?? 0}) · ${loss?.goldLostValue ?? 0} gold`, w / 2, y);
  y += 20;
  const mutLost = loss?.chaosMutationsLost?.length
    ? loss.chaosMutationsLost.join(', ')
    : 'none (chaos mutations reset)';
  ctx.fillText(truncateText(ctx, `Chaos mutations: ${mutLost}`, panelW - 32), w / 2, y);

  y += 32;
  ctx.font = 'bold 13px Cinzel, Georgia, serif';
  ctx.fillStyle = '#2a5a6b';
  ctx.fillText('Kept forever', w / 2, y);
  y += 22;
  ctx.font = '13px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK;
  ctx.fillText('Earned XP · Unlocked skills · Inn banked gold', w / 2, y);

  const btnW = Math.min(320, panelW - 40);
  const btnH = Math.max(48, 44);
  const btnX = (w - btnW) / 2;
  const btnY = py + panelH - btnH - 20;
  drawClickableButton(
    ctx,
    btnX,
    btnY,
    btnW,
    btnH,
    'Resurrect at Abobatheosis Inn',
    'ghost_resurrect',
    'gold',
    regions,
  );
  ctx.fillStyle = INK_MUTED;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.fillText('Enter / Space', w / 2, btnY - 8);
}

export function drawRunSummaryOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const sum = h.runSummary;
  ctx.fillStyle = 'rgba(18, 12, 16, 0.82)';
  ctx.fillRect(0, 0, w, ht);

  const panelW = Math.min(480, w - 24);
  const panelH = Math.min(ht - 28, 380);
  const px = (w - panelW) / 2;
  const py = Math.max(10, (ht - panelH) / 2);
  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 10);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  ctx.fillStyle = INK;
  ctx.font = 'bold 22px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Run Summary', w / 2, py + 36);
  ctx.font = '14px "Source Serif 4", Georgia, serif';
  const rows = [
    `Run #${sum?.runNumber ?? 1}`,
    sum?.objectiveCompleted ? `Objective: ${sum.objectiveLabel} ✓` : `Objective: ${sum?.objectiveLabel ?? '—'}`,
    `Gold kept: ${sum?.goldKept ?? 0}`,
    `XP earned: ${sum?.xpEarned ?? 0}`,
    `Loot stacks: ${sum?.lootCount ?? 0}`,
  ];
  let y = py + 72;
  for (const row of rows) {
    ctx.fillStyle = INK_MUTED;
    ctx.fillText(row, w / 2, y);
    y += 26;
  }

  const btnW = Math.min(300, panelW - 40);
  const btnH = Math.max(48, 44);
  const btnX = (w - btnW) / 2;
  const btnY = py + panelH - btnH - 18;
  drawClickableButton(
    ctx,
    btnX,
    btnY,
    btnW,
    btnH,
    'Return to Abobatheosis Inn',
    'run_summary_return',
    'gold',
    regions,
  );
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.fillText('Enter / Space', w / 2, btnY - 8);
}

function wrapCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxW: number,
  lineH: number,
): void {
  const words = text.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, ly);
      line = word;
      ly += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cx, ly);
}