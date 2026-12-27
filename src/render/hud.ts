import type { BobaBuffKind, Character, Companion, Entity, Quest, Stance } from '../game/types.ts';
import { progressTowardNext } from '../game/socialClass.ts';
import { BOBA_BUFF_LABELS } from '../game/innContent.ts';
import {
  formationSlotLabel,
  isPartyMemberKo,
  MAX_PARTY_COMPANIONS,
  partyArchetype,
} from '../game/party.ts';
import type { WildsObjectiveKind } from '../scenes/wildsScene.ts';
import { objectiveLabel } from '../scenes/wildsScene.ts';
import type { GhostDimensionLoss } from '../game/runLoop.ts';
import { MUTATIONS } from '../game/mutations.ts';
import { SPECIES } from '../game/species.ts';
import {
  BOUTIQUE_CHAOS_OFFERS,
  BOUTIQUE_PART_OFFERS,
  damageFromItem,
  GEM_POOL,
  PART_POOL,
  weaponStatLine,
  weaponStashButtonLabel,
} from '../game/items.ts';
import { PORTAL_MALL_PASS_COST } from '../game/socialClass.ts';
import {
  canAccessRegion,
  DEFAULT_REGION_ID,
  EXPEDITION_REGIONS,
  regionById,
} from '../game/regions.ts';
import { CODEX_ENTRIES } from '../game/codex.ts';
import {
  MUTATION_CLEANSE_FEE,
  MUTATION_LOCK_IN_FEE,
} from '../game/mutationBindings.ts';
import { maxHpFromStats, maxManaFromStats } from '../game/character.ts';
import type { GameAssets } from './assets.ts';
import type { Gem, ItemPart, MagicItem } from '../game/types.ts';
import {
  drawClickableButton,
  drawDisabledButton,
  MIN_TOUCH_TARGET,
  touchHitRegion,
  type UiRegion,
} from '../game/uiRegions.ts';
import { GAME_VERSION } from '../game/viewport.ts';
import { drawImageCoverInBox } from './imageFit.ts';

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
  inventoryWeapons?: MagicItem[];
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
  prefersTouch?: boolean;
  /** Hide gold ribbon + menu while full-screen modals are open. */
  hideTopHudChrome?: boolean;
  /** When set, stance buttons apply to this companion only; otherwise all AI companions. */
  stanceFocusCompanionId?: string | null;
  /** Wilds combat strip highlights active controller. */
  wildsPartyChrome?: boolean;
  healingPotions?: number;
  healCooldown?: number;
  bobaBuff?: BobaBuffKind | null;
  hubEmoteHint?: string;
  hubScene?: 'inn' | 'mall';
  innkeeperTab?: 'boba' | 'healer';
  /** True when any full-screen modal is open — hub HUD must not register taps. */
  modalOpen?: boolean;
  workshopTab?: 'sockets' | 'stash';
  workshopStashPage?: number;
}

export function modalSafeTop(_h: { width: number; height: number }): number {
  return 12;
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

function wrapHudLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) return lines;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines.length ? lines : [text];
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
  if (img) drawImageCoverInBox(ctx, img, cx - r, cy - r, r * 2, r * 2);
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

export function menuButtonRect(h: { width: number; height: number }): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const pad = h.width < 520 ? 8 : 12;
  const menuW = Math.max(88, Math.min(168, h.width * 0.3));
  const menuH = 44;
  return { x: h.width - menuW - pad, y: pad, w: menuW, h: menuH };
}

/** Top-right menu chip with a real touch target (≥44px). */
export function drawMenuButton(
  ctx: CanvasRenderingContext2D,
  h: { width: number; height: number; modalOpen?: boolean },
  regions: UiRegion[],
): void {
  if (h.modalOpen) return;
  const { x: mx, y: my, w: menuW, h: menuH } = menuButtonRect(h);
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

const HUB_LEFT_BTN_H = 36;
const HUB_LEFT_STACK_GAP = 6;

export function hubPartyButtonRect(h: { width: number; height: number }): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const pad = h.width < 520 ? 8 : 12;
  const btnW = Math.max(108, Math.min(148, h.width * 0.34));
  const btnH = 44;
  return { x: pad, y: pad + 86, w: btnW, h: btnH };
}

function hubCodexButtonRect(h: { width: number; height: number }): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const party = hubPartyButtonRect(h);
  return {
    x: party.x,
    y: party.y + party.h + HUB_LEFT_STACK_GAP,
    w: party.w,
    h: HUB_LEFT_BTN_H,
  };
}

export function hubReturnInnButtonRect(
  h: { width: number; height: number },
  hubScene: 'inn' | 'mall' = 'inn',
): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const codex = hubCodexButtonRect(h);
  const portraitNarrow = h.width < 520;
  if (hubScene === 'mall' && portraitNarrow) {
    const gap = 6;
    const halfW = Math.floor((codex.w - gap) / 2);
    return {
      x: codex.x + halfW + gap,
      y: codex.y,
      w: halfW,
      h: codex.h,
    };
  }
  return {
    x: codex.x,
    y: codex.y + codex.h + HUB_LEFT_STACK_GAP,
    w: codex.w,
    h: HUB_LEFT_BTN_H,
  };
}

function hubCodexDrawRect(
  h: { width: number; height: number },
  hubScene: 'inn' | 'mall',
): { x: number; y: number; w: number; h: number } {
  const base = hubCodexButtonRect(h);
  if (hubScene === 'mall' && h.width < 520) {
    const gap = 6;
    const halfW = Math.floor((base.w - gap) / 2);
    return { x: base.x, y: base.y, w: halfW, h: base.h };
  }
  return base;
}

function drawCodexHubButton(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const scene = h.hubScene ?? 'inn';
  const { x, y, w, h: bh } = hubCodexDrawRect(h, scene);
  drawClickableButton(ctx, x, y, w, bh, 'Codex', 'open_codex', 'dark', regions, { exactTouch: true });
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
  const closeW = 88;
  const closeH = 44;
  const closeX = mx + mw - closeW - 8;
  drawClickableButton(ctx, closeX, my + 8, closeW, closeH, 'Close', 'menu_close', 'dark', regions);
  ctx.fillStyle = INK;
  ctx.font = 'bold 22px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const titleMax = closeX - (mx + 16) - 8;
  ctx.fillText(truncateText(ctx, 'Game Menu', titleMax), mx + 16, my + 8 + closeH / 2);
  if (saveFlash) {
    ctx.fillStyle = '#2a6b3a';
    ctx.font = '600 13px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Saved!', mx + mw / 2, my + 56);
    ctx.textAlign = 'left';
  }

  const btnW = mw - 48;
  const btnH = 44;
  let by = my + (saveFlash ? 68 : 58);
  const items: { id: string; label: string; style?: 'gold' | 'dark' | 'danger' }[] = [
    { id: 'menu_resume', label: 'Resume' },
    { id: 'menu_codex', label: 'Lore Codex' },
    { id: 'menu_character', label: 'Character Sheet' },
    { id: 'menu_save', label: 'Save Game' },
    { id: 'menu_new_hero', label: 'New Hero', style: 'danger' },
  ];
  for (const item of items) {
    drawClickableButton(ctx, mx + 24, by, btnW, btnH, item.label, item.id, item.style ?? 'gold', regions);
    by += btnH + 10;
  }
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
  stanceY: number;
  stanceH: number;
};

export const COMBAT_STANCE_BAR_H = 40;

function partyStripMemberCount(party: (Companion | Character)[]): number {
  const companions = party.filter((c) => c.id !== 'player').length;
  return Math.min(4, 1 + companions);
}

function partyStripLayoutMode(
  width: number,
  height: number,
  memberCount: number,
): { useGrid: boolean; landscapeCompact: boolean } {
  const gridParty = width < 680;
  const landscapeCompact =
    isWildsLandscapeShort(width, height) && memberCount > 2;
  return { useGrid: gridParty || landscapeCompact, landscapeCompact };
}

export function measureHubPartyBarGeometry(
  h: { width: number; height: number; party: (Companion | Character)[] },
  stripBottom: number,
): Pick<HubPartyBarLayout, 'partyX' | 'partyY' | 'partyW' | 'partyH'> {
  const margin = 12;
  const memberCount = partyStripMemberCount(h.party);
  const { useGrid, landscapeCompact } = partyStripLayoutMode(
    h.width,
    h.height,
    memberCount,
  );
  const gridRows = useGrid ? 2 : 1;
  const partyH = landscapeCompact
    ? gridRows * 44 + 14
    : useGrid
      ? gridRows <= 1
        ? 74
        : gridRows === 2
          ? 110
          : 128
      : 78;
  const partyW = isWildsLandscapeShort(h.width, h.height)
    ? Math.min(340, Math.floor(h.width * 0.46))
    : Math.min(Math.max(h.width - margin * 2, 280), 920);
  const partyX = (h.width - partyW) / 2;
  const partyY = h.height - stripBottom - partyH;
  return { partyX, partyY, partyW, partyH };
}

export function drawStanceOrderBar(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  geom: Pick<HubPartyBarLayout, 'partyX' | 'partyW'>,
  y: number,
): void {
  const barH = COMBAT_STANCE_BAR_H;
  const barW = Math.min(geom.partyW, h.width - 24);
  const barX = geom.partyX;
  const companions = h.party.filter((c) => c.id !== 'player') as Companion[];
  if (!companions.length) return;

  ctx.fillStyle = PARCHMENT_HUB;
  roundRectPath(ctx, barX, y, barW, barH, 6);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const labels: { id: string; stance: Stance; text: string }[] = [
    { id: 'stance_attack', stance: 'attack', text: 'Attack' },
    { id: 'stance_defend', stance: 'defend', text: 'Defend' },
    { id: 'stance_heal', stance: 'heal', text: 'Heal' },
  ];
  const pad = 6;
  const btnGap = 6;
  const innerH = barH - 18;
  const btnW = Math.max(72, (barW - pad * 2 - btnGap * 2) / 3);
  let bx = barX + pad;
  const focus = h.stanceFocusCompanionId;
  const focusC = focus ? companions.find((c) => c.id === focus) : null;
  const activeStance = focusC?.stance ?? companions[0]?.stance ?? 'attack';

  ctx.font = '600 9px Cinzel, Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const cap =
    focusC != null ? `Orders · ${focusC.name.split(' ')[0]}` : 'Orders · all companions';
  ctx.fillText(truncateText(ctx, cap, barW - pad * 2), barX + pad, y + 10);

  const rowY = y + 14;
  for (const btn of labels) {
    const selected = btn.stance === activeStance;
    ctx.fillStyle = selected ? 'rgba(200, 155, 60, 0.35)' : 'rgba(44, 29, 20, 0.08)';
    roundRectPath(ctx, bx, rowY, btnW, innerH, 5);
    ctx.fill();
    ctx.strokeStyle = selected ? GOLD : 'rgba(90, 61, 40, 0.35)';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 12px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(btn.text, bx + btnW / 2, rowY + innerH / 2);
    regions.push(touchHitRegion(btn.id, bx, rowY, btnW, Math.max(36, innerH)));
    bx += btnW + btnGap;
  }
}

/** Shared warm parchment party strip (DR-114, DR-115, DR-129). */
function drawPauseTogglePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  paused: boolean,
  regions: UiRegion[],
): void {
  const ph = Math.max(44, h);
  const pw = Math.max(108, w);
  ctx.fillStyle = 'rgba(22, 18, 14, 0.92)';
  roundRectPath(ctx, x, y, pw, ph, 8);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#e4c068';
  const barX = x + (paused ? 16 : 12);
  ctx.fillRect(barX, y + 12, 4, ph - 24);
  ctx.fillRect(barX + (paused ? 8 : 10), y + 12, 4, ph - 24);
  ctx.fillStyle = PARCHMENT;
  ctx.font = paused ? 'bold 11px Cinzel, Georgia, serif' : 'bold 10px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(paused ? 'PAUSED' : 'PAUSE', barX + (paused ? 24 : 22), y + ph / 2);
  regions.push(touchHitRegion('combat_pause_toggle', x, y, pw, ph));
}

function drawPausedQueueBanner(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  x: number,
  y: number,
  w: number,
  regions: UiRegion[],
): number {
  const queueH = 32;
  const defaultQueue = h.prefersTouch
    ? 'Tap to queue your next action'
    : 'Click to queue your next action';
  const qLabel =
    h.queuedLabel ?? (h.queuedAttack ? 'Queued: Basic attack' : defaultQueue);
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  const queueW = Math.min(h.width - 24, Math.max(w, ctx.measureText(qLabel).width + 48));
  const queueX = x + (w - queueW) / 2;
  ctx.fillStyle = 'rgba(248, 237, 212, 0.96)';
  roundRectPath(ctx, queueX, y, queueW, queueH, 6);
  ctx.fill();
  ctx.strokeStyle = '#d4a84b';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, qLabel, queueW - 24), queueX + queueW / 2, y + queueH / 2);
  const touchH = Math.max(queueH, 44);
  const touchW = Math.min(Math.max(queueW, MIN_TOUCH_TARGET), h.width - 24);
  const touchX = Math.max(12, Math.min(queueX, h.width - 12 - touchW));
  const touchY = Math.min(y, h.height - touchH - 8);
  regions.push({
    id: 'combat_queue_action',
    x: touchX,
    y: touchY,
    w: touchW,
    h: touchH,
  });
  return queueH;
}

