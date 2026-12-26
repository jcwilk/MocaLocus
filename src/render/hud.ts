import type { Character, Companion, Entity, Quest } from '../game/types.ts';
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
  prefersTouch?: boolean;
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

/** Top-right menu chip with a real touch target (≥44px). */
export function drawMenuButton(
  ctx: CanvasRenderingContext2D,
  h: { width: number; height: number },
  regions: UiRegion[],
): void {
  const pad = h.width < 520 ? 8 : 12;
  const menuW = Math.max(88, Math.min(168, h.width * 0.3));
  const menuH = 44;
  const mx = h.width - menuW - pad;
  const my = pad;
  drawWoodGoldFrame(ctx, mx, my, menuW, menuH);
  drawParchmentInset(ctx, mx, my, menuW, menuH);
  ctx.fillStyle = INK;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = h.width < 720 ? 'MENU' : 'MENU (Esc)';
  ctx.fillText(label, mx + menuW / 2, my + menuH / 2);
  regions.push(touchHitRegion('open_menu', mx, my, menuW, menuH));
}

/** Pause / game menu modal. */
export function drawGameMenuOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  saveFlash: boolean,
): void {
  const w = h.width;
  const ht = h.height;
  ctx.fillStyle = 'rgba(12, 8, 16, 0.55)';
  ctx.fillRect(0, 0, w, ht);

  const mw = Math.min(360, w - 32);
  const mh = Math.min(340, ht - 48);
  const mx = (w - mw) / 2;
  const my = (ht - mh) / 2;
  drawParchmentPanel(ctx, mx, my, mw, mh);
  ctx.fillStyle = INK;
  ctx.font = 'bold 22px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Game Menu', w / 2, my + 36);
  if (saveFlash) {
    ctx.fillStyle = '#2a6b3a';
    ctx.font = '600 13px Cinzel, Georgia, serif';
    ctx.fillText('Saved!', w / 2, my + 56);
  }

  const btnW = mw - 48;
  const btnH = 44;
  let by = my + (saveFlash ? 68 : 52);
  const items: { id: string; label: string; style?: 'gold' | 'dark' | 'danger' }[] = [
    { id: 'menu_resume', label: 'Resume' },
    { id: 'menu_character', label: 'Character Sheet' },
    { id: 'menu_save', label: 'Save Game' },
    { id: 'menu_new_hero', label: 'New Hero', style: 'danger' },
  ];
  for (const item of items) {
    drawClickableButton(ctx, mx + 24, by, btnW, btnH, item.label, item.id, item.style ?? 'gold', regions);
    by += btnH + 10;
  }
  drawClickableButton(ctx, mx + mw - 108, my + 8, 96, 44, 'Close', 'menu_close', 'dark', regions);
  regions.push({ id: 'menu_backdrop', x: 0, y: 0, w, h: ht });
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
  const membersPreview = [h.player, ...h.party.filter((c) => c.id !== 'player')].slice(0, 4);
  const gridRows = gridParty ? Math.ceil(membersPreview.length / 2) : 1;
  const partyH = gridParty
    ? gridRows <= 1
      ? 74
      : gridRows === 2
        ? 110
        : 128
    : 78;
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
    const pw = Math.min(120, partyW - 16);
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
    const barX = pausePillX + 12;
    ctx.fillRect(barX, pausePillY + 12, 4, 20);
    ctx.fillRect(barX + 10, pausePillY + 12, 4, 20);
    ctx.fillStyle = PARCHMENT;
    ctx.font = 'bold 10px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSE', barX + 22, pausePillY + ph / 2);
    regions.push(touchHitRegion('combat_pause_toggle', pausePillX, pausePillY, pw, ph));
  }

  let queueX = pbx;
  let queueY = pby + partyH + 10;
  let queueW = partyW;
  let queueH = 0;
  if (opts.showQueue) {
    const defaultQueue = h.prefersTouch
      ? 'Tap to queue your next action'
      : 'Click to queue your next action';
    const qLabel =
      h.queuedLabel ?? (h.queuedAttack ? 'Queued: Basic attack' : defaultQueue);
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

  drawMenuButton(ctx, h, regions);

  drawVersionBadge(ctx, h);

  drawHubPartyBar(ctx, h, regions, { stripBottom: pad });
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext, regions: UiRegion[]): void {
  const pad = h.width < 520 ? 8 : 12;
  const gridParty = h.width < 680;
  drawMenuButton(ctx, h, regions);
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
  const menuClearance = pad + 48;
  const rx = Math.max(pad, h.width - ribbonW - pad);
  const ry = h.width < 520 ? menuClearance : 10;
  const ribbonMaxW = h.width - pad * 2;
  const rw = Math.min(ribbonW, ribbonMaxW);
  drawWoodGoldFrame(ctx, Math.max(pad, rx), ry, rw, 50);
  const rxx = Math.max(pad, rx);
  drawParchmentInset(ctx, rxx, ry, rw, 50);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, questLine, rw - 20), rxx + 10, ry + 18);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '10px "Source Serif 4", Georgia, serif';
  ctx.fillText(subLine, rxx + 10, ry + 36);
}