export function drawHubPartyBar(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  opts: {
    showPausePill?: boolean;
    showPauseControl?: boolean;
    showQueue?: boolean;
    stripBottom?: number;
    stanceBarGap?: number;
    partyOverride?: { x: number; y: number; w: number; h: number };
    skipPauseUi?: boolean;
    skipQueueUi?: boolean;
  } = {},
): HubPartyBarLayout {
  const a = h.assets;
  const margin = 12;
  const stripBottom = opts.stripBottom ?? margin;
  const membersPreview = [h.player, ...h.party.filter((c) => c.id !== 'player')].slice(0, 4);
  const { useGrid, landscapeCompact } = partyStripLayoutMode(
    h.width,
    h.height,
    membersPreview.length,
  );
  const gridParty = h.width < 680;
  const partyH =
    opts.partyOverride?.h ??
    (landscapeCompact
      ? 2 * 44 + 14
      : useGrid
        ? membersPreview.length <= 2
          ? 74
          : membersPreview.length <= 3
            ? 110
            : 128
        : 78);
  const partyW =
    opts.partyOverride?.w ?? Math.min(Math.max(h.width - margin * 2, 280), 920);
  const pbx = opts.partyOverride?.x ?? (h.width - partyW) / 2;
  const pby = opts.partyOverride?.y ?? h.height - stripBottom - partyH;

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
  const cols = useGrid ? 2 : Math.max(members.length, 1);
  const rows = useGrid ? 2 : 1;
  const slotW = contentW / cols;
  const slotH = (partyH - 16) / rows;
  const compactSlot = landscapeCompact;

  members.forEach((c, i) => {
    const col = useGrid ? i % 2 : i;
    const row = useGrid ? Math.floor(i / 2) : 0;
    const slotX = pbx + innerPadL + slotW * col;
    const slotRight = slotX + slotW - 6;
    const rowTop = pby + 8 + row * slotH;
    const cy = rowTop + slotH / 2;
    const ent = h.entities.find((e) => e.id === c.id);
    const ko = isPartyMemberKo(ent);
    if (i === h.activeIndex && h.wildsPartyChrome) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, slotX + 2, rowTop + 2, slotW - 8, slotH - 6, 5);
      ctx.stroke();
    }
    if (ko) {
      ctx.fillStyle = 'rgba(22, 18, 14, 0.45)';
      roundRectPath(ctx, slotX + 4, rowTop + 4, slotW - 10, slotH - 8, 4);
      ctx.fill();
    }
    const portraitR = compactSlot ? 14 : gridParty ? 20 : 22;
    const img =
      c.id === 'player' || c.species === 'rainbow_goblin'
        ? (a?.portraitHero ?? null)
        : (a?.portraitCompanion ?? null);
    const portraitCx = slotX + (compactSlot ? 18 : 22);
    drawPortraitCircle(ctx, img, portraitCx, cy - (compactSlot ? 1 : 2), portraitR, c.name[0] ?? '?');
    const hp = Math.round(ent?.hp ?? maxHpFromStats(c));
    const mhp = Math.round(ent?.maxHp ?? maxHpFromStats(c));
    const mana = Math.round(ent?.mana ?? maxManaFromStats(c));
    const mmana = Math.round(ent?.maxMana ?? maxManaFromStats(c));
    const textX = slotX + (compactSlot ? 36 : 50);
    const statColW = compactSlot ? 36 : 44;
    const barW = Math.max(compactSlot ? 36 : 48, slotRight - textX - statColW - 4);
    ctx.fillStyle = INK;
    ctx.font = compactSlot
      ? '600 10px Cinzel, Georgia, serif'
      : gridParty
        ? '600 11px Cinzel, Georgia, serif'
        : '600 12px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const nameY = rowTop + (compactSlot ? 14 : gridParty ? 18 : 22);
    const nameText = compactSlot ? c.name : (c.name.split(' ')[0] ?? 'Hero');
    ctx.fillText(truncateText(ctx, nameText, barW + statColW - 4), textX, nameY);
    if (i === h.activeIndex && !compactSlot) {
      ctx.fillStyle = '#7a5a20';
      ctx.font = '8px Cinzel, Georgia, serif';
      ctx.fillText(h.wildsPartyChrome ? 'CONTROLLING' : 'LEADER', textX, nameY + 14);
    } else if (i === h.activeIndex && compactSlot) {
      ctx.fillStyle = '#7a5a20';
      ctx.font = '7px Cinzel, Georgia, serif';
      ctx.fillText('CTRL', textX, nameY + 11);
    }
    if (ko) {
      ctx.fillStyle = '#6b1a1a';
      ctx.font = 'bold 9px Cinzel, Georgia, serif';
      ctx.fillText('KO', slotX + slotW - 28, rowTop + 14);
    }
    const barTop = rowTop + (compactSlot ? 26 : gridParty ? 38 : 46);
    const barH = compactSlot ? 5 : 7;
    drawStatBar(ctx, textX, barTop, barW, barH, hp / mhp, '#c0392b');
    drawStatBar(ctx, textX, barTop + (compactSlot ? 8 : 13), barW, compactSlot ? 5 : 6, mana / mmana, '#2a9d8f');
    ctx.fillStyle = INK_MUTED;
    ctx.font = '9px "Source Serif 4", Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${hp}/${mhp}`, slotRight, barTop + (compactSlot ? 5 : 6));
    ctx.fillText(`${mana}/${mmana}`, slotRight, barTop + (compactSlot ? 13 : 19));
    ctx.textAlign = 'left';
    const hitPad = landscapeCompact ? 3 : 0;
    const hitW = Math.max(36, slotW - 8 - hitPad * 2);
    const hitH = Math.max(36, slotH - 6 - hitPad * 2);
    regions.push({
      id: `party_member_${c.id}`,
      x: slotX + (slotW - hitW) / 2,
      y: rowTop + (slotH - hitH) / 2,
      w: hitW,
      h: hitH,
    });
  });

  const pauseTouchH = 44;
  const landscapeShort = isWildsLandscapeShort(h.width, h.height);
  const stackAboveParty =
    (opts.showPausePill || opts.showPauseControl ? pauseTouchH + 6 : 0) +
    (opts.stanceBarGap ?? 0);
  let pausePillX = Math.max(margin, pbx);
  let pausePillY = landscapeShort
    ? Math.max(margin + 56, pby - stackAboveParty)
    : Math.max(margin, pby - stackAboveParty);
  if (opts.skipPauseUi) {
    pausePillY = pby;
  } else if (opts.showPausePill) {
    const pw = Math.min(128, partyW - 16);
    const ph = pauseTouchH;
    pausePillX = Math.max(margin, pbx);
    pausePillY = Math.max(margin, pby - stackAboveParty);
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
    pausePillY = Math.max(margin, pby - stackAboveParty);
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
  if (opts.showQueue && !opts.skipQueueUi) {
    queueH = drawPausedQueueBanner(ctx, h, pbx, queueY, partyW, regions);
    queueW = partyW;
    queueX = pbx;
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
    stanceY: opts.stanceBarGap ? pby - opts.stanceBarGap : pby,
    stanceH: opts.stanceBarGap ? COMBAT_STANCE_BAR_H : 0,
  };
}

const BOBA_PILL_CLEARANCE = 12;

export function versionBadgeRect(
  ctx: CanvasRenderingContext2D,
  h: { width: number; height: number },
): { x: number; y: number; w: number; h: number } {
  const pad = h.width < 520 ? 8 : 12;
  ctx.font = '10px Cinzel, Georgia, serif';
  const w = ctx.measureText(GAME_VERSION).width + 14;
  const badgeH = 22;
  return { x: h.width - w - pad, y: pad + 44, w, h: badgeH };
}

export function hubBobaPillAnchorY(
  ctx: CanvasRenderingContext2D,
  h: { width: number; height: number },
): number {
  const badge = versionBadgeRect(ctx, h);
  return badge.y + badge.h + BOBA_PILL_CLEARANCE;
}

function drawVersionBadge(ctx: CanvasRenderingContext2D, h: { width: number; height: number }): void {
  const { x, y, w, h: badgeH } = versionBadgeRect(ctx, h);
  ctx.fillStyle = 'rgba(22, 18, 14, 0.82)';
  roundRectPath(ctx, x, y, w, badgeH, 6);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PARCHMENT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(GAME_VERSION, x + w / 2, y + badgeH / 2);
}

function drawHubBobaPill(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  anchorX: number,
  anchorY: number,
): void {
  if (!h.bobaBuff) return;
  const label = (BOBA_BUFF_LABELS[h.bobaBuff] ?? h.bobaBuff).toUpperCase();
  ctx.font = 'bold 10px Cinzel, Georgia, serif';
  const tw = Math.min(ctx.measureText(label).width + 18, h.width - anchorX - 12);
  const bx = h.width - tw - 14;
  const by = anchorY;
  ctx.fillStyle = 'rgba(22, 18, 14, 0.88)';
  roundRectPath(ctx, bx, by, tw, 24, 6);
  ctx.fill();
  ctx.strokeStyle = '#98e4c8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = PARCHMENT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, label, tw - 12), bx + tw / 2, by + 12);
}

export function drawInnHud(
  ctx: CanvasRenderingContext2D,
  h: HudContext & { hint: string },
  regions: UiRegion[],
): void {
  const pad = h.width < 520 ? 8 : 12;
  const hubLandscape = isWildsLandscapeShort(h.width, h.height);
  if (!h.hideTopHudChrome) {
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
    ctx.fillText(`Social: ${h.player.socialClass}`, pad + 76, pad + 44);
    const prog = progressTowardNext(h.player);
    const barX = pad + 76;
    const barY = pad + 50;
    const barW = topW - 84;
    ctx.fillStyle = 'rgba(90, 61, 40, 0.35)';
    ctx.fillRect(barX, barY, barW, 8);
    ctx.fillStyle = GOLD;
    ctx.fillRect(barX, barY, barW * prog.pct, 8);
    if (prog.need > 0) {
      ctx.fillStyle = INK_MUTED;
      ctx.font = '9px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${prog.current}/${prog.need}`, barX + barW, barY + 16);
      ctx.textAlign = 'left';
    }
    drawMenuButton(ctx, h, regions);
  }

  if (!h.hideTopHudChrome) {
    drawVersionBadge(ctx, h);
    if (h.bobaBuff) {
      drawHubBobaPill(ctx, h, pad, hubBobaPillAnchorY(ctx, h));
    }
  }

  if (!h.modalOpen) {
    drawInnPartyButton(ctx, h, regions);
    drawCodexHubButton(ctx, h, regions);
    if (h.hubScene === 'mall') {
      const ri = hubReturnInnButtonRect(h, 'mall');
      const returnLabel = h.width < 520 ? '← Inn' : '← Return Inn';
      drawClickableButton(ctx, ri.x, ri.y, ri.w, ri.h, returnLabel, 'mall_return_inn', 'dark', regions, {
        exactTouch: true,
      });
    }
    drawInnEmoteBar(ctx, h, regions, { hubLandscape });
    drawHubPartyBar(ctx, h, regions, { stripBottom: pad });
  }
}

/** Compact hub emote bar — replaces combat actions in the Inn (DR-167). */
export function drawInnEmoteBar(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  opts: { hubLandscape?: boolean } = {},
): number {
  const pad = h.width < 520 ? 8 : 12;
  const barH = 44;
  const gap = 6;
  const buttons = [
    { id: 'hub_emote_sip', label: 'Sip' },
    { id: 'hub_emote_dance', label: 'Dance' },
    { id: 'hub_emote_wave', label: 'Wave' },
    { id: 'hub_emote_peace', label: 'Check Peace' },
  ];
  const totalW = Math.min(h.width - pad * 2, opts.hubLandscape ? 360 : 420);
  const btnW = (totalW - gap * (buttons.length - 1)) / buttons.length;
  const x = (h.width - totalW) / 2;
  const partyTop = hubPartyBarTop(h);
  const y = opts.hubLandscape ? pad + 86 + 98 : partyTop - barH - 10;
  ctx.fillStyle = 'rgba(248, 237, 212, 0.94)';
  roundRectPath(ctx, x - 4, y - 6, totalW + 8, barH + 12, 8);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  buttons.forEach((b, i) => {
    drawClickableButton(ctx, x + i * (btnW + gap), y, btnW, barH, b.label, b.id, 'gold', regions);
  });
  return barH + 14;
}

function regionLockLabel(requiredClass: string): string {
  return `Needs ${requiredClass}`;
}

export function drawPortalTravelOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  opts: { mallUnlocked: boolean },
): void {
  const w = h.width;
  const ht = h.height;
  const partyTop = hubPartyBarTop(h, h.party.length + 1);
  const landscapeCompact = ht < 520;
  const shortLandscape = landscapeCompact && w > ht;
  const portraitNarrow = !landscapeCompact && w < 520;
  const innerPad = 16;
  const gridGap = shortLandscape ? 6 : 8;
  let cellH = shortLandscape ? 38 : landscapeCompact ? 48 : 44;
  const footerH = 44;
  const regionGridCols = shortLandscape ? 3 : landscapeCompact || (portraitNarrow && EXPEDITION_REGIONS.length > 4) ? 2 : 1;
  const regionGridRows = Math.ceil(EXPEDITION_REGIONS.length / regionGridCols);
  const useRegionGrid =
    landscapeCompact || (portraitNarrow && EXPEDITION_REGIONS.length > 4);
  let headerBlock = shortLandscape ? 72 : landscapeCompact ? 84 : useRegionGrid ? 98 : 108;
  const footerBlock = landscapeCompact ? footerH + 6 : footerH * 2 + 12;
  const portraitExtra = portraitNarrow ? 32 : 0;
  const maxPh = partyTop - 14;
  let gridH =
    regionGridRows * cellH + Math.max(0, regionGridRows - 1) * gridGap + (shortLandscape ? 0 : regionGridRows * 10);
  let ph = Math.min(headerBlock + gridH + footerBlock + 16 + portraitExtra, maxPh);
  while (ph >= maxPh - 1 && cellH > 30) {
    cellH -= 2;
    gridH =
      regionGridRows * cellH + Math.max(0, regionGridRows - 1) * gridGap + (shortLandscape ? 0 : regionGridRows * 10);
    ph = Math.min(headerBlock + gridH + footerBlock + 16 + portraitExtra, maxPh);
  }
  if (shortLandscape && ph > maxPh - 2) {
    headerBlock = 66;
    ph = Math.min(headerBlock + gridH + footerBlock + 12, maxPh);
  }
  const pw = Math.min(landscapeCompact ? w - 20 : 480, w - 24);
  const px = (w - pw) / 2;
  const py = Math.max(6, Math.min(10, partyTop - ph - 8));
  const closeW = 96;
  const closeH = 38;
  const closeX = px + pw - closeW - 10;
  const titleLeft = px + 14;
  const titleMaxW = closeX - titleLeft - 8;
  ctx.fillStyle = 'rgba(12, 8, 16, 0.45)';
  ctx.fillRect(0, 0, w, ht);
  drawParchmentPanel(ctx, px, py, pw, ph);
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('PORTAL ARCHWAY', titleLeft, py + 28);
  ctx.font = '11px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  const activeId = h.player.activeRegionId ?? DEFAULT_REGION_ID;
  const active = regionById(activeId);
  ctx.fillText(
    truncateText(
      ctx,
      `Region: ${active?.name ?? 'Sunlit Outskirts'} · ×${active?.rewardMultiplier.toFixed(2) ?? '1.00'} loot`,
      titleMaxW,
    ),
    titleLeft,
    py + 48,
  );
  drawClickableButton(ctx, closeX, py + 8, closeW, closeH, 'Close', 'overlay_close', 'dark', regions);
  let ry = py + (landscapeCompact ? 58 : 70);
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.fillText('Walled Regions', w / 2, ry);
  ry += landscapeCompact ? 12 : 16;
  const innerX = px + innerPad;
  const innerW = pw - innerPad * 2;
  if (useRegionGrid) {
    const colW = (innerW - gridGap * (regionGridCols - 1)) / regionGridCols;
    const subTagH = shortLandscape ? 0 : 10;
    EXPEDITION_REGIONS.forEach((region, idx) => {
      const col = idx % regionGridCols;
      const row = Math.floor(idx / regionGridCols);
      const cx = innerX + col * (colW + gridGap);
      const cy = ry + row * (cellH + subTagH);
      const unlocked = canAccessRegion(h.player, region.id);
      const selected = region.id === activeId;
      const shortName = region.name.split(' ')[0] ?? region.name;
      const label = selected ? `✓ ${shortName}` : unlocked ? shortName : `🔒 ${shortName}`;
      const btnH = cellH - (shortLandscape ? 10 : 14);
      if (unlocked) {
        drawClickableButton(
          ctx,
          cx,
          cy,
          colW,
          btnH,
          truncateText(ctx, label, colW - 12),
          `region_select_${region.id}`,
          selected ? 'bright' : 'gold',
          regions,
        );
      } else {
        drawDisabledButton(ctx, cx, cy, colW, btnH, truncateText(ctx, label, colW - 10));
      }
      ctx.font = '9px "Source Serif 4", Georgia, serif';
      ctx.fillStyle = INK_MUTED;
      ctx.textAlign = 'center';
      const sub = unlocked
        ? `×${region.rewardMultiplier.toFixed(2)}`
        : regionLockLabel(region.requiredClass);
      if (shortLandscape) {
        ctx.font = '8px "Source Serif 4", Georgia, serif';
        ctx.fillStyle = INK_MUTED;
        ctx.fillText(truncateText(ctx, sub, colW - 8), cx + colW / 2, cy + btnH - 4);
      } else {
        ctx.fillText(sub, cx + colW / 2, cy + btnH + 10);
      }
      ctx.fillStyle = INK;
    });
    ry += regionGridRows * (cellH + subTagH) + (regionGridRows - 1) * gridGap + 4;
    const halfW = (innerW - gridGap) / 2;
    const footerCompact = landscapeCompact;
    if (footerCompact) {
      drawClickableButton(ctx, innerX, ry, halfW, footerH, 'Enter Wilds', 'portal_travel_wilds', 'gold', regions);
      if (opts.mallUnlocked) {
        drawClickableButton(
          ctx,
          innerX + halfW + gridGap,
          ry,
          halfW,
          footerH,
          'Portal Mall',
          'portal_travel_mall',
          'dark',
          regions,
        );
      } else {
        drawDisabledButton(ctx, innerX + halfW + gridGap, ry, halfW, footerH, 'Mall locked');
      }
    } else {
      drawClickableButton(ctx, innerX, ry, innerW, footerH, 'Enter the Wilds', 'portal_travel_wilds', 'gold', regions);
      ry += footerH + 6;
      if (opts.mallUnlocked) {
        drawClickableButton(
          ctx,
          innerX,
          ry,
          innerW,
          footerH - 4,
          'Portal Mall (upscale hub)',
          'portal_travel_mall',
          'dark',
          regions,
        );
      } else {
        drawDisabledButton(ctx, innerX, ry, innerW, footerH - 4, 'Portal Mall — need Apprentice rank');
      }
    }
  } else {
    const rowH = cellH;
    for (const region of EXPEDITION_REGIONS) {
      const unlocked = canAccessRegion(h.player, region.id);
      const selected = region.id === activeId;
      const label = selected ? `✓ ${region.name}` : unlocked ? region.name : `🔒 ${region.name}`;
      const sub = unlocked
        ? `${region.rankTitle} · ×${region.rewardMultiplier.toFixed(2)}`
        : regionLockLabel(region.requiredClass);
      if (unlocked) {
        drawClickableButton(
          ctx,
          innerX,
          ry,
          innerW,
          rowH - 10,
          truncateText(ctx, label, innerW - 24),
          `region_select_${region.id}`,
          selected ? 'bright' : 'gold',
          regions,
        );
      } else {
        drawDisabledButton(ctx, innerX, ry, innerW, rowH - 10, truncateText(ctx, label, innerW - 20));
      }
      ctx.font = '9px "Source Serif 4", Georgia, serif';
      ctx.fillStyle = INK_MUTED;
      ctx.textAlign = 'center';
      ctx.fillText(sub, w / 2, ry + rowH - 14);
      ctx.fillStyle = INK;
      ry += rowH;
    }
    ry += 6;
    drawClickableButton(ctx, innerX, ry, innerW, footerH, 'Enter the Wilds', 'portal_travel_wilds', 'gold', regions);
    ry += footerH + 6;
    if (opts.mallUnlocked) {
      drawClickableButton(
        ctx,
        innerX,
        ry,
        innerW,
        footerH - 4,
        'Portal Mall (upscale hub)',
        'portal_travel_mall',
        'dark',
        regions,
      );
    } else {
      drawDisabledButton(ctx, innerX, ry, innerW, footerH - 4, 'Portal Mall — need Apprentice rank');
    }
  }
}

export function drawInnkeeperOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  rumorLine: string,
): void {
  const w = h.width;
  const viewH = h.height;
  const partyTop = hubPartyBarTop(h, h.party.length + 1);
  const shortView = viewH < 520;
  const narrowWidth = w < 520;
  const portraitTall = !shortView && narrowWidth;
  const tab = h.innkeeperTab ?? 'boba';
  regions.push({ id: 'menu_backdrop', x: 0, y: 0, w, h: viewH });
  ctx.fillStyle = 'rgba(12, 8, 16, 0.52)';
  ctx.fillRect(0, 0, w, viewH);
  const pw = Math.min(shortView ? w - 16 : 480, w - 24);
  const phCap = shortView
    ? 340
    : portraitTall
      ? 436
      : 380;
  const ph = Math.min(phCap, partyTop - 14);
  const px = (w - pw) / 2;
  const py = Math.max(6, partyTop - ph - 8);
  drawParchmentPanel(ctx, px, py, pw, ph);
  const closeW = 88;
  const closeH = shortView ? 36 : 40;
  const closeX = px + pw - closeW - 10;
  const titleLeft = px + 14;
  const titleMaxW = closeX - titleLeft - 8;
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(truncateText(ctx, 'INNKEEPER COUNTER', titleMaxW), titleLeft, py + 28);
  drawClickableButton(ctx, closeX, py + 8, closeW, closeH, 'Close', 'overlay_close', 'dark', regions);

  const semiIds = h.player.mutationIds.filter(
    (id) => h.player.mutationBindings?.[id] === 'semi' || h.player.mutationBindings?.[id] === 'locked',
  );
  const semiActive = semiIds.filter((id) => h.player.mutationBindings?.[id] === 'semi').length;
  const tabY = py + 8 + closeH + 5;
  const tabH = shortView ? 34 : 38;
  const tabGap = 8;
  const tabW = (pw - 32 - tabGap) / 2;
  const tabX = px + 16;
  drawClickableButton(
    ctx,
    tabX,
    tabY,
    tabW,
    tabH,
    'Boba & Pass',
    'innkeeper_tab_boba',
    tab === 'boba' ? 'bright' : 'dark',
    regions,
  );
  const healerLabel = semiActive > 0 ? `Mutation Healer (${semiActive})` : 'Mutation Healer';
  drawClickableButton(
    ctx,
    tabX + tabW + tabGap,
    tabY,
    tabW,
    tabH,
    truncateText(ctx, healerLabel, tabW - 10),
    'innkeeper_tab_healer',
    tab === 'healer' ? 'bright' : 'dark',
    regions,
  );

  const contentTop = tabY + tabH + 10;
  const contentBottom = py + ph - 12;
  const btnH = shortView ? 34 : 38;
  const rowStep = shortView ? 38 : 44;
  const innerX = px + 16;
  const innerW = pw - 32;
  const colGap = 8;
  const colW = (innerW - colGap) / 2;
  let by = contentTop;

  if (tab === 'boba') {
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK_MUTED;
    ctx.textAlign = 'center';
    const rumorMaxW = innerW;
    const rumorLines = wrapHudLines(ctx, rumorLine, rumorMaxW, shortView ? 2 : 3);
    rumorLines.forEach((ln, i) => ctx.fillText(ln, px + pw / 2, by + 14 + i * 15));
    by += rumorLines.length * 15 + (shortView ? 10 : 14);
    ctx.fillStyle = INK;
    ctx.font = 'bold 11px Cinzel, Georgia, serif';
    ctx.fillText('Boba Buff (next expedition)', px + pw / 2, by);
    by += shortView ? 12 : 14;
    const passLabel = `Portal Mall Pass (${PORTAL_MALL_PASS_COST}g)`;
    const showMallPassBtn = !h.player.portalMallPass;
    const useBobaGrid = shortView || narrowWidth;
    if (useBobaGrid) {
      const labels: { text: string; id: string; style: 'gold' | 'dark' }[] = [
        { text: narrowWidth && shortView ? 'Taro +25 HP' : 'Taro Shield +25 HP', id: 'boba_taro', style: 'gold' },
        {
          text: narrowWidth && shortView ? 'Matcha +Mana' : 'Matcha Flow +Mana',
          id: 'boba_matcha',
          style: 'dark',
        },
        {
          text: narrowWidth && shortView ? 'Mango +Speed' : 'Mango Dash +Speed',
          id: 'boba_mango',
          style: 'dark',
        },
        { text: 'Next rumor', id: 'innkeeper_rumor', style: 'dark' },
      ];
      for (let i = 0; i < labels.length; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const btn = labels[i]!;
        const y = by + row * rowStep;
        drawClickableButton(
          ctx,
          innerX + col * (colW + colGap),
          y,
          colW,
          btnH,
          btn.text,
          btn.id,
          btn.style,
          regions,
        );
      }
      const passY = by + 2 * rowStep;
      if (showMallPassBtn) {
        drawClickableButton(ctx, innerX, passY, innerW, btnH, passLabel, 'buy_mall_pass', 'gold', regions);
      }
    } else {
      const bobaRows = [
        { text: 'Taro Shield +25 HP', id: 'boba_taro', style: 'gold' as const },
        { text: 'Matcha Flow +Mana Regen', id: 'boba_matcha', style: 'dark' as const },
        { text: 'Mango Dash +Move Speed', id: 'boba_mango', style: 'dark' as const },
        { text: 'Next rumor', id: 'innkeeper_rumor', style: 'dark' as const },
      ];
      for (const row of bobaRows) {
        drawClickableButton(ctx, innerX, by, innerW, btnH, row.text, row.id, row.style, regions);
        by += rowStep;
      }
      if (showMallPassBtn) {
        drawClickableButton(ctx, innerX, by, innerW, btnH, passLabel, 'buy_mall_pass', 'gold', regions);
      }
    }
  } else {
    ctx.fillStyle = INK_MUTED;
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.textAlign = 'center';
    if (!semiIds.length) {
      ctx.fillText('No semi-permanent mutations yet.', px + pw / 2, by + 20);
      ctx.fillText('Try Mall chaos gear or Wilds shrines.', px + pw / 2, by + 38);
    }
    for (const mid of semiIds.slice(0, shortView ? 2 : 3)) {
      const m = MUTATIONS[mid];
      const locked = h.player.mutationBindings?.[mid] === 'locked';
      const line = m ? `${m.name}${locked ? ' (Locked)' : ''}` : mid;
      ctx.font = '10px "Source Serif 4", Georgia, serif';
      ctx.fillStyle = INK;
      ctx.fillText(truncateText(ctx, line, innerW), px + pw / 2, by + 12);
      by += 22;
      if (!locked && by + btnH <= contentBottom) {
        drawClickableButton(
          ctx,
          innerX,
          by,
          colW,
          btnH,
          `Cleanse (${MUTATION_CLEANSE_FEE}g)`,
          `mutation_cleanse_${mid}`,
          'dark',
          regions,
        );
        drawClickableButton(
          ctx,
          innerX + colW + colGap,
          by,
          colW,
          btnH,
          `Lock In (${MUTATION_LOCK_IN_FEE}g)`,
          `mutation_lock_${mid}`,
          'gold',
          regions,
        );
        by += btnH + 8;
      } else if (locked) {
        by += 4;
      }
      if (by > contentBottom - btnH) break;
    }
  }
}