/** Vertical space reserved at bottom for the party strip (modal fitting). */
export function hubPartyStripReserved(
  h: { width: number; height: number },
  memberCount = 4,
): number {
  const margin = 12;
  const gridParty = h.width < 680;
  const rows = gridParty ? Math.ceil(Math.min(memberCount, 4) / 2) : 1;
  const partyH = gridParty
    ? rows <= 1
      ? 74
      : rows === 2
        ? 110
        : 128
    : 78;
  return margin + partyH + margin;
}

export function drawQuestBoardTimber(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const bottomReserve = hubPartyStripReserved(h);
  const boardW = Math.min(860, w - 24);
  const boardH = Math.min(420, ht - 24 - bottomReserve);
  const bx = (w - boardW) / 2;
  const by = Math.max(12, (ht - bottomReserve - boardH) / 2);
  const stackCards = boardW < 520 || ht < 520;
  const headerH = 52;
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
  ctx.font = stackCards ? 'bold 22px Cinzel, Georgia, serif' : 'bold 26px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('QUEST BOARD', w / 2, by + headerH - 14);
  const closeW = 88;
  const closeH = 44;
  const closeX = bx + boardW - closeW - 12;
  const closeY = by + 10;
  drawClickableButton(ctx, closeX, closeY, closeW, closeH, 'Close', 'overlay_close', 'dark', regions);

  const cards = h.quests.slice(0, 3);
  const cardTop = by + headerH + 4;
  const cardW = stackCards ? boardW - 56 : (boardW - 80) / 3;
  const stackSlotH = stackCards ? (boardH - headerH - 16) / 3 : boardH - headerH - 24;
  cards.forEach((quest, i) => {
    const cx = stackCards ? bx + 28 : bx + 28 + i * (cardW + 12);
    const cy = stackCards ? cardTop + i * stackSlotH : cardTop;
    const ch = stackCards ? stackSlotH - 12 : boardH - headerH - 28;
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
    const rewardsY = cy + ch - 58;
    ctx.fillText('🪙 Gold  ·  💎 Gem  ·  ⭐ Fame', cx + 12, rewardsY);
    const btnW = Math.max(96, 44);
    const btnH = 44;
    const btnX = cx + (cardW - btnW) / 2;
    const btnY = cy + ch - btnH - 8;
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
  const bottomReserve = hubPartyStripReserved(h);
  const topHud = h.width < 520 ? 56 : 44;
  const maxH = h.height - bottomReserve - topHud - 16;
  const stackPanels = h.width < 640 || h.height > h.width;
  const w = Math.min(stackPanels ? h.width - 20 : 960, h.width - 20);
  const ht = Math.min(stackPanels ? maxH : 560, maxH);
  const x = (h.width - w) / 2;
  const y = Math.max(topHud + 4, (h.height - bottomReserve - ht) / 2);
  const panelW = stackPanels ? w - 24 : (w - 36) / 2;
  const leftX = x + 12;
  const rightX = stackPanels ? leftX : leftX + panelW + 12;
  const innerY = y + 12;
  const charH = stackPanels ? Math.min(ht * 0.52, 300) : ht - 24;
  const magicH = stackPanels ? ht - charH - 36 : ht - 24;
  const magicY = stackPanels ? innerY + charH + 12 : innerY;

  drawDarkOrnateFrame(ctx, leftX, innerY, panelW, charH);
  drawDarkOrnateFrame(ctx, rightX, magicY, panelW, stackPanels ? magicH : ht - 24);

  const closeY = stackPanels ? y + 6 : y + 8;
  drawClickableButton(
    ctx,
    x + w - 108,
    closeY,
    96,
    44,
    'Close',
    'character_close',
    'dark',
    regions,
  );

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
  const mutStart = innerY + 248;
  const mutRow = stackPanels ? 22 : 26;
  p.mutationIds.forEach((mid, i) => {
    const m = MUTATIONS[mid];
    if (!m) return;
    const rowY = mutStart + i * mutRow;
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
  ctx.fillText('Magic Item', rightX + 20, magicY + 32);
  ctx.font = '14px "Source Serif 4", Georgia, serif';
  ctx.fillText(p.magicItem.name, rightX + 20, magicY + 54);
  ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
  ctx.fillText(
    `Damage ${damageFromItem(p.magicItem).toFixed(0)} · ${p.magicItem.rarity}`,
    rightX + 20,
    magicY + 72,
  );

  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Part Sockets', rightX + 20, magicY + 100);
  for (let i = 0; i < p.magicItem.partSlots.length; i++) {
    const sx = rightX + 20 + i * 48;
    const sy = magicY + 108;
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
  ctx.fillText('Gem Sockets', rightX + 20, magicY + 168);
  for (let i = 0; i < p.magicItem.gemSlots.length; i++) {
    const sx = rightX + 20 + i * 40;
    const sy = magicY + 176;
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

  const magicInnerH = stackPanels ? magicH : ht - 24;
  drawClickableButton(
    ctx,
    rightX + 20,
    magicY + magicInnerH - 48,
    panelW - 40,
    44,
    'Socket Swapper',
    'open_socket_swapper',
    'gold',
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
  const bottomReserve = hubPartyStripReserved(h);
  const topHud = 48;
  const maxH = h.height - bottomReserve - topHud - 8;
  const stackPanels = h.width < 700 || h.height < 480;
  const w = Math.min(stackPanels ? h.width - 16 : 960, h.width - 16);
  const ht = Math.min(stackPanels ? maxH : 560, maxH);
  const x = (h.width - w) / 2;
  const y = Math.max(topHud, (h.height - bottomReserve - ht) / 2);
  const panelW = stackPanels ? w - 24 : (w - 36) / 2;
  const leftX = x + 12;
  const rightX = stackPanels ? leftX : leftX + panelW + 12;
  const equippedH = stackPanels ? Math.min(ht * 0.48, 260) : ht - 24;
  const spareH = stackPanels ? ht - equippedH - 16 : ht - 24;
  const innerY = y + 12;
  const spareY = stackPanels ? innerY + equippedH + 8 : innerY;
  const innerH = stackPanels ? equippedH : ht - 24;
  const p = h.player;
  const parts = h.inventoryParts ?? PART_POOL;
  const gems = h.inventoryGems ?? GEM_POOL;
  const nameMax = stackPanels ? panelW - 100 : panelW - 88;

  drawDarkOrnateFrame(ctx, leftX, innerY, panelW, innerH);
  drawDarkOrnateFrame(ctx, rightX, spareY, panelW, stackPanels ? spareH : ht - 24);

  drawClickableButton(
    ctx,
    x + w - 108,
    y + 6,
    96,
    44,
    'Close',
    'socket_close',
    'dark',
    regions,
  );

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
        truncateText(ctx, `${part.name} — ${partEffectShort(part)}`, nameMax),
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
        truncateText(ctx, `${gem.name} — +${gem.value} ${gem.stat.toUpperCase()}`, nameMax),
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
  ctx.fillText('Spare Parts & Gems', rightX + 20, spareY + 32);
  const partCellW = stackPanels ? panelW / 2 - 16 : 120;
  const partCellH = 72;
  parts.slice(0, 4).forEach((part, i) => {
    const gx = rightX + 20 + (i % 2) * partCellW;
    const gy = spareY + 48 + Math.floor(i / 2) * partCellH;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(gx, gy, 44, 44);
    ctx.fillStyle = '#c9a0ff';
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.fillText(part.icon, gx + 22, gy + 28);
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'center';
    const partLabelMax = Math.max(72, partCellW - 12);
    ctx.fillText(truncateText(ctx, part.name, partLabelMax), gx + 22, gy + 62);
    regions.push(touchHitRegion(`inv_part_${part.id}`, gx, gy, 44, 44));
  });
  const gemGridY = spareY + 48 + 2 * partCellH + 8;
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
    regions.push(touchHitRegion(`inv_gem_${gem.id}`, gx, gy, 36, 40));
  });

  const swapBarY = stackPanels ? spareY + spareH - 48 : innerY + innerH - 44;
  drawClickableButton(
    ctx,
    rightX + 20,
    swapBarY,
    stackPanels ? panelW - 40 : 110,
    44,
    'Swap In',
    'socket_swap_in',
    'bright',
    regions,
  );
  if (!stackPanels) {
    drawClickableButton(ctx, rightX + 140, swapBarY, 96, 44, 'Close', 'socket_close', 'dark', regions);
  }
}

/** Personal conflict: wide parchment beneath scene; quote left, options right (DR-120–127). */
export function drawConflictOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const bottomReserve = hubPartyStripReserved(h);
  const stackPortrait = w < 640 || ht > w;
  const panelW = Math.min(1040, w - 24);
  const panelH = stackPortrait ? Math.min(420, ht - bottomReserve - 16) : 200;
  const px = (w - panelW) / 2;
  const py = stackPortrait
    ? Math.max(56, ht - bottomReserve - panelH - 8)
    : ht - panelH - bottomReserve - 8;

  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 8);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  const leftW = stackPortrait ? panelW : panelW * 0.52;
  const textX = px + 20;
  ctx.fillStyle = INK;
  ctx.font = stackPortrait ? 'bold 16px Cinzel, Georgia, serif' : 'bold 18px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Personal Conflict — The Stolen Recipe', textX, py + 30);
  ctx.fillStyle = INK_MUTED;
  ctx.font = 'italic 14px "Source Serif 4", Georgia, serif';
  ctx.fillText('"You stole my recipe!"', textX, py + 56);
  ctx.fillText('"Prove it!" Ember snarls, flour on her apron.', textX, py + 76);
  ctx.font = '13px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK;
  const promptY = stackPortrait ? py + 96 : py + 118;
  ctx.fillText('How will you settle this?', textX, promptY);

  const opts: { id: string; text: string; key: string; fight?: boolean }[] = [
    { id: 'conflict_fight', key: '1', text: 'Fight — duel now', fight: true },
    { id: 'conflict_talk', key: '2', text: 'Talk it out (Charm 12)' },
    { id: 'conflict_mutation', key: '3', text: 'Talk (Fire-Touched)' },
    { id: 'conflict_bribe', key: '4', text: 'Bribe (50 gold)' },
    { id: 'conflict_friend', key: '5', text: 'Talk (Friend)' },
  ];
  const colX = stackPortrait ? px + 16 : px + leftW + 8;
  const btnW = stackPortrait ? panelW - 32 : panelW - leftW - 32;
  let btnY = stackPortrait ? py + 112 : py + 28;
  const btnH = 44;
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
    btnY += btnH + 8;
  }
}