export function drawCodexOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const viewH = h.height;
  const partyTop = hubPartyBarTop(h, h.party.length + 1);
  const compact = viewH <= 420 || w < 520;
  regions.push({ id: 'menu_backdrop', x: 0, y: 0, w, h: viewH });
  ctx.fillStyle = 'rgba(12, 8, 16, 0.52)';
  ctx.fillRect(0, 0, w, viewH);
  const pw = Math.min(compact ? w - 16 : 520, w - 20);
  const ph = Math.min(partyTop - 14, compact ? viewH - 80 : 480);
  const px = (w - pw) / 2;
  const py = Math.max(8, Math.min(12, partyTop - ph - 8));
  drawParchmentPanel(ctx, px, py, pw, ph);
  drawClickableButton(ctx, px + pw - 98, py + 8, 88, 40, 'Close', 'overlay_close', 'dark', regions);
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Lore Codex', px + 14, py + 28);
  const unlocked = h.player.codexUnlocked ?? [];
  ctx.font = '11px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  ctx.fillText(`${unlocked.length} entries unlocked`, px + 14, py + 46);
  let ey = py + 58;
  const bodyFont = compact ? '10px "Source Serif 4", Georgia, serif' : '11px "Source Serif 4", Georgia, serif';
  const lineH = compact ? 13 : 14;
  const scrollBottom = py + ph - 10;
  if (!unlocked.length) {
    ctx.textAlign = 'center';
    ctx.fillText('Hear Innkeeper rumors or inspect world relics.', px + pw / 2, ey + 24);
    return;
  }
  for (const id of unlocked) {
    const entry = CODEX_ENTRIES[id];
    if (!entry) continue;
    ctx.font = bodyFont;
    const bodyLines = wrapHudLines(ctx, entry.body, pw - 44, 24);
    const cardH = 26 + bodyLines.length * lineH + 14;
    if (ey + cardH > scrollBottom) break;
    ctx.fillStyle = 'rgba(248, 237, 212, 0.55)';
    roundRectPath(ctx, px + 12, ey, pw - 24, cardH, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 155, 60, 0.45)';
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 12px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(truncateText(ctx, entry.title, pw - 40), px + 20, ey + 18);
    ctx.font = bodyFont;
    ctx.fillStyle = INK_MUTED;
    bodyLines.forEach((ln, i) => ctx.fillText(ln, px + 20, ey + 34 + i * lineH));
    ey += cardH + 8;
  }
}

export function drawMallBoutiqueOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const viewH = h.height;
  const partyTop = hubPartyBarTop(h, h.party.length + 1);
  const compactModal = viewH <= 420;
  regions.push({ id: 'menu_backdrop', x: 0, y: 0, w, h: viewH });
  ctx.fillStyle = 'rgba(12, 8, 16, 0.52)';
  ctx.fillRect(0, 0, w, viewH);
  const pw = Math.min(compactModal ? w - 16 : 500, w - 20);
  const btnH = compactModal ? 36 : 40;
  const rowStep = compactModal ? 42 : 48;
  const offerCount =
    BOUTIQUE_PART_OFFERS.length + BOUTIQUE_CHAOS_OFFERS.length + 2;
  const ph = Math.min(
    12 + 44 + 52 + offerCount * rowStep + 12,
    partyTop - 12,
  );
  const px = (w - pw) / 2;
  const py = Math.max(6, Math.min(10, partyTop - ph - 6));
  drawParchmentPanel(ctx, px, py, pw, ph);
  const closeW = 88;
  const closeX = px + pw - closeW - 10;
  const titleLeft = px + 14;
  const titleMaxW = closeX - titleLeft - 8;
  ctx.fillStyle = INK;
  ctx.font = 'bold 15px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, 'RARE / EPIC BOUTIQUE', titleMaxW), titleLeft, py + 30);
  drawClickableButton(ctx, closeX, py + 8, closeW, 40, 'Close', 'overlay_close', 'dark', regions);
  ctx.font = '11px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  ctx.textAlign = 'center';
  ctx.fillText('Socket parts & chaos trinkets — gold prices', px + pw / 2, py + 52);
  let by = py + 64;
  const innerX = px + 14;
  const innerW = pw - 28;
  const colGap = 8;
  const colW = (innerW - colGap) / 2;
  const allOffers = [
    ...BOUTIQUE_PART_OFFERS.map((offer) => ({
      label: `${offer.part.name} (${offer.gold}g)`,
      id: `buy_boutique_part_${offer.part.id}`,
      style: 'gold' as const,
    })),
    ...BOUTIQUE_CHAOS_OFFERS.map((offer) => ({
      label: `${offer.label} (${offer.gold}g)`,
      id: `buy_boutique_chaos_${offer.id}`,
      style: 'dark' as const,
    })),
  ];
  if (compactModal) {
    for (let i = 0; i < allOffers.length; i++) {
      const offer = allOffers[i]!;
      const col = i % 2;
      const row = Math.floor(i / 2);
      drawClickableButton(
        ctx,
        innerX + col * (colW + colGap),
        by + row * rowStep,
        colW,
        btnH,
        truncateText(ctx, offer.label, colW - 12),
        offer.id,
        offer.style,
        regions,
        { exactTouch: true },
      );
    }
    const footerRow = Math.ceil(allOffers.length / 2);
    by += footerRow * rowStep;
    drawClickableButton(
      ctx,
      innerX,
      by,
      colW,
      btnH,
      'Socket bench',
      'open_socket_swapper',
      'gold',
      regions,
      { exactTouch: true },
    );
    drawClickableButton(
      ctx,
      innerX + colW + colGap,
      by,
      colW,
      btnH,
      'Return Inn',
      'mall_return_inn',
      'dark',
      regions,
      { exactTouch: true },
    );
    return;
  }
  for (const offer of allOffers) {
    drawClickableButton(
      ctx,
      innerX,
      by,
      innerW,
      btnH,
      truncateText(ctx, offer.label, innerW - 12),
      offer.id,
      offer.style,
      regions,
    );
    by += rowStep;
  }
  drawClickableButton(ctx, innerX, by, innerW, btnH, 'Open socket bench', 'open_socket_swapper', 'gold', regions);
  by += rowStep;
  drawClickableButton(
    ctx,
    innerX,
    by,
    innerW,
    btnH,
    'Start Mall expedition',
    'mall_start_expedition',
    'dark',
    regions,
  );
}

export function drawInnPartyButton(
  ctx: CanvasRenderingContext2D,
  h: { width: number; height: number },
  regions: UiRegion[],
): void {
  const { x, y, w: btnW, h: btnH } = hubPartyButtonRect(h);
  drawWoodGoldFrame(ctx, x, y, btnW, btnH);
  drawParchmentInset(ctx, x, y, btnW, btnH);
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Party', x + btnW / 2, y + btnH / 2 - 5);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '9px "Source Serif 4", Georgia, serif';
  ctx.fillText('Companions', x + btnW / 2, y + btnH / 2 + 9);
  regions.push(touchHitRegion('open_party_roster', x, y, btnW, btnH));
}

export function isWildsLandscapeShort(width: number, height: number): boolean {
  return width > height && height <= 420;
}

function combatActionButtons(h: HudContext, compactLabels: boolean): {
  id: string;
  text: string;
  disabled?: boolean;
}[] {
  const potLabel = compactLabels
    ? `Pot ${h.healingPotions ?? 0}`
    : `Heal / Pot (${h.healingPotions ?? 0})`;
  const healCd = (h.healCooldown ?? 0) > 0;
  const dashHidden = h.paused;
  const base: { id: string; text: string; disabled?: boolean }[] = [
    { id: 'combat_basic', text: compactLabels ? 'Basic' : 'Basic' },
    { id: 'combat_shield', text: compactLabels ? 'Shield' : 'Shield' },
    { id: 'combat_heal', text: healCd ? 'Heal…' : 'Heal', disabled: healCd },
    ...(dashHidden
      ? []
      : [{ id: 'combat_dash', text: 'Dash' as const }]),
    {
      id: 'combat_potion',
      text: potLabel,
      disabled: (h.healingPotions ?? 0) <= 0,
    },
    { id: 'combat_skill', text: 'Skill' },
  ];
  if (!compactLabels && h.width >= 520) {
    return [
      { id: 'combat_basic', text: 'Basic' },
      { id: 'combat_skill', text: 'Skill' },
      { id: 'combat_shield', text: 'Shield / Int' },
      { id: 'combat_heal', text: healCd ? 'Heal…' : 'Heal', disabled: healCd },
      { id: 'combat_potion', text: potLabel, disabled: (h.healingPotions ?? 0) <= 0 },
      ...(dashHidden ? [] : [{ id: 'combat_dash', text: 'Dash' }]),
    ];
  }
  return base;
}

/** Thumb-friendly combat actions at explicit anchor (DR-153, Round-2 stack). */
function drawCombatActionBarAt(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  box: { x: number; y: number; w: number },
  landscapeShort: boolean,
): number {
  const gap = 6;
  const btnH = 44;
  if (landscapeShort) {
    const cols = 2;
    const rows = 3;
    const btnW = Math.min(88, Math.floor((box.w - gap) / cols));
    const buttons = combatActionButtons(h, true);
    buttons.forEach((btn, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const bx = box.x + col * (btnW + gap);
      const by = box.y + row * (btnH + gap);
      if (btn.disabled) drawDisabledButton(ctx, bx, by, btnW, btnH, btn.text);
      else drawClickableButton(ctx, bx, by, btnW, btnH, btn.text, btn.id, 'gold', regions);
    });
    return rows * btnH + gap * (rows - 1);
  }
  const cols = h.width < 520 ? 3 : 6;
  const rows = cols < 6 ? 2 : 1;
  const btnW = Math.min(118, (box.w - gap * (cols - 1)) / cols);
  const buttons = combatActionButtons(h, cols < 6);
  const barH = rows * btnH + gap * (rows - 1);
  buttons.forEach((btn, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const bx = box.x + col * (btnW + gap);
    const by = box.y + row * (btnH + gap);
    if (btn.disabled) drawDisabledButton(ctx, bx, by, btnW, btnH, btn.text);
    else drawClickableButton(ctx, bx, by, btnW, btnH, btn.text, btn.id, 'gold', regions);
  });
  return barH;
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext, regions: UiRegion[]): void {
  if (h.hideCombatChrome) return;
  const pad = h.width < 520 ? 8 : 12;
  const landscapeShort = isWildsLandscapeShort(h.width, h.height);
  const aiCompanions = h.party.filter((c) => c.id !== 'player').length > 0;

  if (!h.hideTopHudChrome) {
    drawMenuButton(ctx, h, regions);
    drawVersionBadge(ctx, h);
    if (h.bobaBuff) {
      drawHubBobaPill(ctx, h, pad, hubBobaPillAnchorY(ctx, h));
    }
  }

  const menu = h.hideTopHudChrome ? null : menuButtonRect(h);
  const badge = !h.hideTopHudChrome ? versionBadgeRect(ctx, h) : null;

  const objKind = h.wildsObjectiveKind;
  const objectivePrefix = h.wildsObjectiveDone ? '✓ ' : '';
  const mins = Math.floor(h.runTimer / 60);
  const secs = Math.floor(h.runTimer % 60)
    .toString()
    .padStart(2, '0');
  const runNo = h.wildsRunNumber ?? 1;
  const subLine = `Run ${runNo} · ${mins}:${secs} · Loot ${h.runLoot}`;
  const seedLine =
    !landscapeShort && h.wildsSeed !== undefined
      ? `Seed ${(h.wildsSeed & 0xffff).toString(16).padStart(4, '0')}`
      : '';

  let rxx = pad;
  let ry = pad + 8;
  if (!landscapeShort && menu && badge) {
    const headerBottom = Math.max(menu.y + menu.h, badge.y + badge.h);
    ry = headerBottom + 8;
  } else if (landscapeShort) {
    ry = pad + 6;
  }
  let rw = h.width - pad * 2;
  if (landscapeShort && menu) {
    const gap = 10;
    rw = Math.max(180, Math.min(menu.x - pad - gap, h.width * (landscapeShort && h.height <= 380 ? 0.36 : 0.44)));
  }

  const innerW = rw - 20;
  ctx.font = '11px Cinzel, Georgia, serif';
  let objectiveLines: string[] = [];
  if (objKind) {
    objectiveLines = wrapHudLines(
      ctx,
      `${objectivePrefix}${objectiveLabel(objKind)}`,
      innerW,
      landscapeShort ? 1 : 2,
    );
  } else {
    const q = h.quests.find((qu) => qu.active);
    const questLine = q ? `Quest: ${q.title}` : 'Quest: —';
    objectiveLines = [truncateText(ctx, questLine, innerW)];
  }

  ctx.font = landscapeShort ? '9px "Source Serif 4", Georgia, serif' : '10px "Source Serif 4", Georgia, serif';
  const contentH = landscapeShort
    ? 10 + objectiveLines.length * 13 + 14 + 8
    : 10 + objectiveLines.length * 14 + 16 + 12 + (seedLine ? 14 : 0) + 10;
  const ribbonH = Math.max(landscapeShort ? 46 : 56, contentH);
  const objectiveBottom = ry + ribbonH;

  const STACK_GAP = 6;
  const PAUSE_H = 44;
  const QUEUE_H = 32;
  const partyMeasure = measureHubPartyBarGeometry(
    { width: h.width, height: h.height, party: h.party },
    pad,
  );
  const actionPortraitW = Math.min(h.width - pad * 2, 920);
  const actionLandscapeRows = 3;
  const actionLandscapeH = actionLandscapeRows * 44 + STACK_GAP * 2;
  const actionPortraitRows = h.width < 520 ? 2 : 1;
  const actionPortraitH = actionPortraitRows * 44 + (actionPortraitRows > 1 ? STACK_GAP : 0);

  if (!h.conflictOverlayOpen) {
    if (landscapeShort) {
      const leftW = Math.min(300, Math.floor(h.width * (h.height <= 380 ? 0.38 : 0.44)));
      const actionLeft = pad + leftW + 8;
      const actionW = h.width - actionLeft - pad;
      let bottom = h.height - pad;
      const partyH = partyMeasure.partyH;
      const partyY = bottom - partyH;
      const stanceH = aiCompanions ? COMBAT_STANCE_BAR_H : 0;
      const stanceY = aiCompanions ? partyY - STACK_GAP - stanceH - 8 : partyY;
      const actionY = h.height - pad - actionLandscapeH;
      const pauseY = actionY - STACK_GAP - PAUSE_H - (h.height <= 380 ? 6 : 0);
      const pauseX = actionLeft;
      const partyLayout = drawHubPartyBar(ctx, h, regions, {
        partyOverride: { x: pad, y: partyY, w: leftW, h: partyH },
        skipPauseUi: true,
        skipQueueUi: true,
      });
      if (aiCompanions) {
        drawStanceOrderBar(ctx, h, regions, { partyX: pad, partyW: leftW }, stanceY);
      }
      drawCombatActionBarAt(
        ctx,
        h,
        regions,
        { x: actionLeft, y: actionY, w: actionW },
        true,
      );
      drawPauseTogglePill(
        ctx,
        pauseX,
        pauseY,
        Math.min(120, actionW),
        PAUSE_H,
        h.paused,
        regions,
      );
      if (h.paused) {
        const qW = Math.min(Math.min(200, actionW), h.width - pad * 2);
        const queueTouchH = 44;
        const queueGap = 4;
        const l780Lift = h.height <= 420 ? 14 : 0;
        const qY =
          h.height <= 420
            ? pauseY - queueTouchH - queueGap - l780Lift
            : objectiveBottom + 6;
        const qX = h.height <= 420 ? pauseX : (h.width - Math.min(h.width - pad * 2, 420)) / 2;
        drawPausedQueueBanner(
          ctx,
          h,
          qX,
          qY,
          h.height <= 420 ? qW : Math.min(h.width - pad * 2, 420),
          regions,
        );
      }
      void partyLayout;
    } else {
      let cursor = h.height - pad;
      if (h.paused) {
        cursor -= QUEUE_H;
        const qW = Math.min(h.width - pad * 2, partyMeasure.partyW);
        const qX = (h.width - qW) / 2;
        drawPausedQueueBanner(ctx, h, qX, cursor, qW, regions);
        cursor -= STACK_GAP;
      }
      const partyH = partyMeasure.partyH;
      const partyY = cursor - partyH;
      cursor = partyY - STACK_GAP;
      let stanceY = partyY;
      if (aiCompanions) {
        stanceY = cursor - COMBAT_STANCE_BAR_H;
        cursor = stanceY - STACK_GAP;
      }
      const actionH = actionPortraitH;
      const actionY = cursor - actionH;
      cursor = actionY - STACK_GAP;
      const pauseY = cursor - PAUSE_H;
      const partyW = partyMeasure.partyW;
      const partyX = (h.width - partyW) / 2;
      const layout = drawHubPartyBar(ctx, h, regions, {
        partyOverride: { x: partyX, y: partyY, w: partyW, h: partyH },
        skipPauseUi: true,
        skipQueueUi: true,
      });
      if (aiCompanions) {
        drawStanceOrderBar(ctx, h, regions, layout, stanceY);
      }
      const actionX = (h.width - actionPortraitW) / 2;
      drawCombatActionBarAt(
        ctx,
        h,
        regions,
        { x: actionX, y: actionY, w: actionPortraitW },
        false,
      );
      drawPauseTogglePill(
        ctx,
        partyX,
        pauseY,
        Math.min(128, partyW - 16),
        PAUSE_H,
        h.paused,
        regions,
      );
    }
  }

  drawWoodGoldFrame(ctx, rxx, ry, rw, ribbonH);
  drawParchmentInset(ctx, rxx, ry, rw, ribbonH);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = landscapeShort ? '10px Cinzel, Georgia, serif' : '11px Cinzel, Georgia, serif';
  let textY = ry + (landscapeShort ? 16 : 18);
  for (const line of objectiveLines) {
    ctx.fillText(line, rxx + 10, textY);
    textY += landscapeShort ? 13 : 14;
  }
  ctx.fillStyle = INK_MUTED;
  ctx.font = landscapeShort ? '9px "Source Serif 4", Georgia, serif' : '10px "Source Serif 4", Georgia, serif';
  if (landscapeShort) {
    ctx.fillText(truncateText(ctx, subLine, innerW), rxx + 10, ry + ribbonH - 10);
  } else {
    ctx.fillText(subLine, rxx + 10, textY + 4);
    if (seedLine) {
      ctx.globalAlpha = 0.72;
      ctx.fillText(seedLine, rxx + 10, textY + 18);
      ctx.globalAlpha = 1;
    }
  }
  regions.push({ id: 'wilds_objective_ribbon', x: rxx, y: ry, w: rw, h: ribbonH });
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

/** Y coordinate of the top edge of the bottom party strip. */
export function hubPartyBarTop(h: { width: number; height: number }, memberCount = 4): number {
  return h.height - hubPartyStripReserved(h, memberCount);
}

function drawQuestCard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  quest: Quest,
  index: number,
  regions: UiRegion[],
): void {
  drawParchmentInset(ctx, cx, cy, cw, ch);
  const hook =
    quest.description ||
    (quest.kind === 'exploration'
      ? 'Chart the luminous clearings beyond the portal.'
      : 'Settle a kitchen feud before it boils over.');
  const pad = 10;
  const btnH = 44;
  let row = cy + pad + 14;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px Cinzel, Georgia, serif';
  ctx.fillText(truncateText(ctx, quest.title, cw - pad * 2), cx + pad, row);
  row += 20;
  ctx.font = '10px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  ctx.fillText('🪙 Gold · 💎 Gem · ⭐ Fame', cx + pad, row);
  row += 16;
  ctx.font = '11px "Source Serif 4", Georgia, serif';
  const maxLines = ch > 120 ? 3 : 2;
  const lines = hook.match(/.{1,38}(\s|$)/g) ?? [hook];
  for (const line of lines.slice(0, maxLines)) {
    ctx.fillText(line.trim(), cx + pad, row);
    row += 13;
  }
  const btnY = cy + ch - btnH - pad;
  const btnW = Math.min(cw - pad * 2, Math.max(88, cw - 24));
  const btnX = cx + (cw - btnW) / 2;
  if (quest.active) {
    ctx.fillStyle = INK_MUTED;
    ctx.textAlign = 'center';
    ctx.font = '12px Cinzel, Georgia, serif';
    ctx.fillText('Active', cx + cw / 2, btnY + 26);
  } else {
    drawClickableButton(ctx, btnX, btnY, btnW, btnH, 'Accept', `quest_accept_${index}`, 'gold', regions);
  }
}

export function drawQuestBoardTimber(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const partyTop = hubPartyBarTop(h);
  const boardW = Math.min(860, w - 24);
  const by = 10;
  const boardH = Math.max(100, partyTop - 10 - by);
  const bx = (w - boardW) / 2;
  const landscape = ht < 500;
  const stackCards = !landscape && boardW < 520;
  const headerH = 54;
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
  const closeW = 88;
  const closeH = 44;
  const closeX = bx + boardW - closeW - 12;
  const closeY = by + 8;
  drawClickableButton(ctx, closeX, closeY, closeW, closeH, 'Close', 'overlay_close', 'dark', regions);
  const bandY = by + 8;
  const bandH = 38;
  ctx.fillStyle = PARCHMENT;
  roundRectPath(ctx, bx + 12, bandY, boardW - 24, bandH, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 155, 60, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = landscape ? 'bold 17px Cinzel, Georgia, serif' : 'bold 20px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const region = regionById(h.player.activeRegionId ?? DEFAULT_REGION_ID);
  const boardTitle = region ? `QUEST BOARD — ${region.name}` : 'QUEST BOARD';
  ctx.fillText(truncateText(ctx, boardTitle, boardW - 140), bx + 22, bandY + bandH / 2);
  if (region) {
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK_MUTED;
    ctx.textAlign = 'right';
    ctx.fillText(`×${region.rewardMultiplier.toFixed(2)} rewards`, bx + boardW - 22, bandY + bandH / 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = landscape ? 'bold 17px Cinzel, Georgia, serif' : 'bold 20px Cinzel, Georgia, serif';
  }

  const cards = h.quests.slice(0, 3);
  const cardTop = by + headerH;
  const cardH = by + boardH - 8 - cardTop;
  const gap = 8;
  if (landscape || !stackCards) {
    const cardW = (boardW - 32 - gap * 2) / 3;
    cards.forEach((quest, i) => {
      const cx = bx + 16 + i * (cardW + gap);
      drawQuestCard(ctx, cx, cardTop, cardW, cardH, quest, i, regions);
    });
  } else {
    const slotH = (cardH - gap * 2) / 3;
    cards.forEach((quest, i) => {
      const cy = cardTop + i * (slotH + gap);
      drawQuestCard(ctx, bx + 16, cy, boardW - 32, slotH, quest, i, regions);
    });
  }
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
  const partyTop = hubPartyBarTop(h);
  const landscape = h.height < 500;
  const stackPanels = !landscape && (h.width < 640 || h.height > h.width);
  const top = modalSafeTop(h);
  const bottom = partyTop - 10;
  const availH = bottom - top;
  const w = Math.min(landscape ? h.width - 16 : stackPanels ? h.width - 20 : 960, h.width - 16);
  const ht = availH;
  const x = (h.width - w) / 2;
  const y = top;
  const panelW = landscape || stackPanels ? (w - 36) / 2 : (w - 36) / 2;
  const leftX = x + 12;
  const rightX = stackPanels ? leftX : leftX + panelW + 12;
  const innerY = y + 8;
  const frameH = ht - 16;
  const charH = stackPanels ? Math.min(frameH * 0.58, frameH - 120) : frameH;
  const magicH = stackPanels ? frameH - charH - 10 : frameH;
  const magicY = stackPanels ? innerY + charH + 8 : innerY;

  drawDarkOrnateFrame(ctx, leftX, innerY, landscape || stackPanels ? panelW : panelW, charH);
  drawDarkOrnateFrame(
    ctx,
    rightX,
    stackPanels ? magicY : innerY,
    panelW,
    stackPanels ? magicH : frameH,
  );

  drawClickableButton(ctx, x + w - 108, y + 4, 96, 44, 'Close', 'character_close', 'dark', regions);

  const p = h.player;
  const a = h.assets;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PARCHMENT;
  const closeLeft = x + w - 108;
  const portraitR = landscape ? 22 : 36;
  let portraitCx = leftX + 16 + portraitR;
  let portraitCy = innerY + (landscape ? 62 : 76);
  const nameX = portraitCx + portraitR + 12;
  const nameColW = closeLeft - nameX - 12;
  let statStartY = innerY + (landscape ? 96 : 118);
  if (stackPanels && !landscape) {
    const eyebrowY = innerY + 22;
    const nameY = eyebrowY + 18;
    const speciesY = nameY + 20;
    ctx.font = 'bold 10px Cinzel, Georgia, serif';
    ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
    ctx.fillText('CHARACTER', leftX + 16, eyebrowY);
    ctx.fillStyle = PARCHMENT;
    ctx.font = '17px "Source Serif 4", Georgia, serif';
    ctx.fillText(truncateText(ctx, p.name, closeLeft - leftX - 28), leftX + 16, nameY);
    ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
    ctx.font = '11px Cinzel, Georgia, serif';
    ctx.fillText(p.species.replace(/_/g, ' '), leftX + 16, speciesY);
    portraitCy = speciesY + 10 + portraitR;
    portraitCx = leftX + 16 + portraitR;
    drawPortraitCircle(ctx, a?.portraitHero ?? null, portraitCx, portraitCy, portraitR, 'H');
    statStartY = portraitCy + portraitR + 20;
  } else {
    ctx.font = landscape ? 'bold 16px Cinzel, Georgia, serif' : 'bold 22px Cinzel, Georgia, serif';
    ctx.fillText('Character', leftX + 16, innerY + 26);
    drawPortraitCircle(ctx, a?.portraitHero ?? null, portraitCx, portraitCy, portraitR, 'H');
    ctx.font = landscape ? '13px "Source Serif 4", Georgia, serif' : '16px "Source Serif 4", Georgia, serif';
    ctx.fillText(truncateText(ctx, p.name, nameColW), nameX, innerY + (landscape ? 46 : 62));
    ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
    ctx.font = '11px Cinzel, Georgia, serif';
    ctx.fillText(p.species.replace(/_/g, ' '), nameX, innerY + (landscape ? 62 : 80));
  }

  const socProg = progressTowardNext(p);
  ctx.fillStyle = 'rgba(244, 232, 206, 0.85)';
  ctx.font = '11px Cinzel, Georgia, serif';
  const socY = stackPanels && !landscape ? statStartY - 18 : innerY + (landscape ? 94 : 100);
  ctx.fillText(`Social rank: ${p.socialClass}`, leftX + 16, socY);
  const sBarW = panelW - 32;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(leftX + 16, socY + 6, sBarW, 7);
  ctx.fillStyle = GOLD;
  ctx.fillRect(leftX + 16, socY + 6, sBarW * socProg.pct, 7);

  const stats: [string, number][] = [
    ['HP', maxHpFromStats(p)],
    ['MP', maxManaFromStats(p)],
    ['STR', p.stats.strength],
    ['MAG', p.stats.magic],
    ['CHA', p.stats.charm],
  ];
  const statRowH = landscape ? 15 : 20;
  if (landscape) {
    ctx.fillStyle = 'rgba(244, 232, 206, 0.85)';
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillText(`HP: ${Math.round(stats[0]![1])}  MP: ${Math.round(stats[1]![1])}`, nameX, innerY + 78);
    stats.slice(2).forEach(([label, val], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = leftX + 16 + col * (panelW / 2);
      const sy = statStartY + row * statRowH;
      ctx.fillStyle = 'rgba(244, 232, 206, 0.7)';
      ctx.fillText(`${label}: ${Math.round(val)}`, sx, sy);
    });
  } else {
    stats.forEach(([label, val], i) => {
      ctx.fillStyle = 'rgba(244, 232, 206, 0.7)';
      ctx.font = '12px "Source Serif 4", Georgia, serif';
      ctx.fillText(`${label}:`, leftX + 16, statStartY + i * statRowH);
      ctx.fillStyle = PARCHMENT;
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(val)), leftX + panelW - 16, statStartY + i * statRowH);
      ctx.textAlign = 'left';
    });
  }

  const mutHeadingY = statStartY + (landscape ? 42 : stats.length * statRowH + 14);
  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  ctx.fillText('Chaos Mutations', leftX + 16, mutHeadingY);
  const mutStart = mutHeadingY + 24;
  const mutRow = landscape ? 18 : 24;
  const maxMutations = landscape ? 5 : p.mutationIds.length;
  p.mutationIds.slice(0, maxMutations).forEach((mid, i) => {
    const m = MUTATIONS[mid];
    if (!m) return;
    const rowY = mutStart + i * mutRow;
    ctx.fillStyle = mutationIconColor(mid);
    ctx.beginPath();
    ctx.arc(leftX + 24, rowY, landscape ? 6 : 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.fillStyle = PARCHMENT;
    ctx.font = landscape ? '10px "Source Serif 4", Georgia, serif' : '11px "Source Serif 4", Georgia, serif';
    const bind = h.player.mutationBindings?.[mid];
    const suffix = bind === 'locked' ? ' ◆' : bind === 'semi' ? ' ~' : '';
    ctx.fillText(truncateText(ctx, `${m.name}${suffix}`, panelW - 48), leftX + 38, rowY + 4);
  });
  const semiNote = h.player.mutationIds.some((id) => h.player.mutationBindings?.[id] === 'semi');
  if (semiNote && !landscape) {
    ctx.fillStyle = 'rgba(244, 232, 206, 0.65)';
    ctx.font = '9px "Source Serif 4", Georgia, serif';
    ctx.fillText('~ semi-permanent · ◆ locked · visit Innkeeper healer', leftX + 16, mutStart + maxMutations * mutRow + 6);
  }

  const magicPanelY = stackPanels ? magicY : innerY;
  const magicPanelH = stackPanels ? magicH : frameH;
  ctx.fillStyle = PARCHMENT;
  ctx.font = landscape ? 'bold 13px Cinzel, Georgia, serif' : 'bold 15px Cinzel, Georgia, serif';
  ctx.fillText('Magic Item', rightX + 16, magicPanelY + 26);
  ctx.font = '12px "Source Serif 4", Georgia, serif';
  ctx.fillText(truncateText(ctx, p.magicItem.name, panelW - 32), rightX + 16, magicPanelY + 44);
  const dmgLineY = magicPanelY + 58;
  ctx.fillStyle = 'rgba(244, 232, 206, 0.75)';
  ctx.fillText(
    `Dmg ${damageFromItem(p.magicItem).toFixed(0)} · ${p.magicItem.rarity}`,
    rightX + 16,
    dmgLineY,
  );

  let sockY = dmgLineY + (stackPanels ? 16 : 10);
  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.fillText('Parts', rightX + 16, sockY);
  sockY += stackPanels ? 10 : 8;
  const partSize = landscape ? 32 : stackPanels ? 36 : 40;
  for (let i = 0; i < p.magicItem.partSlots.length; i++) {
    const sx = rightX + 16 + i * (partSize + 6);
    const sy = sockY;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(sx, sy, partSize, partSize);
    const part = p.magicItem.partSlots[i];
    if (part) {
      ctx.fillStyle = '#b366ff';
      ctx.font = '16px serif';
      ctx.textAlign = 'center';
      ctx.fillText(part.icon, sx + partSize / 2, sy + partSize / 2 + 6);
    }
  }
  sockY += partSize + (stackPanels ? 10 : 12);
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.fillText('Gems', rightX + 16, sockY);
  sockY += stackPanels ? 10 : 8;
  const gemSize = landscape ? 30 : 34;
  for (let i = 0; i < p.magicItem.gemSlots.length; i++) {
    const sx = rightX + 16 + i * (gemSize + 6);
    const sy = sockY;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(sx, sy, gemSize, gemSize);
    const gem = p.magicItem.gemSlots[i];
    if (gem) {
      ctx.fillStyle = gem.color;
      const cx = sx + gemSize / 2;
      const cy = sy + gemSize / 2;
      ctx.beginPath();
      ctx.moveTo(cx, sy + 4);
      ctx.lineTo(sx + gemSize - 4, cy);
      ctx.lineTo(cx, sy + gemSize - 4);
      ctx.lineTo(sx + 4, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
  sockY += gemSize + (stackPanels ? 4 : 10);
  drawClickableButton(
    ctx,
    rightX + 16,
    stackPanels ? magicPanelY + magicPanelH - 48 : Math.min(sockY, magicPanelY + magicPanelH - 48),
    panelW - 32,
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

type WorkshopSocketSection = 'full' | 'equippedHeader' | 'parts' | 'gems';

function drawEquippedSocketsColumn(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  leftX: number,
  topY: number,
  colW: number,
  bottomY: number,
  compact: boolean,
  landscapeBench = false,
  section: WorkshopSocketSection = 'full',
): number {
  const p = h.player;
  const nameMax = colW - (landscapeBench ? 52 : 68);
  const rowH = landscapeBench ? 26 : compact ? 38 : 46;
  const icon = landscapeBench ? 24 : compact ? 32 : 40;
  let y = topY;
  const drawHeader = section === 'full' || section === 'equippedHeader';
  const drawParts = section === 'full' || section === 'parts';
  const drawGems = section === 'full' || section === 'gems';

  if (drawHeader) {
    ctx.fillStyle = PARCHMENT;
    ctx.font =
      landscapeBench ? 'bold 12px Cinzel, Georgia, serif' : compact ? 'bold 14px Cinzel, Georgia, serif' : 'bold 18px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Equipped', leftX, y);
    y += landscapeBench ? 14 : compact ? 16 : 20;
    ctx.font = landscapeBench ? '10px "Source Serif 4", Georgia, serif' : '12px "Source Serif 4", Georgia, serif';
    ctx.fillText(truncateText(ctx, p.magicItem.name, colW - 8), leftX, y);
    y += landscapeBench ? 12 : compact ? 14 : 16;
    ctx.font = landscapeBench ? '8px "Source Serif 4", Georgia, serif' : '10px "Source Serif 4", Georgia, serif';
    ctx.fillText(truncateText(ctx, weaponStatLine(p.magicItem), colW - 4), leftX, y);
    y += landscapeBench ? 10 : compact ? 16 : 18;
    if (section === 'equippedHeader') return y;
  }

  if (drawParts) {
  ctx.font = 'bold 10px Cinzel, Georgia, serif';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText('Part sockets', leftX, y);
  y += landscapeBench ? 10 : 14;
  for (let i = 0; i < p.magicItem.partSlots.length; i++) {
    if (y + rowH > bottomY - 8) break;
    const part = p.magicItem.partSlots[i];
    const sy = y;
    if (h.socketSelectedPart === i) {
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#e4c068';
      ctx.strokeRect(leftX - 2, sy - 2, colW - 4, icon + 4);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(leftX, sy, icon, icon);
    if (part) {
      ctx.font = '16px serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#c9a0ff';
      ctx.fillText(part.icon, leftX + icon / 2, sy + icon / 2 + 5);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(244,232,206,0.92)';
    ctx.font =
      landscapeBench ? '9px "Source Serif 4", Georgia, serif' : compact ? '10px "Source Serif 4", Georgia, serif' : '12px "Source Serif 4", Georgia, serif';
    ctx.fillText(
      truncateText(ctx, part ? `${part.name} — ${partEffectShort(part)}` : 'Empty', nameMax),
      leftX + icon + 6,
      sy + icon / 2 + (landscapeBench ? 3 : 4),
    );
    if (part && colW > 140) {
      const ux = leftX + colW - (landscapeBench ? 44 : 52);
      drawClickableButton(
        ctx,
        ux,
        sy,
        landscapeBench ? 40 : 48,
        landscapeBench ? 22 : 26,
        'Out',
        `unsocket_part_${i}`,
        'dark',
        regions,
        { exactTouch: true },
      );
    }
    regions.push({ id: `select_part_slot_${i}`, x: leftX, y: sy, w: icon, h: icon });
    y += rowH;
  }
  y += landscapeBench ? 2 : 4;
  }
  if (drawGems) {
  ctx.font = 'bold 10px Cinzel, Georgia, serif';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText('Gem sockets', leftX, y);
  y += landscapeBench ? 4 : 6;
  for (let i = 0; i < p.magicItem.gemSlots.length; i++) {
    if (y + rowH > bottomY - 8) break;
    const gem = p.magicItem.gemSlots[i];
    const sy = y;
    if (h.socketSelectedGem === i) {
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#e4c068';
      ctx.strokeRect(leftX - 2, sy - 2, colW - 4, icon + 2);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(leftX, sy, icon, icon - 2);
    if (gem) {
      ctx.fillStyle = gem.color;
      const cx = leftX + icon / 2;
      ctx.beginPath();
      ctx.moveTo(cx, sy + 3);
      ctx.lineTo(leftX + icon - 3, sy + icon / 2);
      ctx.lineTo(cx, sy + icon - 5);
      ctx.lineTo(leftX + 3, sy + icon / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(244,232,206,0.92)';
      ctx.font =
        landscapeBench ? '9px "Source Serif 4", Georgia, serif' : compact ? '10px "Source Serif 4", Georgia, serif' : '12px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        truncateText(ctx, `${gem.name} — +${gem.value} ${gem.stat.toUpperCase()}`, nameMax),
        leftX + icon + 6,
        sy + icon / 2,
      );
      if (colW > 140) {
        const ux = leftX + colW - (landscapeBench ? 44 : 52);
        drawClickableButton(
          ctx,
          ux,
          sy,
          landscapeBench ? 40 : 48,
          landscapeBench ? 22 : 26,
          'Out',
          `unsocket_gem_${i}`,
          'dark',
          regions,
          { exactTouch: true },
        );
      }
    }
    regions.push({ id: `select_gem_slot_${i}`, x: leftX, y: sy, w: icon, h: icon });
    y += rowH;
  }
  }
  if (section === 'full' && bottomY - y > (landscapeBench ? 18 : 28)) {
    drawSocketPreviewLine(ctx, h, leftX, bottomY - (landscapeBench ? 14 : compact ? 20 : 26));
  }
  return y;
}

function drawSpareGemIcon(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  size: number,
  color: string,
): void {
  ctx.strokeStyle = GOLD;
  ctx.strokeRect(gx, gy, size, size);
  ctx.fillStyle = color;
  const cx = gx + size / 2;
  const pad = Math.max(3, Math.floor(size * 0.12));
  ctx.beginPath();
  ctx.moveTo(cx, gy + pad);
  ctx.lineTo(gx + size - pad, gy + size / 2);
  ctx.lineTo(cx, gy + size - pad);
  ctx.lineTo(gx + pad, gy + size / 2);
  ctx.closePath();
  ctx.fill();
}

type WorkshopStashSection = 'all' | 'weapons' | 'spares';

function drawSpareInventoryColumn(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
  rightX: number,
  topY: number,
  colW: number,
  bottomY: number,
  compact: boolean,
  landscape: boolean,
  stashSection: WorkshopStashSection = 'all',
): void {
  const parts = h.inventoryParts ?? PART_POOL;
  const gems = h.inventoryGems ?? GEM_POOL;
  const weapons = h.inventoryWeapons ?? [];
  let y = topY;
  ctx.fillStyle = PARCHMENT;
  ctx.textAlign = 'left';

  const swapReserve = landscape ? 46 : compact ? 50 : 52;
  const contentBottom = bottomY - swapReserve;
  const showWeapons = stashSection === 'all' || stashSection === 'weapons';
  const showSpares = stashSection === 'all' || stashSection === 'spares';

  if (showWeapons && weapons.length > 0) {
    ctx.font = landscape ? 'bold 11px Cinzel, Georgia, serif' : 'bold 12px Cinzel, Georgia, serif';
    ctx.fillText('Weapon stash', rightX, y);
    y += landscape ? 12 : 16;
    const btnH = landscape && stashSection === 'weapons' ? 26 : landscape ? 28 : 32;
    const maxWeapons =
      landscape && stashSection === 'weapons'
        ? Math.min(weapons.length, 4)
        : landscape
          ? 2
          : 3;
    weapons.slice(0, maxWeapons).forEach((w, i) => {
      drawClickableButton(
        ctx,
        rightX,
        y + i * (btnH + 6),
        colW,
        btnH,
        truncateText(ctx, weaponStashButtonLabel(w), colW - 10),
        `equip_weapon_${w.id}`,
        'gold',
        regions,
        { exactTouch: true },
      );
    });
    y += weapons.slice(0, maxWeapons).length * (btnH + 5) + 6;
  } else if (showWeapons) {
    ctx.font = landscape ? 'bold 11px Cinzel, Georgia, serif' : 'bold 12px Cinzel, Georgia, serif';
    ctx.fillText('Weapon stash', rightX, y);
    y += landscape ? 14 : 18;
    ctx.font = '10px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = 'rgba(244,232,206,0.75)';
    ctx.fillText('(empty)', rightX, y);
    y += 20;
  }

  if (!showSpares) return;

  const stashPage = h.workshopStashPage ?? 0;
  const partsPerPage = landscape ? 4 : compact ? 4 : 4;
  const gemsPerPage = landscape ? 5 : compact ? 4 : 6;
  const partPages = Math.max(1, Math.ceil(parts.length / partsPerPage));
  const gemPages = Math.max(1, Math.ceil(gems.length / gemsPerPage));
  const maxPages = Math.max(partPages, gemPages);
  const page = Math.min(stashPage, maxPages - 1);
  const partsSlice = parts.slice(page * partsPerPage, page * partsPerPage + partsPerPage);
  const gemsSlice = gems.slice(page * gemsPerPage, page * gemsPerPage + gemsPerPage);

  if (landscape) {
    ctx.font = 'bold 11px Cinzel, Georgia, serif';
    ctx.fillText('Spare parts', rightX, y);
    y += 14;
    const partBox = 26;
    const partGap = Math.max(3, Math.floor((colW - partBox * 4) / 5));
    partsSlice.forEach((part, i) => {
      const gx = rightX + partGap + i * (partBox + partGap);
      const gy = y;
      if (gy + partBox > contentBottom) return;
      ctx.strokeStyle = GOLD;
      ctx.strokeRect(gx, gy, partBox, partBox);
      ctx.fillStyle = '#c9a0ff';
      ctx.font = '12px serif';
      ctx.textAlign = 'center';
      ctx.fillText(part.icon, gx + partBox / 2, gy + partBox / 2 + 3);
      regions.push(touchHitRegion(`inv_part_${part.id}`, gx, gy, partBox, partBox));
    });
    y += 34;
    ctx.textAlign = 'left';
    ctx.font = 'bold 9px Cinzel, Georgia, serif';
    ctx.fillText('Spare gems', rightX, y);
    y += 11;
    const gemIcon = 24;
    const gemGap = Math.max(2, Math.floor((colW - gemIcon * 5) / 6));
    gemsSlice.forEach((gem, i) => {
      const gx = rightX + gemGap + i * (gemIcon + gemGap);
      const gy = y;
      if (gy + gemIcon > contentBottom) return;
      drawSpareGemIcon(ctx, gx, gy, gemIcon, gem.color);
      regions.push(touchHitRegion(`inv_gem_${gem.id}`, gx, gy, gemIcon, gemIcon));
    });
    if (maxPages > 1) {
      const pgY = contentBottom - 28;
      drawClickableButton(ctx, rightX, pgY, 56, 26, '◀', 'workshop_stash_prev', 'dark', regions, {
        exactTouch: true,
      });
      ctx.fillStyle = PARCHMENT;
      ctx.font = '9px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${page + 1}/${maxPages}`, rightX + colW / 2, pgY + 17);
      drawClickableButton(
        ctx,
        rightX + colW - 56,
        pgY,
        56,
        26,
        '▶',
        'workshop_stash_next',
        'dark',
        regions,
        { exactTouch: true },
      );
    }
    drawClickableButton(
      ctx,
      rightX,
      bottomY - 42,
      Math.min(colW, 140),
      38,
      'Swap In',
      'socket_swap_in',
      'bright',
      regions,
      { exactTouch: true },
    );
    return;
  }

  ctx.font = compact ? 'bold 12px Cinzel, Georgia, serif' : 'bold 16px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = PARCHMENT;
  const spareHeadingX = compact && !landscape ? rightX + 2 : rightX;
  ctx.fillText('Spare Parts & Gems', spareHeadingX, y);
  y += compact ? 18 : 24;
  const cell = compact ? 34 : 40;
  const cellStep = cell + (compact ? 16 : 22);
  const cols = 2;
  const gridGap = 10;
  const tileW = Math.floor((colW - gridGap) / cols);
  partsSlice.forEach((part, i) => {
    const gx = rightX + (i % cols) * (tileW + gridGap);
    const gy = y + Math.floor(i / cols) * cellStep;
    if (gy + cell > contentBottom - 60) return;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(gx, gy, cell, cell);
    ctx.fillStyle = '#c9a0ff';
    ctx.font = '14px serif';
    ctx.textAlign = 'center';
    ctx.fillText(part.icon, gx + cell / 2, gy + cell / 2 + 4);
    ctx.font = '8px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = PARCHMENT;
    ctx.fillText(truncateText(ctx, part.name, tileW - 4), gx + cell / 2, gy + cell + 12);
    regions.push(touchHitRegion(`inv_part_${part.id}`, gx, gy, cell, cell));
  });
  y += 2 * cellStep + (compact ? 6 : 8);
  ctx.textAlign = 'left';
  ctx.font = 'bold 10px Cinzel, Georgia, serif';
  ctx.fillText('Spare gems', rightX, y);
  y += compact ? 12 : 14;
  const gemIcon = compact ? 30 : 34;
  const gemCellH = compact ? 40 : 48;
  const gemGap = 8;
  const gemCols = 2;
  const slotW = Math.floor((colW - gemGap * (gemCols - 1)) / gemCols);
  gemsSlice.forEach((gem, i) => {
    const slotX = rightX + (i % gemCols) * (slotW + gemGap);
    const slotY = y + Math.floor(i / gemCols) * gemCellH;
    if (slotY + gemCellH > contentBottom - 36) return;
    const iconX = slotX + Math.floor((slotW - gemIcon) / 2);
    drawSpareGemIcon(ctx, iconX, slotY, gemIcon, gem.color);
    ctx.font = '7px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, gem.name, slotW), slotX + slotW / 2, slotY + gemIcon + 10);
    regions.push(touchHitRegion(`inv_gem_${gem.id}`, iconX, slotY, gemIcon, gemIcon));
  });
  if (maxPages > 1) {
    const pgY = bottomY - swapReserve - 30;
    drawClickableButton(ctx, rightX, pgY, 52, 28, '◀ Prev', 'workshop_stash_prev', 'dark', regions, {
      exactTouch: true,
    });
    ctx.fillStyle = PARCHMENT;
    ctx.font = '9px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Page ${page + 1} / ${maxPages}`, rightX + colW / 2, pgY + 18);
    drawClickableButton(
      ctx,
      rightX + colW - 52,
      pgY,
      52,
      28,
      'Next ▶',
      'workshop_stash_next',
      'dark',
      regions,
      { exactTouch: true },
    );
  }
  drawClickableButton(
    ctx,
    rightX,
    bottomY - swapReserve + 2,
    Math.min(colW, 160),
    42,
    'Swap In',
    'socket_swap_in',
    'bright',
    regions,
    { exactTouch: true },
  );
}

export function drawPickupToast(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  timer: number,
): void {
  const alpha = Math.min(1, timer / 0.35);
  const padX = 14;
  ctx.font = 'bold 12px Cinzel, Georgia, serif';
  const tw = Math.min(width - 40, ctx.measureText(text).width + padX * 2);
  const th = 38;
  const x = (width - tw) / 2;
  const y = height - Math.min(160, height * 0.22);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(20, 12, 28, 0.88)';
  ctx.strokeStyle = '#e4c068';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, tw, th, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8edd4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, text, tw - padX * 2), x + tw / 2, y + th / 2);
  ctx.restore();
}

export function drawSocketSwapper(
  ctx: CanvasRenderingContext2D,
  h: HudContext,
  regions: UiRegion[],
): void {
  const partyTop = hubPartyBarTop(h);
  const landscape = h.height < 500;
  const stack = !landscape && h.width < 700;
  const useWorkshopTabs = landscape;
  const innerPad = 16;
  const top = useWorkshopTabs ? 10 : 8;
  const bottom = useWorkshopTabs ? h.height - 10 : partyTop - 8;
  const w = Math.min(landscape ? h.width - 10 : 960, h.width - 10);
  const x = (h.width - w) / 2;
  const titleRowH = useWorkshopTabs ? 42 : 38;
  const tabRowH = useWorkshopTabs ? 34 : 0;
  const tabGapBelowTitle = useWorkshopTabs ? 6 : 0;
  const contentGapBelowTabs = useWorkshopTabs ? 8 : 0;
  const frameTop = top + titleRowH + tabGapBelowTitle + tabRowH + contentGapBelowTabs;
  const frameBottom = bottom - 4;
  const colGap = 12;
  const innerW = w - innerPad * 2;
  const colW = stack ? innerW : (innerW - colGap) / 2;
  const leftX = x + innerPad;
  const rightX = stack ? leftX : leftX + colW + colGap;
  const tab = h.workshopTab ?? 'sockets';
  const tabsTop = top + titleRowH + tabGapBelowTitle;

  ctx.fillStyle = 'rgba(12, 8, 16, 0.58)';
  ctx.fillRect(0, 0, h.width, h.height);
  regions.push(touchHitRegion('menu_backdrop', 0, 0, h.width, h.height));
  drawDarkOrnateFrame(ctx, x + 6, top, w - 12, bottom - top);
  drawClickableButton(ctx, x + w - 100, top + 4, 92, 36, 'Close', 'socket_close', 'dark', regions);
  ctx.fillStyle = PARCHMENT;
  ctx.font = landscape ? 'bold 13px Cinzel, Georgia, serif' : 'bold 17px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Gear & Socket Workshop', x + innerPad, top + 26);

  if (useWorkshopTabs) {
    const tabBtnW = (w - innerPad * 2 - 8) / 2;
    drawClickableButton(
      ctx,
      x + innerPad,
      tabsTop,
      tabBtnW,
      tabRowH,
      'Sockets',
      'workshop_tab_sockets',
      tab === 'sockets' ? 'bright' : 'dark',
      regions,
      { exactTouch: true },
    );
    drawClickableButton(
      ctx,
      x + innerPad + tabBtnW + 8,
      tabsTop,
      tabBtnW,
      tabRowH,
      'Stash / Swap',
      'workshop_tab_stash',
      tab === 'stash' ? 'bright' : 'dark',
      regions,
      { exactTouch: true },
    );
  }

  const previewReserve = useWorkshopTabs ? 18 : 0;
  const bodyBottom = frameBottom - previewReserve;

  if (stack) {
    const portraitEquipTop = frameTop + 10;
    const equipBottom = portraitEquipTop + Math.floor((frameBottom - portraitEquipTop) * 0.47);
    drawEquippedSocketsColumn(ctx, h, regions, leftX, portraitEquipTop, innerW, equipBottom, true);
    ctx.strokeStyle = 'rgba(200,155,60,0.45)';
    ctx.beginPath();
    ctx.moveTo(leftX, equipBottom + 4);
    ctx.lineTo(leftX + innerW, equipBottom + 4);
    ctx.stroke();
    drawSpareInventoryColumn(
      ctx,
      h,
      regions,
      leftX,
      equipBottom + 10,
      innerW,
      frameBottom,
      true,
      false,
    );
  } else if (useWorkshopTabs) {
    const halfCol = (innerW - colGap) / 2;
    const colLeft = leftX;
    const colRight = leftX + halfCol + colGap;
    if (tab === 'sockets') {
      const headerBottom = drawEquippedSocketsColumn(
        ctx,
        h,
        regions,
        colLeft,
        frameTop,
        innerW,
        bodyBottom,
        true,
        true,
        'equippedHeader',
      );
      const splitTop = headerBottom + 4;
      drawEquippedSocketsColumn(
        ctx,
        h,
        regions,
        colLeft,
        splitTop,
        halfCol,
        bodyBottom,
        true,
        true,
        'parts',
      );
      drawEquippedSocketsColumn(
        ctx,
        h,
        regions,
        colRight,
        splitTop,
        halfCol,
        bodyBottom,
        true,
        true,
        'gems',
      );
      drawSocketPreviewLine(ctx, h, colLeft, frameBottom - 14);
    } else {
      drawSpareInventoryColumn(
        ctx,
        h,
        regions,
        colLeft,
        frameTop,
        halfCol,
        frameBottom - 4,
        true,
        true,
        'weapons',
      );
      drawSpareInventoryColumn(
        ctx,
        h,
        regions,
        colRight,
        frameTop,
        halfCol,
        frameBottom - 4,
        true,
        true,
        'spares',
      );
    }
  } else {
    drawEquippedSocketsColumn(
      ctx,
      h,
      regions,
      leftX,
      frameTop,
      colW,
      frameBottom - 4,
      false,
      false,
    );
    drawSpareInventoryColumn(
      ctx,
      h,
      regions,
      rightX,
      frameTop,
      colW,
      frameBottom - 4,
      false,
      false,
    );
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
  const partyTop = hubPartyBarTop(h);
  const landscape = ht < 500;
  const stackPortrait = !landscape && (w < 640 || ht > w);
  const panelW = Math.min(1040, w - 20);
  const panelH = landscape ? partyTop - 20 : Math.min(partyTop - 16, ht - 80);
  const px = (w - panelW) / 2;
  const py = landscape ? 10 : Math.max(48, partyTop - panelH - 8);

  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 8);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  const textX = px + 16;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const opts: { id: string; text: string; key: string; fight?: boolean }[] = [
    { id: 'conflict_fight', key: '1', text: 'Fight — duel now', fight: true },
    { id: 'conflict_talk', key: '2', text: 'Talk it out (Charm 12)' },
    { id: 'conflict_mutation', key: '3', text: 'Talk (Fire-Touched)' },
    { id: 'conflict_bribe', key: '4', text: 'Bribe (50 gold)' },
    { id: 'conflict_friend', key: '5', text: 'Talk (Friend)' },
  ];

  if (landscape) {
    const gridLeft = px + Math.floor(panelW * 0.44);
    const textMaxW = Math.min(panelW * 0.42 - 20, gridLeft - textX - 10);
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px Cinzel, Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Personal Conflict —', textX, py + 28);
    ctx.fillText(truncateText(ctx, 'The Stolen Recipe', textMaxW), textX, py + 44);
    ctx.fillStyle = INK_MUTED;
    ctx.font = 'italic 11px "Source Serif 4", Georgia, serif';
    ctx.fillText('"You stole my recipe!"', textX, py + 62);
    ctx.fillText(
      truncateText(ctx, '"Prove it!" Ember snarls, flour on her apron.', textMaxW),
      textX,
      py + 76,
    );
    ctx.fillStyle = INK;
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.fillText('How will you settle this?', textX, py + 94);
    const gridTop = py + 14;
    const gridW = px + panelW - 16 - gridLeft;
    const btnH = 38;
    const btnW = (gridW - 8) / 2;
    const rowGap = 6;
    opts.forEach((o, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      drawClickableButton(
        ctx,
        gridLeft + col * (btnW + 8),
        gridTop + row * (btnH + rowGap),
        btnW,
        btnH,
        truncateText(ctx, o.text, btnW - 12),
        o.id,
        o.fight ? 'danger' : 'gold',
        regions,
      );
    });
  } else {
    ctx.fillStyle = INK;
    const title = 'Personal Conflict — The Stolen Recipe';
    if (w < 400) {
      ctx.font = 'bold 14px Cinzel, Georgia, serif';
      ctx.fillText('Personal Conflict —', textX, py + 28);
      ctx.fillText('The Stolen Recipe', textX, py + 46);
    } else {
      ctx.font = stackPortrait ? 'bold 15px Cinzel, Georgia, serif' : 'bold 17px Cinzel, Georgia, serif';
      ctx.fillText(truncateText(ctx, title, panelW - 32), textX, py + 30);
    }
    ctx.fillStyle = INK_MUTED;
    ctx.font = 'italic 13px "Source Serif 4", Georgia, serif';
    const quoteY = w < 400 ? py + 66 : py + 52;
    ctx.fillText('"You stole my recipe!"', textX, quoteY);
    ctx.fillText('"Prove it!" Ember snarls, flour on her apron.', textX, quoteY + 18);
    ctx.font = '12px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK;
    const promptY = quoteY + 38;
    ctx.fillText('How will you settle this?', textX, promptY);
    const btnW = panelW - 32;
    let btnY = promptY + 16;
    const btnH = 44;
    for (const o of opts) {
      drawClickableButton(
        ctx,
        px + 16,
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
}

export function drawPartyRosterOverlay(
  ctx: CanvasRenderingContext2D,
  h: HudContext & { partyIds: string[]; companions: Companion[] },
  regions: UiRegion[],
): void {
  const w = h.width;
  const ht = h.height;
  const narrowPortrait = w < 520;
  ctx.fillStyle = 'rgba(12, 8, 16, 0.45)';
  ctx.fillRect(0, 0, w, ht);
  const panelW = Math.min(560, w - 24);
  const panelH = Math.min(ht - 40, 380);
  const px = (w - panelW) / 2;
  const py = (ht - panelH) / 2;
  drawParchmentPanel(ctx, px, py, panelW, panelH);

  const closeW = 88;
  const closeH = 44;
  const closeX = px + panelW - closeW - 8;
  drawClickableButton(ctx, closeX, py + 8, closeW, closeH, 'Close', 'overlay_close', 'dark', regions);

  const titleLeft = px + 16;
  const titleMaxW = closeX - titleLeft - 10;
  ctx.fillStyle = INK;
  ctx.font = narrowPortrait ? 'bold 16px Cinzel, Georgia, serif' : 'bold 20px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const title = narrowPortrait ? 'PARTY ROSTER' : 'Party & Companions';
  ctx.fillText(truncateText(ctx, title, titleMaxW), titleLeft, py + 32);
  ctx.font = narrowPortrait ? '11px "Source Serif 4", Georgia, serif' : '12px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  const sub = narrowPortrait
    ? `${h.partyIds.length}/${MAX_PARTY_COMPANIONS} Companions`
  : `Hero + up to ${MAX_PARTY_COMPANIONS} companions (${h.partyIds.length}/${MAX_PARTY_COMPANIONS} recruited)`;
  ctx.fillText(truncateText(ctx, sub, titleMaxW), titleLeft, py + (narrowPortrait ? 48 : 52));

  const rowH = 52;
  let y = py + (narrowPortrait ? 62 : 66);
  const partyFull = h.partyIds.length >= MAX_PARTY_COMPANIONS;
  for (const c of h.companions) {
    const inParty = h.partyIds.includes(c.id);
    const species = SPECIES[c.species]?.label ?? c.species;
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '600 13px Cinzel, Georgia, serif';
    const textX = px + 16;
    ctx.fillText(c.name, textX, y + 18);
    ctx.font = '11px "Source Serif 4", Georgia, serif';
    ctx.fillStyle = INK_MUTED;
    const slotBtnX = inParty ? px + panelW - 218 : px + panelW;
    const slot = c.formationSlot ?? 'flank';
    const subLine = narrowPortrait
      ? inParty
        ? `${species} · ${formationSlotLabel(slot)}`
        : `${species} · ${partyArchetype(c.species)}`
      : `${species} · ${partyArchetype(c.species)} · Lv ${c.level}`;
    const subMaxW = inParty ? slotBtnX - textX - 8 : panelW - 140;
    ctx.fillText(truncateText(ctx, subLine, subMaxW), textX, y + 34);
    if (inParty) {
      drawClickableButton(
        ctx,
        slotBtnX,
        y + 8,
        96,
        36,
        formationSlotLabel(slot),
        `roster_slot_${c.id}`,
        'dark',
        regions,
      );
    }
    const btnX = px + panelW - 108;
    if (!inParty && partyFull) {
      drawDisabledButton(ctx, btnX, y + 8, 92, 36, 'Full');
    } else {
      drawClickableButton(
        ctx,
        btnX,
        y + 8,
        92,
        36,
        inParty ? 'Dismiss' : 'Recruit',
        inParty ? `roster_dismiss_${c.id}` : `roster_recruit_${c.id}`,
        inParty ? 'dark' : 'gold',
        regions,
      );
    }
    y += rowH;
  }
  regions.push({ id: 'menu_backdrop', x: 0, y: 0, w, h: ht });
}

export function drawCompanionInspectCard(
  ctx: CanvasRenderingContext2D,
  c: Companion,
  inParty: boolean,
  playerLevel: number,
  w: number,
  ht: number,
  regions: UiRegion[],
): void {
  const panelW = Math.min(380, w - 28);
  const panelH = Math.min(ht - 48, 280);
  const px = (w - panelW) / 2;
  const py = (ht - panelH) / 2;
  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 8);
  drawParchmentInset(ctx, px, py, panelW, panelH);
  const species = SPECIES[c.species]?.label ?? c.species;
  ctx.fillStyle = INK;
  ctx.font = 'bold 20px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(c.name, w / 2, py + 32);
  ctx.font = '13px "Source Serif 4", Georgia, serif';
  ctx.fillStyle = INK_MUTED;
  const lines = [
    species,
    `${partyArchetype(c.species)} · joins at Lv ${playerLevel}`,
    `Stance: ${c.stance}`,
    inParty ? 'In your party' : 'Available to recruit',
  ];
  let ly = py + 56;
  for (const line of lines) {
    ctx.fillText(line, w / 2, ly);
    ly += 20;
  }
  drawClickableButton(
    ctx,
    px + 20,
    py + panelH - 54,
    panelW - 40,
    44,
    inParty ? 'Dismiss' : 'Recruit',
    inParty ? `inspect_dismiss_${c.id}` : `inspect_recruit_${c.id}`,
    inParty ? 'dark' : 'gold',
    regions,
  );
  drawClickableButton(ctx, px + panelW - 96, py + 10, 84, 40, 'Close', 'overlay_close', 'dark', regions);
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